"""The on/off state of every symbol, worked out on the server (docs/app-schema.md, «StateSource»).

Alerts (alerts.py), timers that press a button only when needed (timers.py) and the interface's «on now» and
«turn everything off» read it, so it lives inside Home Assistant and keeps going with the app closed. A symbol's
`stateSource.readingType` says how its state is known:

- `reported`: the state, or the chosen attribute, of the chosen entity, read as on or off (`reported_state`);
- `measured`: on once the power sensor has stayed above the threshold (W, default 10) for 10 s, off as soon as it
  is not above it, unknown while the sensor gives no number. Exactly the threshold is not above it;
- `sendOnly`: assumed from the last thing HomeManager sent for the symbol, as an RF entity's assumed state
  (`rf/assume`), or a correction (`homemanager/state/assume`). It is saved, so it survives a restart; a toggle
  from an unknown state leaves it unknown. What was sent is heard once, where it happens:
  - every RF and IR press and every full-state send of an air (SIGNAL_PRESSED, rf_model.py), whatever pressed
    it: `remotes/press`, `rf/press`, timers, the remotes' Home Assistant `button`, fan and light entities (so
    automations). It moves a symbol linked to that remote or air: by one of its `controls`, or by one of its
    `entities` or `haDevices` that belongs to it (a part entity that is not the main one, a button of the remote,
    one of the air's buttons; the schema has no control id for an air, so this is how a symbol points to one).
    A learned button acts by its function (`press_effect`); an air's send by the power of the state it sent.
    A retry of «Did it respond?» or a repeat of «Resend state» is not a new press;
  - window moves (window.py, SIGNAL_WINDOW): a window symbol is on (open) at any position above 0, from the
    move's target, or from where a press of Open, Close or Stop leaves it;
  - a button of a Home Assistant control (`how: ha`) pressed through `remotes/press` or its `button` entity;
  - a Home Assistant action on its main entity (turn on, off, toggle, open, close, a cover's position, a
    climate's mode), unless that entity is HomeManager's own remote entity: what it sends is heard instead, so a
    toggle never flips twice. A Home Assistant control's button whose action is heard that way is not counted
    again either.

A state is `on`, `off` or None (unknown). `homemanager/state/subscribe` sends a home's states, then one message
per change of one symbol: `{home_id, deleted, symbols: {<symbol>: {state, reading_type, since} | null}}`
(null: the symbol is gone; `deleted`: the home is gone, `symbols` empty). `{home_id, closed: true}` comes last of all
when HomeManager is unloaded: nothing more comes, so the client subscribes again.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import partial
import logging
import math
from typing import TYPE_CHECKING, Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.const import EVENT_CALL_SERVICE, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, State, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.event import async_track_point_in_utc_time, async_track_state_change_event
from homeassistant.util import dt as dt_util

from .app_validation import SYMBOL_ID, TYPE_KEYS
from .app_websocket import _still_reader
from .const import DOMAIN, MAX_SUBSCRIPTIONS_TOTAL
from .errors import ModelError
from .model import validate_home_id
from .remotes import _IrStore
from .rf_model import PRESS, SIGNAL_PRESSED, SIGNAL_WINDOW, Pressed
from .websocket import HOME_ID, _error, _read_allowed

if TYPE_CHECKING:
    from .app_homes import AppHomes
    from .controls import HmControls

_LOGGER = logging.getLogger(__name__)

DATA_STATE_SOURCE = "homemanager_state_source"
STORAGE_KEY = "homemanager.state_source"
STORAGE_VERSION = 1
ON, OFF, TOGGLE = "on", "off", "toggle"
# A measured symbol is on once its power has stayed above the threshold this long (PLAN §5).
MEASURE_TIME = timedelta(seconds=10)
DEFAULT_THRESHOLD = 10

# —— reading a state as on or off ——

# Main states whose domain has its own words: everything else of that domain is the other one.
_DOMAIN_OFF = {"climate": {"off"}, "water_heater": {"off"}, "media_player": {"off", "standby"}, "cover": {"closed"}}
_DOMAIN_ON = {"vacuum": {"cleaning", "returning"}, "lawn_mower": {"mowing", "returning"}}
_OFF_WORDS = frozenset({"off", "false", "no", "closed", "standby", "idle", "docked", "paused", "stopped", "locked",
                        "disarmed", "not_home", "inactive", "clear"})
_ON_WORDS = frozenset({"on", "true", "yes", "open", "opening", "closing", "playing", "buffering", "cleaning",
                       "returning", "mowing", "cooling", "heating", "drying", "fan", "running", "active", "unlocked",
                       "detected", "home", "heat", "cool", "heat_cool", "auto", "dry", "fan_only"})
_UNKNOWN = frozenset({"", STATE_UNAVAILABLE, STATE_UNKNOWN, "none"})
_WATTS = {"W": 1.0, "kW": 1000.0, "MW": 1_000_000.0, "mW": 0.001}


def reported_state(entity_id: str, value: Any, *, main: bool) -> str | None:
    """`on`, `off` or None for an entity's state (`main`) or one of its attributes. A number is on above 0;
    a domain's own words first (a climate in any mode but `off` is on, a vacuum only while it cleans or
    returns), then common words; anything else is unknown."""
    if value is None or isinstance(value, (list, dict, tuple)):
        return None
    if isinstance(value, bool):
        return ON if value else OFF
    if isinstance(value, (int, float)):
        return None if not math.isfinite(value) else ON if value > 0 else OFF
    text = str(value).strip().casefold()
    if text in _UNKNOWN:
        return None
    domain = entity_id.split(".", 1)[0]
    if main and domain in _DOMAIN_OFF:
        return OFF if text in _DOMAIN_OFF[domain] else ON
    if main and domain in _DOMAIN_ON:
        return ON if text in _DOMAIN_ON[domain] else OFF
    try:
        number = float(text)
    except ValueError:
        return OFF if text in _OFF_WORDS else ON if text in _ON_WORDS else None
    return None if not math.isfinite(number) else ON if number > 0 else OFF


def power_watts(state: State | None) -> float | None:
    """A power sensor's reading in W (kW, MW and mW converted), or None when it gives no number."""
    if state is None or state.state in _UNKNOWN:
        return None
    try:
        value = float(state.state)
    except ValueError:
        return None
    unit = state.attributes.get("unit_of_measurement")
    return value * _WATTS.get(unit, 1.0) if math.isfinite(value) else None


