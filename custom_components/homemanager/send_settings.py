"""How a learned control sends (stage 5): «Did it respond?», the backup emitter and the window's travel time.

One record per learned control, under the remote that really sends it (`rf:<remote>` or `ir:<remote>`; a
HomeManager control that learned its first button is saved under the remote it became), and one per full-state
air (`abs:<air>`, absolute_remotes.py, whose «buttons» are `power_on`, `power_off` and `powerful`: the state it
sends says which), in the private store `.storage/homemanager.send_settings`. Home Assistant controls
(`how: ha`) have none: Home Assistant confirms what they do. A record holds:

- `confirm`: how to tell the device answered a press (`responses.py`):
  `{method, power_sensor, power_w, power_direction, sound_sensor, margin_db, state_entity, wait_s, on_fail}`,
  each field optional, the rest from `DEFAULT_CONFIRM`. `method` is `none`, `power` (the power sensor rises
  by `power_w` W; `power_direction` `fall` or `any` for a button that turns something off), `sound` (the sound
  level passes the background noise plus `margin_db`), `both` (power and sound) or `state` (`state_entity`
  changes). It waits `wait_s` seconds; if nothing answered, `on_fail` is `retry` (send once more), `warn` or
  `none`.
- `buttons`: `{button_id: confirm}`, the same fields for one button only («Sólo este botón»): over the
  control's `confirm`, field by field.
- `emitter_backup`: the RF node (`rf:`) or IR emitter (`ir:`) that sends when the control's own emitter is
  offline or its send fails.
- `travel_s`: the window opens fully in this many seconds (`window.py`).

The assumed position of each window moved by HomeManager is kept in the same store (`positions`).
Records of remotes that no longer exist, and button settings of buttons that are gone, are dropped. A remote that is
stored but cannot be read by this version still exists, and a record that cannot be read is written back as it was.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
import logging
import re
from typing import Any

from homeassistant.const import ATTR_DEVICE_CLASS, ATTR_UNIT_OF_MEASUREMENT
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er

from .const import DOMAIN
from .absolute_remotes import AbsoluteRemotes
from .controls import HmControls, control_key
from .errors import ModelError
from .ir import IrManager
from .remotes import RemotesLibrary, _IrStore
from .rf import RfManager
from .rf_model import fingerprint

DATA_SEND_SETTINGS = f"{DOMAIN}_send_settings"
STORAGE_KEY = "homemanager.send_settings"
STORAGE_VERSION = 1
_LOGGER = logging.getLogger(__name__)

METHODS = ("none", "power", "sound", "both", "state")
ON_FAIL = ("retry", "warn", "none")
DIRECTIONS = ("rise", "fall", "any")
DEFAULT_CONFIRM: dict[str, Any] = {
    "method": "none", "power_sensor": None, "power_w": 40, "power_direction": "rise", "sound_sensor": None,
    "margin_db": 10, "state_entity": None, "wait_s": 4, "on_fail": "warn",
}
LIMITS = {"power_w": (1, 100_000), "margin_db": (1, 60), "wait_s": (1, 30)}
MAX_TRAVEL_S = 600
# A full-state air (absolute_remotes.py) and the «buttons» its sends are announced as.
AIR = "abs"
AIR_BUTTONS = ("power_on", "power_off", "powerful")
ENTITY = re.compile(r"[a-z][a-z0-9_]*\.[a-z0-9_]+\Z")
NODE = re.compile(r"[a-z0-9_]{1,64}\Z")
# What a microphone's level may be measured in: a sound pressure sensor (dB, dBA) or ESPHome's `sound_level` (dBFS).
SOUND_UNITS = ("dB", "dBA", "dBFS")
POWER_UNITS = ("W", "kW")


def _split(key: str) -> tuple[str, str]:
    """`(source, id)` of a stored record's key: `rf:`, `ir:` or `abs:`."""
    source, _, ident = key.partition(":")
    if source not in ("rf", "ir", AIR) or not ident:
        raise ModelError("control_not_found", "unknown control")
    return source, ident


