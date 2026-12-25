"""Timers: «in 30 minutes, turn the air off».

A timer is one thing done once at a set moment. It lives here and not in the browser, so it keeps going
with the app closed, and it is saved, so a restart does not lose it. One missed while Home Assistant was
off runs when it is back, unless it is more than 15 minutes late. It runs with the context of the person
who started it, so Home Assistant checks their rights. It is either

- a Home Assistant action on one entity: `{entity_id, service, data, minutes}`, or
- a button of a control, for a symbol of a home (docs/app-schema.md, «How a timer presses a button»):
  `{control, button, when?, home, symbol, minutes}`. It is pressed through `HmControls.async_press`, as
  `remotes/press` does, so an RF button with a part role (no `button.*` entity) is pressed too. With
  `when` (`off` or `on`) it is pressed only if the symbol's state (state_source.py) is that when the timer
  fires; an unknown state presses nothing. If the home or the symbol is gone by then, nothing is pressed.

Websocket (readers, as the homes): `homemanager/timers/start` answers the timer once it is saved and
`timers/cancel` once it will not run. `timers/subscribe` pushes `{timers}`, the whole list, on each change, and with it
`ended`, `{id, result, code}`, when it is about one that is over: `running` (its moment came), then what came of it:
`sent` (Home Assistant ran the action, or the button's signal went out: not that the device did it), `skipped`
(`code`: `gone`, `other_state` or `unknown_state`) or `failed` (the error's code); `cancelled`; or `late` (it was too
late after a restart). `{closed: true}` comes last of all when HomeManager is unloaded: nothing more comes, and the
client subscribes again.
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
from homeassistant.components.websocket_api import messages
from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, ServiceNotFound, Unauthorized
from homeassistant.helpers.event import async_track_point_in_utc_time
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .app_validation import SYMBOL_ID
from .const import DOMAIN
from .errors import ModelError
from .model import validate_home_id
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
# A control id (controls.py) and a button id (rf_model.ID), as docs/app-schema.md writes them.
_CONTROL = re.compile(r"(?:rf|ir|hm):[a-z0-9][a-z0-9_-]{0,63}\Z")
_BUTTON = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}\Z")
SERVICE_KEYS = ("id", "entity_id", "service", "data", "minutes", "end")
BUTTON_KEYS = ("id", "control", "button", "when", "home", "symbol", "minutes", "end")
# Where state_source.py and controls.py keep their managers (read when a timer fires).
_DATA_STATE_SOURCE = "homemanager_state_source"
_DATA_CONTROLS = f"{DOMAIN}_controls"


def _minutes(minutes: Any) -> int:
    if type(minutes) is not int or not 1 <= minutes <= MAX_MINUTES:
        raise ModelError("invalid_timer", "choose between 1 minute and 24 hours")
    return minutes


def button_input(raw: dict[str, Any]) -> dict[str, Any]:
    """A timer that presses a button of a symbol's control, perhaps only if the symbol is off or on."""
    control, button, when = raw.get("control"), raw.get("button"), raw.get("when")
    if not isinstance(control, str) or not _CONTROL.fullmatch(control):
        raise ModelError("invalid_timer", "select a control")
    if not isinstance(button, str) or not _BUTTON.fullmatch(button):
        raise ModelError("invalid_timer", "select a button")
    if when not in (None, "off", "on"):
        raise ModelError("invalid_timer", "press only when it is off or on")
    try:
        home = validate_home_id(raw.get("home"))
    except ModelError:
        raise ModelError("invalid_timer", "select a home") from None
    symbol = raw.get("symbol")
    if not isinstance(symbol, str) or not SYMBOL_ID.fullmatch(symbol):
        raise ModelError("invalid_timer", "select a symbol")
    return {"control": control, "button": button, "when": when, "home": home, "symbol": symbol, "minutes": _minutes(raw.get("minutes"))}


def timer_input(raw: Any) -> dict[str, Any]:
    """What a new timer may ask for: an entity, one of its own domain's actions, a value or two, and when;
    or a symbol's button (`button_input`)."""
    if not isinstance(raw, dict):
        raise ModelError("invalid_timer", "send a timer")
    if "control" in raw:
        return button_input(raw)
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
    return {"entity_id": entity_id, "service": service, "data": dict(data), "minutes": _minutes(minutes)}


def _public(item: dict[str, Any]) -> dict[str, Any]:
    return {key: item[key] for key in (BUTTON_KEYS if "control" in item else SERVICE_KEYS)}


def error_code(error: Exception) -> str:
    """The code of what a due timer ran into, as the websocket API gives it for the same action asked by hand."""
    if isinstance(error, ModelError):
        return error.code
    if isinstance(error, Unauthorized):
        return "unauthorized"
    if isinstance(error, ServiceNotFound):
        return "not_found"
    return "home_assistant_error" if isinstance(error, HomeAssistantError) else "unknown_error"