# —— what a pressed button does to a symbol (docs/app-schema.md, «Symbols and controls» and «Keys») ——

TOGGLE_FUNCTIONS = frozenset({"power", "lightOn", "clean", "mute", "swing", "eco", "direction"})
_GENERIC_KEYS = {"off": ["power.off"], "power": ["power", "power.on"]}
_ON_KEYS = ("power", "open", "clean")
_OFF_KEYS = ("off", "close", "pause", "dock")


def _function_id(fn: str) -> str:
    return fn.split(".", 1)[0]


def _light_part_function(fn: str, symbol_type: str) -> str:
    name, dot, rest = fn.partition(".")
    if name not in ("power", "lightOn"):
        return fn
    return ("power" if symbol_type == "light" else "lightOn") + dot + rest


def usable_buttons(symbol_type: str, entities: list[str] | tuple[str, ...], buttons: list[dict[str, Any]]) -> list[tuple[str, str]]:
    """(button id, function as this symbol reads it) of the buttons a symbol may press: `usableButtons` of
    schema.ts, on the controls list's rows (`part`, `part_kind`, `part_entity`, `has_signal`)."""
    in_part = [button for button in buttons if button.get("part")]
    named = {button["part"] for button in in_part if button.get("part_entity") and button["part_entity"] in entities}
    fan_with_light = symbol_type == "light" and any(
        not button.get("part") and _function_id(button.get("fn") or "") == "lightOn" for button in buttons)
    found = []
    for button in buttons:
        if button.get("has_signal") is not True:
            continue
        fn = button.get("fn") or ""
        if button.get("part"):
            if symbol_type == "light" and button.get("part_kind") == "fan":
                continue
            kinds = {other["part"] for other in in_part if other.get("part_kind") == button.get("part_kind")}
            if (button["part"] not in named) if named else len(kinds) != 1:
                continue
        elif fan_with_light and _function_id(fn) == "power":
            continue
        light = button.get("part_kind") == "light" if button.get("part") else fan_with_light
        found.append((button["id"], _light_part_function(fn, symbol_type) if light else fn))
    return found