def _known(key: str) -> bool:
    try:
        _split(key)
    except ModelError:
        return False
    return True


def _invalid(message: str) -> ModelError:
    return ModelError("invalid_send_settings", message)


def _number(value: Any, key: str, *, whole: bool = False) -> int | float:
    low, high = LIMITS[key]
    if isinstance(value, bool) or not isinstance(value, (int, float)) or (whole and type(value) is not int):
        raise _invalid(f"{key} is a {'whole ' if whole else ''}number")
    if not low <= value <= high:
        raise _invalid(f"{key} is between {low} and {high}")
    return value


def confirm_input(raw: Any) -> dict[str, Any]:
    """The fields of «Did it respond?» that were given, checked in shape."""
    if not isinstance(raw, dict) or not raw.keys() <= DEFAULT_CONFIRM.keys():
        raise _invalid(f"«Did it respond?» has the fields {', '.join(DEFAULT_CONFIRM)}")
    checked: dict[str, Any] = {}
    for key, value in raw.items():
        if key == "method" and value not in METHODS:
            raise _invalid(f"method is one of {', '.join(METHODS)}")
        if key == "on_fail" and value not in ON_FAIL:
            raise _invalid(f"on_fail is one of {', '.join(ON_FAIL)}")
        if key == "power_direction" and value not in DIRECTIONS:
            raise _invalid(f"power_direction is one of {', '.join(DIRECTIONS)}")
        if key in ("power_sensor", "sound_sensor", "state_entity") and value is not None and (
                not isinstance(value, str) or len(value) > 255 or not ENTITY.fullmatch(value)):
            raise _invalid(f"{key} is an entity id")
        if key in ("power_sensor", "sound_sensor") and value is not None and not value.startswith("sensor."):
            raise _invalid(f"{key} is a sensor")
        if key in LIMITS:
            value = _number(value, key, whole=key == "wait_s")
        checked[key] = value
    return checked


def effective(*layers: dict[str, Any] | None) -> dict[str, Any]:
    result = dict(DEFAULT_CONFIRM)
    for layer in layers:
        result.update(layer or {})
    return result


def _complete(confirm: dict[str, Any], where: str) -> None:
    """A method needs its sensor."""
    method = confirm["method"]
    if method in ("power", "both") and not confirm["power_sensor"]:
        raise _invalid(f"{where}: measuring power needs a power sensor")
    if method in ("sound", "both") and not confirm["sound_sensor"]:
        raise _invalid(f"{where}: listening needs a sound sensor")
    if method == "state" and not confirm["state_entity"]:
        raise _invalid(f"{where}: watching a change needs an entity")