def _label(item: dict[str, Any]) -> str:
    return f"{item['control']} {item['button']}" if "control" in item else item["entity_id"]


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
        self.listeners: set[Callable[[dict[str, Any]], None]] = set()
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
                _LOGGER.info("HomeManager timer for %s was too late after a restart and was dropped", _label(item))
                await self._async_forget(ident, "late")

    async def async_close(self) -> None:
        if self.unstarted:
            self.unstarted()
            self.unstarted = None
        for cancel in self.cancels.values():
            cancel()
        self.cancels.clear()
        self._tell({"closed": True})
        self.listeners.clear()
        async with self.lock:
            self.writable = False

    def public(self) -> list[dict[str, Any]]:
        return [_public(item) for item in sorted(self.items.values(), key=lambda item: item["end"])]

    @callback
    def async_subscribe(self, listener: Callable[[dict[str, Any]], None]) -> Callable[[], None]:
        """The listener gets each event of `timers/subscribe`."""
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    def _tell(self, event: dict[str, Any]) -> None:
        for listener in list(self.listeners):
            listener(event)

    def _changed(self, ident: str = "", result: str = "", code: str = "") -> None:
        ended = {"ended": {"id": ident, "result": result, "code": code}} if result else {}
        self._tell({"timers": self.public(), **ended})

    async def _save(self, items: dict[str, dict[str, Any]]) -> None:
        if not self.writable or self.hass.is_stopping:
            raise ModelError("timers_unavailable", "timers cannot be saved right now")
        await self.store.async_save({"timers": items})
        self.items = items

    def _schedule(self, ident: str, end: datetime) -> None:
        self.cancels[ident] = async_track_point_in_utc_time(self.hass, partial(self._async_due, ident), end)

    def _symbol(self, home_id: str, symbol_id: str) -> dict[str, Any] | None:
        """The symbol as its home has it now, or None when the home or the symbol is gone."""
        home = getattr(self.hass.data.get(DOMAIN), "app", None)
        found = home.homes.get(home_id) if home is not None else None
        return next((symbol for symbol in found.document["symbols"] if symbol["id"] == symbol_id), None) if found else None

    def _check_button(self, item: dict[str, Any]) -> None:
        symbol = self._symbol(item["home"], item["symbol"])
        if symbol is None:
            raise ModelError("invalid_timer", "that symbol is not in that home")
        if item["control"] not in symbol["controls"]:
            raise ModelError("invalid_timer", "that control is not one of the symbol's")
        controls = self.hass.data.get(_DATA_CONTROLS)
        if controls is None:
            raise ModelError("not_loaded", "the HomeManager integration is not loaded")
        buttons = controls.control(item["control"])["buttons"]
        if not any(row["id"] == item["button"] and row["has_signal"] is True for row in buttons):
            raise ModelError("invalid_timer", "that button cannot be sent")

    def _check_service(self, item: dict[str, Any]) -> None:
        domain = item["entity_id"].split(".")[0]
        if self.hass.states.get(item["entity_id"]) is None:
            raise ModelError("invalid_timer", "that device is not in Home Assistant")
        if not self.hass.services.has_service(domain, item["service"]):
            raise ModelError("invalid_timer", "Home Assistant has no such action for that device")

    async def async_start(self, raw: Any, user_id: str | None) -> dict[str, Any]:
        item = timer_input(raw)
        if "control" in item:
            self._check_button(item)
        else:
            self._check_service(item)
        end = dt_util.utcnow() + timedelta(minutes=item["minutes"])
        record = {"id": uuid4().hex[:12], **item, "end": end.isoformat(), "user_id": user_id}
        async with self.lock:
            if len(self.items) >= MAX_TIMERS:
                raise ModelError("too_many_timers", f"at most {MAX_TIMERS} timers can run at once")
            await self._save({**self.items, record["id"]: record})
        self._schedule(record["id"], end)
        self._changed()
        return _public(record)

    async def async_cancel(self, ident: str) -> None:
        if ident not in self.items:
            raise ModelError("unknown_timer", "that timer is no longer running")
        if cancel := self.cancels.pop(ident, None):
            cancel()
        await self._async_forget(ident, "cancelled")

    async def _async_forget(self, ident: str, result: str) -> None:
        async with self.lock:
            items = {key: value for key, value in self.items.items() if key != ident}
            try:
                await self._save(items)
            except (ModelError, HomeAssistantError, OSError):
                # It is gone for this run even if the file could not be written.
                self.items = items
        self._changed(ident, result)

    async def _async_due(self, ident: str, _now: datetime) -> None:
        self.cancels.pop(ident, None)
        item = self.items.get(ident)
        if item is None:
            return
        # Before anything is waited for: from here on it runs, so it can no longer be answered that it was cancelled.
        self.items = {key: value for key, value in self.items.items() if key != ident}
        await self._async_forget(ident, "running")
        result, code = await (self._async_press(item) if "control" in item else self._async_call(item))
        self._changed(ident, result, code)

    async def _async_call(self, item: dict[str, Any]) -> tuple[str, str]:
        domain = item["entity_id"].split(".")[0]
        try:
            await self.hass.services.async_call(
                domain, item["service"], {**item["data"], "entity_id": item["entity_id"]},
                blocking=True, context=Context(user_id=item["user_id"]),
            )
        except Exception as error:  # noqa: BLE001 - a timer must never stop the others
            _LOGGER.warning("HomeManager timer could not run %s.%s on %s: %s", domain, item["service"], item["entity_id"], error)
            return "failed", error_code(error)
        return "sent", ""

    async def _async_press(self, item: dict[str, Any]) -> tuple[str, str]:
        """Presses the button, unless its symbol is gone or (with `when`) not off or on as it asks."""
        if self._symbol(item["home"], item["symbol"]) is None:
            _LOGGER.info("HomeManager timer pressed nothing: its home or symbol no longer exists")
            return "skipped", "gone"
        if item["when"] is not None:
            sources = self.hass.data.get(_DATA_STATE_SOURCE)
            state = sources.state(item["home"], item["symbol"]) if sources is not None else None
            if state != item["when"]:
                _LOGGER.debug("HomeManager timer pressed nothing: the device is %s, not %s", state or "unknown", item["when"])
                return "skipped", "other_state" if state else "unknown_state"
        controls = self.hass.data.get(_DATA_CONTROLS)
        try:
            if controls is None:
                raise ModelError("not_loaded", "the HomeManager integration is not loaded")
            await controls.async_press(item["control"], item["button"], Context(user_id=item["user_id"]))
        except Exception as error:  # noqa: BLE001 - a timer must never stop the others
            _LOGGER.warning("HomeManager timer could not press %s: %s", _label(item), error)
            return "failed", error_code(error)
        return "sent", ""


