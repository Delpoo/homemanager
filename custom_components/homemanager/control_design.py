"""A control's design, as the Editor of the new interface keeps it (docs/hm-ui-model.md, «What the server holds of a design»).

`{controls: [piece], canvas: {…}, tmpl: "ac"}` is stored beside the control's `layout`, the design of the old screens:
neither reads nor changes the other. The server checks what others depend on: the size, the ids of the pieces (the
home's side pieces and gestures name them) and the ids of the buttons. The rest is stored as it came: a field this
release does not know is kept, never dropped.

A piece names buttons by id in `buttons` (one per slot), `holdButton` and the `button` of the steps of `sequence`; `""`
is an empty slot. Its `cmds` are names, also of buttons nobody learned yet, so they are not checked.
"""

from __future__ import annotations

from collections.abc import Callable, Container
import re
from typing import Any

from .app_validation import home_bytes
from .errors import ModelError

# The largest template has 19 pieces and takes 12 KB.
MAX_DESIGN_PIECES = 64
MAX_DESIGN_BYTES = 64 * 1024
MAX_DESIGN_DEPTH = 12
PIECE_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
FUNCTION = re.compile(r"[A-Za-z][A-Za-z0-9]{0,39}")
TEMPLATE = re.compile(r"[a-z][a-z0-9_-]{0,39}|")


def _invalid(message: str) -> ModelError:
    return ModelError("invalid_design", message)


def _check_depth(value: Any, depth: int = 1) -> None:
    if not isinstance(value, dict | list):
        return
    if depth > MAX_DESIGN_DEPTH:
        raise _invalid("the design is too deep")
    for item in value.values() if isinstance(value, dict) else value:
        _check_depth(item, depth + 1)


def _with_buttons(piece: dict[str, Any], change: Callable[[Any], Any]) -> dict[str, Any]:
    """The piece with each button id it names given to `change`."""
    piece = dict(piece)
    if "buttons" in piece:
        if not isinstance(piece["buttons"], list):
            raise _invalid(f"the buttons of piece {piece['id']} must be a list")
        piece["buttons"] = [change(button) for button in piece["buttons"]]
    if "holdButton" in piece:
        piece["holdButton"] = change(piece["holdButton"])
    if "sequence" in piece:
        if not isinstance(piece["sequence"], list) or not all(isinstance(step, dict) for step in piece["sequence"]):
            raise _invalid(f"the sequence of piece {piece['id']} must be a list of steps")
        piece["sequence"] = [{**step, "button": change(step["button"])} if "button" in step else step for step in piece["sequence"]]
    return piece


def _check_shape(raw: Any) -> None:
    if not isinstance(raw, dict) or not isinstance(raw.get("controls"), list) or not isinstance(raw.get("canvas"), dict):
        raise _invalid("a design has its pieces (controls), a canvas and a template (tmpl)")
    if not isinstance(raw.get("tmpl"), str) or not TEMPLATE.fullmatch(raw["tmpl"]):
        raise _invalid("invalid template")
    if len(raw["controls"]) > MAX_DESIGN_PIECES:
        raise _invalid(f"a design has at most {MAX_DESIGN_PIECES} pieces")
    taken: set[str] = set()
    for piece in raw["controls"]:
        if not isinstance(piece, dict) or not isinstance(piece.get("id"), str) or not PIECE_ID.fullmatch(piece["id"]):
            raise _invalid("a piece's id is lowercase letters, digits, '-' or '_'")
        if piece["id"] in taken:
            raise _invalid(f"two pieces have the id {piece['id']}")
        taken.add(piece["id"])
        if not isinstance(piece.get("fn"), str) or not FUNCTION.fullmatch(piece["fn"]):
            raise _invalid(f"piece {piece['id']} has no valid function")


def replaced_design(current: Any, raw: Any, buttons: Container[str]) -> dict[str, Any] | None:
    """What a save of `raw` stores where `current` was: checked, or None when it takes the design away. Nothing is
    saved over a stored design this release cannot read."""
    if raw is None:
        return None
    if current is not None and shown_design(current, ()) is None:
        raise ModelError("design_unreadable", "the stored design cannot be read by this version; it is kept as it is")
    _check_depth(raw)
    _check_shape(raw)
    if home_bytes(raw) > MAX_DESIGN_BYTES:
        raise _invalid(f"a design takes at most {MAX_DESIGN_BYTES // 1024} KB")

    def known(piece_id: str) -> Callable[[Any], Any]:
        def check(button: Any) -> Any:
            if button != "" and (not isinstance(button, str) or button not in buttons):
                raise _invalid(f"piece {piece_id} names a button this control does not have")
            return button

        return check

    return {**raw, "controls": [_with_buttons(piece, known(piece["id"])) for piece in raw["controls"]]}


def shown_design(stored: Any, buttons: Container[str]) -> dict[str, Any] | None:
    """A stored design as the list of controls gives it: a button the control has no more is an empty slot, so what
    is read can always be saved again. None when there is none, or it cannot be read. It shares what it does not
    change with the stored one, which nothing changes in place."""
    if stored is None:
        return None

    def there(button: Any) -> Any:
        return button if isinstance(button, str) and button in buttons else ""

    try:
        _check_shape(stored)
        return {**stored, "controls": [_with_buttons(piece, there) for piece in stored["controls"]]}
    except ModelError:
        return None
