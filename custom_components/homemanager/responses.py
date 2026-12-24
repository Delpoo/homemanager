"""«Did it respond?» (stage 5): after a press, whether the device answered, and the last answers of each button.

Every press of a learned button goes through `RfManager.async_press` or `IrManager.press`: the websocket, the
remotes' Home Assistant entities (so automations and timers), the controls and the diagnostics; every full-state
send of an air goes through `IrManager.send_air` (absolute_remotes.py, «buttons» `power_on`, `power_off` and
`powerful`). Each is announced (SIGNAL_PRESSED, rf_model.py); for a press (not a retry, a repeat or a window
move) `Responses.on_pressed` reads the button's settings (`send_settings.py`) and, unless the method is `none`,
watches for the time they say (`wait_s`):

- `power`: the power sensor's reading just before the send is the base; it responded when a reading rises
  by at least `power_w` W (or falls, or moves either way: `power_direction`).
- `sound`: the background noise is the median of the sound level over the 30 s before the send, each value
  weighted by how long the sensor held it (the plain median when it publishes at a steady pace); it
  responded when a level passes (is above) the noise plus `margin_db`. A microphone gives a level only,
  in dB (`sound_pressure`) or dBFS (ESPHome's `sound_level`), never a frequency: a beep is told by its
  loudness alone. When the sensor publishes less often than every 250 ms the answer says how often it does
  (`interval_ms`, `slow: true`), so the app can warn that a short beep may fall between two readings.
- `both`: power and sound, both.
- `state`: the entity's state changes (to anything but `unknown` or `unavailable`).

The sensors named in any settings are followed all the time (their changes and their reports of the same
value), so the noise before a press is known. A sensor that is unavailable when the send begins gives
`sensor_unavailable` at once. If nothing answered and `on_fail` is `retry`, the button is sent once more
(without a new check) and watched again. A new press of the same control ends a check still running
(`superseded`), so a retry never follows someone else's press. Window moves (`window.py`) are not checked.

Each step is published as the Home Assistant event `homemanager_response` and to the websocket subscription
`remotes/responses/subscribe` (readers): `phase` `listening`, `retrying` and `done` (with `result`). The last
200 answers of each button are kept in `.storage/homemanager.responses`; they go with the button's signal
(a new signal, a deleted button, `remotes/diagnostics/clear`).
"""

from __future__ import annotations

import asyncio
import bisect
from collections.abc import Callable
from copy import deepcopy
from dataclasses import dataclass, field
import logging
import math
from statistics import median
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.event import async_call_later, async_track_state_change_event, async_track_state_report_event
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .errors import ModelError
from .ir import IrManager
from .remotes import _IrStore
from .rf import RfManager
from .rf_model import PRESS, RETRY, SIGNAL_PRESSED, Pressed
from .send_settings import SendSettings

DATA_RESPONSES = f"{DOMAIN}_responses"
EVENT_RESPONSE = "homemanager_response"
STORAGE_KEY = "homemanager.responses"
STORAGE_VERSION = 1
MAX_PER_BUTTON = 200
NOISE_SECONDS = 30
FAST_INTERVAL_MS = 250
# A follower keeps this much: the noise window, the longest wait and a little more.
KEEP_SECONDS = NOISE_SECONDS + 40
MAX_SAMPLES = 4000
SAVE_DELAY_SECONDS = 10
NOT_A_READING = ("unknown", "unavailable", "")
_LOGGER = logging.getLogger(__name__)


def _now() -> float:
    return dt_util.utcnow().timestamp()


def _iso(timestamp: float) -> str:
    return dt_util.utc_from_timestamp(timestamp).isoformat(timespec="milliseconds")


def reading(raw: Any) -> float | None:
    """A sensor state as a number; None when it is not one."""
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    return value if math.isfinite(value) else None


def weighted_median(samples: list[tuple[float, Any]], start: float, end: float) -> float | None:
    """The median of a sensor over [start, end): each value counts for as long as it was held. The value held
    when the window opens counts from its start; readings that are not numbers count for nothing."""
    held: list[tuple[float, float]] = []
    for index, (at, raw) in enumerate(samples):
        until = samples[index + 1][0] if index + 1 < len(samples) else end
        span = min(until, end) - max(at, start)
        if span > 0 and (value := reading(raw)) is not None:
            held.append((value, span))
    if not held:
        return None
    held.sort()
    half, total = sum(span for _, span in held) / 2, 0.0
    for value, span in held:
        total += span
        if total >= half:
            return value
    return held[-1][0]


