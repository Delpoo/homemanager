"""Timers: «in 30 minutes, turn the air off».

A timer is one Home Assistant action on one entity, run once at a set moment. It lives here and not
in the browser, so it keeps going with the app closed, and it is saved, so a restart does not lose it.
One missed while Home Assistant was off runs when it is back, unless it is more than 15 minutes late.
The action runs with the context of the person who started it, so Home Assistant checks their rights.
"""
from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import datetime, timedelta
from functools import partial
import logging
import re
from typing import Any
from uuid import uuid4

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_track_point_in_utc_time
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .errors import ModelError
from .remotes import _IrStore

DATA_TIMERS = "homemanager_timers"
_LOGGER = logging.getLogger(__name__)
MAX_TIMERS = 32
MAX_MINUTES = 24 * 60
LATE_GRACE = timedelta(minutes=15)
_ENTITY = re.compile(r"[a-z0-9_]+\.[a-z0-9_]+\Z")
_SERVICE = re.compile(r"[a-z0-9_]+\Z")
# The values an action may carry, the same ones the automations editor offers.
_DATA_KEYS = frozenset({"brightness_pct", "percentage", "position", "volume_level", "temperature", "hvac_mode"})


def timer_input(raw: Any) -> dict[str, Any]:
    """What a new timer may ask for: an entity, one of its own domain's actions, a value or two, and when."""
    if not isinstance(raw, dict):
        raise ModelError("invalid_timer", "send a timer")
    entity_id, service, data, minutes = raw.get("entity_id"), raw.get("service"), raw.get("data", {}), raw.get("minutes")
    if not isinstance(entity_id, str) or not _ENTITY.fullmatch(entity_id) or len(entity_id) > 255:
        raise ModelError("invalid_timer", "select a device")
    if not isinstance(service, str) or not _SERVICE.fullmatch(service) or len(service) > 64:
        raise ModelError("invalid_timer", "select what it does")
    # A learned remote's button is pressed; nothing else is done to a button.
    if entity_id.startswith("button.") and service != "press":
        raise ModelError("invalid_timer", "a button can only be pressed")
    if not isinstance(data, dict) or len(data) > 2 or any(
        key not in _DATA_KEYS or isinstance(value, bool) or not isinstance(value, (int, float, str))
        or (isinstance(value, str) and len(value) > 40) for key, value in data.items()
    ):
        raise ModelError("invalid_timer", "the value is not one a timer can send")
    if type(minutes) is not int or not 1 <= minutes <= MAX_MINUTES:
        raise ModelError("invalid_timer", "choose between 1 minute and 24 hours")
    return {"entity_id": entity_id, "service": service, "data": dict(data), "minutes": minutes}


def _stored(ident: str, item: Any) -> dict[str, Any]:
    if not isinstance(item, dict) or item.get("id") != ident or not isinstance(item.get("end"), str):
        raise ValueError("invalid timer record")
    checked = timer_input({**item, "minutes": item.get("minutes")})
    end = datetime.fromisoformat(item["end"])
    if end.tzinfo is None:
        raise ValueError("timer end without a time zone")
    user_id = item.get("user_id")
    if user_id is not None and not isinstance(user_id, str):
        raise ValueError("invalid timer owner")
    return {"id": ident, **checked, "end": end.isoformat(), "user_id": user_id}


