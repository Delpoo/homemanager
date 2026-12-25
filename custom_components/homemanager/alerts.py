"""Alerts of the new program's homes, worked out inside Home Assistant (docs/app-schema.md, «Alerts»).

They run with the app closed. Each home's `alerts` says what to watch:

- `rules`: a reading of a symbol compared with a value (`>`, `<`, `=`, `!=`) that must hold for `minutes`
  (0: at once). A rule on the symbol's `state` reading against `on` or `off` (`=` or `!=`) compares the
  symbol's on/off from state_source.py, so a measured or sendOnly symbol, or a climate in `cool`, is read
  as its state source says. A reading that cannot be read (missing, unavailable, unknown, not a number for
  `>` and `<`) decides nothing: an alert stays as it is and the wait goes on.
- `general.offline`: an infrastructure piece that stays offline `minutes` raises an alert. The pieces are
  the home's symbols marked `infra` (all their entities unavailable) and the ESPHome nodes HomeManager
  sends or listens through (the RF package's actions or an IR proxy): a node belongs to the homes whose
  controls send through it or whose spaces share its Home Assistant area, and a node no home claims to
  every home.
- `general.battery`: a battery reading of a symbol (`battery`, `battery_level`, `battery_2`…) below `below` %.
- `phones`: where a rule with `notify` (and a raised alert with `notify`) is sent, `notify.*`: the legacy
  notify action of that name, else the notify entity through `notify.send_message`.

`homemanager.raise_alert` lets an automation show an alert in Now; it stays until `homemanager.clear_alert`
or until someone dismisses it. Silencing an alert (1 hour) keeps it listed with `silenced_until` and sends
nothing while it lasts, even if the alert ends and comes back. Active and silenced alerts are saved, so a
restart keeps them; once Home Assistant has started every check is read again and what no longer holds ends.

Websocket (readers, as the homes): `homemanager/alerts/subscribe` pushes `{home_id, deleted, alerts}` with the
home's whole list on each change, and `{home_id, closed: true}` last of all when HomeManager is unloaded: nothing
more comes and what was said may no longer hold, so the client subscribes again; `alerts/silence`,
`alerts/unsilence` and `alerts/dismiss`.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field, fields
from datetime import datetime, timedelta
from functools import partial
import hashlib
import logging
import math
import re
from typing import TYPE_CHECKING, Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Context, Event, EventStateChangedData, HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv, device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_track_point_in_utc_time, async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from .app_validation import ID
from .app_websocket import _still_reader
from .const import DOMAIN, MAX_SUBSCRIPTIONS_TOTAL
from .errors import ModelError
from .model import validate_home_id
from .remotes import _IrStore
from .rf import CAPTURE_ACTION, SEND_ACTION
from .rf_model import slug
from .websocket import HOME_ID, _error, _read_allowed

if TYPE_CHECKING:
    from .app_homes import AppHome, AppHomes
    from .controls import HmControls
    from .remotes import RemotesLibrary
    from .rf import RfManager
    from .state_source import StateSources

_LOGGER = logging.getLogger(__name__)

DATA_ALERTS = "homemanager_alerts"
STORAGE_KEY = "homemanager.alerts"
STORAGE_VERSION = 1
SILENCE = timedelta(hours=1)
EQUIPMENT_CHECK = timedelta(seconds=30)
MAX_RAISED = 50
SEVERITIES = ("crit", "warn", "info")
KINDS = ("rule", "offline", "battery", "raised")
BATTERY = re.compile(r"battery(?:_level)?(?:_[0-9]+)?\Z")
_UNREADABLE = frozenset({"", STATE_UNAVAILABLE, STATE_UNKNOWN})
SERVICE_RAISE = "raise_alert"
SERVICE_CLEAR = "clear_alert"


# —— comparing a reading ——

def _number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value) if math.isfinite(value) else None
    try:
        number = float(str(value).strip())
    except ValueError:
        return None
    return number if math.isfinite(number) else None


def _spellings(value: Any) -> set[str]:
    """How a reading may be written in a rule: a true attribute matches `true` and `on`."""
    if isinstance(value, bool):
        return {"true", "on"} if value else {"false", "off"}
    return {str(value).strip().casefold()}


def compare(value: Any, op: str, target: Any) -> bool | None:
    """Whether a reading meets a rule; None when the reading decides nothing (not a number for `>`, `<`)."""
    if op in (">", "<"):
        number = _number(value)
        if number is None or isinstance(target, bool) or not isinstance(target, (int, float)):
            return None
        return number > target if op == ">" else number < target
    if isinstance(target, (int, float)) and not isinstance(target, bool):
        number = _number(value)
        equal = number == float(target) if number is not None else False
    else:
        equal = str(target).strip().casefold() in _spellings(value)
    return equal if op == "=" else not equal


# —— the equipment: ESPHome nodes HomeManager sends or listens through ——

@dataclass(frozen=True)
class Node:
    node_id: str
    name: str
    online: bool | None
    proxies: frozenset[str]
    area: str | None


def equipment(hass: HomeAssistant) -> dict[str, Node]:
    """Every ESPHome node with the RF package's actions or an IR proxy entity. Offline: the node is not
    connected (`runtime_data.available`) or its entry keeps failing to set up; None while it is loading."""
    entities, devices = er.async_get(hass), dr.async_get(hass)
    found: dict[str, Node] = {}
    for entry in hass.config_entries.async_entries("esphome"):
        node_id = str(entry.data.get("device_name") or "").replace("-", "_")
        if entry.disabled_by is not None or not node_id:
            continue
        infrared = [item for item in er.async_entries_for_config_entry(entities, entry.entry_id) if item.domain == "infrared"]
        rf = any(hass.services.has_service("esphome", f"{node_id}_{action}") for action in (SEND_ACTION, CAPTURE_ACTION))
        if not infrared and not rf:
            continue
        if entry.state is ConfigEntryState.LOADED:
            online: bool | None = bool(getattr(getattr(entry, "runtime_data", None), "available", True))
        elif entry.state in (ConfigEntryState.SETUP_RETRY, ConfigEntryState.SETUP_ERROR):
            online = False
        else:
            online = None
        device = next(iter(dr.async_entries_for_config_entry(devices, entry.entry_id)), None)
        # The IR proxy ids of ir_proxy.py, from the registry, so a node that is offline still has them.
        proxies = frozenset(f"esphome:{hashlib.sha256(f'{entry.entry_id}:{item.unique_id}'.encode()).hexdigest()[:32]}"
                            for item in infrared)
        name = (device.name_by_user or device.name) if device and (device.name_by_user or device.name) else entry.title or node_id
        found[node_id] = Node(node_id, str(name), online, proxies, device.area_id if device else None)
    return found


# —— one thing watched in one home ——

@dataclass(eq=False)
class _Check:
    home_id: str
    key: str
    kind: str  # rule, offline (an infra symbol), node, battery
    name: str
    severity: str
    minutes: int
    notify: bool = False
    symbol: str = ""
    rule: str = ""
    node: str = ""
    entity: str = ""
    attribute: str = ""
    op: str = ""
    value: Any = None
    on_off: bool = False
    entities: tuple[str, ...] = ()
    pending: datetime | None = field(default=None, compare=False)
    cancel: Callable[[], None] | None = field(default=None, compare=False)

    @property
    def spec(self) -> tuple[Any, ...]:
        return tuple(getattr(self, item.name) for item in fields(self) if item.compare)

    def describe(self) -> dict[str, Any]:
        return {"kind": "rule" if self.kind == "rule" else "battery" if self.kind == "battery" else "offline", "name": self.name,
                "severity": self.severity, "symbol": self.symbol, "rule": self.rule, "node": self.node}


# (home, its alerts, deleted); no list at all: HomeManager is being unloaded and says nothing more.
Listener = Callable[[str, list[dict[str, Any]] | None, bool], None]


class Alerts:
    """The alerts of every home of the new program."""

    def __init__(self, hass: HomeAssistant, homes: AppHomes, sources: StateSources | None = None, controls: HmControls | None = None,
                 rf: RfManager | None = None, library: RemotesLibrary | None = None) -> None:
        self.hass = hass
        self.homes = homes
        self.sources = sources
        self.controls = controls
        self.rf = rf
        self.library = library
        self.store = _IrStore(hass, STORAGE_VERSION, STORAGE_KEY, private=True, atomic_writes=True)
        self.active: dict[str, dict[str, dict[str, Any]]] = {}
        self.silenced: dict[str, dict[str, str]] = {}
        self.checks: dict[str, dict[str, _Check]] = {}
        self.nodes: dict[str, Node] = {}
        self.node_homes: dict[str, frozenset[str]] = {}
        self.started = False
        self.writable = True
        self._down_since: dict[str, datetime] = {}
        self._by_entity: dict[str, list[_Check]] = {}
        self._by_symbol: dict[tuple[str, str], list[_Check]] = {}
        self._tracked: tuple[frozenset[str], Callable[[], None]] | None = None
        self._silence_ends: dict[tuple[str, str], Callable[[], None]] = {}
        self._listeners: dict[str, set[Listener]] = {}
        self._stops: list[Callable[[], None]] = []
        self._dirty = False
        self._saving: asyncio.Task[None] | None = None

    # —— loading ——

    async def async_load(self) -> None:
        try:
            data = await self.store.async_load()
            if data is not None:
                self.active, self.silenced = _stored(data)
        except (HomeAssistantError, ModelError, OSError, TypeError, ValueError, KeyError):
            self.active, self.silenced, self.writable = {}, {}, False
            _LOGGER.warning("HomeManager alerts storage is unreadable; alerts start empty and are not saved")
        now = dt_util.utcnow()
        for home_id in list(self.active.keys() | self.silenced.keys()):
            if home_id not in self.homes.homes:
                self.active.pop(home_id, None)
                self.silenced.pop(home_id, None)
        for home_id, silenced in self.silenced.items():
            for key, until in list(silenced.items()):
                if datetime.fromisoformat(until) <= now:
                    del silenced[key]
                else:
                    self._silence_timer(home_id, key, datetime.fromisoformat(until))
        self.nodes = equipment(self.hass)
        self.node_homes = self._node_homes()
        for home_id in sorted(self.homes.homes):
            self._build(home_id)
        self._track()
        self._stops.append(self.homes.async_watch(self._home_changed))
        if self.sources is not None:
            self._stops.append(self.sources.async_watch(self._symbol_changed))
        # Entities and nodes come up with Home Assistant: alerts are read again once it has started.
        self._stops.append(async_at_started(self.hass, self._async_started))

    async def _async_started(self, _hass: HomeAssistant) -> None:
        self.started = True
        self._stops.append(async_track_time_interval(self.hass, self._equipment_tick, EQUIPMENT_CHECK))
        self._equipment_tick(dt_util.utcnow())
        now = dt_util.utcnow()
        for home_id in list(self.checks):
            self._prune(home_id)
            for check in list(self.checks.get(home_id, {}).values()):
                self._evaluate(check, now)

    async def async_close(self) -> None:
        for stop in self._stops:
            stop()
        self._stops.clear()
        if self._tracked:
            self._tracked[1]()
            self._tracked = None
        for checks in self.checks.values():
            for check in checks.values():
                self._stop(check)
        for cancel in self._silence_ends.values():
            cancel()
        self._silence_ends.clear()
        listeners, self._listeners = self._listeners, {}
        for home_id, found in listeners.items():
            self._tell(home_id, found, None)
        if self._saving is not None:
            await asyncio.shield(self._saving)

    # —— reading ——

    def public(self, home_id: str) -> list[dict[str, Any]]:
        silenced = self.silenced.get(home_id, {})
        alerts = [{**alert, "silenced_until": silenced.get(key)} for key, alert in self.active.get(home_id, {}).items()]
        return sorted(alerts, key=lambda alert: (SEVERITIES.index(alert["severity"]), alert["since"], alert["id"]))

    @callback
    def async_subscribe(self, home_id: str, listener: Listener) -> Callable[[], None]:
        self.homes.get(home_id)
        self._listeners.setdefault(home_id, set()).add(listener)

        @callback
        def unsubscribe() -> None:
            listeners = self._listeners.get(home_id, set())
            listeners.discard(listener)
            if not listeners:
                self._listeners.pop(home_id, None)

        return unsubscribe

    @callback
    def _publish(self, home_id: str, deleted: bool = False) -> None:
        self._tell(home_id, self._listeners.get(home_id, ()), [] if deleted else self.public(home_id), deleted)

    @staticmethod
    def _tell(home_id: str, listeners: Iterable[Listener], alerts: list[dict[str, Any]] | None, deleted: bool = False) -> None:
        for listener in list(listeners):
            try:
                listener(home_id, alerts, deleted)
            except Exception:  # noqa: BLE001 - one observer never stops the others
                _LOGGER.debug("A HomeManager alerts observer could not receive an update")

    # —— what each home watches ——

    def _checks_of(self, home: AppHome) -> dict[str, _Check]:
        document, home_id = home.document, home.home_id
        symbols = {symbol["id"]: symbol for symbol in document["symbols"]}
        alerts = document["alerts"]
        checks: dict[str, _Check] = {}
        for rule in alerts["rules"]:
            symbol = symbols.get(rule["symbol"])
            reading = next((item for item in symbol["readings"] if item["id"] == rule["source"]["reading"]), None) if symbol else None
            if not rule["on"] or reading is None:
                continue
            value = rule["value"]
            on_off = (reading["id"] == "state" and rule["op"] in ("=", "!=") and isinstance(value, str)
                      and value.strip().casefold() in ("on", "off"))
            checks[f"rule:{rule['id']}"] = _Check(
                home_id, f"rule:{rule['id']}", "rule", rule["name"], rule["severity"], rule["minutes"], rule["notify"],
                symbol=symbol["id"], rule=rule["id"], entity=reading["entity"], attribute=reading["attribute"], op=rule["op"],
                value=value.strip().casefold() if on_off else value, on_off=on_off)
        offline = alerts["general"]["offline"]
        if offline["on"]:
            for symbol in document["symbols"]:
                if symbol["infra"] and symbol["entities"]:
                    checks[f"offline:{symbol['id']}"] = _Check(home_id, f"offline:{symbol['id']}", "offline", symbol["name"], "warn",
                                                               offline["minutes"], symbol=symbol["id"], entities=tuple(symbol["entities"]))
            for node in self.nodes.values():
                if home_id in self.node_homes.get(node.node_id, ()):
                    checks[f"offline-node:{node.node_id}"] = _Check(home_id, f"offline-node:{node.node_id}", "node", node.name, "warn",
                                                                    offline["minutes"], node=node.node_id)
        battery = alerts["general"]["battery"]
        if battery["on"]:
            for symbol in document["symbols"]:
                for reading in symbol["readings"]:
                    if BATTERY.fullmatch(reading["id"]):
                        key = f"battery:{symbol['id']}:{reading['id']}"
                        checks[key] = _Check(home_id, key, "battery", symbol["name"], "warn", 0, symbol=symbol["id"],
                                             entity=reading["entity"], attribute=reading["attribute"], op="<", value=battery["below"])
        return checks

    @callback
    def _home_changed(self, home_id: str, _revision: int | None) -> None:
        # A home's controls and spaces decide which homes a node belongs to: when that moves, every home is read again.
        homes = self._node_homes()
        if homes != self.node_homes:
            self.node_homes = homes
            for other in sorted(set(self.homes.homes) | {home_id}):
                self._build(other)
        else:
            self._build(home_id)
        self._track()

    @callback
    def _build(self, home_id: str) -> None:
        """Watches what the home says now; a check that did not change keeps its wait."""
        home = self.homes.homes.get(home_id)
        before = self.checks.pop(home_id, {})
        if home is None:
            for check in before.values():
                self._stop(check)
            for key in list(self.silenced.get(home_id, {})):
                if cancel := self._silence_ends.pop((home_id, key), None):
                    cancel()
            had_active = self.active.pop(home_id, None) is not None
            had_silenced = self.silenced.pop(home_id, None) is not None
            if had_active or had_silenced:
                self._save()
            self._publish(home_id, deleted=True)
            return
        checks = self._checks_of(home)
        fresh = []
        for key, check in checks.items():
            old = before.get(key)
            if old is not None and old.spec == check.spec:
                checks[key] = old
            else:
                if old is not None:
                    self._stop(old)
                fresh.append(check)
        for key in before.keys() - checks.keys():
            self._stop(before[key])
        self.checks[home_id] = checks
        if not self.started:
            return
        self._prune(home_id)
        now = dt_util.utcnow()
        for check in fresh:
            self._evaluate(check, now)

    @callback
    def _prune(self, home_id: str) -> None:
        """Ends the alerts whose check is gone (a rule deleted or turned off) and renames the others."""
        checks, active, changed = self.checks.get(home_id, {}), self.active.get(home_id, {}), False
        for key, alert in list(active.items()):
            if alert["kind"] == "raised":
                continue
            if (check := checks.get(key)) is None:
                del active[key]
                changed = True
            elif any(alert[name] != value for name, value in check.describe().items()):
                active[key] = {**alert, **check.describe()}
                changed = True
        if changed:
            if not active:
                self.active.pop(home_id, None)
            self._save()
            self._publish(home_id)

    @callback
    def _track(self) -> None:
        by_entity: dict[str, list[_Check]] = {}
        by_symbol: dict[tuple[str, str], list[_Check]] = {}
        for checks in self.checks.values():
            for check in checks.values():
                if check.kind == "rule" and check.on_off:
                    by_symbol.setdefault((check.home_id, check.symbol), []).append(check)
                for entity in (check.entity, *check.entities) if not check.on_off else ():
                    if entity:
                        by_entity.setdefault(entity, []).append(check)
        self._by_entity, self._by_symbol = by_entity, by_symbol
        wanted = frozenset(by_entity)
        if self._tracked and self._tracked[0] == wanted:
            return
        if self._tracked:
            self._tracked[1]()
        self._tracked = (wanted, async_track_state_change_event(self.hass, list(wanted), self._state_changed)) if wanted else None

    # —— changes ——

    @callback
    def _state_changed(self, event: Event[EventStateChangedData]) -> None:
        now = dt_util.utcnow()
        for check in list(self._by_entity.get(event.data["entity_id"], ())):
            self._evaluate(check, now)

    @callback
    def _symbol_changed(self, home_id: str, symbol_id: str) -> None:
        now = dt_util.utcnow()
        for check in list(self._by_symbol.get((home_id, symbol_id), ())):
            self._evaluate(check, now)

    @callback
    def _equipment_tick(self, now: datetime) -> None:
        nodes = equipment(self.hass)
        for node_id, node in nodes.items():
            if node.online is False:
                self._down_since.setdefault(node_id, now)
            else:
                self._down_since.pop(node_id, None)
        for node_id in self._down_since.keys() - nodes.keys():
            del self._down_since[node_id]
        changed_nodes = {node_id: (node.name, node.proxies, node.area) for node_id, node in nodes.items()} != {
            node_id: (node.name, node.proxies, node.area) for node_id, node in self.nodes.items()}
        self.nodes = nodes
        homes = self._node_homes()
        if changed_nodes or homes != self.node_homes:
            self.node_homes = homes
            for home_id in list(self.homes.homes):
                self._build(home_id)
            self._track()
        for checks in self.checks.values():
            for check in list(checks.values()):
                if check.kind == "node":
                    self._evaluate(check, now)

    def _senders(self, control_id: str) -> set[str]:
        """The RF node or IR proxies a control sends through."""
        if self.controls is None:
            return set()
        try:
            source, ident, _record = self.controls._backing(control_id)  # noqa: SLF001 - same integration
        except ModelError:
            return set()
        if source == "rf" and self.rf is not None and (remote := self.rf.library.remotes.get(ident)) is not None:
            return {remote.transmitter}
        if source == "ir" and self.library is not None:
            try:
                remote = self.library.ir_remote(ident)
            except ModelError:
                return set()
            return {emitter for emitter in (remote.emitter, *(button.emitter for button in remote.buttons.values())) if emitter}
        return set()

    def _node_homes(self) -> dict[str, frozenset[str]]:
        every = frozenset(self.homes.homes)
        claims: dict[str, set[str]] = {}
        for home_id, home in self.homes.homes.items():
            areas = {space["area"] for space in home.document["spaces"] if space["area"]}
            sends = {sender for symbol in home.document["symbols"] for control in symbol["controls"] for sender in self._senders(control)}
            for node in self.nodes.values():
                if node.node_id in sends or node.proxies & sends or (node.area and node.area in areas):
                    claims.setdefault(node.node_id, set()).add(home_id)
        return {node_id: frozenset(claims.get(node_id, every)) for node_id in self.nodes}

    # —— deciding ——

    def _reading(self, entity: str, attribute: str) -> tuple[Any, datetime | None]:
        state = self.hass.states.get(entity)
        if state is None or state.state in _UNREADABLE:
            return None, None
        if not attribute:
            return state.state, state.last_changed
        return state.attributes.get(attribute), state.last_updated

    def _test(self, check: _Check) -> tuple[bool | None, datetime | None]:
        """Whether the check's condition holds now, and since when it may have held (Home Assistant's own
        last change, a lower bound); None decides nothing."""
        if check.kind == "rule" and check.on_off:
            state = self.sources.state(check.home_id, check.symbol) if self.sources is not None else None
            if state is None:
                return None, None
            return (state == check.value) == (check.op == "="), self.sources.since(check.home_id, check.symbol)  # type: ignore[union-attr]
        if check.kind in ("rule", "battery"):
            value, since = self._reading(check.entity, check.attribute)
            return (None, None) if value is None else (compare(value, check.op, check.value), since)
        if check.kind == "offline":
            states = [state for entity in check.entities if (state := self.hass.states.get(entity)) is not None]
            if not states:
                return None, None
            offline = all(state.state == STATE_UNAVAILABLE for state in states)
            return offline, max(state.last_changed for state in states) if offline else None
        node = self.nodes.get(check.node)
        if node is None or node.online is None:
            return None, None
        return node.online is False, self._down_since.get(check.node)

    @callback
    def _evaluate(self, check: _Check, now: datetime) -> None:
        if not self.started or self.checks.get(check.home_id, {}).get(check.key) is not check:
            return
        holds, since = self._test(check)
        active = check.key in self.active.get(check.home_id, {})
        if holds is None:
            return
        if not holds:
            self._stop(check)
            if active:
                self._end(check.home_id, check.key)
            return
        if active:
            return
        if check.pending is None:
            check.pending = min(now, since) if since is not None else now
        due = check.pending + timedelta(minutes=check.minutes)
        if due <= now:
            self._stop(check)
            self._raise(check, now)
        elif check.cancel is None:
            check.cancel = async_track_point_in_utc_time(self.hass, partial(self._due, check), due)

    @callback
    def _due(self, check: _Check, now: datetime) -> None:
        check.cancel = None
        self._evaluate(check, now)

    @staticmethod
    def _stop(check: _Check) -> None:
        check.pending = None
        if check.cancel is not None:
            check.cancel()
            check.cancel = None

    @callback
    def _raise(self, check: _Check, now: datetime) -> None:
        alert = {"id": check.key, **check.describe(), "since": now.isoformat()}
        self.active.setdefault(check.home_id, {})[check.key] = alert
        self._save()
        self._publish(check.home_id)
        if check.notify:
            self._notify(check.home_id, check.key, alert)

    @callback
    def _end(self, home_id: str, key: str) -> None:
        active = self.active.get(home_id, {})
        if active.pop(key, None) is None:
            return
        if not active:
            self.active.pop(home_id, None)
        self._save()
        self._publish(home_id)

    # —— telling the phones ——

    @callback
    def _notify(self, home_id: str, key: str, alert: dict[str, Any]) -> None:
        home = self.homes.homes.get(home_id)
        if home is None or key in self.silenced.get(home_id, {}):
            return
        phones = home.document["alerts"]["phones"]
        if not phones:
            return
        names = {symbol["id"]: symbol["name"] for symbol in home.document["symbols"]}
        message = f"{names[alert['symbol']]}: {alert['name']}" if alert["kind"] == "rule" and alert["symbol"] in names else alert["name"]
        self.hass.async_create_background_task(self._async_send(phones, home.document["name"], message), "homemanager alert notify")

    async def _async_send(self, phones: list[str], title: str, message: str) -> None:
        for phone in phones:
            service = phone.split(".", 1)[1]
            try:
                if self.hass.services.has_service("notify", service):
                    await self.hass.services.async_call("notify", service, {"title": title, "message": message}, blocking=True, context=Context())
                elif self.hass.states.get(phone) is not None and self.hass.services.has_service("notify", "send_message"):
                    await self.hass.services.async_call("notify", "send_message", {"entity_id": phone, "title": title, "message": message},
                                                        blocking=True, context=Context())
                else:
                    _LOGGER.warning("HomeManager could not notify %s: Home Assistant has no such notifier", phone)
            except Exception as error:  # noqa: BLE001 - one phone never stops the others
                _LOGGER.warning("HomeManager could not notify %s: %s", phone, error)

    # —— people and automations ——

    def _active(self, home_id: str, alert_id: str) -> dict[str, Any]:
        self.homes.get(home_id)
        alert = self.active.get(home_id, {}).get(alert_id)
        if alert is None:
            raise ModelError("unknown_alert", "that alert is not active")
        return alert

    async def async_silence(self, home_id: str, alert_id: str) -> str:
        """Silences an active alert for an hour; it stays listed. Answers until when."""
        self._active(home_id, alert_id)
        until = dt_util.utcnow() + SILENCE
        self.silenced.setdefault(home_id, {})[alert_id] = until.isoformat()
        self._silence_timer(home_id, alert_id, until)
        self._save()
        self._publish(home_id)
        return until.isoformat()

    async def async_unsilence(self, home_id: str, alert_id: str) -> None:
        self.homes.get(home_id)
        if self.silenced.get(home_id, {}).pop(alert_id, None) is None:
            raise ModelError("unknown_alert", "that alert is not silenced")
        if cancel := self._silence_ends.pop((home_id, alert_id), None):
            cancel()
        self._save()
        self._publish(home_id)

    def _silence_timer(self, home_id: str, key: str, until: datetime) -> None:
        if cancel := self._silence_ends.pop((home_id, key), None):
            cancel()

        @callback
        def ended(_now: datetime) -> None:
            self._silence_ends.pop((home_id, key), None)
            silenced = self.silenced.get(home_id, {})
            if silenced.get(key) == until.isoformat():
                del silenced[key]
                if not silenced:
                    self.silenced.pop(home_id, None)
                self._save()
                self._publish(home_id)

        self._silence_ends[(home_id, key)] = async_track_point_in_utc_time(self.hass, ended, until)

    async def async_dismiss(self, home_id: str, alert_id: str) -> None:
        """Only an alert raised by an automation is dismissed by hand; the others end when their reason does."""
        if self._active(home_id, alert_id)["kind"] != "raised":
            raise ModelError("not_dismissable", "this alert ends by itself when its reason ends")
        self._end(home_id, alert_id)

    def raise_alert(self, home_id: str | None, name: str, severity: str, symbol: str, alert_id: str | None, notify: bool) -> str:
        """An alert of an automation, in one home or in every home; again with the same id it is updated (its
        `since` and silence kept, and no second notification). Answers the alert's id."""
        text = name.strip()
        if severity not in SEVERITIES:
            raise ModelError("invalid_alert", "severity is info, warn or crit")
        if not 1 <= len(text) <= 80:
            raise ModelError("invalid_alert", "an alert's name has 1 to 80 characters")
        ident = alert_id or slug(text, set())
        if not ID.fullmatch(ident) or len(ident) > 64:
            raise ModelError("invalid_alert", "an alert id is lowercase letters, digits and '-'")
        key = f"raised:{ident}"
        if home_id is not None:
            targets = [self.homes.get(home_id)]
        else:
            targets = [self.homes.homes[home] for home in sorted(self.homes.homes)]
        if symbol:
            targets = [home for home in targets if any(item["id"] == symbol for item in home.document["symbols"])]
            if not targets:
                raise ModelError("symbol_not_found", "no home has that symbol")
        if not targets:
            raise ModelError("home_not_found", "there is no home yet")
        for home in targets:
            active = self.active.get(home.home_id, {})
            if key not in active and sum(alert["kind"] == "raised" for alert in active.values()) >= MAX_RAISED:
                raise ModelError("too_many_alerts", f"a home shows at most {MAX_RAISED} alerts of automations")
        now = dt_util.utcnow()
        for home in targets:
            active = self.active.setdefault(home.home_id, {})
            before = active.get(key)
            alert = {"id": key, "kind": "raised", "name": text, "severity": severity, "symbol": symbol, "rule": "", "node": "",
                     "since": before["since"] if before else now.isoformat()}
            if alert == before:
                continue
            active[key] = alert
            self._publish(home.home_id)
            if notify and before is None:
                self._notify(home.home_id, key, alert)
        self._save()
        return key

    def clear_alert(self, home_id: str | None, alert_id: str) -> None:
        key = alert_id if alert_id.startswith("raised:") else f"raised:{alert_id}"
        for home in [validate_home_id(home_id)] if home_id is not None else list(self.active):
            self._end(home, key)

    # —— saving ——

    @callback
    def _save(self) -> None:
        if not self.writable:
            return
        self._dirty = True
        if self._saving is None:
            self._saving = self.hass.async_create_background_task(self._async_save(), "homemanager alerts save")

    async def _async_save(self) -> None:
        try:
            await asyncio.sleep(0)
            while self._dirty:
                self._dirty = False
                homes = {home_id: {"active": dict(self.active.get(home_id, {})), "silenced": dict(self.silenced.get(home_id, {}))}
                         for home_id in sorted(self.active.keys() | self.silenced.keys())}
                await self.store.async_save({"homes": homes})
        except (HomeAssistantError, ModelError, OSError):
            _LOGGER.warning("HomeManager could not save the alerts")
        finally:
            self._saving = None