def publish_interval_ms(samples: list[tuple[float, Any]], start: float, end: float) -> int | None:
    """How often the sensor published (a change or the same value again) between start and end: the median
    gap; None with fewer than two publications."""
    times = [at for at, _ in samples if start <= at <= end]
    gaps = [later - earlier for earlier, later in zip(times, times[1:], strict=False)]
    return round(median(gaps) * 1000) if gaps else None


class _Follower:
    """The readings of one entity: every change and every report of the same value, the last KEEP_SECONDS."""

    def __init__(self, hass: HomeAssistant, entity_id: str) -> None:
        self.entity_id = entity_id
        self.samples: list[tuple[float, Any]] = []
        self.waiters: set[Callable[[], None]] = set()
        if (state := hass.states.get(entity_id)) is not None:
            self.samples.append((state.last_reported_timestamp, state.state))
        self._unsubscribe = [async_track_state_change_event(hass, [entity_id], self._changed),
                             async_track_state_report_event(hass, [entity_id], self._changed)]

    @callback
    def _changed(self, event: Event) -> None:
        state = event.data.get("new_state")
        if state is None:
            self.add(_now(), None)
            return
        # A report of the same value passes the state object itself, which the next report changes: its own
        # time is the event's `last_reported`.
        reported = event.data.get("last_reported")
        self.add(reported.timestamp() if reported is not None else state.last_reported_timestamp, state.state)

    def add(self, at: float, raw: Any) -> None:
        bisect.insort(self.samples, (at, raw), key=lambda sample: sample[0])
        # Keep the value held when the window opens: the last sample before the cut.
        cut = bisect.bisect_left(self.samples, _now() - KEEP_SECONDS, key=lambda sample: sample[0])
        del self.samples[:max(0, cut - 1)]
        del self.samples[:max(0, len(self.samples) - MAX_SAMPLES)]
        for waiter in tuple(self.waiters):
            waiter()

    def at(self, moment: float) -> Any:
        """The value held at that moment (the last sample not after it)."""
        index = bisect.bisect_right(self.samples, moment, key=lambda sample: sample[0])
        return self.samples[index - 1][1] if index else None

    def after(self, moment: float, until: float) -> list[tuple[float, Any]]:
        return [(at, raw) for at, raw in self.samples if moment < at <= until]

    def interval_ms(self, moment: float | None = None) -> int | None:
        end = _now() if moment is None else moment
        return publish_interval_ms(self.samples, end - NOISE_SECONDS, end)

    def close(self) -> None:
        for unsubscribe in self._unsubscribe:
            unsubscribe()
        self.waiters.clear()


@dataclass
class _Check:
    source: str
    remote_id: str
    button_id: str
    began: float
    confirm: dict[str, Any]
    task: asyncio.Task[None] | None = None
    base: dict[str, Any] = field(default_factory=dict)