def reader(hass: HomeAssistant, connection: websocket_api.ActiveConnection) -> None:
    """Same rule as the homes API (websocket.py): admins and selected viewers, while HomeManager is loaded."""
    user = connection.user
    viewers = getattr(hass.data.get(DOMAIN), "viewer_user_ids", set())
    if not (user and user.is_active and (user.is_admin or user.id in viewers)):
        raise ModelError("unauthorized", "HomeManager access requires an administrator or an explicitly selected viewer")
    if hass.data.get(DATA_TIMERS) is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")


def _timers(hass: HomeAssistant, connection: websocket_api.ActiveConnection) -> Timers:
    reader(hass, connection)
    return hass.data[DATA_TIMERS]


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_subscribe, ws_start, ws_cancel):
        websocket_api.async_register_command(hass, command)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/timers/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Sends the running timers now, and again each time one starts, is over or is cancelled, with what came of it."""
    msg_id = msg["id"]
    try:
        manager = _timers(hass, connection)
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return

    @callback
    def push(event: dict[str, Any]) -> None:
        connection.send_message(websocket_api.event_message(msg_id, event))

    connection.subscriptions[msg_id] = manager.async_subscribe(push)
    connection.send_result(msg_id)
    push({"timers": manager.public()})


_SERVICE_START = {
    vol.Required("type"): "homemanager/timers/start",
    vol.Required("entity_id"): str,
    vol.Required("service"): str,
    vol.Optional("data"): dict,
    vol.Required("minutes"): int,
}
_BUTTON_START = {
    vol.Required("type"): "homemanager/timers/start",
    vol.Required("control"): str,
    vol.Required("button"): str,
    vol.Optional("when"): vol.In(["off", "on"]),
    vol.Required("home"): str,
    vol.Required("symbol"): str,
    vol.Required("minutes"): int,
}
# Each shape checked as the decorator checks a command's own schema, so a message of today's shape gets
# exactly today's answers.
_SHAPES = {False: messages.BASE_COMMAND_MESSAGE_SCHEMA.extend(_SERVICE_START), True: messages.BASE_COMMAND_MESSAGE_SCHEMA.extend(_BUTTON_START)}


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/timers/start",
    vol.Optional("entity_id"): str,
    vol.Optional("service"): str,
    vol.Optional("data"): dict,
    vol.Required("minutes"): int,
    **{vol.Optional(key): object for key in ("control", "button", "when", "home", "symbol")},
})
@websocket_api.async_response
async def ws_start(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """`{entity_id, service, data?, minutes}` or `{control, button, when?, home, symbol, minutes}`."""
    try:
        _SHAPES["control" in msg](msg)
    except vol.Invalid as error:
        connection.async_handle_exception(msg, error)
        return
    keys = ("control", "button", "when", "home", "symbol", "minutes") if "control" in msg else ("entity_id", "service", "data", "minutes")
    try:
        manager = _timers(hass, connection)
        timer = await manager.async_start({key: msg[key] for key in keys if key in msg},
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