class SendSettings:
    """The settings of every learned control and the assumed position of its window."""

    def __init__(self, hass: HomeAssistant, rf: RfManager, library: RemotesLibrary, ir: IrManager, controls: HmControls,
                 absolute: AbsoluteRemotes) -> None:
        self.hass = hass
        self.rf = rf
        self.library = library
        self.ir = ir
        self.controls = controls
        self.absolute = absolute
        self._store = _IrStore(hass, STORAGE_VERSION, STORAGE_KEY, private=True, atomic_writes=True)
        self._data: dict[str, Any] = {"controls": {}, "positions": {}}
        # Stored records this version cannot read: never used, and written back as they are until one replaces them.
        self._unreadable: dict[str, dict[str, Any]] = {"controls": {}, "positions": {}}
        # One change at a time, from what it reads to the end of its write: every record is in one file, so a
        # change made from an earlier copy would drop the settings another one just saved.
        self._lock = asyncio.Lock()
        self.writable = True
        self.listeners: set[Callable[[], None]] = set()
        self._unsubscribe: list[Callable[[], None]] = []

    async def async_load(self) -> None:
        """Unreadable data never stops HomeManager: the controls send without these settings until it is fixed,
        and the file is not written over."""
        try:
            data = await self._store.async_load()
        except (HomeAssistantError, KeyError, ModelError, NotImplementedError, OSError, TypeError, ValueError):
            _LOGGER.warning("Could not load the HomeManager send settings")
            self.writable = False
            return
        if isinstance(data, dict):
            controls = data.get("controls") if isinstance(data.get("controls"), dict) else {}
            positions = data.get("positions") if isinstance(data.get("positions"), dict) else {}
            for name, records, readable in (("controls", controls, self._readable), ("positions", positions, self._readable_position)):
                for key, record in records.items():
                    (self._data if _known(key) and readable(record) else self._unreadable)[name][key] = record
            if unreadable := sum(map(len, self._unreadable.values())):
                _LOGGER.error("Ignoring %s unreadable HomeManager send settings; they are kept as they are", unreadable)
        self._unsubscribe = [self.rf.async_subscribe(self._library_changed), self.library.subscribe_ir(self._library_changed),
                             self.absolute.subscribe(self._library_changed)]

    @staticmethod
    def _readable(record: Any) -> bool:
        try:
            confirm_input(record.get("confirm") or {})
            for value in (record.get("buttons") or {}).values():
                confirm_input(value)
        except (AttributeError, ModelError):
            return False
        return True

    @staticmethod
    def _readable_position(value: Any) -> bool:
        return isinstance(value, dict) and type(value.get("position")) is int

    def close(self) -> None:
        for unsubscribe in self._unsubscribe:
            unsubscribe()
        self._unsubscribe.clear()
        self.listeners.clear()

    def subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    # Which remote a control is -------------------------------------------

    def backing(self, control_id: str) -> tuple[str, str]:
        """The remote that sends a learned control: `("rf" | "ir", remote id)`, or a full-state air: `("abs", id)`."""
        if isinstance(control_id, str) and control_id.startswith(f"{AIR}:"):
            ident = control_id.removeprefix(f"{AIR}:")
            self.buttons(AIR, ident)
            return AIR, ident
        source, ident, record = self.controls._backing(control_id)  # noqa: SLF001 - same integration
        if record is not None:
            raise ModelError("not_a_learned_control", "only a control with learned signals has these settings")
        self.buttons(source, ident)
        return source, ident

    def buttons(self, source: str, remote_id: str) -> dict[str, str]:
        """`{button id: fingerprint of its signal}` of a remote; `control_not_found` when it is gone."""
        try:
            if source == AIR:
                if (item := self.absolute.items.get(remote_id)) is None:
                    raise ModelError("absolute_not_found", "unknown air")
                # Its signals change with every state; the air itself is what the answers belong to.
                return dict.fromkeys(AIR_BUTTONS, fingerprint(f"{item['profile']}:{item['seed']}"))
            if source == "rf":
                return {button_id: fingerprint(button.code) for button_id, button in self.rf.library.get(remote_id).buttons.items()}
            return {button_id: button.signal.fingerprint for button_id, button in self.library.ir_remote(remote_id).buttons.items()}
        except ModelError:
            raise ModelError("control_not_found", "unknown control") from None

    def public_id(self, source: str, remote_id: str) -> str:
        """The id the list of controls gives this remote: `hm:<id>` when a HomeManager control became it."""
        if source == AIR:
            return f"{AIR}:{remote_id}"
        for ident, record in self.controls.records().items():
            if record.get("how") == "learn" and record.get("source") == source and record.get("remote_id") == remote_id:
                return control_key("hm", ident)
        return control_key(source, remote_id)

    # Reading ---------------------------------------------------------------

    def record(self, source: str, remote_id: str) -> dict[str, Any]:
        return self._data["controls"].get(control_key(source, remote_id), {})

    def confirm_for(self, source: str, remote_id: str, button_id: str) -> dict[str, Any]:
        record = self.record(source, remote_id)
        return effective(record.get("confirm"), (record.get("buttons") or {}).get(button_id))

    def backup_for(self, source: str, remote_id: str) -> str | None:
        return self.record(source, remote_id).get("emitter_backup")

    def travel_for(self, source: str, remote_id: str) -> float | None:
        return self.record(source, remote_id).get("travel_s")

    def watched(self) -> set[str]:
        """Every entity a check may read: they are followed all the time, so the noise before a press is known."""
        found: set[str] = set()
        for record in self._data["controls"].values():
            for layer in (record.get("confirm"), *(record.get("buttons") or {}).values()):
                for key in ("power_sensor", "sound_sensor", "state_entity"):
                    if (layer or {}).get(key):
                        found.add(layer[key])
        return found

    def public(self, source: str, remote_id: str) -> dict[str, Any]:
        record = self.record(source, remote_id)
        return {"control_id": self.public_id(source, remote_id), "confirm": effective(record.get("confirm")),
                "buttons": deepcopy(record.get("buttons") or {}), "emitter_backup": record.get("emitter_backup"),
                "travel_s": record.get("travel_s")}

    # Saving ----------------------------------------------------------------

    def _check_sensor(self, entity_id: str | None, kind: str) -> None:
        if entity_id is None:
            return
        state = self.hass.states.get(entity_id)
        if state is None and er.async_get(self.hass).async_get(entity_id) is None:
            raise ModelError("invalid_sensor", f"Home Assistant has no {entity_id}")
        if state is None:
            return
        device_class = state.attributes.get(ATTR_DEVICE_CLASS)
        unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT)
        if kind == "power" and not (device_class == "power" or unit in POWER_UNITS):
            raise ModelError("invalid_sensor", f"{entity_id} does not measure power")
        if kind == "sound" and not (device_class == "sound_pressure" or unit in SOUND_UNITS or entity_id.endswith("sound_level")):
            raise ModelError("invalid_sensor", f"{entity_id} does not measure a sound level")

    def _check_confirm(self, layer: dict[str, Any]) -> None:
        self._check_sensor(layer.get("power_sensor"), "power")
        self._check_sensor(layer.get("sound_sensor"), "sound")
        if (entity := layer.get("state_entity")) and self.hass.states.get(entity) is None and er.async_get(self.hass).async_get(entity) is None:
            raise ModelError("invalid_sensor", f"Home Assistant has no {entity}")

    def _check_backup(self, source: str, remote_id: str, backup: Any) -> str | None:
        if backup is None:
            return None
        if not isinstance(backup, str) or not 0 < len(backup) <= 255:
            raise ModelError("invalid_emitter_backup", "name the backup emitter by its id")
        if source == "rf":
            if not NODE.fullmatch(backup) or not self.hass.services.has_service("esphome", f"{backup}_homemanager_rf_send"):
                raise ModelError("invalid_emitter_backup", "the backup must be an RF transmitter with the HomeManager package")
            if backup == self.rf.library.get(remote_id).transmitter:
                raise ModelError("invalid_emitter_backup", "the backup is another transmitter than the control's own")
            return backup
        rows = self.ir.devices(offline=True)["emitters"]
        if not any(row["id"] == backup for row in rows):
            raise ModelError("invalid_emitter_backup", "the backup must be an infrared emitter")
        own = self.absolute.items[remote_id]["emitter"] if source == AIR else self.library.ir_remote(remote_id).emitter
        if backup == own:
            raise ModelError("invalid_emitter_backup", "the backup is another emitter than the control's own")
        return backup

    async def async_save(self, control_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        """Changes a learned control's settings: each field given replaces the stored one (`confirm` and each
        button's settings as a whole, `null` takes a button's away)."""
        async with self._lock:
            source, remote_id = self.backing(control_id)
            key = control_key(source, remote_id)
            record = deepcopy(self.record(source, remote_id))
            if "confirm" in changes:
                record["confirm"] = confirm_input(changes["confirm"] or {})
            if "buttons" in changes:
                known = self.buttons(source, remote_id)
                raw = changes["buttons"] or {}
                if not isinstance(raw, dict):
                    raise _invalid("buttons maps a button id to its settings")
                buttons = {}
                for button_id, value in raw.items():
                    if button_id not in known:
                        raise ModelError("button_not_found", f"the control has no button {button_id}")
                    if value is not None:
                        buttons[button_id] = confirm_input(value)
                record["buttons"] = buttons
            if "emitter_backup" in changes:
                record["emitter_backup"] = self._check_backup(source, remote_id, changes["emitter_backup"])
            if "travel_s" in changes:
                travel = changes["travel_s"]
                if travel is not None and (isinstance(travel, bool) or not isinstance(travel, (int, float)) or not 1 <= travel <= MAX_TRAVEL_S):
                    raise _invalid(f"travel_s is between 1 and {MAX_TRAVEL_S} seconds")
                record["travel_s"] = travel
            for layer in (record.get("confirm"), *(record.get("buttons") or {}).values()):
                self._check_confirm(layer or {})
            _complete(effective(record.get("confirm")), "the control")
            for button_id, layer in (record.get("buttons") or {}).items():
                _complete(effective(record.get("confirm"), layer), button_id)
            record = {name: value for name, value in record.items() if value not in (None, {})}
            controls = {**self._data["controls"], key: record} if record else {
                name: value for name, value in self._data["controls"].items() if name != key}
            await self._save({**self._data, "controls": controls})
            return self.public(source, remote_id)

    async def _save(self, data: dict[str, Any]) -> None:
        """Writes the whole file; the caller holds `_lock` since it read what it changes."""
        if not self.writable or self.hass.is_stopping:
            raise ModelError("send_settings_unavailable", "these settings cannot be saved right now")
        try:
            await self._store.async_save({name: {**{key: raw for key, raw in kept.items() if self._stored(key)}, **data[name]}
                                          for name, kept in self._unreadable.items()})
        except (HomeAssistantError, ModelError, OSError):
            raise ModelError("send_settings_save_failed", "could not save the send settings") from None
        self._data = data
        for name, kept in self._unreadable.items():
            for key in data[name]:
                kept.pop(key, None)
        for listener in tuple(self.listeners):
            listener()

    # Positions of windows -----------------------------------------------------

    def position(self, source: str, remote_id: str) -> dict[str, Any] | None:
        return deepcopy(self._data["positions"].get(control_key(source, remote_id)))

    async def async_set_position(self, source: str, remote_id: str, value: dict[str, Any] | None) -> None:
        async with self._lock:
            positions = dict(self._data["positions"])
            key = control_key(source, remote_id)
            if value is None:
                positions.pop(key, None)
            else:
                positions[key] = value
            await self._save({**self._data, "positions": positions})

    # Keeping in step with the remotes --------------------------------------------

    @callback
    def _library_changed(self) -> None:
        if self.writable and not self.hass.is_stopping:
            self.hass.async_create_task(self._async_prune(), "HomeManager send settings")

    def _pruned(self) -> dict[str, Any]:
        """The data without what belongs to remotes and buttons that are gone."""
        controls: dict[str, Any] = {}
        for key, record in self._data["controls"].items():
            try:
                known = self.buttons(*_split(key))
            except ModelError:
                if self._stored(key):
                    controls[key] = record
                continue
            kept = dict(record)
            buttons = {button_id: value for button_id, value in (record.get("buttons") or {}).items() if button_id in known}
            if buttons:
                kept["buttons"] = buttons
            else:
                kept.pop("buttons", None)
            if kept:
                controls[key] = kept
        positions = {key: value for key, value in self._data["positions"].items() if self._stored(key)}
        return {**self._data, "controls": controls, "positions": positions}

    def _stored(self, key: str) -> bool:
        """Whether the remote of a record is still there, also when this version cannot read it (or its whole file):
        only what belongs to a remote that is really gone may be dropped."""
        if not _known(key):
            return True
        source, ident = _split(key)
        if source == "rf":
            return ident in self.rf.library.taken_ids()
        if source == "ir":
            return self.library.ir_stored(ident)
        return not self.absolute.writable or ident in self.absolute.items

    async def _async_prune(self) -> None:
        async with self._lock:
            data = self._pruned()
            if data == self._data:
                return
            try:
                await self._save(data)
            except (HomeAssistantError, ModelError, OSError):
                _LOGGER.warning("Could not drop the send settings of deleted remotes")