_ALERT_KEYS = {"id", "kind", "name", "severity", "symbol", "rule", "node", "since"}


def _stored(data: Any) -> tuple[dict[str, dict[str, dict[str, Any]]], dict[str, dict[str, str]]]:
    """The saved alerts; an entry this version cannot read is left out."""
    if not isinstance(data, dict) or not isinstance(data.get("homes"), dict):
        raise ValueError("invalid alerts store")
    active: dict[str, dict[str, dict[str, Any]]] = {}
    silenced: dict[str, dict[str, str]] = {}
    for home_id, saved in data["homes"].items():
        validate_home_id(home_id)
        if not isinstance(saved, dict):
            continue
        for key, alert in (saved.get("active") or {}).items():
            try:
                if (not isinstance(alert, dict) or set(alert) != _ALERT_KEYS or alert["id"] != key or alert["kind"] not in KINDS
                        or alert["severity"] not in SEVERITIES or not all(isinstance(alert[name], str) for name in _ALERT_KEYS)
                        or datetime.fromisoformat(alert["since"]).tzinfo is None):
                    continue
            except ValueError:
                continue
            active.setdefault(home_id, {})[key] = dict(alert)
        for key, until in (saved.get("silenced") or {}).items():
            try:
                if isinstance(key, str) and isinstance(until, str) and datetime.fromisoformat(until).tzinfo is not None:
                    silenced.setdefault(home_id, {})[key] = until
            except ValueError:
                continue
    return active, silenced