def press_effect(symbol_type: str, fn: str) -> str | None:
    """`on`, `off`, `toggle` or None: what a button of this function does to a symbol of this type. The
    functions of its type's `off` keys (`off`, `close`, `pause`, `dock`) turn it off, those of `power`,
    `open` and `clean` turn it on, or toggle it when the function is a toggle."""
    keys = TYPE_KEYS.get(symbol_type, _GENERIC_KEYS)
    if any(fn in keys.get(name, ()) for name in _OFF_KEYS):
        return OFF
    if any(fn in keys.get(name, ()) for name in _ON_KEYS):
        return TOGGLE if fn in TOGGLE_FUNCTIONS else ON
    return None


_SERVICE_EFFECTS = {"turn_on": ON, "turn_off": OFF, "toggle": TOGGLE, "open_cover": ON, "close_cover": OFF,
                    "start": ON, "return_to_base": OFF}
# HomeManager's own entities of a remote or an air (rf_entity.py, button.py), by what names it, per source.
_OWN_ATTRIBUTES_BY_SOURCE = {"rf": ("homemanager_remote", "homemanager_remote_button"), "ir": ("homemanager_ir_remote",),
                             "abs": ("homemanager_air",)}
_OWN_ATTRIBUTES = frozenset(key for keys in _OWN_ATTRIBUTES_BY_SOURCE.values() for key in keys)
# The Home Assistant device of a remote or an air (rf_entity.py, button.py).
_DEVICE_IDS: dict[str, Callable[[str], str]] = {"rf": lambda ident: f"rf_{ident}", "ir": lambda ident: f"ir:{ident}",
                                                 "abs": lambda ident: f"abs:{ident}"}


def _entity_ids(value: Any) -> list[str]:
    items = [value] if isinstance(value, str) else value if isinstance(value, list) else []
    return [item for item in items if isinstance(item, str)]


def service_effect(service: str, data: dict[str, Any]) -> str | None:
    """What a Home Assistant action on a sendOnly symbol's main entity does to it."""
    if service == "set_hvac_mode":
        mode = data.get("hvac_mode")
        return None if not isinstance(mode, str) else OFF if mode == "off" else ON
    if service == "set_cover_position":
        position = data.get("position")
        return None if isinstance(position, bool) or not isinstance(position, (int, float)) else ON if position > 0 else OFF
    return _SERVICE_EFFECTS.get(service)


# —— one symbol followed ——

@dataclass(eq=False)
class _Watch:
    home_id: str
    symbol_id: str
    kind: str
    entities: tuple[str, ...]
    controls: tuple[str, ...]
    devices: tuple[str, ...]
    reading_type: str
    entity: str
    attribute: str
    sensor: str
    threshold: float
    state: str | None = None
    since: datetime | None = None
    # measured: the 10 s wait while the power is above the threshold, and when it went above.
    rising: Callable[[], None] | None = None
    risen_at: datetime | None = None

    @classmethod
    def of(cls, home_id: str, symbol: dict[str, Any]) -> _Watch:
        source = symbol["stateSource"]
        threshold = source.get("threshold", DEFAULT_THRESHOLD)
        return cls(home_id, symbol["id"], symbol["type"], tuple(symbol["entities"]), tuple(symbol["controls"]),
                   tuple(symbol.get("haDevices") or ()), source["readingType"], source["entity"], source["attribute"], source["sensor"],
                   float(DEFAULT_THRESHOLD if isinstance(threshold, bool) or not isinstance(threshold, (int, float)) else threshold))

    @property
    def config(self) -> tuple[Any, ...]:
        return (self.kind, self.entities, self.controls, self.devices, self.reading_type, self.entity, self.attribute, self.sensor,
                self.threshold)

    @property
    def followed(self) -> str | None:
        """The entity whose state changes this symbol's: the reported entity or the power sensor."""
        if self.reading_type == "reported":
            return self.entity or None
        if self.reading_type == "measured":
            return self.sensor or None
        return None

    def public(self) -> dict[str, Any]:
        return {"state": self.state, "reading_type": self.reading_type, "since": self.since.isoformat() if self.since else None}


