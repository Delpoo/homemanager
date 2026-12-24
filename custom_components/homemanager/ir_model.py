"""IR-backed controls and private raw signals for the Remotes library.

Stage 5 · an IR remote has parts as an RF remote has (rf_model.py `Part`): a fan or a light for Home Assistant
made of some of its buttons, each with a role in it (rf_entity.py builds the entities). They are stored with the
remote as `parts: {part_id: {name, kind, speeds, roles}}`, at most `MAX_PARTS`; a remote without parts stores none.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from functools import cached_property
import json
import re
from typing import Any

from .errors import ModelError
from .rf_model import (
    ID, MAX_BUTTONS, MAX_DESCRIPTION, MAX_PARTS, Part, _icon, _int, _optional_text, _stored_function, _text, fingerprint,
    slug, validate_layout,
)

MAX_TIMINGS = 4096
MAX_DURATION_US = 2_000_000
MAX_CARRIER_HZ = 1_000_000
EMITTER = re.compile(r"(?:infrared\.[a-z0-9_]{1,246}|(?:esphome:)?[a-f0-9]{32})")


def _emitter(value: Any) -> str:
    if not isinstance(value, str) or not EMITTER.fullmatch(value):
        raise ModelError("invalid_ir", "emitter must identify an infrared transmitter")
    return value


@dataclass(frozen=True)
class IrSignal:
    carrier_hz: int | None
    timings_us: tuple[int, ...]
    carrier_source: str = "known"

    @classmethod
    def from_dict(cls, raw: Any) -> IrSignal:
        if not isinstance(raw, dict) or "carrier_hz" not in raw:
            raise ModelError("invalid_ir", "a signal needs a carrier and raw timings")
        carrier = raw["carrier_hz"]
        carrier_source = raw.get("carrier_source", "known")
        if carrier_source in ("known", "estimated"):
            _int(carrier, "carrier_hz", 0, MAX_CARRIER_HZ, "invalid_ir")
        elif carrier_source != "unknown" or carrier is not None:
            raise ModelError("invalid_ir", "carrier_source must match the carrier value")

        timings = raw.get("timings_us")
        if not isinstance(timings, list) or not 1 <= len(timings) <= MAX_TIMINGS:
            raise ModelError("invalid_ir", f"a signal needs 1–{MAX_TIMINGS} timings")
        duration = 0
        for index, timing in enumerate(timings):
            is_mark = index % 2 == 0
            if isinstance(timing, bool) or not isinstance(timing, int) or timing == 0 or (timing > 0) != is_mark:
                raise ModelError("invalid_ir", "timings must alternate positive marks and negative spaces")
            duration += abs(timing)
            if duration > MAX_DURATION_US:
                raise ModelError("invalid_ir", f"a signal may last at most {MAX_DURATION_US} microseconds")
        return cls(carrier, tuple(timings), carrier_source)

    def as_dict(self) -> dict[str, Any]:
        return {"carrier_hz": self.carrier_hz, "carrier_source": self.carrier_source, "timings_us": list(self.timings_us)}

    @cached_property
    def fingerprint(self) -> str:
        return fingerprint(json.dumps([self.carrier_hz, self.timings_us], separators=(",", ":")))


@dataclass(frozen=True, slots=True)
class IrButton:
    button_id: str
    name: str
    icon: str | None
    signal: IrSignal
    emitter: str | None
    provenance: dict[str, Any] | None = None
    # What the button does (docs/app-schema.md); None while it has no function.
    fn: str | None = None

    @classmethod
    def from_dict(cls, button_id: str, raw: Any) -> IrButton:
        if not isinstance(button_id, str) or not ID.fullmatch(button_id) or not isinstance(raw, dict):
            raise ModelError("invalid_ir", "invalid infrared button")
        emitter = raw.get("emitter")
        origin = raw.get("provenance")
        keys = ("source", "brand", "model", "entry", "revision", "function", "protocol")
        provenance = {key: origin[key] for key in keys if isinstance(origin.get(key), str) and 0 < len(origin[key]) <= 120} if isinstance(origin, dict) else {}
        if provenance:
            provenance.update(partial=origin.get("partial") is True, index=origin.get("index") if type(origin.get("index")) is int else None)
        return cls(
            button_id,
            _text(raw.get("name"), "name"),
            _icon(raw.get("icon")),
            IrSignal.from_dict(raw.get("signal")),
            _emitter(emitter) if emitter is not None else None,
            provenance or None,
            _stored_function(raw.get("fn")),
        )

    def as_dict(self) -> dict[str, Any]:
        data = {"name": self.name, "icon": self.icon, "signal": self.signal.as_dict()}
        if self.emitter is not None:
            data["emitter"] = self.emitter
        if self.provenance:
            data["provenance"] = dict(self.provenance)
        if self.fn is not None:
            data["fn"] = self.fn
        return data

    def public(self) -> dict[str, Any]:
        return {
            "id": self.button_id,
            "name": self.name,
            "icon": self.icon,
            "command_type": "ir_raw",
            "fingerprint": self.signal.fingerprint,
            **({"provenance": dict(self.provenance)} if self.provenance else {}),
        }


def ir_parts(raw: Any, buttons: dict[str, Any]) -> dict[str, Part]:
    """The stored parts of an IR remote, checked as RF parts are: each a fan or a light whose roles name buttons
    of this remote."""
    if raw is None:
        return {}
    if not isinstance(raw, dict) or len(raw) > MAX_PARTS:
        raise ModelError("invalid_ir", f"a remote has at most {MAX_PARTS} parts")
    parts = {}
    for part_id, item in raw.items():
        try:
            part = Part.from_dict(part_id, item)
        except ModelError as error:
            raise ModelError("invalid_ir", str(error)) from None
        if any(button not in buttons for button in part.roles.values()):
            raise ModelError("invalid_ir", "a role points at a missing button")
        parts[part_id] = part
    return parts


def parts_input(raw: Any, previous: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """The whole list of parts as a save sends it, stored as `{part_id: {name, kind, speeds, roles}}`. Entries
    without an id are new parts, named after a slug of their name; RF does the same (rf_model.py `put_parts`)."""
    if not isinstance(raw, list) or len(raw) > MAX_PARTS:
        raise ModelError("invalid_ir", f"a remote has at most {MAX_PARTS} parts")
    parts: dict[str, dict[str, Any]] = {}
    for item in raw:
        if not isinstance(item, dict):
            raise ModelError("invalid_ir", "a part must be an object")
        part_id = item.get("id")
        if part_id is None:
            part_id = slug(_text(item.get("name"), "name"), set(parts) | set(previous))
        if part_id in parts:
            raise ModelError("invalid_ir", "part ids must be unique")
        try:
            part = Part.from_dict(part_id, item)
        except ModelError as error:
            raise ModelError("invalid_ir", str(error)) from None
        parts[part.part_id] = part.as_dict()
    return parts


@dataclass(frozen=True, slots=True)
class IrRemote:
    remote_id: str
    name: str
    emitter: str
    icon: str | None
    description: str | None
    buttons: dict[str, IrButton]
    layout: list[dict[str, Any]] | None
    # Stage 5 · its fans and lights for Home Assistant (see the module's docstring).
    parts: dict[str, Part] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, remote_id: str, raw: Any) -> IrRemote:
        if not isinstance(remote_id, str) or not ID.fullmatch(remote_id) or not isinstance(raw, dict):
            raise ModelError("invalid_ir", "invalid infrared remote")
        raw_buttons = raw.get("buttons", {})
        if not isinstance(raw_buttons, dict) or len(raw_buttons) > MAX_BUTTONS:
            raise ModelError("invalid_ir", f"a remote holds at most {MAX_BUTTONS} buttons")
        try:
            buttons = {button_id: IrButton.from_dict(button_id, item) for button_id, item in raw_buttons.items()}
            return cls(
                remote_id,
                _text(raw.get("name"), "name"),
                _emitter(raw.get("emitter")),
                _icon(raw.get("icon")),
                _optional_text(raw.get("description"), "description", MAX_DESCRIPTION),
                buttons,
                validate_layout(raw.get("layout"), buttons),
                ir_parts(raw.get("parts"), buttons),
            )
        except ModelError as error:
            if error.code == "invalid_ir":
                raise
            raise ModelError("invalid_ir", str(error)) from None
        except TypeError:
            raise ModelError("invalid_ir", "invalid infrared remote layout") from None

    def as_dict(self) -> dict[str, Any]:
        data = {
            "name": self.name,
            "emitter": self.emitter,
            "icon": self.icon,
            "description": self.description,
            "buttons": {button_id: button.as_dict() for button_id, button in self.buttons.items()},
            "layout": self.layout,
        }
        if self.parts:
            data["parts"] = {part_id: part.as_dict() for part_id, part in self.parts.items()}
        return data

    def public(self) -> dict[str, Any]:
        """Its parts as RF gives them (`{id, name, kind, speeds, roles}`), only when it has some: an IR remote
        reads as it did before it could have parts."""
        data = {
            "id": self.remote_id,
            "source": "ir",
            "name": self.name,
            "icon": self.icon,
            "description": self.description,
            "buttons": [button.public() for button in self.buttons.values()],
            "layout": self.layout,
        }
        if self.parts:
            data["parts"] = [part.public() for part in self.parts.values()]
        return data