# —— services ——

RAISE_SCHEMA = vol.Schema({
    vol.Required("name"): vol.All(cv.string, vol.Length(min=1, max=80)),
    vol.Optional("severity", default="warn"): vol.In(SEVERITIES),
    vol.Optional("home"): cv.string,
    vol.Optional("symbol", default=""): vol.All(cv.string, vol.Length(max=64)),
    vol.Optional("alert_id"): vol.All(cv.string, vol.Length(min=1, max=64)),
    vol.Optional("notify", default=False): cv.boolean,
})
CLEAR_SCHEMA = vol.Schema({
    vol.Required("alert_id"): vol.All(cv.string, vol.Length(min=1, max=72)),
    vol.Optional("home"): cv.string,
})


def _alerts_of(hass: HomeAssistant) -> Alerts:
    alerts = hass.data.get(DATA_ALERTS)
    if alerts is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")
    return alerts


@callback
def async_setup_services(hass: HomeAssistant) -> None:
    """`homemanager.raise_alert` and `homemanager.clear_alert`, for automations."""

    async def raise_alert(call: ServiceCall) -> None:
        try:
            _alerts_of(hass).raise_alert(call.data.get("home"), call.data["name"], call.data["severity"], call.data["symbol"],
                                         call.data.get("alert_id"), call.data["notify"])
        except ModelError as error:
            raise ServiceValidationError(f"{error.code}: {error}") from None

    async def clear_alert(call: ServiceCall) -> None:
        try:
            _alerts_of(hass).clear_alert(call.data.get("home"), call.data["alert_id"])
        except ModelError as error:
            raise ServiceValidationError(f"{error.code}: {error}") from None

    hass.services.async_register(DOMAIN, SERVICE_RAISE, raise_alert, schema=RAISE_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_CLEAR, clear_alert, schema=CLEAR_SCHEMA)