# (home, the symbols that changed, deleted); no symbols at all: HomeManager is being unloaded and says nothing more.
Listener = Callable[[str, dict[str, dict[str, Any] | None] | None, bool], None]


class StateSources:
    """The state of each symbol of every home, followed while HomeManager is loaded."""

    def __init__(self, hass: HomeAssistant, homes: AppHomes, controls: HmControls | None = None) -> None:
        self.hass = hass
        self.homes = homes
        self.controls = controls
        self.store = _IrStore(hass, STORAGE_VERSION, STORAGE_KEY, private=True, atomic_writes=True)
        # sendOnly: home → symbol → {"state": "on" | "off", "at": iso}.
        self.assumed: dict[str, dict[str, dict[str, str]]] = {}
        self.symbols: dict[str, dict[str, _Watch]] = {}
        self.writable = True
        self._by_entity: dict[str, list[_Watch]] = {}
        self._by_main: dict[str, list[_Watch]] = {}
        self._tracked: tuple[frozenset[str], Callable[[], None]] | None = None
        self._listeners: dict[str, set[Listener]] = {}
        self._watchers: set[Callable[[str, str], None]] = set()
        self._stops: list[Callable[[], None]] = []
        self._dirty = False
        self._saving: asyncio.Task[None] | None = None

    # —— loading ——

    async def async_load(self) -> None:
        try:
            data = await self.store.async_load()
            self.assumed = _assumed(data) if data is not None else {}
        except (HomeAssistantError, ModelError, OSError, TypeError, ValueError, KeyError):
            # Assumed states are a convenience: without them every sendOnly symbol starts unknown.
            self.assumed, self.writable = {}, False
            _LOGGER.warning("HomeManager assumed states are unreadable; they start unknown and are not saved")
        for home_id in sorted(self.homes.homes):
            self._build(home_id)
        self._track()
        self._stops.append(self.homes.async_watch(self._home_changed))
        self._stops.append(self.hass.bus.async_listen(EVENT_CALL_SERVICE, self._service_called))
        self._stops.append(async_dispatcher_connect(self.hass, SIGNAL_PRESSED, self._sent))
        self._stops.append(async_dispatcher_connect(self.hass, SIGNAL_WINDOW, self._window))
        if self.controls is not None:
            self.controls.press_listeners.add(self._pressed)
            self._stops.append(lambda: self.controls.press_listeners.discard(self._pressed))  # type: ignore[union-attr]

    async def async_close(self) -> None:
        for stop in self._stops:
            stop()
        self._stops.clear()
        if self._tracked:
            self._tracked[1]()
            self._tracked = None
        for watches in self.symbols.values():
            for watch in watches.values():
                self._stop_rising(watch)
        self._watchers.clear()
        listeners, self._listeners = self._listeners, {}
        for home_id, found in listeners.items():
            self._tell(home_id, found, None)
        if self._saving is not None:
            await asyncio.shield(self._saving)

    # —— reading ——

    def state(self, home_id: str, symbol_id: str) -> str | None:
        """`on`, `off`, or None when unknown or when the home or the symbol does not exist."""
        watch = self.symbols.get(home_id, {}).get(symbol_id)
        return watch.state if watch else None

    def since(self, home_id: str, symbol_id: str) -> datetime | None:
        watch = self.symbols.get(home_id, {}).get(symbol_id)
        return watch.since if watch else None

    def public(self, home_id: str) -> dict[str, dict[str, Any]]:
        return {symbol_id: watch.public() for symbol_id, watch in self.symbols.get(home_id, {}).items()}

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
    def async_watch(self, watcher: Callable[[str, str], None]) -> Callable[[], None]:
        """(home, symbol) on every change of any symbol's state, for the server's own pieces (alerts.py)."""
        self._watchers.add(watcher)
        return lambda: self._watchers.discard(watcher)

    # —— following the homes ——

    @callback
    def _home_changed(self, home_id: str, _revision: int | None) -> None:
        self._build(home_id)
        self._track()

    @callback
    def _build(self, home_id: str) -> None:
        """Follows the symbols of a home as it is now; a symbol whose source is unchanged keeps its state."""
        home = self.homes.homes.get(home_id)
        before = self.symbols.pop(home_id, {})
        if home is None:
            for watch in before.values():
                self._stop_rising(watch)
            if self.assumed.pop(home_id, None) is not None:
                self._save()
            self._emit(home_id, {}, deleted=True)
            return
        now = dt_util.utcnow()
        watches: dict[str, _Watch] = {}
        changed: dict[str, dict[str, Any] | None] = {}
        for symbol in home.document["symbols"]:
            watch = _Watch.of(home_id, symbol)
            old = before.get(watch.symbol_id)
            if old is not None and old.config == watch.config:
                watches[watch.symbol_id] = old
                continue
            if old is not None:
                self._stop_rising(old)
            watches[watch.symbol_id] = watch
            self._start(watch, now)
            if old is None or old.public() != watch.public():
                changed[watch.symbol_id] = watch.public()
        for symbol_id in before.keys() - watches.keys():
            self._stop_rising(before[symbol_id])
            changed[symbol_id] = None
        self.symbols[home_id] = watches
        assumed = self.assumed.get(home_id, {})
        if stale := [symbol_id for symbol_id in assumed if watches.get(symbol_id) is None or watches[symbol_id].reading_type != "sendOnly"]:
            for symbol_id in stale:
                del assumed[symbol_id]
            if not assumed:
                self.assumed.pop(home_id, None)
            self._save()
        if changed:
            self._emit(home_id, changed)

    @callback
    def _start(self, watch: _Watch, now: datetime) -> None:
        if watch.reading_type == "sendOnly":
            known = self.assumed.get(watch.home_id, {}).get(watch.symbol_id)
            if known:
                watch.state, watch.since = known["state"], datetime.fromisoformat(known["at"])
            return
        followed = watch.followed
        state = self.hass.states.get(followed) if followed else None
        if watch.reading_type == "reported":
            watch.state = self._reported(watch, state)
            if watch.state is not None and state is not None:
                watch.since = min(now, state.last_changed if not watch.attribute else state.last_updated)
            return
        self._measure(watch, state, now, initial=True)

    @callback
    def _track(self) -> None:
        """One state listener for every entity a symbol follows, replaced when that set changes."""
        by_entity: dict[str, list[_Watch]] = {}
        by_main: dict[str, list[_Watch]] = {}
        for watches in self.symbols.values():
            for watch in watches.values():
                if followed := watch.followed:
                    by_entity.setdefault(followed, []).append(watch)
                if watch.reading_type == "sendOnly" and watch.entities:
                    by_main.setdefault(watch.entities[0], []).append(watch)
        self._by_entity, self._by_main = by_entity, by_main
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
        state = event.data["new_state"]
        for watch in list(self._by_entity.get(event.data["entity_id"], ())):
            if watch.reading_type == "reported":
                self._set(watch, self._reported(watch, state), now)
            else:
                self._measure(watch, state, now)

    @staticmethod
    def _reported(watch: _Watch, state: State | None) -> str | None:
        if state is None or state.state in _UNKNOWN:
            return None
        if not watch.attribute:
            return reported_state(watch.entity, state.state, main=True)
        return reported_state(watch.entity, state.attributes.get(watch.attribute), main=False)

    @callback
    def _measure(self, watch: _Watch, state: State | None, now: datetime, *, initial: bool = False) -> None:
        watts = power_watts(state)
        if watts is None or watts <= watch.threshold:
            self._stop_rising(watch)
            self._set(watch, None if watts is None else OFF, now)
            return
        if watch.state == ON or watch.rising is not None:
            return
        # Above the threshold: on once it has stayed there 10 s. A reading found when HomeManager starts has
        # been the same since it last changed, so that time counts.
        start = min(now, state.last_changed) if initial and state is not None else now
        if start + MEASURE_TIME <= now:
            self._set(watch, ON, start)
            return
        if watch.state is None:
            self._set(watch, OFF, now)
        watch.risen_at = start
        watch.rising = async_track_point_in_utc_time(self.hass, partial(self._risen, watch), start + MEASURE_TIME)

    @callback
    def _risen(self, watch: _Watch, _now: datetime) -> None:
        watch.rising = None
        if self.symbols.get(watch.home_id, {}).get(watch.symbol_id) is not watch:
            return
        watts = power_watts(self.hass.states.get(watch.sensor))
        if watts is not None and watts > watch.threshold:
            self._set(watch, ON, watch.risen_at or _now)

    @staticmethod
    def _stop_rising(watch: _Watch) -> None:
        if watch.rising is not None:
            watch.rising()
            watch.rising = None

    @callback
    def _set(self, watch: _Watch, state: str | None, at: datetime) -> None:
        if state == watch.state:
            return
        watch.state = state
        watch.since = at if state is not None else None
        self._emit(watch.home_id, {watch.symbol_id: watch.public()})

    @callback
    def _emit(self, home_id: str, symbols: dict[str, dict[str, Any] | None], *, deleted: bool = False) -> None:
        self._tell(home_id, self._listeners.get(home_id, ()), symbols, deleted)
        for watcher in list(self._watchers):
            for symbol_id in symbols:
                try:
                    watcher(home_id, symbol_id)
                except Exception:  # noqa: BLE001
                    _LOGGER.exception("A HomeManager state watcher failed")

    @staticmethod
    def _tell(home_id: str, listeners: Iterable[Listener], symbols: dict[str, dict[str, Any] | None] | None, deleted: bool = False) -> None:
        for listener in list(listeners):
            try:
                listener(home_id, symbols, deleted)
            except Exception:  # noqa: BLE001 - one observer never stops the others
                _LOGGER.debug("A HomeManager state observer could not receive an update")

    # —— sendOnly: what was sent ——

    def _send_only(self) -> list[_Watch]:
        return [watch for watches in self.symbols.values() for watch in watches.values() if watch.reading_type == "sendOnly"]

    @callback
    def _pressed(self, control_id: str, button_id: str) -> None:
        """A button of a Home Assistant control (`how: ha`) pressed through the controls. RF and IR buttons are
        heard where they are sent (`_sent`)."""
        if self.controls is None:
            return
        try:
            _source, _ident, record = self.controls._backing(control_id)  # noqa: SLF001 - same integration
        except ModelError:
            return
        if record is None:
            return
        button = record["buttons"].get(button_id) or {}
        rows: list[dict[str, Any]] | None = None
        now = dt_util.utcnow()
        for watch in self._send_only():
            if control_id not in watch.controls or self._heard_elsewhere(watch, button):
                continue
            if rows is None:
                try:
                    rows = self.controls.control(control_id)["buttons"]
                except ModelError:
                    rows = []
            if (effect := self._effect(watch, rows, button_id)) is not None:
                self._assume(watch, effect, now)

    def _heard_elsewhere(self, watch: _Watch, button: dict[str, Any]) -> bool:
        """Whether a Home Assistant control's action is heard for this symbol anyway: it acts on the symbol's main
        entity (`_service_called`), or on one of its entities that is HomeManager's own (`_sent`)."""
        if "service" not in button:
            return False
        domain, service = button["service"].split(".", 1)
        targets = [*_entity_ids((button.get("target") or {}).get("entity_id")), *_entity_ids((button.get("data") or {}).get("entity_id"))]
        for entity_id in targets:
            if entity_id not in watch.entities:
                continue
            if self._sends_itself(entity_id):
                return True
            if (entity_id == watch.entities[0] and entity_id.split(".", 1)[0] == domain
                    and service_effect(service, button.get("data") or {}) is not None):
                return True
        return False

    def _sends_itself(self, entity_id: str) -> bool:
        """HomeManager's own entity of a remote or an air: what it does is a send, heard by `_sent`."""
        state = self.hass.states.get(entity_id)
        return state is not None and any(key in state.attributes for key in _OWN_ATTRIBUTES)

    @staticmethod
    def _effect(watch: _Watch, rows: list[dict[str, Any]], button_id: str) -> str | None:
        effects = {press_effect(watch.kind, fn) for ident, fn in usable_buttons(watch.kind, watch.entities, rows)
                   if ident == button_id} - {None}
        return effects.pop() if len(effects) == 1 else None

    def _linked(self, watch: _Watch, source: str, remote_id: str, ids: tuple[str, ...]) -> str | None:
        """How a symbol is linked to a remote or an air: the control id it names, the remote's own id when one of
        its entities or devices belongs to it, or None."""
        if named := next((ident for ident in ids if ident in watch.controls), None):
            return named
        attribute = _OWN_ATTRIBUTES_BY_SOURCE[source]
        for entity_id in watch.entities:
            state = self.hass.states.get(entity_id)
            if state is not None and any(state.attributes.get(key) == remote_id for key in attribute):
                return ids[-1]
        if watch.devices:
            registry, identifier = dr.async_get(self.hass), (DOMAIN, _DEVICE_IDS[source](remote_id))
            for device_id in watch.devices:
                if (device := registry.async_get(device_id)) is not None and identifier in device.identifiers:
                    return ids[-1]
        return None

    def _control_ids(self, source: str, remote_id: str) -> tuple[str, ...]:
        """The control ids of a learned remote: the HomeManager control that became it (`hm:`), then its own."""
        own = f"{source}:{remote_id}"
        if self.controls is None or source == "abs":
            return (own,)
        moved = tuple(f"hm:{ident}" for ident, record in self.controls.records().items()
                      if record.get("how") == "learn" and record.get("source") == source and record.get("remote_id") == remote_id)
        return (*moved, own)

    @callback
    def _sent(self, pressed: Pressed) -> None:
        """Every RF or IR press and every send of an air (SIGNAL_PRESSED). HomeManager's own repeats, retries and
        window moves are not new presses."""
        if pressed.origin != PRESS:
            return
        ids = self._control_ids(pressed.source, pressed.remote_id)
        rows: dict[str, list[dict[str, Any]]] = {}
        now = dt_util.utcnow()
        for watch in self._send_only():
            if (linked := self._linked(watch, pressed.source, pressed.remote_id, ids)) is None:
                continue
            if pressed.source == "abs":
                self._assume(watch, OFF if pressed.button_id == "power_off" else ON, now)
                continue
            if linked not in rows:
                rows[linked] = self._rows(ids if linked == ids[-1] else (linked,))
            if (effect := self._effect(watch, rows[linked], pressed.button_id)) is not None:
                self._assume(watch, effect, now)

    def _rows(self, ids: tuple[str, ...]) -> list[dict[str, Any]]:
        """The buttons of a control as the list gives them, under the first of its ids the list knows."""
        for control_id in ids:
            try:
                return self.controls.control(control_id)["buttons"] if self.controls else []
            except ModelError:
                continue
        return []

    @callback
    def _window(self, source: str, remote_id: str, position: int) -> None:
        """Where a window moved by HomeManager is assumed to be (window.py): a window symbol is on above 0."""
        ids = self._control_ids(source, remote_id)
        now = dt_util.utcnow()
        for watch in self._send_only():
            if press_effect(watch.kind, "coverPad.open") == ON and self._linked(watch, source, remote_id, ids) is not None:
                self._assume(watch, ON if position > 0 else OFF, now)

    @callback
    def _service_called(self, event: Event[Any]) -> None:
        data = event.data.get("service_data") or {}
        targets = data.get("entity_id")
        if not self._by_main or targets is None:
            return
        domain, service = event.data.get("domain"), event.data.get("service")
        effect = service_effect(str(service), data)
        if effect is None:
            return
        now = dt_util.utcnow()
        for entity_id in _entity_ids(targets):
            if entity_id.split(".", 1)[0] != domain or entity_id not in self._by_main or self._sends_itself(entity_id):
                continue
            for watch in list(self._by_main.get(entity_id, ())):
                self._assume(watch, effect, now)

    @callback
    def _assume(self, watch: _Watch, effect: str, now: datetime) -> None:
        state = {ON: OFF, OFF: ON}.get(watch.state or "") if effect == TOGGLE else effect
        if state is None:
            return
        self.assumed.setdefault(watch.home_id, {})[watch.symbol_id] = {"state": state, "at": now.isoformat()}
        self._save()
        self._set(watch, state, now)

    async def async_assume(self, home_id: str, symbol_id: str, is_on: bool) -> None:
        """Corrects a sendOnly symbol's assumed state; nothing is sent (as `rf/assume`)."""
        self.homes.get(home_id)
        watch = self.symbols.get(home_id, {}).get(symbol_id)
        if watch is None:
            raise ModelError("symbol_not_found", "unknown symbol")
        if watch.reading_type != "sendOnly":
            raise ModelError("not_assumable", "only a symbol whose state is assumed (sendOnly) can be corrected")
        self._assume(watch, ON if is_on else OFF, dt_util.utcnow())

    # —— saving ——

    @callback
    def _save(self) -> None:
        """Saves the assumed states once per burst of changes."""
        if not self.writable:
            return
        self._dirty = True
        if self._saving is None:
            self._saving = self.hass.async_create_background_task(self._async_save(), "homemanager state source save")

    async def _async_save(self) -> None:
        try:
            await asyncio.sleep(0)
            while self._dirty:
                self._dirty = False
                await self.store.async_save({"assumed": {home: dict(symbols) for home, symbols in self.assumed.items()}})
        except (HomeAssistantError, ModelError, OSError):
            _LOGGER.warning("HomeManager could not save the assumed states")
        finally:
            self._saving = None


