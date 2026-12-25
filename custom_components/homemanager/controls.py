"""Controls of the new program: one list for every kind, and HomeManager's own controls.

How a control sends (`how`, the create guide of the mockup):

- `learn`: today's RF and IR remotes (rf.py, remotes.py), loaded as they are, with no conversion;
- `ha`: each button calls a Home Assistant action (service, target and data), checked against the
  actions Home Assistant has when it is saved, and run with the context of the person who presses it;
- `none`: the template's buttons with no signal yet. Learning one (IR or RF) turns the control into a
  learned remote of that kind; the other buttons wait in its design (`wanted`).

`ha` and `none` controls live in `.storage/homemanager.controls`. Every control of the list has one
id, `<source>:<id>`: `rf:` and `ir:` for today's remotes, `hm:` for these. A `none` control that
learned a button keeps its `hm:` id: its record then only says where its signals went
(`{"how": "learn", "source": "ir" | "rf", "remote_id": ...}`), so references to it never change.

Readers (administrators and the viewers chosen in the options) list the controls and press their
buttons; only administrators change them. The list carries no signal, no service configuration and
no emitter settings: only the name of the emitter that sends.

Each button of the list says what it does and whether it can be sent (docs/app-schema.md,
«Symbols and controls»): `{id, name, icon, fn, part, part_kind, part_entity, has_signal}`. `fn` is the
function stored with the button (IR, `hm:` and RF buttons), else the one of its role, else `''`; `part`,
`part_kind` and `part_entity` name the part it has a role in (its fan or light entity in Home Assistant),
all `''` for a loose button; a button with two roles is listed once per role. IR remotes have parts too
(stage 5, named as RF parts): their buttons are listed the same way. The browser's adapter gives these fields
the schema's names (`partKind`, `partEntity`, `hasSignal`).

Stage 5 · `async_put_parts` saves the parts of any learned control, IR or RF (`remotes/control/parts/save`);
a Home Assistant control has none: it is made of Home Assistant entities already. «Resend state»
(`remotes/resend`) sends a state again button by button with a pause (`async_resend_buttons`), or through the
`climate.*` actions of a Home Assistant climate (`async_resend_climate`); a full-state air sends it as one
signal (absolute_remotes.py).

`async_put_design` saves the design the new interface's Editor draws for any control (`remotes/control/design/save`,
control_design.py); the list gives it as `design`, null while there is none.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
import json
import logging
import re
from typing import Any

import voluptuous as vol

from homeassistant.components.climate.const import ClimateEntityFeature
from homeassistant.core import Context, HomeAssistant, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceNotFound, Unauthorized
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er
from homeassistant.helpers import floor_registry as fr, label_registry as lr

from .app_validation import RF_ROLE_FUNCTIONS
from .const import DOMAIN
from .control_design import replaced_design, shown_design
from .control_revision import NOT_SENT, check, stamp, stored
from .errors import ModelError
from .absolute_remotes import resend_options, signal_seconds
from .ir import IrManager
from .ir_model import IrRemote
from .piece_look import ICON as PIECE_ICON, MAX_WANTED, wanted_ids
from .remotes import RemotesLibrary, _IrStore, _retired
from .rf import RfManager
from .rf_model import (
    COLUMNS, ID, MAX_BUTTONS, MAX_DESCRIPTION, MAX_REMOTES, MAX_ROWS, Remote, _function, _icon, _optional_text,
    _stored_function, _text, append_layout_button, check_speed_counts, remove_layout_button, slug, validate_layout,
)
from .validation import EXECUTABLE, UNSAFE

DATA_CONTROLS = f"{DOMAIN}_controls"
STORAGE_KEY = "homemanager.controls"
STORAGE_VERSION = 1
MAX_CONTROLS = MAX_REMOTES
SERVICE = re.compile(r"[a-z0-9_]+\.[a-z0-9_]+\Z")
ENTITY = re.compile(r"[a-z][a-z0-9_]*\.[a-z0-9_]+\Z")
TARGET_KEYS = ("entity_id", "device_id", "area_id", "floor_id", "label_id")
MAX_TARGETS = 20
MAX_DATA_BYTES = 8192
WANTED_NAME = 40
# Stage 5 · «Resend state» button by button: at most this many buttons, sent 1 to 3 times.
MAX_RESEND_BUTTONS = 12
# The climate's parts «Resend state» may send, in the order it sends them (after `climate.turn_on`).
CLIMATE_PARTS = ("mode", "temperature", "fan", "swing")

_LOGGER = logging.getLogger(__name__)


def control_key(source: str, ident: str) -> str:
    return f"{source}:{ident}"


def split_key(control_id: Any) -> tuple[str, str]:
    if isinstance(control_id, str) and ":" in control_id:
        source, ident = control_id.split(":", 1)
        if source in ("rf", "ir", "hm") and ID.fullmatch(ident):
            return source, ident
    raise ModelError("control_not_found", "unknown control")


def _invalid(message: str) -> ModelError:
    return ModelError("invalid_control", message)


def _json_value(value: Any, depth: int = 0) -> None:
    """Plain data for an action: no templates or scripts, bounded depth and size."""
    if depth > 10:
        raise _invalid("the action's data is too deep")
    if value is None or isinstance(value, bool):
        return
    if isinstance(value, str):
        if len(value) > 1024 or EXECUTABLE.search(value):
            raise _invalid("the action's data may not hold templates or scripts")
        return
    if type(value) in (int, float):
        if value != value or value in (float("inf"), float("-inf")):
            raise _invalid("the action's data has an invalid number")
        return
    if isinstance(value, list):
        if len(value) > 100:
            raise _invalid("the action's data is too long")
        for item in value:
            _json_value(item, depth + 1)
        return
    if isinstance(value, dict):
        if len(value) > 100:
            raise _invalid("the action's data is too long")
        for key, item in value.items():
            if not isinstance(key, str) or not key or len(key) > 100 or key in UNSAFE:
                raise _invalid("the action's data has an invalid key")
            _json_value(item, depth + 1)
        return
    raise _invalid("the action's data must be plain values")


def _target(raw: Any) -> dict[str, Any]:
    if raw is None:
        return {}
    if not isinstance(raw, dict) or not raw.keys() <= set(TARGET_KEYS):
        raise _invalid(f"a target may only name {', '.join(TARGET_KEYS)}")
    target: dict[str, Any] = {}
    for key, value in raw.items():
        values = value if isinstance(value, list) else [value]
        if not 1 <= len(values) <= MAX_TARGETS or len(set(map(str, values))) != len(values):
            raise _invalid(f"a target names 1-{MAX_TARGETS} different items of each kind")
        for item in values:
            if not isinstance(item, str) or not 0 < len(item) <= 255 or EXECUTABLE.search(item):
                raise _invalid("a target names items by their id")
            if key == "entity_id" and (not ENTITY.fullmatch(item) or item.endswith((".all", ".none"))):
                raise _invalid("a target names entities by their id")
        target[key] = list(values) if isinstance(value, list) else value
    return target


def _command(raw: dict[str, Any]) -> dict[str, Any]:
    """What a button of a Home Assistant control does: an action, its target and its data."""
    service = raw.get("service")
    if service is None:
        if raw.get("target") or raw.get("data"):
            raise _invalid("a target or data needs an action")
        return {}
    if not isinstance(service, str) or not SERVICE.fullmatch(service):
        raise _invalid("an action looks like domain.service")
    data = raw.get("data") if raw.get("data") is not None else {}
    if not isinstance(data, dict) or data.keys() & set(TARGET_KEYS):
        raise _invalid("the action's data is an object; entities, devices and areas go in its target")
    _json_value(data)
    if len(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()) > MAX_DATA_BYTES:
        raise _invalid("the action's data is too large")
    return {"service": service, "target": _target(raw.get("target")), "data": data}


def _button(raw: Any, how: str, *, stored: bool = False) -> dict[str, Any]:
    """A button of a Home Assistant control or of one without signals. A stored function the catalogue does
    not have is dropped (`stored`), so the control still loads; a new one is refused (`invalid_function`)."""
    if not isinstance(raw, dict):
        raise _invalid("a button must be an object")
    button = {"name": _text(raw.get("name"), "button name"), "icon": _icon(raw.get("icon"))}
    if fn := (_stored_function if stored else _function)(raw.get("fn")):
        button["fn"] = fn
    command = _command(raw)
    if command and how != "ha":
        raise _invalid("a control without signals has no actions; make it a Home Assistant control")
    return {**button, **command}


def _record(control_id: str, raw: Any) -> dict[str, Any]:
    """A stored control, checked in shape (not against what Home Assistant has now)."""
    try:
        return _checked(control_id, raw)
    except ModelError as error:
        if error.code == "invalid_rf":
            raise _invalid(str(error)) from None
        raise


def _checked(control_id: str, raw: Any) -> dict[str, Any]:
    if not ID.fullmatch(control_id) or not isinstance(raw, dict):
        raise _invalid("invalid control")
    how = raw.get("how")
    if how == "learn":
        source, remote_id = raw.get("source"), raw.get("remote_id")
        if source not in ("ir", "rf") or not isinstance(remote_id, str) or not ID.fullmatch(remote_id):
            raise _invalid("a learned control says where its signals are")
        return {"how": "learn", "source": source, "remote_id": remote_id}
    if how not in ("ha", "none"):
        raise _invalid("a control sends with Home Assistant or has no signals yet")
    buttons = raw.get("buttons") or {}
    if not isinstance(buttons, dict) or len(buttons) > MAX_BUTTONS:
        raise _invalid(f"a control holds at most {MAX_BUTTONS} buttons")
    checked = {}
    for button_id, button in buttons.items():
        if not isinstance(button_id, str) or not ID.fullmatch(button_id):
            raise _invalid("invalid button id")
        checked[button_id] = _button(button, how, stored=True)
    return {
        "name": _text(raw.get("name"), "name"),
        "how": how,
        "icon": _icon(raw.get("icon")),
        "description": _optional_text(raw.get("description"), "description", MAX_DESCRIPTION),
        "buttons": checked,
        "layout": validate_layout(raw.get("layout"), set(checked)),
        **({"design": raw["design"]} if raw.get("design") is not None else {}),
        "updated_at": stored(raw.get("updated_at")),
    }


def _content(record: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in record.items() if key != "updated_at"}


def _uses(piece: dict[str, Any], button_id: str) -> bool:
    return (button_id in piece.get("buttons", []) or piece.get("holdButton") == button_id
            or button_id in (piece.get("slots") or {}).values()
            or any(step.get("button") == button_id for step in piece.get("sequence", [])))


def learned_layout(layout: list[dict[str, Any]] | None, buttons: dict[str, Any], learned: str) -> list[dict[str, Any]] | None:
    """The design of a control without signals once `learned` has a signal: the other buttons wait in the
    canvas (`wanted`, created if there is none), and the learned one gets a piece if none uses it."""
    others = [{"id": key, "name": button["name"][:WANTED_NAME].strip(),
               **({"icon": button["icon"]} if button.get("icon") and PIECE_ICON.fullmatch(button["icon"]) else {}),
               **({"fn": button["fn"]} if button.get("fn") else {})}
              for key, button in buttons.items() if key != learned]
    if layout is None and not others:
        return None
    pieces = deepcopy(layout) if layout else []
    canvas = next((piece for piece in pieces if piece["type"] == "canvas"), None)
    if others and canvas is None:
        rows = max((piece["y"] + piece["h"] for piece in pieces), default=0)
        canvas = {"id": slug("canvas", {piece["id"] for piece in pieces}), "type": "canvas", "x": 0, "y": 0,
                  "w": COLUMNS, "h": min(MAX_ROWS, max(2, rows)), "buttons": [], "label": None, "icon": None}
        pieces.insert(0, canvas)
    if canvas is not None:
        wanted = [item for item in canvas.get("wanted", []) if item["id"] != learned]
        known = {item["id"] for item in wanted}
        wanted.extend(item for item in others if item["id"] not in known)
        if wanted or "wanted" in canvas:
            canvas["wanted"] = wanted[:MAX_WANTED]
    if not any(_uses(piece, learned) for piece in pieces):
        pieces = append_layout_button(pieces, learned)
    return pieces


class HmControls:
    """HomeManager's own controls (`ha` and `none`) and the one list of every control."""

    def __init__(self, hass: HomeAssistant, rf: RfManager, library: RemotesLibrary, ir: IrManager) -> None:
        self.hass = hass
        self._rf = rf
        self._library = library
        self._ir = ir
        self._store = _IrStore(hass, STORAGE_VERSION, STORAGE_KEY, private=True, atomic_writes=True)
        self._data: dict[str, Any] = {"controls": {}}
        # Stored records this version cannot read: kept as they are on every save, never listed.
        self._unreadable: dict[str, Any] = {}
        self.writable = True
        self.lock = asyncio.Lock()
        self.listeners: set[Callable[[], None]] = set()
        # Told of each button sent by `async_press` (control id, button id): state_source.py assumes from it.
        self.press_listeners: set[Callable[[str, str], None]] = set()
        # The pause between the signals or actions of «Resend state» (tests record it).
        self.sleep: Callable[[float], Any] = asyncio.sleep

    async def async_load(self) -> None:
        """Unreadable data never stops HomeManager: its controls are left out and it is not written."""
        try:
            data = await self._store.async_load()
        except (HomeAssistantError, KeyError, ModelError, NotImplementedError, OSError, TypeError, ValueError):
            _LOGGER.warning("Could not load the HomeManager controls")
            self.writable = False
            return
        if data is None:
            return
        controls = data.get("controls") if isinstance(data, dict) else None
        if not isinstance(controls, dict) or len(controls) > MAX_CONTROLS:
            _LOGGER.warning("Invalid HomeManager controls")
            self.writable = False
            return
        checked = {}
        for control_id, raw in controls.items():
            try:
                checked[control_id] = _record(control_id, raw)
            except (ModelError, TypeError):
                self._unreadable[control_id] = raw
        if self._unreadable:
            _LOGGER.warning("Ignored %s invalid HomeManager control(s)", len(self._unreadable))
        self._data = {**data, "controls": checked}

    def subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    def records(self) -> dict[str, dict[str, Any]]:
        return self._data["controls"]

    def _record_of(self, ident: str) -> dict[str, Any]:
        if (record := self._data["controls"].get(ident)) is None:
            raise ModelError("control_not_found", "unknown control")
        return record

    async def _save(self, controls: dict[str, dict[str, Any]], retired: list[str] | None = None) -> None:
        if not self.writable or self.hass.is_stopping:
            raise ModelError("controls_unavailable", "controls cannot be saved right now")
        data = {**self._data, "controls": controls}
        if retired is not None:
            data["retired"] = retired
        await self._store.async_save({**data, "controls": {**self._unreadable, **controls}})
        self._data = data
        for listener in tuple(self.listeners):
            listener()

    # The one list -------------------------------------------------------

    def _rf_name(self, node: str) -> str:
        device = self._rf._device(node)  # noqa: SLF001 - same integration
        return (device.name_by_user or device.name or node) if device else node

    def _ir_name(self, emitter: str | None) -> str | None:
        # A disconnected emitter keeps its name (ir_proxy lists it offline).
        return next((row["name"] for row in self._ir.devices(offline=True)["emitters"] if row["id"] == emitter), None)

    @staticmethod
    def _row(button_id: str, name: str, icon: str | None, fn: str | None, has_signal: bool,
             part: tuple[str, str, str] = ("", "", "")) -> dict[str, Any]:
        """A button as the list gives it: `part` is the part id, its kind and its Home Assistant entity."""
        return {"id": button_id, "name": name, "icon": icon, "fn": fn or "", "part": part[0], "part_kind": part[1],
                "part_entity": part[2], "has_signal": has_signal}

    @classmethod
    def _wanted(cls, layout: Any, learned: set[str]) -> list[dict[str, Any]]:
        canvas = next((piece for piece in layout or [] if piece.get("type") == "canvas"), None)
        return [cls._row(item["id"], item["name"], item.get("icon"), item.get("fn"), False)
                for item in (canvas or {}).get("wanted", []) if item["id"] not in learned]

    @staticmethod
    def _design(stored: Any, rows: list[dict[str, Any]]) -> dict[str, Any] | None:
        return shown_design(stored, {row["id"] for row in rows})

    def _part_buttons(self, source: str, remote: Remote | IrRemote,
                      has_signal: Callable[[Any], bool] = lambda button: True) -> list[dict[str, Any]]:
        """The buttons of a learned remote: a loose button once, with its own function; a button with roles once
        per role, with its own function or else the role's, and the part it belongs to. Part entities are
        `rf_<remote>_<part>` (RF) and `ir_<remote>_<part>` (IR) in Home Assistant (rf_entity.py)."""
        registry = er.async_get(self.hass)
        roles: dict[str, list[tuple[str, str, str]]] = {}
        for part_id, part in remote.parts.items():
            for role, button_id in part.roles.items():
                roles.setdefault(button_id, []).append((part_id, part.kind, role))
        rows: list[dict[str, Any]] = []
        for button in remote.buttons.values():
            if button.button_id not in roles:
                rows.append(self._row(button.button_id, button.name, button.icon, button.fn, has_signal(button)))
                continue
            for part_id, kind, role in roles[button.button_id]:
                entity = registry.async_get_entity_id(kind, DOMAIN, f"{source}_{remote.remote_id}_{part_id}") or ""
                row = self._row(button.button_id, button.name, button.icon, button.fn or RF_ROLE_FUNCTIONS[kind][role],
                                has_signal(button), (part_id, kind, entity))
                if row not in rows:
                    rows.append(row)
        return rows

    def _rf_buttons(self, remote: Remote) -> list[dict[str, Any]]:
        return self._part_buttons("rf", remote)

    def _learned(self, key: str, source: str, remote_id: str) -> dict[str, Any] | None:
        if source == "rf":
            remote = self._rf.library.remotes.get(remote_id)
            if remote is None:
                return None
            buttons = [*self._rf_buttons(remote), *self._wanted(remote.layout, set(remote.buttons))]
            return {"id": key, "how": "learn", "signal": "rf", "remote_id": remote_id, "name": remote.name,
                    "icon": remote.icon, "description": remote.description,
                    "buttons": buttons, "layout": deepcopy(remote.layout), "design": self._design(remote.design, buttons),
                    "emitter": self._rf_name(remote.transmitter),
                    "updated_at": remote.updated_at}
        try:
            remote = self._library.ir_remote(remote_id)
        except ModelError:
            return None
        # A signal whose carrier is still unknown cannot be sent yet (ir_proxy: `ir_carrier_unknown`).
        buttons = [*self._part_buttons("ir", remote, lambda button: button.signal.carrier_hz is not None),
                   *self._wanted(remote.layout, set(remote.buttons))]
        return {"id": key, "how": "learn", "signal": "ir", "remote_id": remote_id, "name": remote.name,
                "icon": remote.icon, "description": remote.description,
                "buttons": buttons, "layout": deepcopy(remote.layout),
                "design": self._design(self._library.ir_design(remote_id), buttons), "emitter": self._ir_name(remote.emitter),
                "updated_at": self._library.ir_updated_at(remote_id)}

    def _own(self, ident: str, record: dict[str, Any], commands: bool = False) -> dict[str, Any] | None:
        key = control_key("hm", ident)
        if record["how"] == "learn":
            return self._learned(key, record["source"], record["remote_id"])
        buttons = []
        for button_id, button in record["buttons"].items():
            row = self._row(button_id, button["name"], button["icon"], button.get("fn"), "service" in button)
            if commands and "service" in button:
                row.update(service=button["service"], target=deepcopy(button["target"]), data=deepcopy(button["data"]))
            buttons.append(row)
        return {"id": key, "how": record["how"], "signal": None, "remote_id": None, "name": record["name"],
                "icon": record["icon"], "description": record["description"], "buttons": buttons,
                "layout": deepcopy(record["layout"]), "design": self._design(record.get("design"), buttons), "emitter": None, "updated_at": record["updated_at"]}

    def controls(self) -> list[dict[str, Any]]:
        """Every control, for readers: names, buttons (with or without a signal), design, the emitter's
        name and the revision. A control without signals that learned one is listed under its `hm:` id."""
        moved = {(record["source"], record["remote_id"]) for record in self._data["controls"].values() if record["how"] == "learn"}
        result = []
        for remote_id in self._rf.library.remotes:
            if ("rf", remote_id) not in moved:
                result.append(self._learned(control_key("rf", remote_id), "rf", remote_id))
        for remote in self._library.ir_remotes():
            if ("ir", remote.remote_id) not in moved:
                result.append(self._learned(control_key("ir", remote.remote_id), "ir", remote.remote_id))
        for ident, record in self._data["controls"].items():
            result.append(self._own(ident, record))
        return [item for item in result if item is not None]

    def control(self, control_id: str, *, commands: bool = False) -> dict[str, Any]:
        source, ident = split_key(control_id)
        found = self._own(ident, self._record_of(ident), commands) if source == "hm" else self._learned(control_id, source, ident)
        if found is None:
            raise ModelError("control_not_found", "unknown control")
        return found

    def _check(self, control_id: str, expected: Any) -> None:
        """Before anything else of a change: the revision the client read against the one the list gives this
        control now. A control deleted since then is a conflict too (`updated_at:null`)."""
        if expected is NOT_SENT:
            return
        try:
            current = self.control(control_id)["updated_at"]
        except ModelError as error:
            if error.code != "control_not_found":
                raise
            current = None
        check(expected, current)

    # Pressing -----------------------------------------------------------

    def _backing(self, control_id: str) -> tuple[str, str, dict[str, Any] | None]:
        """(source, id, own record) of what really sends a control's buttons."""
        source, ident = split_key(control_id)
        if source != "hm":
            return source, ident, None
        record = self._record_of(ident)
        if record["how"] == "learn":
            return record["source"], record["remote_id"], None
        return "hm", ident, record

    async def async_press(self, control_id: str, button_id: str, context: Context) -> dict[str, Any]:
        """Presses a button of any control. IR and RF go through today's `remotes/ir/press` and `rf/press`
        paths; a Home Assistant button runs its action with the context of whoever pressed it. Once it is
        sent, `press_listeners` hear of it."""
        sent = await self._async_press(control_id, button_id, context)
        self._tell_pressed(control_id, button_id)
        return sent

    def _tell_pressed(self, control_id: str, button_id: str) -> None:
        for listener in tuple(self.press_listeners):
            try:
                listener(control_id, button_id)
            except Exception:  # noqa: BLE001 - a listener never fails a press that was sent
                _LOGGER.exception("A HomeManager press listener failed")

    async def _async_press(self, control_id: str, button_id: str, context: Context) -> dict[str, Any]:
        source, ident, record = self._backing(control_id)
        if source == "rf":
            remote = self._rf.library.get(ident)
            if button_id not in remote.buttons:
                self._no_signal(remote.layout, button_id)
            sent = await self._rf.async_press(ident, button_id)
            return self._sent("rf", self._rf_name(remote.transmitter), sent, self._rf_name)
        if source == "ir":
            remote = self._library.ir_remote(ident)
            if (button := remote.buttons.get(button_id)) is None:
                self._no_signal(remote.layout, button_id)
            emitter = self._ir_name(button.emitter or remote.emitter)
            sent = self._ir.press(ident, button_id)
            return self._sent("ir", emitter, sent, self._ir_name)
        assert record is not None
        if (button := record["buttons"].get(button_id)) is None:
            raise ModelError("button_not_found", "unknown button")
        if "service" not in button:
            raise ModelError("no_signal", "this button has no signal or action yet")
        await self._run(button, context)
        return {"result": "sent", "via": "ha", "emitter": None}

    @staticmethod
    def _sent(via: str, emitter: str | None, sent: dict[str, Any], name: Callable[[str], str | None]) -> dict[str, Any]:
        """`{result, via, emitter}`; when the control's backup emitter sent it (send_settings.py), `emitter` is
        the backup's name and `backup` says which and why (`unavailable` or `failed`)."""
        if "backup" not in sent:
            return {"result": "sent", "via": via, "emitter": emitter}
        backup = sent["backup"]
        named = name(backup["emitter"])
        return {"result": "sent", "via": via, "emitter": named,
                "backup": {"emitter": backup["emitter"], "name": named, "reason": backup["reason"]}}

    @staticmethod
    def _no_signal(layout: Any, button_id: str) -> None:
        if button_id in wanted_ids(layout):
            raise ModelError("no_signal", "this button has no signal yet")
        raise ModelError("button_not_found", "unknown button")

    async def _run(self, button: dict[str, Any], context: Context | None) -> None:
        domain, service = button["service"].split(".", 1)
        try:
            await self.hass.services.async_call(domain, service, deepcopy(button["data"]), blocking=True,
                                                context=context, target=deepcopy(button["target"]) or None)
        except Unauthorized:
            raise ModelError("ha_unauthorized", "Home Assistant does not let this person run that action") from None
        except ServiceNotFound:
            raise ModelError("unknown_service", "Home Assistant has no such action") from None
        except vol.Invalid:
            raise ModelError("invalid_ha_command", "Home Assistant does not accept this action's target or data") from None
        except HomeAssistantError:
            raise ModelError("ha_command_failed", "Home Assistant could not run the action") from None

    # Resending a state (stage 5) --------------------------------------------

    def _pause_after(self, source: str, ident: str, button_id: str) -> float:
        """Seconds an IR button's signal lasts: the next one waits for it to end (the emitter is busy until then)."""
        if source != "ir":
            return 0.0
        button = self._library.ir_remote(ident).buttons.get(button_id)
        return signal_seconds(button.signal) if button else 0.0

    async def async_resend_buttons(self, control_id: str, buttons: list[str], options: dict[str, Any],
                                   context: Context) -> dict[str, Any]:
        """«Resend state» button by button: these buttons of the control, in order, each after the previous one
        ended and the pause passed (`gap_ms`, 200–2000, 500 when left out), the whole series 1 to 3 times
        (`times`). Every button is checked before anything is sent."""
        times, gap_ms = resend_options(options)
        if not isinstance(buttons, list) or not 1 <= len(buttons) <= MAX_RESEND_BUTTONS:
            raise ModelError("invalid_resend", f"resend 1 to {MAX_RESEND_BUTTONS} buttons")
        source, ident, record = self._backing(control_id)
        for button_id in buttons:
            if source == "rf":
                remote = self._rf.library.get(ident)
                if button_id not in remote.buttons:
                    self._no_signal(remote.layout, button_id)
            elif source == "ir":
                remote = self._library.ir_remote(ident)
                if button_id not in remote.buttons:
                    self._no_signal(remote.layout, button_id)
            else:
                assert record is not None
                if button_id not in record["buttons"]:
                    raise ModelError("button_not_found", "unknown button")
                if "service" not in record["buttons"][button_id]:
                    raise ModelError("no_signal", "this button has no signal or action yet")
        sent = 0
        pause = 0.0
        for _round in range(times):
            for button_id in buttons:
                if sent:
                    await self.sleep(pause + gap_ms / 1000)
                result = await self.async_press(control_id, button_id, context)
                pause = self._pause_after(source, ident, button_id)
                sent += 1
        return {"result": "sent", "via": result["via"], "how": "each", "sent": sent}

    async def async_resend_climate(self, entity_id: str, parts: list[str] | None, options: dict[str, Any],
                                   context: Context) -> dict[str, Any]:
        """«Resend state» of a Home Assistant climate: its own state again through its `climate.*` actions, with
        the context of whoever asked (Home Assistant checks their rights): `climate.turn_off` when it is off, else
        `climate.turn_on`, `set_hvac_mode`, `set_temperature`, `set_fan_mode` and `set_swing_mode`, each only when
        the climate supports it and `parts` (mode, temperature, fan, swing; all when left out) asks for it."""
        times, gap_ms = resend_options(options)
        wanted = set(CLIMATE_PARTS if parts is None else parts)
        if not wanted <= set(CLIMATE_PARTS):
            raise ModelError("invalid_resend", f"a climate resends {', '.join(CLIMATE_PARTS)}")
        state = self.hass.states.get(entity_id) if isinstance(entity_id, str) and entity_id.startswith("climate.") else None
        if state is None or state.state in ("unavailable", "unknown"):
            raise ModelError("entity_not_found", "that climate is not available in Home Assistant")
        features = ClimateEntityFeature(state.attributes.get("supported_features") or 0)
        attributes = state.attributes
        calls: list[tuple[str, dict[str, Any]]] = []
        if state.state == "off":
            calls.append(("turn_off", {}) if ClimateEntityFeature.TURN_OFF in features else ("set_hvac_mode", {"hvac_mode": "off"}))
        else:
            if ClimateEntityFeature.TURN_ON in features:
                calls.append(("turn_on", {}))
            if "mode" in wanted:
                calls.append(("set_hvac_mode", {"hvac_mode": state.state}))
            if "temperature" in wanted:
                if ClimateEntityFeature.TARGET_TEMPERATURE in features and attributes.get("temperature") is not None:
                    calls.append(("set_temperature", {"temperature": attributes["temperature"]}))
                elif (ClimateEntityFeature.TARGET_TEMPERATURE_RANGE in features
                      and None not in (attributes.get("target_temp_low"), attributes.get("target_temp_high"))):
                    calls.append(("set_temperature", {"target_temp_low": attributes["target_temp_low"],
                                                      "target_temp_high": attributes["target_temp_high"]}))
            if "fan" in wanted and ClimateEntityFeature.FAN_MODE in features and attributes.get("fan_mode") is not None:
                calls.append(("set_fan_mode", {"fan_mode": attributes["fan_mode"]}))
            if "swing" in wanted and ClimateEntityFeature.SWING_MODE in features and attributes.get("swing_mode") is not None:
                calls.append(("set_swing_mode", {"swing_mode": attributes["swing_mode"]}))
        sent = 0
        for _round in range(times):
            for service, data in calls:
                if sent:
                    await self.sleep(gap_ms / 1000)
                await self._run({"service": f"climate.{service}", "data": data, "target": {"entity_id": entity_id}}, context)
                sent += 1
        return {"result": "sent", "via": "ha", "how": "climate", "sent": sent,
                "services": [f"climate.{service}" for service, _ in calls]}

    async def async_press_entity(self, ident: str, button_id: str, context: Context | None) -> None:
        """A `button` entity of a Home Assistant control (button.py): the caller's context goes on, and
        `press_listeners` hear of it as of a press through `async_press`."""
        record = self._record_of(ident)
        button = record["buttons"].get(button_id) if record["how"] == "ha" else None
        if button is None or "service" not in button:
            raise ModelError("no_signal", "this button has no action")
        await self._run(button, context)
        self._tell_pressed(control_key("hm", ident), button_id)

    # Saving -------------------------------------------------------------

    def _check_against_ha(self, record: dict[str, Any]) -> None:
        """Every action exists in Home Assistant now, accepts its target and data, and what the target
        names exists."""
        entities, devices = er.async_get(self.hass), dr.async_get(self.hass)
        areas, floors, labels = ar.async_get(self.hass), fr.async_get(self.hass), lr.async_get(self.hass)
        exists = {
            "entity_id": lambda value: self.hass.states.get(value) is not None or entities.async_get(value) is not None,
            "device_id": lambda value: devices.async_get(value) is not None,
            "area_id": lambda value: areas.async_get_area(value) is not None,
            "floor_id": lambda value: floors.async_get_floor(value) is not None,
            "label_id": lambda value: labels.async_get_label(value) is not None,
        }
        for button in record["buttons"].values():
            if "service" not in button:
                continue
            domain, service = button["service"].split(".", 1)
            handler = self.hass.services.async_services_for_domain(domain).get(service)
            if handler is None:
                raise ModelError("unknown_service", f"Home Assistant has no action {button['service']}")
            if handler.supports_response is SupportsResponse.ONLY:
                raise ModelError("invalid_ha_command", f"{button['service']} only answers with data")
            for key, value in button["target"].items():
                for item in value if isinstance(value, list) else [value]:
                    if not exists[key](item):
                        raise ModelError("invalid_target", f"the target of {button['name']} names {key} {item}, which Home Assistant does not have")
            if handler.schema is not None:
                try:
                    handler.schema({**deepcopy(button["data"]), **deepcopy(button["target"])})
                except vol.Invalid:
                    raise ModelError("invalid_ha_command", f"{button['service']} does not accept the target or data of {button['name']}") from None

    def _taken_ids(self) -> set[str]:
        return (set(self._data["controls"]) | set(self._unreadable) | set(_retired(self._data.get("retired")))
                | self._library.ir_ids_taken() | self._rf.library.taken_ids())

    @staticmethod
    def _buttons(raw: Any, how: str) -> dict[str, dict[str, Any]]:
        if not isinstance(raw, list) or len(raw) > MAX_BUTTONS:
            raise _invalid(f"a control holds at most {MAX_BUTTONS} buttons")
        given = {item["id"] for item in raw if isinstance(item, dict) and isinstance(item.get("id"), str)}
        buttons: dict[str, dict[str, Any]] = {}
        for item in raw:
            if not isinstance(item, dict):
                raise _invalid("a button must be an object")
            button_id = item.get("id")
            if button_id is None:
                button_id = slug(_text(item.get("name"), "button name"), given | set(buttons))
            if not isinstance(button_id, str) or not ID.fullmatch(button_id) or button_id in buttons:
                raise _invalid("button ids are unique lowercase letters, digits, '-' or '_'")
            buttons[button_id] = _button(item, how)
        return buttons

    async def async_save(self, control_id: str | None, changes: dict[str, Any], expected: Any = NOT_SENT) -> dict[str, Any]:
        """Creates (without `control_id`) or changes a Home Assistant control or one without signals.
        Fields left out keep their value; a new control needs a name and `how`."""
        async with self.lock:
            controls = dict(self._data["controls"])
            if control_id is None:
                check(expected, None)
                if len(controls) + len(self._unreadable) >= MAX_CONTROLS:
                    raise ModelError("too_many_controls", f"at most {MAX_CONTROLS} controls")
                ident = slug(_text(changes.get("name"), "name"), self._taken_ids())
                previous = None
                base = {"name": None, "how": None, "icon": None, "description": None, "buttons": {}, "layout": None, "updated_at": None}
            else:
                source, ident = split_key(control_id)
                if source != "hm":
                    raise ModelError("control_is_learned", "change a learned control with its IR or RF commands")
                self._check(control_id, expected)
                previous = self._record_of(ident)
                if previous["how"] == "learn":
                    raise ModelError("control_is_learned", "change a learned control with its IR or RF commands")
                base = previous
            how = changes.get("how", base["how"])
            if how not in ("ha", "none"):
                raise _invalid("a control sends with Home Assistant (ha) or has no signals yet (none)")
            record = {**deepcopy(base), **{key: changes[key] for key in ("name", "icon", "description", "layout") if key in changes}, "how": how}
            if "buttons" in changes:
                record["buttons"] = self._buttons(changes["buttons"], how)
                if "layout" not in changes and record["layout"] is not None:
                    for gone in set(base["buttons"]) - set(record["buttons"]):
                        record["layout"] = remove_layout_button(record["layout"], gone)
            record = _record(ident, record)
            self._check_against_ha(record)
            if previous is None or _content(previous) != _content(record):
                record["updated_at"] = stamp(previous["updated_at"] if previous else None)
            controls[ident] = record
            await self._save(controls)
            return self.control(control_key("hm", ident), commands=True)

    async def async_delete(self, control_id: str, expected: Any = NOT_SENT) -> None:
        """Deletes a Home Assistant control or one without signals. A learned control is deleted with its IR
        or RF commands; once its remote is gone, this takes away the id it kept."""
        async with self.lock:
            source, ident = split_key(control_id)
            if source == "hm":
                self._check(control_id, expected)
            record = self._record_of(ident) if source == "hm" else None
            if record is None or (record["how"] == "learn" and self._own(ident, record) is not None):
                raise ModelError("control_is_learned", "delete a learned control with its IR or RF commands")
            controls = {key: value for key, value in self._data["controls"].items() if key != ident}
            await self._save(controls, [*_retired(self._data.get("retired"))[-4095:], ident])

    async def async_put_parts(self, control_id: str, parts: list[dict[str, Any]], expected: Any = NOT_SENT) -> dict[str, Any]:
        """Stage 5 · the fans and lights a learned control gives Home Assistant, IR or RF: the whole list, as
        `rf/parts/save` takes it (entries without an id are new parts; each role names a button of the control).
        A fan has 2 to 12 speeds and a control at most 8 parts. A control of Home Assistant (`ha`) or without
        signals has none (`control_has_no_parts`). Answers the control as the list gives it."""
        self._check(control_id, expected)
        source, ident, _record = self._backing(control_id)
        if source == "rf":
            check_speed_counts(parts)
            await self._rf.async_put_parts(ident, parts, expected)
        elif source == "ir":
            check_speed_counts(parts, "invalid_ir")
            await self._ir.async_put_parts(ident, parts, expected)
        else:
            raise ModelError("control_has_no_parts", "only a learned control (IR or RF) has parts; a Home Assistant "
                                                     "control is made of Home Assistant entities already")
        return self.control(control_id)

    async def async_put_design(self, control_id: str, design: dict[str, Any] | None, expected: Any = NOT_SENT) -> dict[str, Any]:
        """The design of any control for the new interface (control_design.py), beside its `layout`; null takes it away.
        Answers the `updated_at` of this same save."""
        source, ident = split_key(control_id)
        if source == "hm":
            async with self.lock:
                previous = self._data["controls"].get(ident)
                if previous is None or previous["how"] != "learn":
                    self._check(control_id, expected)
                    previous = self._record_of(ident)
                    record = {key: value for key, value in previous.items() if key != "design"}
                    design = replaced_design(previous.get("design"), design, set(record["buttons"]))
                    if design is not None:
                        record["design"] = design
                    if _content(previous) != _content(record):
                        record["updated_at"] = stamp(previous["updated_at"])
                    await self._save({**self._data["controls"], ident: record})
                    return {"updated_at": record["updated_at"]}
                source, ident = previous["source"], previous["remote_id"]
        # A learned control is its remote's, which looks at the revision in its own turn: one being written now may
        # still fail, and then it never was.
        manager = self._rf if source == "rf" else self._ir
        return {"updated_at": await manager.async_put_design(ident, design, expected)}

    async def async_learn(self, owner: object, control_id: str, button_id: str, ir: dict[str, Any] | None,
                          rf: dict[str, Any] | None, expected: Any = NOT_SENT) -> dict[str, Any]:
        """The first learned button of a control without signals: the control becomes IR or RF, keeps its
        `hm:` id, and its other buttons wait in its design."""
        if (ir is None) == (rf is None):
            raise _invalid("learn with infrared or with RF")
        async with self.lock:
            if not self.writable or self.hass.is_stopping:
                raise ModelError("controls_unavailable", "controls cannot be saved right now")
            source, ident = split_key(control_id)
            if source == "hm":
                self._check(control_id, expected)
            record = self._record_of(ident) if source == "hm" else None
            if record is None or record["how"] != "none":
                raise ModelError("control_has_signals", "only a control without signals becomes IR or RF by learning")
            if (button := record["buttons"].get(button_id)) is None:
                raise ModelError("button_not_found", "unknown button")
            base = {"name": record["name"], "icon": record["icon"], "description": record["description"],
                    "layout": learned_layout(record["layout"], record["buttons"], button_id),
                    **({"design": record["design"]} if "design" in record else {})}
            learned = {"name": button["name"], "icon": button["icon"], **({"fn": button["fn"]} if button.get("fn") else {})}
            if ir is not None:
                remote_id = ident if ident not in self._library.ir_ids_taken() else slug(ident, self._library.ir_ids_taken())
                await self._ir.async_create_from(owner, remote_id, base, button_id, learned, ir)
            else:
                taken = self._rf.library.taken_ids()
                remote_id = ident if ident not in taken else slug(ident, taken)
                await self._rf.async_create_from(remote_id, base, button_id, learned, rf["candidate_id"],
                                                 {key: rf[key] for key in ("transmitter", "pulse_us", "repeats", "wait_us") if key in rf})
            pointer = {"how": "learn", "source": "ir" if ir is not None else "rf", "remote_id": remote_id}
            try:
                await self._save({**self._data["controls"], ident: pointer})
            except Exception:
                # Leave no second copy of the control behind.
                try:
                    if ir is not None:
                        await self._ir.async_edit(remote_id, None, None)
                    else:
                        await self._rf.async_delete_remote(remote_id)
                except Exception:  # noqa: BLE001 - the first error is the one to report
                    _LOGGER.warning("Could not undo a learned control after its record failed to save")
                raise
            return self.control(control_id)