@callback
def async_remove_services(hass: HomeAssistant) -> None:
    for service in (SERVICE_RAISE, SERVICE_CLEAR):
        hass.services.async_remove(DOMAIN, service)


# —— websocket ——

ALERT_ID = vol.All(str, vol.Length(min=1, max=140))


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_subscribe, ws_silence, ws_unsilence, ws_dismiss):
        websocket_api.async_register_command(hass, command)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/alerts/subscribe", vol.Required("home_id"): HOME_ID})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Readers: the home's active alerts now and again on each change, `{home_id, deleted, alerts}` (module docstring)."""
    msg_id = msg["id"]
    if not _read_allowed(hass, connection, msg_id):
        return
    if len(connection.subscriptions) >= MAX_SUBSCRIPTIONS_TOTAL:
        connection.send_error(msg_id, "too_many_subscriptions", "too many open subscriptions")
        return

    @callback
    def forward(home_id: str, alerts: list[dict[str, Any]] | None, deleted: bool) -> None:
        if alerts is None:
            # The readers left with the store, and this says nothing of the home.
            connection.send_message(websocket_api.event_message(msg_id, {"home_id": home_id, "closed": True}))
        elif _still_reader(hass, connection):
            connection.send_message(websocket_api.event_message(msg_id, {"home_id": home_id, "deleted": deleted, "alerts": alerts}))

    try:
        manager = _alerts_of(hass)
        unsubscribe = manager.async_subscribe(msg["home_id"], forward)
    except ModelError as error:
        _error(connection, msg_id, error)
        return
    connection.subscriptions[msg_id] = unsubscribe
    connection.send_result(msg_id)
    forward(msg["home_id"], manager.public(msg["home_id"]), False)


