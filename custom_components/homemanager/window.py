"""A window or curtain to a percentage (stage 5).

A learned control (RF or IR) has no position: HomeManager presses Open (or Close), waits the share of the
control's «opens fully in N s» (`travel_s`, send_settings.py; 18 s when it was never set, as the mockup)
that the move takes, then presses Stop. 0 % and 100 % send no Stop: the motor stops at its end, which also
puts a drifted position right. With no known position, it first closes fully, then opens to the target.
The buttons are the control's ones whose function is `coverPad.open` or `position.up`, `coverPad.close` or
`position.down`, and `coverPad.stop`, unless the request names them.

The position it assumes is saved, as `rf/assume` keeps an RF entity's state, and `remotes/window/assume`
corrects it without sending. While a move runs, the saved position is the end it goes to (where it stops if
Home Assistant restarts before the Stop), and the answer and `remotes/window/state` give the progress; a new
move takes over from where the window is assumed to be. Presses of a move are not checked by «Did it
respond?» (a retry would move the window again), and a check still running on the control ends.

A press of the window's Open, Close or Stop from anywhere else (the panel, a Home Assistant entity, an
automation; SIGNAL_PRESSED with origin `press`) is followed too, and takes over a move under way, whose Stop
then never comes: Stop freezes the window where it is assumed to be, Open and Close run it to the end over the
travel time (a Stop pressed before that freezes it on the way). Each position it assumes, the target of a move
or where a manual press leaves it, is announced (SIGNAL_WINDOW: source, remote id, position) for the symbols'
assumed state (state_source.py).

A cover of Home Assistant is moved with `cover.set_cover_position`, run with the context of the person
who asked; Home Assistant knows its position.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
import logging
import time
from typing import Any

import voluptuous as vol

from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, ServiceNotFound, Unauthorized
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .controls import control_key
from .errors import ModelError
from .ir import IrManager
from .responses import Responses
from .rf import RfManager
from .rf_model import PRESS, SIGNAL_PRESSED, SIGNAL_WINDOW, WINDOW, Pressed
from .send_settings import SendSettings

DATA_WINDOW = f"{DOMAIN}_window"
DEFAULT_TRAVEL_S = 18
COVER_SET_POSITION = 4  # CoverEntityFeature.SET_POSITION
FUNCTIONS = {"open": ("coverPad.open", "position.up"), "close": ("coverPad.close", "position.down"), "stop": ("coverPad.stop",)}
_LOGGER = logging.getLogger(__name__)


def _now() -> float:
    return time.monotonic()


def _stamp() -> str:
    return dt_util.utcnow().isoformat(timespec="milliseconds")


@dataclass(frozen=True, slots=True)
class _Leg:
    """One press of Open or Close: from where, to where, for how long, and whether Stop ends it."""

    direction: str
    start: int
    end: int
    seconds: float
    stop: bool


@dataclass
class _Move:
    legs: tuple[_Leg, ...]
    buttons: dict[str, str]
    leg: int = 0
    began: float = 0.0
    task: asyncio.Task[None] | None = None

    def where(self) -> int:
        """Where the window is assumed to be now."""
        leg = self.legs[self.leg]
        share = 1.0 if leg.seconds <= 0 else min(1.0, max(0.0, (_now() - self.began) / leg.seconds))
        return round(leg.start + (leg.end - leg.start) * share)

    def public(self) -> dict[str, Any]:
        leg = self.legs[self.leg]
        left = max(0.0, leg.seconds - (_now() - self.began))
        return {"direction": leg.direction, "to": self.legs[-1].end, "position": self.where(),
                "seconds_left": round(left + sum(item.seconds for item in self.legs[self.leg + 1:]), 1)}


class WindowMover:
    def __init__(self, hass: HomeAssistant, settings: SendSettings, rf: RfManager, ir: IrManager, responses: Responses) -> None:
        self.hass = hass
        self.settings = settings
        self.rf = rf
        self.ir = ir
        self.responses = responses
        self._moves: dict[str, _Move] = {}
        # The buttons named by the last move of each control, for the presses it follows.
        self._given: dict[str, dict[str, str]] = {}
        self._manual: set[asyncio.Task[None]] = set()
        self._unsubscribe = async_dispatcher_connect(hass, SIGNAL_PRESSED, self._pressed)

    async def async_close(self) -> None:
        self._unsubscribe()
        tasks = [move.task for move in self._moves.values() if move.task is not None] + list(self._manual)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self._moves.clear()

    def _announce(self, source: str, remote_id: str, position: int | None) -> None:
        if position is not None:
            async_dispatcher_send(self.hass, SIGNAL_WINDOW, source, remote_id, position)

    # The buttons ----------------------------------------------------------------

    def _buttons(self, source: str, remote_id: str, given: dict[str, str]) -> dict[str, str]:
        if source not in ("rf", "ir"):
            raise ModelError("window_buttons_unknown", "only a learned control moves a window")
        if source == "rf":
            functions = {button_id: button.fn for button_id, button in self.rf.library.get(remote_id).buttons.items()}
        else:
            functions = {button_id: button.fn for button_id, button in self.settings.library.ir_remote(remote_id).buttons.items()}
        found = {}
        for role, names in FUNCTIONS.items():
            if role in given:
                if given[role] not in functions:
                    raise ModelError("button_not_found", f"the control has no button {given[role]}")
                found[role] = given[role]
                continue
            match = next((button_id for name in names for button_id, fn in functions.items() if fn == name), None)
            if match is not None:
                found[role] = match
        missing = [role for role in ("open", "close", "stop") if role not in found]
        if missing:
            raise ModelError("window_buttons_unknown", f"the control has no {', '.join(missing)} button for a window")
        return found

    # Where it is -------------------------------------------------------------------

    def _where(self, key: str, source: str, remote_id: str) -> int | None:
        if (move := self._moves.get(key)) is not None:
            return move.where()
        stored = self.settings.position(source, remote_id)
        return stored["position"] if stored else None

    def state(self, control_id: str | None) -> list[dict[str, Any]]:
        """The assumed position of each window HomeManager moved (or of one control), and the move under way."""
        if control_id is not None:
            keys = [control_key(*self.settings.backing(control_id))]
        else:
            keys = sorted({*self.settings._data["positions"], *self._moves})  # noqa: SLF001 - same feature
        rows = []
        for key in keys:
            source, remote_id = key.split(":", 1)
            stored = self.settings.position(source, remote_id)
            move = self._moves.get(key)
            rows.append({"control_id": self.settings.public_id(source, remote_id),
                         "position": move.where() if move else (stored or {}).get("position"),
                         "at": (stored or {}).get("at"), "moving": move.public() if move else None,
                         "travel_s": self.settings.travel_for(source, remote_id) or DEFAULT_TRAVEL_S})
        return rows

    async def async_assume(self, control_id: str, position: int) -> None:
        """Corrects the assumed position; nothing is sent."""
        source, remote_id = self.settings.backing(control_id)
        if control_key(source, remote_id) in self._moves:
            raise ModelError("window_moving", "the window is moving; correct it when it stops")
        await self.settings.async_set_position(source, remote_id, {"position": position, "at": _stamp()})
        self._announce(source, remote_id, position)

    # Presses from anywhere else ----------------------------------------------------------

    @callback
    def _pressed(self, pressed: Pressed) -> None:
        """Open, Close or Stop of a window pressed by someone (not by a move): it takes over."""
        if pressed.origin != PRESS or pressed.source not in ("rf", "ir"):
            return
        key = control_key(pressed.source, pressed.remote_id)
        try:
            roles = self._buttons(pressed.source, pressed.remote_id, self._given.get(key, {}))
        except ModelError:
            return
        role = next((name for name, button in roles.items() if button == pressed.button_id), None)
        if role is None:
            return
        # Taken over at once, so a Stop of the move cannot come after this press.
        move = self._moves.pop(key, None)
        if move is not None and move.task is not None:
            move.task.cancel()
        where = move.where() if move is not None else self._stored(pressed.source, pressed.remote_id)
        task = self.hass.async_create_background_task(
            self._async_follow(key, pressed.source, pressed.remote_id, role, roles, where, moving=move is not None),
            f"HomeManager window press {key}")
        self._manual.add(task)
        task.add_done_callback(self._manual.discard)

    def _stored(self, source: str, remote_id: str) -> int | None:
        stored = self.settings.position(source, remote_id)
        return stored["position"] if stored else None

    async def _async_follow(self, key: str, source: str, remote_id: str, role: str, roles: dict[str, str],
                            where: int | None, *, moving: bool) -> None:
        try:
            if role == "stop":
                # Frozen where it is assumed to be; a Stop of a window at rest changes nothing.
                if moving and where is not None:
                    await self.settings.async_set_position(source, remote_id, {"position": where, "at": _stamp()})
                    self._announce(source, remote_id, where)
                return
            end = 100 if role == "open" else 0
            start = where if where is not None else 100 - end
            travel = self.settings.travel_for(source, remote_id) or DEFAULT_TRAVEL_S
            move = _Move((_Leg(role, start, end, abs(end - start) / 100 * travel, False),), roles, began=_now())
            self._moves[key] = move
            await self.settings.async_set_position(source, remote_id, {"position": end, "at": _stamp()})
            # Another press may have taken over while the position was saved.
            if self._moves.get(key) is move:
                self._announce(source, remote_id, end)
                move.task = self.hass.async_create_background_task(self._run(key, source, remote_id, move), f"HomeManager window {key}")
        except (HomeAssistantError, ModelError):
            _LOGGER.warning("Could not follow a press of the window %s", key)

    # Moving a learned control ---------------------------------------------------------

    def _plan(self, start: int | None, target: int, travel: float) -> tuple[_Leg, ...]:
        def leg(direction: str, origin: int, end: int) -> _Leg:
            return _Leg(direction, origin, end, abs(end - origin) / 100 * travel, end not in (0, 100))

        if start is None:
            if target in (0, 100):
                # Unknown: the whole travel, to the end.
                return (_Leg("open" if target == 100 else "close", 0 if target == 100 else 100, target, travel, False),)
            return (_Leg("close", 100, 0, travel, False), leg("open", 0, target))
        return (leg("open" if target > start else "close", start, target),)

    async def async_move(self, control_id: str, position: int, given: dict[str, str]) -> dict[str, Any]:
        source, remote_id = self.settings.backing(control_id)
        key = control_key(source, remote_id)
        buttons = self._buttons(source, remote_id, given)
        if given:
            self._given[key] = dict(given)
        travel = self.settings.travel_for(source, remote_id) or DEFAULT_TRAVEL_S
        start = self._where(key, source, remote_id)
        moving = key in self._moves
        if start == position and not moving:
            return {"result": "unchanged", "from": start, "to": position}
        legs = self._plan(start, position, travel)
        previous = self._moves.pop(key, None)
        if previous is not None and previous.task is not None:
            previous.task.cancel()
        self.responses.cancel(source, remote_id)
        if start == position:
            # It was moving and is assumed to be there now: stop it there.
            sent = await self._press(source, remote_id, buttons["stop"])
            await self.settings.async_set_position(source, remote_id, {"position": position, "at": _stamp()})
            self._announce(source, remote_id, position)
            return {**sent, "via": source, "from": start, "to": position, "direction": None, "seconds": 0, "stop": True,
                    "calibrating": False}
        sent = await self._press(source, remote_id, buttons[legs[0].direction])
        move = _Move(legs, buttons, began=_now())
        self._moves[key] = move
        # Saved as the end it runs to: where it stops if the Stop never comes.
        await self.settings.async_set_position(source, remote_id, {"position": 100 if legs[-1].direction == "open" else 0,
                                                                   "at": _stamp()})
        # A press from elsewhere may have taken over while the position was saved: then no Stop follows it.
        if self._moves.get(key) is move:
            # Its symbols take the target now, as a press would.
            self._announce(source, remote_id, position)
            move.task = self.hass.async_create_background_task(self._run(key, source, remote_id, move), f"HomeManager window {key}")
        return {**sent, "via": source, "from": start, "to": position, "direction": legs[0].direction,
                "seconds": round(sum(leg.seconds for leg in legs), 1), "stop": legs[-1].stop, "calibrating": len(legs) > 1}

    async def _press(self, source: str, remote_id: str, button_id: str) -> dict[str, Any]:
        if source == "rf":
            return await self.rf.async_press(remote_id, button_id, origin=WINDOW)
        return self.ir.press(remote_id, button_id, origin=WINDOW)

    async def _run(self, key: str, source: str, remote_id: str, move: _Move) -> None:
        end: int | None = move.legs[-1].end
        try:
            for index, leg in enumerate(move.legs):
                if index:
                    await self._press(source, remote_id, move.buttons[leg.direction])
                    move.leg, move.began = index, _now()
                await asyncio.sleep(leg.seconds)
                if leg.stop:
                    await self._press(source, remote_id, move.buttons["stop"])
        except asyncio.CancelledError:
            # Another move took over; it saves the position.
            raise
        except (HomeAssistantError, ModelError):
            # A press that failed: the window runs to the end of the leg it is on.
            leg = move.legs[move.leg]
            end = 100 if leg.direction == "open" else 0
            _LOGGER.warning("A window move of %s could not finish; assuming it ran to the end", key)
        if self._moves.get(key) is move:
            self._moves.pop(key)
            try:
                await self.settings.async_set_position(source, remote_id, {"position": end, "at": _stamp()})
            except (HomeAssistantError, ModelError):
                _LOGGER.warning("Could not save the position of %s", key)
            if end != move.legs[-1].end:
                self._announce(source, remote_id, end)

    # A cover of Home Assistant ------------------------------------------------------

    async def async_move_cover(self, entity_id: str, position: int, context: Context | None) -> dict[str, Any]:
        state = self.hass.states.get(entity_id)
        if not entity_id.startswith("cover.") or state is None:
            raise ModelError("entity_not_found", "Home Assistant has no such cover")
        if not int(state.attributes.get("supported_features") or 0) & COVER_SET_POSITION:
            raise ModelError("cover_no_position", "this cover cannot go to a position")
        try:
            await self.hass.services.async_call("cover", "set_cover_position", {"position": position}, blocking=True,
                                                context=context, target={"entity_id": entity_id})
        except Unauthorized:
            raise ModelError("ha_unauthorized", "Home Assistant does not let this person run that action") from None
        except ServiceNotFound:
            raise ModelError("unknown_service", "Home Assistant has no such action") from None
        except vol.Invalid:
            raise ModelError("invalid_ha_command", "Home Assistant does not accept this position") from None
        except HomeAssistantError:
            raise ModelError("ha_command_failed", "Home Assistant could not run the action") from None
        return {"result": "sent", "via": "ha", "to": position}
