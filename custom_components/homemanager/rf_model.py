"""RF remote library: remotes, their transmission settings, buttons, parts and layout.

A remote groups the buttons of one physical control. Everything that must be
identical for all its buttons lives on the remote: which transmitter reaches
the equipment, the RCSwitch protocol, the code length, the pulse length and how
the burst is sent (repeats and the wait between frames).

- A button is a name, an optional icon and its code, and optionally its function
  (`fn`, docs/app-schema.md): what it does, so the new program's keys find it. A
  button with a role in a part takes its function from the role unless it has
  its own (controls.py lists both).
- A part is what Home Assistant sees: a fan or a light built from some of the
  buttons, each with a role inside that part ("off" of the light is not "off"
  of the fan). Buttons outside every part become button entities.
- The layout is how the remote is drawn: widgets on a grid of four columns.
  `None` means "not designed yet": the frontend draws a default one.

Codes never leave the backend: `public()` replaces them with a fingerprint so
browsers can tell buttons apart without being able to replay them.
"""

from __future__ import annotations

from collections.abc import Container
from dataclasses import dataclass, field
import hashlib
import re
from typing import Any

from .app_validation import is_button_function
from .control_revision import stored
from .model import ModelError
from .piece_look import BLOCK_SLOTS, LookError, check_piece, inputs, wanted_function, wanted_ids
from .rf_codec import MAX_BITS, MIN_BITS, PROTOCOLS

# Always used with `fullmatch`: `match` with `$` would take a value with a newline at its end.
ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
CODE = re.compile(r"[01]+")
ICON = re.compile(r"mdi:[a-z0-9-]{1,64}")
# Node names of ESPHome devices (they prefix the device's action names).
TRANSMITTER = re.compile(r"[a-z0-9_]{1,64}")

# Every send of a learned button, and every full-state send of an air, is announced with the dispatcher signal
# SIGNAL_PRESSED and a `Pressed` (rf.py, ir.py), wherever it came from: the panel, the controls, a Home
# Assistant entity (so automations and timers), a window move or a retry. `origin` tells a person's (or an
# automation's) press from what HomeManager sends by itself, so one physical press counts once:
# - PRESS: a press; it moves the assumed state (state_source.py), starts «Did it respond?» (responses.py) and
#   takes over a window that is moving (window.py);
# - RETRY: «Did it respond?» sending the same press again; REPEAT: «Resend state» sending it again;
# - WINDOW: a press of a window move (window.py), which says where the window goes with SIGNAL_WINDOW instead.
SIGNAL_PRESSED = "homemanager_pressed"
SIGNAL_WINDOW = "homemanager_window_position"
PRESS, RETRY, REPEAT, WINDOW = "press", "retry", "repeat", "window"


@dataclass(frozen=True, slots=True)
class Pressed:
    """A send that went out: `source` `rf`, `ir` or `abs` (a full-state air, whose `button_id` is `power_on`,
    `power_off` or `powerful` as the state sent says), when it began (a UNIX time) and where it came from."""

    source: str
    remote_id: str
    button_id: str
    began: float
    origin: str = PRESS