async def _answer(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any], work: Callable[[Alerts], Any]) -> None:
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        result = await work(_alerts_of(hass))
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/alerts/silence", vol.Required("home_id"): HOME_ID, vol.Required("alert_id"): ALERT_ID})
@websocket_api.async_response
async def ws_silence(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Silences an active alert for an hour: answers `{silenced_until}`."""

    async def work(alerts: Alerts) -> dict[str, str]:
        return {"silenced_until": await alerts.async_silence(msg["home_id"], msg["alert_id"])}

    await _answer(hass, connection, msg, work)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/alerts/unsilence", vol.Required("home_id"): HOME_ID, vol.Required("alert_id"): ALERT_ID})
@websocket_api.async_response
async def ws_unsilence(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _answer(hass, connection, msg, lambda alerts: alerts.async_unsilence(msg["home_id"], msg["alert_id"]))


@websocket_api.websocket_command({vol.Required("type"): "homemanager/alerts/dismiss", vol.Required("home_id"): HOME_ID, vol.Required("alert_id"): ALERT_ID})
@websocket_api.async_response
async def ws_dismiss(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Dismisses an alert raised by an automation."""

    async def work(alerts: Alerts) -> None:
        await alerts.async_dismiss(msg["home_id"], msg["alert_id"])

    await _answer(hass, connection, msg, work)