class Responses:
    """The checks running now, the followed sensors and the saved answers."""

    def __init__(self, hass: HomeAssistant, settings: SendSettings, rf: RfManager, ir: IrManager) -> None:
        self.hass = hass
        self.settings = settings
        self.rf = rf
        self.ir = ir
        self._store = _IrStore(hass, STORAGE_VERSION, STORAGE_KEY, private=True, atomic_writes=True)
        self._data: dict[str, dict[str, Any]] = {}
        self.writable = True
        self._followers: dict[str, _Follower] = {}
        self._checks: dict[str, _Check] = {}
        self.listeners: set[Callable[[dict[str, Any]], None]] = set()
        self._unsubscribe: list[Callable[[], None]] = []

    async def async_load(self) -> None:
        try:
            data = await self._store.async_load()
        except (HomeAssistantError, KeyError, ModelError, NotImplementedError, OSError, TypeError, ValueError):
            _LOGGER.warning("Could not load the saved HomeManager responses")
            self.writable = False
            data = None
        buttons = data.get("buttons") if isinstance(data, dict) else None
        if isinstance(buttons, dict):
            self._data = {key: record for key, record in buttons.items()
                          if isinstance(record, dict) and isinstance(record.get("responses"), list)}
        self._follow()
        self._unsubscribe = [self.settings.subscribe(self._follow), self.rf.async_subscribe(self._library_changed),
                             self.settings.library.subscribe_ir(self._library_changed),
                             self.settings.absolute.subscribe(self._library_changed),
                             async_dispatcher_connect(self.hass, SIGNAL_PRESSED, self.on_pressed)]

    async def async_close(self) -> None:
        for unsubscribe in self._unsubscribe:
            unsubscribe()
        for check in list(self._checks.values()):
            if check.task is not None:
                check.task.cancel()
        await asyncio.gather(*(check.task for check in self._checks.values() if check.task is not None), return_exceptions=True)
        for follower in self._followers.values():
            follower.close()
        self._followers.clear()
        self.listeners.clear()
        if self.writable:
            try:
                await self._store.async_save(self._stored())
            except (HomeAssistantError, ModelError, OSError):
                _LOGGER.warning("Could not save the last HomeManager responses")

    # Followed sensors -----------------------------------------------------------

    @callback
    def _follow(self) -> None:
        wanted = self.settings.watched()
        for entity_id in [entity_id for entity_id in self._followers if entity_id not in wanted]:
            self._followers.pop(entity_id).close()
        for entity_id in wanted - set(self._followers):
            self._followers[entity_id] = _Follower(self.hass, entity_id)

    def _follower(self, entity_id: str) -> _Follower:
        if entity_id not in self._followers:
            self._followers[entity_id] = _Follower(self.hass, entity_id)
        return self._followers[entity_id]

    def sensor_info(self, entity_ids: set[str]) -> dict[str, dict[str, Any]]:
        """How often each sensor publishes now: `{entity_id: {interval_ms, slow}}`."""
        info = {}
        for entity_id in sorted(entity_ids):
            interval = self._follower(entity_id).interval_ms()
            info[entity_id] = {"interval_ms": interval, "slow": interval is None or interval > FAST_INTERVAL_MS}
        return info

    # A press ---------------------------------------------------------------------

    @callback
    def on_pressed(self, pressed: Pressed) -> None:
        """Every send that went out (SIGNAL_PRESSED): a press starts a check; HomeManager's own sends (a retry, a
        repeat, a window move) do not."""
        if pressed.origin != PRESS:
            return
        source, remote_id, button_id = pressed.source, pressed.remote_id, pressed.button_id
        key = f"{source}:{remote_id}"
        self.cancel(source, remote_id)
        confirm = self.settings.confirm_for(source, remote_id, button_id)
        if confirm["method"] == "none":
            return
        check = _Check(source, remote_id, button_id, pressed.began, confirm)
        self._checks[key] = check
        check.task = self.hass.async_create_background_task(self._run(check), f"HomeManager response {key}")

    def cancel(self, source: str, remote_id: str) -> None:
        """Ends the check of a control that is still running: another press came."""
        check = self._checks.pop(f"{source}:{remote_id}", None)
        if check is not None and check.task is not None and not check.task.done():
            check.task.cancel()
            self._publish({**self._head(check), "phase": "done", "result": "superseded"})

    def _head(self, check: _Check) -> dict[str, Any]:
        return {"control_id": self.settings.public_id(check.source, check.remote_id), "source": check.source,
                "remote_id": check.remote_id, "button_id": check.button_id, "at": _iso(check.began),
                "method": check.confirm["method"], "wait_s": check.confirm["wait_s"], "on_fail": check.confirm["on_fail"]}

    async def _run(self, check: _Check) -> None:
        key = f"{check.source}:{check.remote_id}"
        try:
            self._publish({**self._head(check), "phase": "listening"})
            outcome = await self._watch(check.confirm, check.began)
            attempts = 1
            if outcome["result"] == "no_response" and check.confirm["on_fail"] == "retry":
                self._publish({**self._head(check), "phase": "retrying"})
                again = _now()
                try:
                    await self._press_again(check)
                except (HomeAssistantError, ModelError) as error:
                    outcome["retry_error"] = error.code if isinstance(error, ModelError) else "send_failed"
                else:
                    attempts = 2
                    outcome = await self._watch(check.confirm, again)
            answer = {**self._head(check), "phase": "done", **outcome, "attempts": attempts,
                      "warn": outcome["result"] != "responded" and check.confirm["on_fail"] != "none"}
        except asyncio.CancelledError:
            raise
        finally:
            if self._checks.get(key) is check:
                self._checks.pop(key)
        self._remember(check, answer)
        self._publish(answer)

    async def _press_again(self, check: _Check) -> None:
        if check.source == "rf":
            await self.rf.async_press(check.remote_id, check.button_id, origin=RETRY)
        elif check.source == "abs":
            self.settings.absolute.send_again(check.remote_id)
        else:
            self.ir.press(check.remote_id, check.button_id, origin=RETRY)

    async def _watch(self, confirm: dict[str, Any], began: float) -> dict[str, Any]:
        """Watches from `began` for `wait_s` seconds, or until it is clear the device answered."""
        method, wait = confirm["method"], confirm["wait_s"]
        deadline = began + wait
        sensors = {"power": confirm["power_sensor"], "sound": confirm["sound_sensor"], "state": confirm["state_entity"]}
        parts = {"power": ("power",), "sound": ("sound",), "both": ("power", "sound"), "state": ("state",)}[method]
        followers = {part: self._follower(sensors[part]) for part in parts}
        bases = {part: self._base(part, followers[part], confirm, began) for part in parts}
        if any(base is None for base in bases.values()):
            return {"result": "sensor_unavailable", **{part: self._unavailable(part, sensors[part], confirm) for part in parts}}
        wake = asyncio.Event()
        expired = False

        @callback
        def end(*_: Any) -> None:
            nonlocal expired
            expired = True
            wake.set()

        cancel = async_call_later(self.hass, max(0.0, deadline - _now()), end)
        for follower in followers.values():
            follower.waiters.add(wake.set)
        try:
            while True:
                found = {part: self._measure(part, followers[part], confirm, bases[part], began, deadline) for part in parts}
                if all(item["responded"] for item in found.values()) or expired:
                    break
                wake.clear()
                await wake.wait()
        finally:
            cancel()
            for follower in followers.values():
                follower.waiters.discard(wake.set)
        responded = all(item.pop("responded") for item in found.values())
        return {"result": "responded" if responded else "no_response", **found}

    @staticmethod
    def _base(part: str, follower: _Follower, confirm: dict[str, Any], began: float) -> Any:
        if part == "sound":
            return weighted_median(follower.samples, began - NOISE_SECONDS, began)
        raw = follower.at(began)
        if part == "power":
            return reading(raw)
        return None if raw is None else raw

    @staticmethod
    def _unavailable(part: str, sensor: str, confirm: dict[str, Any]) -> dict[str, Any]:
        if part == "power":
            return {"sensor": sensor, "before_w": None, "peak_w": None, "change_w": None, "threshold_w": confirm["power_w"],
                    "direction": confirm["power_direction"]}
        if part == "sound":
            return {"sensor": sensor, "noise_db": None, "peak_db": None, "margin_db": confirm["margin_db"],
                    "threshold_db": None, "interval_ms": None, "slow": True}
        return {"entity": sensor, "before": None, "after": None}

    @staticmethod
    def _measure(part: str, follower: _Follower, confirm: dict[str, Any], base: Any, began: float, deadline: float) -> dict[str, Any]:
        after = follower.after(began, deadline)
        if part == "power":
            direction, threshold = confirm["power_direction"], confirm["power_w"]
            changes = [value - base for _, raw in after if (value := reading(raw)) is not None]
            score = {"rise": lambda change: change, "fall": lambda change: -change, "any": abs}[direction]
            best = max(changes, key=score, default=None)
            return {"responded": best is not None and score(best) >= threshold, "sensor": follower.entity_id,
                    "before_w": base, "peak_w": None if best is None else base + best, "change_w": best,
                    "threshold_w": threshold, "direction": direction}
        if part == "sound":
            levels = [value for _, raw in after if (value := reading(raw)) is not None]
            peak = max(levels, default=None)
            threshold = base + confirm["margin_db"]
            interval = publish_interval_ms(follower.samples, began - NOISE_SECONDS, deadline)
            return {"responded": peak is not None and peak > threshold, "sensor": follower.entity_id, "noise_db": base,
                    "peak_db": peak, "margin_db": confirm["margin_db"], "threshold_db": threshold,
                    "interval_ms": interval, "slow": interval is None or interval > FAST_INTERVAL_MS}
        changed = next((raw for _, raw in after if raw not in NOT_A_READING and raw != base and raw is not None), None)
        return {"responded": changed is not None, "entity": follower.entity_id, "before": base, "after": changed}

    def _publish(self, payload: dict[str, Any]) -> None:
        self.hass.bus.async_fire(EVENT_RESPONSE, payload)
        for listener in tuple(self.listeners):
            listener(deepcopy(payload))

    def subscribe(self, listener: Callable[[dict[str, Any]], None]) -> Callable[[], None]:
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    # Saved answers ---------------------------------------------------------------

    def _remember(self, check: _Check, answer: dict[str, Any]) -> None:
        """Date, method, result and what was measured; the newest first, at most MAX_PER_BUTTON a button."""
        try:
            signal = self.settings.buttons(check.source, check.remote_id).get(check.button_id)
        except ModelError:
            return
        if signal is None:
            return
        row: dict[str, Any] = {"at": answer["at"], "method": answer["method"], "result": answer["result"], "attempts": answer["attempts"]}
        if power := answer.get("power"):
            row.update(power_w=power["peak_w"], power_change_w=power["change_w"])
        if sound := answer.get("sound"):
            row.update(level_db=sound["peak_db"], noise_db=sound["noise_db"], interval_ms=sound["interval_ms"])
        if state := answer.get("state"):
            row.update(value=state["after"])
        key = f"{check.source}:{check.remote_id}:{check.button_id}"
        record = self._data.get(key)
        rows = record["responses"] if record and record.get("fingerprint") == signal else []
        self._data[key] = {"fingerprint": signal, "responses": [row, *rows][:MAX_PER_BUTTON]}
        if self.writable:
            self._store.async_delay_save(self._stored, SAVE_DELAY_SECONDS)

    def _stored(self) -> dict[str, Any]:
        return {"buttons": self._data}

    def list(self, source: str, remote_id: str, button_id: str | None, limit: int) -> list[dict[str, Any]]:
        """The saved answers of a button, or of every button of the control, the newest first."""
        signals = self.settings.buttons(source, remote_id)
        if button_id is not None and button_id not in signals:
            raise ModelError("button_not_found", "unknown button")
        rows = []
        for ident, signal in signals.items():
            record = self._data.get(f"{source}:{remote_id}:{ident}")
            if (button_id is None or ident == button_id) and record and record.get("fingerprint") == signal:
                rows.extend({"button_id": ident, **row} for row in record["responses"])
        rows.sort(key=lambda row: str(row.get("at")), reverse=True)
        return deepcopy(rows[:limit])

    async def async_clear(self, source: str, remote_id: str, button_id: str) -> None:
        """A button's answers go with its signal (`remotes/diagnostics/clear`)."""
        if self._data.pop(f"{source}:{remote_id}:{button_id}", None) is not None and self.writable:
            try:
                await self._store.async_save(self._stored())
            except (HomeAssistantError, ModelError, OSError):
                # Gone from memory now; the delayed save writes it again later.
                _LOGGER.warning("Could not save the HomeManager responses")
                self._store.async_delay_save(self._stored, SAVE_DELAY_SECONDS)

    @callback
    def _library_changed(self) -> None:
        """Answers of a deleted button, or of a signal learned again, are dropped."""
        kept = {}
        for key, record in self._data.items():
            source, remote_id, button_id = key.split(":", 2)
            try:
                signal = self.settings.buttons(source, remote_id).get(button_id)
            except ModelError:
                continue
            if signal is not None and record.get("fingerprint") == signal:
                kept[key] = record
        if kept != self._data:
            self._data = kept
            if self.writable:
                self._store.async_delay_save(self._stored, SAVE_DELAY_SECONDS)