MAX_REMOTES = 64
MAX_BUTTONS = 64
MAX_PARTS = 8
MAX_NAME = 80
MAX_DESCRIPTION = 200
MAX_SPEEDS = 12
# Stage 5 · a stepping fan saved through `remotes/control/parts/save` has 2 to 12 speeds (`check_speed_counts`);
# `rf/parts/save` and the stored remotes keep 1 to 12, as before.
MIN_SPEEDS = 2
SPEED_ROLES = tuple(f"speed_{level}" for level in range(1, MAX_SPEEDS + 1))
ROLES = {
    "fan": frozenset({"on", "off", "toggle", "speed_up", "speed_down", "direction", *SPEED_ROLES}),
    "light": frozenset({"on", "off", "toggle"}),
}
# Grid of the remote designer: four columns unless a "canvas" piece says otherwise
# (0.13 free designer: up to 30 columns, pieces up to 12 rows tall).
COLUMNS = 4
MAX_COLUMNS = 30
MAX_ROWS = 40
MAX_HEIGHT = 12
MAX_SEQUENCE = 24
COLOR = re.compile(r"#[0-9A-Fa-f]{6}")
MAX_WIDGETS = 64
MAX_LABEL = 40
# How many buttons each widget type uses, in order:
# button [press]; toggle [on or toggle, off?]; updown [down, up];
# steps [1, 2, ...]; modes [one per mode].
WIDGETS = {"button": (1, 1), "toggle": (1, 2), "updown": (2, 2), "steps": (2, MAX_SPEEDS), "modes": (2, 8), "cycle": (2, 4), "slider": (2, 12), "indicator": (0, 0), "title": (0, 0), "separator": (0, 0), "control": (1, 1), "knob": (2, MAX_SPEEDS), "preset": (1, 12), "graph": (0, 0), "canvas": (0, 0), **{kind: (0, len(keys)) for kind, keys in BLOCK_SLOTS.items()}}
# Defaults for a new remote: what most 433 MHz fan remotes use. The capture
# replaces protocol, length and pulse with measured values.
DEFAULTS = {"protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0}
LIMITS = {"pulse_us": (50, 2000), "repeats": (1, 20), "wait_us": (0, 100_000)}
DEFAULT_ICON = "mdi:remote"


def _text(value: Any, name: str, limit: int = MAX_NAME) -> str:
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise ModelError("invalid_rf", f"{name} must be 1-{limit} characters")
    return value.strip()


def _optional_text(value: Any, name: str, limit: int) -> str | None:
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    return _text(value, name, limit)


def _icon(value: Any) -> str | None:
    if value is None or value == "":
        return None
    if not isinstance(value, str) or not ICON.fullmatch(value):
        raise ModelError("invalid_rf", "icon must look like mdi:name")
    return value


def _id(value: Any, name: str, error: str = "invalid_rf") -> str:
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ModelError(error, f"{name} must be lowercase letters, digits, '-' or '_'")
    return value


def _function(value: Any) -> str | None:
    """A button's function as given: None or '' is none, else one of the schema's catalogue
    (app_validation.BUTTON_FUNCTIONS)."""
    if value is None or value == "":
        return None
    if not is_button_function(value):
        raise ModelError("invalid_function", "a button's function must be one of the schema's (docs/app-schema.md)")
    return value


def _stored_function(value: Any) -> str | None:
    """A stored function: one the catalogue does not have is dropped, so the control still loads."""
    return value if is_button_function(value) else None


def _int(value: Any, name: str, low: int, high: int, error: str = "invalid_rf") -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ModelError(error, f"{name} must be an integer between {low} and {high}")
    return value


def fingerprint(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()[:8]


def slug(name: str, taken: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:48] or "item"
    candidate, index = base, 2
    while candidate in taken:
        candidate, index = f"{base}-{index}", index + 1
    return candidate


def check_speed_counts(raw: Any, error: str = "invalid_rf") -> None:
    """Stage 5 · the parts a save sends: a fan's `speeds`, when given, is 2 to 12."""
    for item in raw if isinstance(raw, list) else []:
        if isinstance(item, dict) and item.get("kind") == "fan" and item.get("speeds") is not None:
            _int(item["speeds"], "speeds", MIN_SPEEDS, MAX_SPEEDS, error)


@dataclass
class Button:
    button_id: str
    name: str
    code: str
    icon: str | None = None
    # What the button does (docs/app-schema.md); None while it has no function of its own.
    fn: str | None = None

    def as_dict(self) -> dict[str, Any]:
        data = {"name": self.name, "code": self.code, "icon": self.icon}
        if self.fn is not None:
            data["fn"] = self.fn
        return data

    def public(self) -> dict[str, Any]:
        return {"id": self.button_id, "name": self.name, "icon": self.icon, "fingerprint": fingerprint(self.code)}


@dataclass
class Part:
    """A fan or a light for Home Assistant, made of buttons with roles."""

    part_id: str
    name: str
    kind: str
    # Number of speeds of a fan whose remote only has "faster/slower" buttons.
    speeds: int | None = None
    roles: dict[str, str] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, part_id: str, raw: dict[str, Any]) -> Part:
        if not isinstance(raw, dict):
            raise ModelError("invalid_rf", "a part must be an object")
        kind = raw.get("kind")
        if kind not in ROLES:
            raise ModelError("invalid_rf", "a part is a fan or a light")
        roles = raw.get("roles") or {}
        if not isinstance(roles, dict) or any(role not in ROLES[kind] or not isinstance(button, str) for role, button in roles.items()):
            raise ModelError("invalid_rf", f"unknown role for a {kind}")
        speeds = raw.get("speeds")
        if speeds is not None:
            _int(speeds, "speeds", 1, MAX_SPEEDS)
        return cls(_id(part_id, "part id"), _text(raw.get("name"), "name"), kind, speeds if kind == "fan" else None, dict(roles))

    def as_dict(self) -> dict[str, Any]:
        return {"name": self.name, "kind": self.kind, "speeds": self.speeds, "roles": dict(self.roles)}

    def public(self) -> dict[str, Any]:
        return {"id": self.part_id, **self.as_dict()}


def _look(raw: dict[str, Any], kind: str, used: list[str], buttons: Container[str] = ()) -> dict[str, Any]:
    """Optional 0.13 fields: colours, shape, hidden parts, orientation, preset steps,
    and the designer's look and behaviour (piece_look)."""
    look: dict[str, Any] = {}
    try:
        look.update(check_piece(raw, kind, used, lambda ref: ref in buttons))
    except LookError as error:
        raise ModelError("invalid_layout", f"invalid {error}") from error
    for key in ("bg", "fg"):
        if key in raw:
            if not isinstance(raw[key], str) or not COLOR.fullmatch(raw[key]):
                raise ModelError("invalid_layout", f"invalid {key}")
            look[key] = raw[key]
    if "shape" in raw:
        if raw["shape"] not in ("round", "square"):
            raise ModelError("invalid_layout", "invalid shape")
        look["shape"] = raw["shape"]
    for key in ("hideIcon", "hideLabel"):
        if key in raw:
            if not isinstance(raw[key], bool):
                raise ModelError("invalid_layout", f"invalid {key}")
            look[key] = raw[key]
    if "orientation" in raw:
        if raw["orientation"] != "vertical" or kind not in ("updown", "slider", "steps"):
            raise ModelError("invalid_layout", "invalid orientation")
        look["orientation"] = "vertical"
    if kind == "preset" or "sequence" in raw:
        sequence = raw.get("sequence")
        if kind != "preset" or not isinstance(sequence, list) or not 1 <= len(sequence) <= MAX_SEQUENCE:
            raise ModelError("invalid_layout", "a preset needs 1-24 steps")
        steps = []
        for step in sequence:
            if isinstance(step, dict) and set(step) == {"wait"}:
                steps.append({"wait": _int(step["wait"], "wait", 50, 5000, "invalid_layout")})
            elif isinstance(step, dict) and "button" in step and set(step) <= {"button", "times"} and step["button"] in used:
                item = {"button": step["button"]}
                if "times" in step:
                    item["times"] = _int(step["times"], "times", 1, 10, "invalid_layout")
                steps.append(item)
            else:
                raise ModelError("invalid_layout", "invalid preset step")
        look["sequence"] = steps
    return look


def _widget(raw: Any, buttons: Container[str], taken: set[str], columns: int = COLUMNS) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ModelError("invalid_layout", "a widget must be an object")
    kind = raw.get("type")
    if kind not in WIDGETS:
        raise ModelError("invalid_layout", "unknown widget type")
    widget_id = _id(raw.get("id"), "widget id", "invalid_layout")
    if widget_id in taken:
        raise ModelError("invalid_layout", "widget ids must be unique")
    if kind == "canvas":
        x, y = _int(raw.get("x"), "x", 0, 0, "invalid_layout"), _int(raw.get("y"), "y", 0, 0, "invalid_layout")
        w, h = _int(raw.get("w"), "w", 2, MAX_COLUMNS, "invalid_layout"), _int(raw.get("h"), "h", 2, MAX_ROWS, "invalid_layout")
    else:
        x, y = _int(raw.get("x"), "x", 0, columns - 1, "invalid_layout"), _int(raw.get("y"), "y", 0, MAX_ROWS - 1, "invalid_layout")
        w, h = _int(raw.get("w"), "w", 1, columns - x, "invalid_layout"), _int(raw.get("h"), "h", 1, MAX_HEIGHT, "invalid_layout")
    used = raw.get("buttons")
    low, high = inputs(kind, raw, WIDGETS[kind])
    if not isinstance(used, list) or not low <= len(used) <= high or any(button not in buttons for button in used):
        raise ModelError("invalid_layout", f"a {kind} uses {low}-{high} of this remote's buttons")
    optional = {}
    if "reading" in raw:
        if not isinstance(raw["reading"], str) or not re.fullmatch(r"[a-z][a-z0-9_]*\.[a-z0-9_]+", raw["reading"]):
            raise ModelError("invalid_layout", "invalid reading")
        optional["reading"] = raw["reading"]
    if "attribute" in raw:
        if not isinstance(raw["attribute"], str) or not re.fullmatch(r"[A-Za-z0-9_]{1,80}", raw["attribute"]):
            raise ModelError("invalid_layout", "invalid attribute")
        optional["attribute"] = raw["attribute"]
    optional.update(_look(raw, kind, list(used), buttons))
    return {
        **optional,
        "id": widget_id,
        "type": kind,
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "buttons": list(used),
        "label": _optional_text(raw.get("label"), "label", MAX_LABEL),
        "icon": _icon(raw.get("icon")),
    }


class _Known:
    """Learned buttons plus the ones the canvas waits for."""

    def __init__(self, buttons: Container[str], wanted: set[str]) -> None:
        self.buttons, self.wanted = buttons, wanted

    def __contains__(self, ref: object) -> bool:
        return ref in self.wanted or ref in self.buttons


def validate_layout(raw: Any, buttons: Container[str]) -> list[dict[str, Any]] | None:
    """Checks a designed layout. Overlaps are the designer's business, bounds and
    button references are not: a widget never points at a missing button."""
    if raw is None:
        return None
    if not isinstance(raw, list) or len(raw) > MAX_WIDGETS:
        raise ModelError("invalid_layout", f"a layout holds at most {MAX_WIDGETS} widgets")
    taken: set[str] = set()
    widgets = []
    canvases = [item for item in raw if isinstance(item, dict) and item.get("type") == "canvas"]
    if len(canvases) > 1:
        raise ModelError("invalid_layout", "a layout has at most one canvas")
    columns = canvases[0].get("w") if canvases and isinstance(canvases[0].get("w"), int) else COLUMNS
    # 0.14: a piece may also point at a button the control waits for (not learned yet).
    wanted = wanted_ids(raw)
    known = _Known(buttons, wanted) if wanted else buttons
    for item in raw:
        widget = _widget(item, known, taken, columns)
        taken.add(widget["id"])
        widgets.append(widget)
    return widgets


def append_layout_button(layout: list[dict[str, Any]], button_id: str) -> list[dict[str, Any]]:
    """A newly learned button appears at the bottom of a designed remote."""
    taken = {widget["id"] for widget in layout}
    row = max((widget["y"] + widget["h"] for widget in layout), default=0)
    if row >= MAX_ROWS or len(layout) >= MAX_WIDGETS:
        return layout
    return [*layout, {"id": slug(f"b-{button_id}", taken), "type": "button", "x": 0, "y": row,
                      "w": 1, "h": 1, "buttons": [button_id], "label": None, "icon": None}]


def remove_layout_button(layout: list[dict[str, Any]], button_id: str) -> list[dict[str, Any]]:
    """Keep the widgets that still make sense without the deleted button: a block
    loses that key, a preset that step, a mode its option; a piece that no longer
    has what it needs goes."""
    kept = []
    columns = next((widget["w"] for widget in layout if widget["type"] == "canvas"), COLUMNS)
    for widget in layout:
        if button_id not in widget["buttons"] and widget.get("holdButton") != button_id:
            kept.append(widget)
            continue
        index = widget["buttons"].index(button_id) if button_id in widget["buttons"] else -1
        changed = {**widget, "buttons": [button for button in widget["buttons"] if button != button_id]}
        if "slots" in widget:
            changed["slots"] = {key: ref for key, ref in widget["slots"].items() if ref != button_id}
        if "options" in widget and index >= 0:
            changed["options"] = [option for i, option in enumerate(widget["options"]) if i != index]
        if "sequence" in widget:
            changed["sequence"] = [step for step in widget["sequence"] if step.get("button") != button_id]
        if widget.get("holdButton") == button_id:
            changed.pop("holdButton")
            changed.pop("hold")
        if "names" in widget and index >= 0 and widget.get("sendBy", "level") == "level":
            changed["names"] = [name for i, name in enumerate(widget["names"]) if i != index]
        try:
            refs = {*changed["buttons"], *([changed["holdButton"]] if "holdButton" in changed else [])}
            kept.append(_widget(changed, refs, set(), columns))
        except ModelError:
            continue
    return kept


@dataclass
class Remote:
    remote_id: str
    name: str
    transmitter: str
    protocol: int = DEFAULTS["protocol"]
    nbits: int = DEFAULTS["nbits"]
    pulse_us: int = DEFAULTS["pulse_us"]
    repeats: int = DEFAULTS["repeats"]
    wait_us: int = DEFAULTS["wait_us"]
    icon: str | None = None
    description: str | None = None
    # Pulse length read from the first captured signal, kept to tell a
    # measured setting from one adjusted by hand.
    measured_pulse_us: int | None = None
    buttons: dict[str, Button] = field(default_factory=dict)
    parts: dict[str, Part] = field(default_factory=dict)
    layout: list[dict[str, Any]] | None = None
    # The new interface's design (control_design.py), as it was stored.
    design: Any = None
    # Revision (control_revision.py): when this remote last changed; None until it does.
    updated_at: str | None = None

    @classmethod
    def from_input(cls, remote_id: str, raw: dict[str, Any], previous: Remote | None = None) -> Remote:
        """Validates user input. Buttons, parts and layout are edited separately."""

        def pick(key: str, default: Any) -> Any:
            return raw[key] if key in raw else getattr(previous, key) if previous else default

        remote = cls(
            remote_id=_id(remote_id, "remote id"),
            name=_text(raw.get("name"), "name"),
            transmitter=pick("transmitter", None),
            protocol=pick("protocol", DEFAULTS["protocol"]),
            nbits=pick("nbits", DEFAULTS["nbits"]),
            pulse_us=pick("pulse_us", DEFAULTS["pulse_us"]),
            repeats=pick("repeats", DEFAULTS["repeats"]),
            wait_us=pick("wait_us", DEFAULTS["wait_us"]),
            icon=_icon(pick("icon", None)),
            description=_optional_text(pick("description", None), "description", MAX_DESCRIPTION),
            measured_pulse_us=pick("measured_pulse_us", None),
            buttons=dict(previous.buttons) if previous else {},
            parts=dict(previous.parts) if previous else {},
            layout=previous.layout if previous else None,
            design=previous.design if previous else None,
            updated_at=previous.updated_at if previous else None,
        )
        remote.validate()
        return remote

    def validate(self) -> None:
        if not isinstance(self.transmitter, str) or not TRANSMITTER.fullmatch(self.transmitter):
            raise ModelError("invalid_rf", "transmitter must be an ESPHome device name")
        if self.protocol not in PROTOCOLS:
            raise ModelError("invalid_rf", f"protocol must be one of {sorted(PROTOCOLS)}")
        _int(self.nbits, "nbits", MIN_BITS, MAX_BITS)
        for key, (low, high) in LIMITS.items():
            _int(getattr(self, key), key, low, high)
        if self.measured_pulse_us is not None:
            _int(self.measured_pulse_us, "measured_pulse_us", *LIMITS["pulse_us"])
        if len(self.buttons) > MAX_BUTTONS:
            raise ModelError("too_many_buttons", f"a remote holds at most {MAX_BUTTONS} buttons")
        for button in self.buttons.values():
            self.check_code(button.code)
        if len(self.parts) > MAX_PARTS:
            raise ModelError("invalid_rf", f"a remote has at most {MAX_PARTS} parts")
        for part in self.parts.values():
            if any(button not in self.buttons for button in part.roles.values()):
                raise ModelError("invalid_rf", "a role points at a missing button")
        self.layout = validate_layout(self.layout, self.buttons)

    def check_code(self, code: Any) -> str:
        if not isinstance(code, str) or not CODE.fullmatch(code) or len(code) != self.nbits:
            # Changing the code length of a remote with buttons lands here too.
            raise ModelError("invalid_code", f"codes of this remote are {self.nbits} bits")
        return code

    def put_button(self, button_id: str | None, raw: dict[str, Any], code: str | None, role: dict[str, Any] | None = None) -> Button:
        """Creates or edits a button; `role` optionally gives it a role in a part. `fn` left out keeps the
        button's function; a new button the canvas waited for takes the function it waited with."""
        previous = self.buttons.get(button_id) if button_id else None
        if button_id and previous is None:
            raise ModelError("button_not_found", "unknown button")
        name = _text(raw.get("name"), "name")
        if code is None and previous is None:
            raise ModelError("invalid_code", "a new button needs a captured code")
        if previous is None and len(self.buttons) >= MAX_BUTTONS:
            raise ModelError("too_many_buttons", f"a remote holds at most {MAX_BUTTONS} buttons")
        new_id = button_id or slug(name, set(self.buttons))
        if "fn" in raw:
            fn = _function(raw["fn"])
        else:
            fn = previous.fn if previous else wanted_function(self.layout, new_id)
        button = Button(
            button_id=new_id,
            name=name,
            code=self.check_code(code) if code is not None else previous.code,  # type: ignore[union-attr]
            icon=_icon(raw["icon"]) if "icon" in raw else previous.icon if previous else None,
            fn=fn,
        )
        part = None
        if role is not None:
            part = self.parts.get(role.get("part", ""))
            if part is None:
                raise ModelError("part_not_found", "unknown part")
            if role.get("role") not in ROLES[part.kind]:
                raise ModelError("invalid_rf", f"unknown role for a {part.kind}")
        self.buttons[button.button_id] = button
        if part is not None:
            part.roles[role["role"]] = button.button_id  # type: ignore[index]
        if previous is None and self.layout is not None:
            self.layout = append_layout_button(self.layout, button.button_id)
        return button

    def delete_button(self, button_id: str) -> None:
        if button_id not in self.buttons:
            raise ModelError("button_not_found", "unknown button")
        del self.buttons[button_id]
        for part in self.parts.values():
            part.roles = {role: button for role, button in part.roles.items() if button != button_id}
        if self.layout is not None:
            self.layout = remove_layout_button(self.layout, button_id)

    def put_parts(self, raw: list[dict[str, Any]]) -> None:
        """Replaces all parts. Entries without an id are new parts."""
        if not isinstance(raw, list) or len(raw) > MAX_PARTS:
            raise ModelError("invalid_rf", f"a remote has at most {MAX_PARTS} parts")
        parts: dict[str, Part] = {}
        for item in raw:
            part_id = item.get("id") if isinstance(item, dict) else None
            if part_id is None:
                part_id = slug(_text(item.get("name") if isinstance(item, dict) else None, "name"), set(parts) | set(self.parts))
            if part_id in parts:
                raise ModelError("invalid_rf", "part ids must be unique")
            parts[part_id] = Part.from_dict(part_id, item)
        self.parts = parts
        self.validate()

    def settings(self) -> dict[str, Any]:
        return {
            "transmitter": self.transmitter,
            "protocol": self.protocol,
            "nbits": self.nbits,
            "pulse_us": self.pulse_us,
            "repeats": self.repeats,
            "wait_us": self.wait_us,
            "measured_pulse_us": self.measured_pulse_us,
        }

    def _about(self) -> dict[str, Any]:
        return {"name": self.name, "icon": self.icon, "description": self.description, **self.settings()}

    def as_dict(self) -> dict[str, Any]:
        data = {
            **self._about(),
            "buttons": {key: button.as_dict() for key, button in self.buttons.items()},
            "parts": {key: part.as_dict() for key, part in self.parts.items()},
            "layout": self.layout,
        }
        if self.design is not None:
            data["design"] = self.design
        if self.updated_at is not None:
            data["updated_at"] = self.updated_at
        return data

    def public(self) -> dict[str, Any]:
        return {
            "id": self.remote_id,
            **self._about(),
            "buttons": [button.public() for button in self.buttons.values()],
            "parts": [part.public() for part in self.parts.values()],
            "layout": self.layout,
        }

    @classmethod
    def from_dict(cls, remote_id: str, raw: dict[str, Any]) -> Remote:
        remote = cls(
            remote_id=_id(remote_id, "remote id"),
            name=_text(raw["name"], "name"),
            icon=_icon(raw.get("icon")),
            description=_optional_text(raw.get("description"), "description", MAX_DESCRIPTION),
            measured_pulse_us=raw.get("measured_pulse_us"),
            buttons={_id(key, "button id"): Button(key, _text(item["name"], "name"), item["code"], _icon(item.get("icon")),
                                                   _stored_function(item.get("fn"))) for key, item in raw.get("buttons", {}).items()},
            parts={key: Part.from_dict(key, item) for key, item in (raw.get("parts") or {}).items()},
            layout=raw.get("layout"),
            design=raw.get("design"),
            updated_at=stored(raw.get("updated_at")),
            **{key: raw[key] for key in ("transmitter", "protocol", "nbits", "pulse_us", "repeats", "wait_us")},
        )
        remote.validate()
        return remote


@dataclass
class Library:
    remotes: dict[str, Remote] = field(default_factory=dict)
    # Receiver preselected when learning buttons.
    default_receiver: str | None = None
    # Ids of the remotes saved before revisions existed that changed or were deleted since: someone may still hold
    # the `updated_at: null` they read, so null never means «create» for these (rf.py `_check`). Every remote gets a
    # revision when it is saved, so no new id comes here: at most one per old remote.
    had_no_revision: set[str] = field(default_factory=set)
    # Stored records this version cannot read: written back as they are by every save, never listed, sent or changed.
    # They keep their ids and count for the limit.
    unreadable: dict[str, Any] = field(default_factory=dict)

    def taken_ids(self) -> set[str]:
        return set(self.remotes) | set(self.unreadable)

    def check_unreadable(self, remote_id: str) -> None:
        """Nothing writes over a record that cannot be read."""
        if remote_id in self.unreadable:
            raise ModelError("invalid_rf", "a stored remote with that id cannot be read by this version; it is kept as it is")

    def get(self, remote_id: str) -> Remote:
        remote = self.remotes.get(remote_id)
        if remote is None:
            raise ModelError("remote_not_found", "unknown remote")
        return remote

    def put_remote(self, remote_id: str | None, raw: dict[str, Any]) -> Remote:
        if remote_id is None:
            remote_id = slug(_text(raw.get("name"), "name"), self.taken_ids())
        self.check_unreadable(remote_id)
        previous = self.remotes.get(remote_id)
        if previous is None and len(self.taken_ids()) >= MAX_REMOTES:
            raise ModelError("too_many_remotes", f"at most {MAX_REMOTES} remotes")
        remote = Remote.from_input(remote_id, raw, previous)
        self.remotes[remote_id] = remote
        return remote

    def duplicate(self, remote_id: str, name: str, transmitter: str | None = None) -> Remote:
        """0.13: the same remote for another appliance: its buttons, parts and design,
        with its own name and (optionally) another transmitter."""
        source = self.get(remote_id)
        if len(self.taken_ids()) >= MAX_REMOTES:
            raise ModelError("too_many_remotes", f"at most {MAX_REMOTES} remotes")
        new_id = slug(_text(name, "name"), self.taken_ids())
        raw = source.as_dict()
        raw["name"] = name
        if transmitter is not None:
            if not isinstance(transmitter, str) or not TRANSMITTER.fullmatch(transmitter):
                raise ModelError("invalid_rf", "transmitter must be an ESPHome device name")
            raw["transmitter"] = transmitter
        remote = Remote.from_dict(new_id, raw)
        self.remotes[new_id] = remote
        return remote

    def set_default_receiver(self, node: str | None) -> None:
        if node is not None and (not isinstance(node, str) or not TRANSMITTER.fullmatch(node)):
            raise ModelError("invalid_rf", "receiver must be an ESPHome device name")
        self.default_receiver = node

    def buttons_with_code(self, code: str) -> list[str]:
        return [f"{remote.name} · {button.name}" for remote in self.remotes.values() for button in remote.buttons.values() if button.code == code]

    def copy(self) -> Library:
        return Library({key: Remote.from_dict(key, remote.as_dict()) for key, remote in self.remotes.items()}, self.default_receiver, set(self.had_no_revision),
                       dict(self.unreadable))

    def as_dict(self) -> dict[str, Any]:
        data = {"remotes": {**self.unreadable, **{key: remote.as_dict() for key, remote in self.remotes.items()}}, "default_receiver": self.default_receiver}
        if self.had_no_revision:
            data["had_no_revision"] = sorted(self.had_no_revision)
        return data

    def public(self) -> dict[str, Any]:
        return {"remotes": [remote.public() for remote in self.remotes.values()]}


# Migration from 0.4 (storage version 1) -------------------------------------

LEGACY_ICONS = {
    "off": "mdi:power",
    "power": "mdi:power",
    "light": "mdi:lightbulb",
    "light_on": "mdi:lightbulb-on",
    "light_off": "mdi:lightbulb-off",
    "brightness_up": "mdi:brightness-7",
    "brightness_down": "mdi:brightness-5",
    "color_temperature": "mdi:thermometer",
    "speed_up": "mdi:plus",
    "speed_down": "mdi:minus",
    "direction": "mdi:rotate-3d-variant",
    "timer": "mdi:timer-outline",
    "mode": "mdi:tune-variant",
}
_LEGACY_FAN = {"off": "off", "power": "toggle", "speed_up": "speed_up", "speed_down": "speed_down", "direction": "direction"}
_LEGACY_LIGHT = {"light": "toggle", "light_on": "on", "light_off": "off"}


def migrate_remote_v1(raw: dict[str, Any], light_name: str) -> dict[str, Any]:
    """Turns 0.4 button functions into parts with roles, keeping the same entities:
    the fan part is `fan` and the light part `light`, as their unique ids were."""
    buttons = raw.get("buttons") or {}
    functions = {key: item.get("function") for key, item in buttons.items()}
    present = set(functions.values())
    levels = sorted(int(value[6:]) for value in present if isinstance(value, str) and value.startswith("speed_") and value[6:].isdigit())
    fan = bool(levels) or bool(present & {"off", "power", "speed_up", "speed_down"})
    light = bool(present & set(_LEGACY_LIGHT))
    parts: dict[str, Any] = {}

    def roles(mapping: dict[str, str]) -> dict[str, str]:
        found: dict[str, str] = {}
        for key, function in functions.items():
            role = mapping.get(function or "")
            if role and role not in found:
                found[role] = key
        return found

    if fan:
        fan_roles = roles({**_LEGACY_FAN, **{f"speed_{level}": f"speed_{level}" for level in levels}})
        parts["fan"] = {"name": raw["name"], "kind": "fan", "speeds": raw.get("speeds"), "roles": fan_roles}
    if light:
        parts["light"] = {"name": light_name, "kind": "light", "speeds": None, "roles": roles(_LEGACY_LIGHT)}
    migrated = {key: value for key, value in raw.items() if key != "speeds"}
    migrated["buttons"] = {
        key: {"name": item["name"], "code": item["code"], "icon": LEGACY_ICONS.get(item.get("function") or "")} for key, item in buttons.items()
    }
    migrated["parts"] = parts
    migrated["layout"] = None
    migrated.setdefault("icon", "mdi:ceiling-fan-light" if fan and light else "mdi:ceiling-fan" if fan else "mdi:lightbulb" if light else DEFAULT_ICON)
    return migrated