class Timers:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store = _IrStore(hass, 1, "homemanager.timers", private=True, atomic_writes=True)
        self.items: dict[str, dict[str, Any]] = {}
        self.cancels: dict[str, Callable[[], None]] = {}
        self.listeners: set[Callable[[], None]] = set()
        self.lock = asyncio.Lock()
        self.writable = True
        self.unstarted: Callable[[], None] | None = None

    async def async_load(self) -> None:
        try:
            data = await self.store.async_load()
            if data is not None:
                if not isinstance(data, dict) or not isinstance(data.get("timers"), dict) or len(data["timers"]) > MAX_TIMERS:
                    raise ValueError("invalid timer store")
                self.items = {ident: _stored(ident, item) for ident, item in data["timers"].items()}
        except (HomeAssistantError, ValueError, TypeError, KeyError, ModelError, OSError):
            self.items.clear()
            self.writable = False
            _LOGGER.warning("HomeManager timers storage is unavailable")
            return
        # Devices come up with Home Assistant: wait for it before running a late one.
        self.unstarted = async_at_started(self.hass, self._async_started)

    async def _async_started(self, _hass: HomeAssistant) -> None:
        self.unstarted = None
        now = dt_util.utcnow()
        for ident, item in list(self.items.items()):
            end = datetime.fromisoformat(item["end"])
            if end > now:
                self._schedule(ident, end)
            elif now - end <= LATE_GRACE:
                self.hass.async_create_task(self._async_due(ident, now))
            else:
                _LOGGER.info("HomeManager timer for %s was too late after a restart and was dropped", item["entity_id"])
                await self._async_forget(ident)

    async def async_close(self) -> None:
        if self.unstarted:
            self.unstarted()
            self.unstarted = None
        for cancel in self.cancels.values():
            cancel()
        self.cancels.clear()
        self.listeners.clear()
        async with self.lock:
            self.writable = False

    def public(self) -> list[dict[str, Any]]:
        return [{key: item[key] for key in ("id", "entity_id", "service", "data", "minutes", "end")}
                for item in sorted(self.items.values(), key=lambda item: item["end"])]

    @callback
    def async_subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    def _changed(self) -> None:
        for listener in list(self.listeners):
            listener()

    async def _save(self, items: dict[str, dict[str, Any]]) -> None:
        if not self.writable or self.hass.is_stopping:
            raise ModelError("timers_unavailable", "timers cannot be saved right now")
        await self.store.async_save({"timers": items})
        self.items = items

    def _schedule(self, ident: str, end: datetime) -> None:
        self.cancels[ident] = async_track_point_in_utc_time(self.hass, partial(self._async_due, ident), end)

    async def async_start(self, raw: Any, user_id: str | None) -> dict[str, Any]:
        item = timer_input(raw)
        domain = item["entity_id"].split(".")[0]
        if self.hass.states.get(item["entity_id"]) is None:
            raise ModelError("invalid_timer", "that device is not in Home Assistant")
        if not self.hass.services.has_service(domain, item["service"]):
            raise ModelError("invalid_timer", "Home Assistant has no such action for that device")
        end = dt_util.utcnow() + timedelta(minutes=item["minutes"])
        record = {"id": uuid4().hex[:12], **item, "end": end.isoformat(), "user_id": user_id}
        async with self.lock:
            if len(self.items) >= MAX_TIMERS:
                raise ModelError("too_many_timers", f"at most {MAX_TIMERS} timers can run at once")
            await self._save({**self.items, record["id"]: record})
        self._schedule(record["id"], end)
        self._changed()
        return {key: record[key] for key in ("id", "entity_id", "service", "data", "minutes", "end")}

    async def async_cancel(self, ident: str) -> None:
        if ident not in self.items:
            raise ModelError("unknown_timer", "that timer is no longer running")
        if cancel := self.cancels.pop(ident, None):
            cancel()
        await self._async_forget(ident)

    async def _async_forget(self, ident: str) -> None:
        async with self.lock:
            items = {key: value for key, value in self.items.items() if key != ident}
            try:
                await self._save(items)
            except (ModelError, HomeAssistantError, OSError):
                # It is gone for this run even if the file could not be written.
                self.items = items
        self._changed()

    async def _async_due(self, ident: str, _now: datetime) -> None:
        self.cancels.pop(ident, None)
        item = self.items.get(ident)
        if item is None:
            return
        await self._async_forget(ident)
        domain = item["entity_id"].split(".")[0]
        try:
            await self.hass.services.async_call(
                domain, item["service"], {**item["data"], "entity_id": item["entity_id"]},
                blocking=True, context=Context(user_id=item["user_id"]),
            )
        except Exception as error:  # noqa: BLE001 - a timer must never stop the others
            _LOGGER.warning("HomeManager timer could not run %s.%s on %s: %s", domain, item["service"], item["entity_id"], error)


def _timers(hass: HomeAssistant, connection: websocket_api.ActiveConnection) -> Timers:
    """Same rule as the homes API (websocket.py): admins and selected viewers."""
    user = connection.user
    viewers = getattr(hass.data.get(DOMAIN), "viewer_user_ids", set())
    if not (user and user.is_active and (user.is_admin or user.id in viewers)):
        raise ModelError("unauthorized", "HomeManager access requires an administrator or an explicitly selected viewer")
    manager = hass.data.get(DATA_TIMERS)
    if manager is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")
    return manager


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_subscribe, ws_start, ws_cancel):
        websocket_api.async_register_command(hass, command)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/timers/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Sends the running timers now and again each time one starts, ends or is cancelled."""
    msg_id = msg["id"]
    try:
        manager = _timers(hass, connection)
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return

    @callback
    def push() -> None:
        connection.send_message(websocket_api.event_message(msg_id, {"timers": manager.public()}))

    connection.subscriptions[msg_id] = manager.async_subscribe(push)
    connection.send_result(msg_id)
    push()


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/timers/start",
    vol.Required("entity_id"): str,
    vol.Required("service"): str,
    vol.Optional("data"): dict,
    vol.Required("minutes"): int,
})
@websocket_api.async_response
async def ws_start(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        manager = _timers(hass, connection)
        timer = await manager.async_start({key: msg[key] for key in ("entity_id", "service", "data", "minutes") if key in msg},
                                          connection.user.id if connection.user else None)
    except ModelError as error:
        connection.send_error(msg["id"], error.code, str(error))
        return
    connection.send_result(msg["id"], timer)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/timers/cancel", vol.Required("timer_id"): vol.All(str, vol.Length(min=1, max=64))})
@websocket_api.async_response
async def ws_cancel(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        await _timers(hass, connection).async_cancel(msg["timer_id"])
    except ModelError as error:
        connection.send_error(msg["id"], error.code, str(error))
        return
    connection.send_result(msg["id"])