def _assumed(data: Any) -> dict[str, dict[str, dict[str, str]]]:
    if not isinstance(data, dict) or not isinstance(data.get("assumed"), dict):
        raise ValueError("invalid assumed states")
    found: dict[str, dict[str, dict[str, str]]] = {}
    for home_id, symbols in data["assumed"].items():
        validate_home_id(home_id)
        if not isinstance(symbols, dict):
            raise ValueError("invalid assumed states")
        for symbol_id, item in symbols.items():
            if (not isinstance(symbol_id, str) or not SYMBOL_ID.fullmatch(symbol_id) or not isinstance(item, dict)
                    or item.get("state") not in (ON, OFF) or not isinstance(item.get("at"), str)
                    or datetime.fromisoformat(item["at"]).tzinfo is None):
                raise ValueError("invalid assumed state")
            found.setdefault(home_id, {})[symbol_id] = {"state": item["state"], "at": item["at"]}
    return found


# —— websocket ——

def _sources(hass: HomeAssistant) -> StateSources:
    sources = hass.data.get(DATA_STATE_SOURCE)
    if sources is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")
    return sources


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_subscribe, ws_assume):
        websocket_api.async_register_command(hass, command)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/state/subscribe", vol.Required("home_id"): HOME_ID})
@callback
def ws_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Readers: the home's states now, then one event per change of one symbol (module docstring)."""
    msg_id = msg["id"]
    if not _read_allowed(hass, connection, msg_id):
        return
    if len(connection.subscriptions) >= MAX_SUBSCRIPTIONS_TOTAL:
        connection.send_error(msg_id, "too_many_subscriptions", "too many open subscriptions")
        return

    @callback
    def forward(home_id: str, symbols: dict[str, dict[str, Any] | None] | None, deleted: bool) -> None:
        if symbols is None:
            # The readers left with the store, and this says nothing of the home.
            connection.send_message(websocket_api.event_message(msg_id, {"home_id": home_id, "closed": True}))
        elif _still_reader(hass, connection):
            connection.send_message(websocket_api.event_message(msg_id, {"home_id": home_id, "deleted": deleted, "symbols": symbols}))

    try:
        sources = _sources(hass)
        unsubscribe = sources.async_subscribe(msg["home_id"], forward)
    except ModelError as error:
        _error(connection, msg_id, error)
        return
    connection.subscriptions[msg_id] = unsubscribe
    connection.send_result(msg_id)
    forward(msg["home_id"], sources.public(msg["home_id"]), False)


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/state/assume",
    vol.Required("home_id"): HOME_ID,
    vol.Required("symbol"): vol.All(str, vol.Length(min=1, max=64)),
    vol.Required("is_on"): bool,
})
@websocket_api.async_response
async def ws_assume(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Readers correct the assumed state of a sendOnly symbol (someone used the physical remote). Nothing is sent."""
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        await _sources(hass).async_assume(msg["home_id"], msg["symbol"], msg["is_on"])
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"])
