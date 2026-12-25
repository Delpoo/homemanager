"""Bounded manual learning and playback through ESPHome's native IR proxy."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field
import secrets
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .control_revision import NOT_SENT
from .errors import ModelError
from .ir_model import IrSignal
from .ir_proxy import IrProxy
from .remotes import RemotesLibrary
from .rf_model import PRESS, SIGNAL_PRESSED, Pressed
from .signals import prepare_ir, sample, thumbnail, timestamp

DATA_IR = f"{DOMAIN}_ir"
CAPTURE_SECONDS = 15
CANDIDATE_SECONDS = 120
MAX_CAPTURES = 4
MAX_CANDIDATES = 16
MAX_BATCH = 8
DIAGNOSTIC_SECONDS = 2.5


@dataclass(frozen=True, slots=True)
class _Candidate:
    owner: object
    timings: tuple[int, ...]
    receiver_id: str
    at: str
    expiry: asyncio.TimerHandle
    trials: list[dict[str, Any]] = field(default_factory=list)


class IrManager:
    def __init__(self, hass: HomeAssistant, library: RemotesLibrary) -> None:
        self._hass = hass
        self._library = library
        self._proxy = IrProxy(hass)
        self._captures: dict[str, tuple[object, asyncio.Task[None]]] = {}
        self._candidates: dict[str, _Candidate] = {}
        self._save_lock = asyncio.Lock()
        self._diagnostic_receivers: set[str] = set()
        # Stage 5 (send_settings.py): the backup emitter of a remote or an air, as ("ir" | "abs", id) → emitter.
        self.backup_for: Callable[[str, str], str | None] | None = None

    def devices(self, *, offline: bool = False) -> dict[str, Any]:
        """The emitters and receivers that can be used now. With `offline` (the devices list), also those of
        a disconnected node, marked `online: false`; the others are listed as before."""
        if not offline:
            return self._proxy.devices()
        online, away = self._proxy.devices(), self._proxy.offline_devices()
        return {kind: sorted([*online[kind], *({**row, "online": False} for row in away[kind])],
                             key=lambda row: (str(row["name"]).casefold(), row["id"]))
                for kind in ("receivers", "emitters")}

    def emitter_online(self, emitter_id: str) -> bool:
        return self._proxy.emitter_online(emitter_id)

    def _forget_candidate(self, candidate_id: str) -> None:
        if candidate := self._candidates.pop(candidate_id, None):
            candidate.expiry.cancel()

    @callback
    def start_capture(
        self, owner: object, receiver_id: str, report: Callable[[dict[str, Any]], None], *, batch: bool = False
    ) -> Callable[[], None]:
        if not any(device["id"] == receiver_id for device in self.devices()["receivers"]):
            raise ModelError("ir_receiver_unavailable", "the selected infrared receiver is unavailable")
        if (
            receiver_id in self._captures or receiver_id in self._diagnostic_receivers
            or len(self._captures) >= MAX_CAPTURES
            or any(active_owner is owner for active_owner, _ in self._captures.values())
        ):
            raise ModelError("ir_capture_busy", "an infrared capture is already in progress")

        for candidate_id, candidate in list(self._candidates.items()):
            if candidate.owner is owner:
                self._forget_candidate(candidate_id)
        task = self._hass.async_create_background_task(
            self._capture(owner, receiver_id, report, batch), "HomeManager IR capture", eager_start=False
        )
        self._captures[receiver_id] = (owner, task)
        task.add_done_callback(lambda _: self._captures.pop(receiver_id, None))

        def stop() -> None:
            task.cancel()

        return stop

    async def _capture(self, owner: object, receiver_id: str, report: Callable[[dict[str, Any]], None], batch: bool) -> None:
        try:
            async with asyncio.timeout(CAPTURE_SECONDS + 1 if batch else CAPTURE_SECONDS):
                if batch:
                    blocks = await self._proxy.async_observe(receiver_id, asyncio.Event(), lambda: True,
                                                              CAPTURE_SECONDS, limit=MAX_BATCH, distinct=True)
                else:
                    blocks = [sample(await self._proxy.async_capture(receiver_id), receiver_id)]
        except TimeoutError:
            report({"status": "timeout"})
            return
        except ModelError as error:
            report({"status": "error", "code": error.code})
            return
        if not blocks:
            report({"status": "timeout"})
            return
        candidates = [self._keep_candidate(owner, receiver_id, block, batch) for block in blocks]
        report({"candidates": candidates} if batch else candidates[0])

    def _keep_candidate(self, owner: object, receiver_id: str, block: dict[str, Any], batch: bool) -> dict[str, Any]:
        if len(self._candidates) >= MAX_CANDIDATES:
            self._forget_candidate(next(iter(self._candidates)))
        candidate_id = secrets.token_hex(16)
        loop = asyncio.get_running_loop()
        expiry = loop.call_later(300 if batch else CANDIDATE_SECONDS, self._forget_candidate, candidate_id)
        timings = tuple(block["timings_us"])
        self._candidates[candidate_id] = _Candidate(owner, timings, receiver_id, block["at"], expiry)
        return {"candidate_id": candidate_id, "count": len(timings), "duration_us": sum(map(abs, timings))}

    def _candidate(self, owner: object, candidate_id: str) -> _Candidate:
        candidate = self._candidates.get(candidate_id)
        if candidate is None or candidate.owner is not owner or candidate.expiry.when() <= asyncio.get_running_loop().time():
            raise ModelError("ir_candidate_unavailable", "capture an infrared signal first")
        return candidate

    def candidate_evidence(self, owner: object, candidate_id: str, *, include_trial: bool) -> tuple[dict[str, Any], dict[str, Any] | None]:
        candidate = self._candidate(owner, candidate_id)
        original = sample(candidate.timings, candidate.receiver_id, at=candidate.at)
        if include_trial and candidate.trials:
            trial = candidate.trials[0]
            return original, prepare_ir(candidate.timings, trial["emitter"], trial["settings"], at=trial["at"])
        return original, None

    def _signal(self, owner: object, candidate_id: str, carrier_hz: int, carrier_source: str) -> IrSignal:
        candidate = self._candidate(owner, candidate_id)
        return IrSignal.from_dict({
            "carrier_hz": carrier_hz, "carrier_source": carrier_source, "timings_us": list(candidate.timings)
        })

    def test(self, owner: object, candidate_id: str, emitter_id: str, carrier_hz: int, carrier_source: str) -> dict[str, str]:
        candidate = self._candidate(owner, candidate_id)
        trial = {"id": secrets.token_hex(8), "at": timestamp(), "kind": "send", "status": "error",
                 "emitter": emitter_id, "settings": {"carrier_hz": carrier_hz, "carrier_source": carrier_source}}
        try:
            self._proxy.send(emitter_id, self._signal(owner, candidate_id, carrier_hz, carrier_source))
            trial["status"] = "sent"
        finally:
            candidate.trials[:] = [trial, *candidate.trials[:5]]
        return {"result": "sent"}

    def note_candidate(self, owner: object, candidate_id: str, response: str) -> None:
        trials = self._candidate(owner, candidate_id).trials
        if not trials or trials[0]["status"] != "sent":
            raise ModelError("diagnostic_not_found", "the capture has no successful send to verify")
        trials[0]["response"] = response

    async def async_save(self, owner: object, msg: dict[str, Any]) -> dict[str, str]:
        # Complete the single storage transaction even if its websocket closes
        # while HA is writing the file in its executor.
        task = self._hass.async_create_task(self._async_save(owner, msg), "HomeManager IR save")
        return await asyncio.shield(task)

    async def _async_save(self, owner: object, msg: dict[str, Any]) -> dict[str, str]:
        async with self._save_lock:
            if self._hass.is_stopping:
                raise ModelError("ir_save_failed", "Home Assistant is shutting down")
            remote_id, remote_name = msg.get("remote_id"), msg.get("remote_name")
            if (remote_id is None) == (remote_name is None):
                raise ModelError("invalid_ir", "select an infrared remote or name a new one")
            candidate_id = msg["candidate_id"]
            candidate = self._candidate(owner, candidate_id)
            signal = self._signal(owner, candidate_id, msg["carrier_hz"], msg["carrier_source"])
            emitter_id = msg["emitter_id"]
            if not any(device["id"] == emitter_id for device in self.devices()["emitters"]):
                raise ModelError("ir_emitter_unavailable", "the selected infrared transmitter is unavailable")
            graphic = thumbnail(list(candidate.timings))
            saved_id = await self._library.async_add_ir_button(
                remote_id=remote_id, remote_name=remote_name, button_name=msg["button_name"],
                emitter_id=emitter_id, signal=signal, replace_button=msg.get("button_id"),
                **({"fn": msg["fn"]} if "fn" in msg else {}),
                capture={"node": candidate.receiver_id, "at": candidate.at, "trials": list(candidate.trials),
                         "graphic": {"version": graphic["version"], "levels": graphic["levels"]}},
            )
            self._forget_candidate(candidate_id)
            return {"id": saved_id}

    async def async_create_from(self, owner: object, remote_id: str, base: dict[str, Any], button_id: str,
                                button: dict[str, Any], learned: dict[str, Any]) -> None:
        """Stage 3 · a control without signals becomes infrared: a new remote with this id, the button just
        learned (`learned`: candidate, emitter and carrier, as `remotes/ir/save` takes them) and the rest of
        the control (`base`: name, icon, description and design)."""
        async def commit() -> None:
            async with self._save_lock:
                if self._hass.is_stopping:
                    raise ModelError("ir_save_failed", "Home Assistant is shutting down")
                candidate_id = learned["candidate_id"]
                candidate = self._candidate(owner, candidate_id)
                signal = self._signal(owner, candidate_id, learned["carrier_hz"], learned["carrier_source"])
                emitter_id = learned["emitter_id"]
                if not any(device["id"] == emitter_id for device in self.devices()["emitters"]):
                    raise ModelError("ir_emitter_unavailable", "the selected infrared transmitter is unavailable")
                graphic = thumbnail(list(candidate.timings))
                capture = {"node": candidate.receiver_id, "at": candidate.at, "trials": list(candidate.trials),
                           "graphic": {"version": graphic["version"], "levels": graphic["levels"]}}
                await self._library.async_create_ir_remote(remote_id, {
                    **base, "emitter": emitter_id,
                    "buttons": {button_id: {**button, "signal": signal.as_dict(), "capture": capture}},
                })
                self._forget_candidate(candidate_id)

        await asyncio.shield(self._hass.async_create_task(commit(), "HomeManager IR learn"))

    async def async_edit(self, remote_id: str, button_id: str | None, changes: dict[str, Any] | None,
                         expected: Any = NOT_SENT) -> dict[str, Any] | None:
        async def commit() -> dict[str, Any] | None:
            async with self._save_lock:
                if self._hass.is_stopping:
                    raise ModelError("ir_save_failed", "Home Assistant is shutting down")
                if button_id is not None:
                    result = await self._library.async_edit_ir_button(remote_id, button_id, changes, expected)
                else:
                    result = await self._library.async_edit_ir_remote(remote_id, changes, expected)
                if result is None or expected is NOT_SENT:
                    return result
                # Read before the next save may start: its revision must not answer this one.
                return {**result, "updated_at": self._library.ir_updated_at(remote_id)}

        return await asyncio.shield(self._hass.async_create_task(commit(), "HomeManager IR edit"))

    async def async_put_parts(self, remote_id: str, parts: list[dict[str, Any]], expected: Any = NOT_SENT) -> dict[str, Any]:
        """Stage 5 · the fans and lights of an IR remote for Home Assistant (remotes.py `async_put_ir_parts`)."""
        async def commit() -> dict[str, Any]:
            async with self._save_lock:
                if self._hass.is_stopping:
                    raise ModelError("ir_save_failed", "Home Assistant is shutting down")
                return (await self._library.async_put_ir_parts(remote_id, parts, expected)).public()

        return await asyncio.shield(self._hass.async_create_task(commit(), "HomeManager IR parts"))

    async def async_put_design(self, remote_id: str, design: dict[str, Any] | None, expected: Any = NOT_SENT) -> str | None:
        """The new interface's design of an IR remote (remotes.py `async_put_ir_design`). Answers the revision."""
        async def commit() -> str | None:
            async with self._save_lock:
                if self._hass.is_stopping:
                    raise ModelError("ir_save_failed", "Home Assistant is shutting down")
                await self._library.async_put_ir_design(remote_id, design, expected)
                return self._library.ir_updated_at(remote_id)

        return await asyncio.shield(self._hass.async_create_task(commit(), "HomeManager IR design"))

    async def async_duplicate(self, remote_id: str, name: str, emitter: str | None) -> dict[str, Any]:
        async def commit() -> dict[str, Any]:
            async with self._save_lock:
                if self._hass.is_stopping:
                    raise ModelError("ir_save_failed", "Home Assistant is shutting down")
                return await self._library.async_duplicate_ir_remote(remote_id, name, emitter)

        return await asyncio.shield(self._hass.async_create_task(commit(), "HomeManager IR duplicate"))

    def settings(self, remote_id: str) -> dict[str, Any]:
        remote = self._library.ir_remote(remote_id)
        return {"emitter": remote.emitter, "buttons": {button_id: {"emitter": button.emitter,
                "carrier_hz": button.signal.carrier_hz, "carrier_source": button.signal.carrier_source}
                for button_id, button in remote.buttons.items()}}

    def press(self, remote_id: str, button_id: str, *, origin: str = PRESS) -> dict[str, Any]:
        """Every press of an IR button comes here: the websocket, the button and part entities (so automations
        and timers), the controls and window moves. Answers `{"result": "sent"}`, with `backup: {emitter, reason}`
        when the control's backup emitter sent it because the main one is offline (`unavailable`) or its send
        failed (`failed`). Once sent, it is announced (SIGNAL_PRESSED, rf_model.py) with its `origin`."""
        remote = self._library.ir_remote(remote_id)
        if (button := remote.buttons.get(button_id)) is None:
            raise ModelError("button_not_found", "unknown infrared button")
        backup = self.backup_for("ir", remote_id) if self.backup_for else None
        began = dt_util.utcnow().timestamp()
        result = self._send(button.emitter or remote.emitter, backup, button.signal)
        async_dispatcher_send(self._hass, SIGNAL_PRESSED, Pressed("ir", remote_id, button_id, began, origin))
        return result

    def send_air(self, air_id: str, emitter: str, signal: IrSignal, button_id: str, *, origin: str = PRESS) -> dict[str, Any]:
        """A full-state send of an air (absolute_remotes.py): through its emitter or its backup, as a press, and
        announced as one with `button_id` `power_on`, `power_off` or `powerful`."""
        backup = self.backup_for("abs", air_id) if self.backup_for else None
        began = dt_util.utcnow().timestamp()
        result = self._send(emitter, backup, signal)
        async_dispatcher_send(self._hass, SIGNAL_PRESSED, Pressed("abs", air_id, button_id, began, origin))
        return result

    def _send(self, main: str, backup: str | None, signal: IrSignal) -> dict[str, Any]:
        """Through `main`, or through `backup` when `main` is offline or its send fails."""
        result: dict[str, Any] = {"result": "sent"}
        if backup is not None and backup != main and not self._proxy.emitter_online(main):
            self._proxy.send(backup, signal)
            result["backup"] = {"emitter": backup, "reason": "unavailable"}
            return result
        try:
            self._proxy.send(main, signal)
        except ModelError as error:
            if backup is None or backup == main or error.code != "ir_emitter_unavailable":
                raise
            self._proxy.send(backup, signal)
            result["backup"] = {"emitter": backup, "reason": "failed"}
        return result

    def send_signal(self, emitter: str, signal: IrSignal) -> None:
        self._proxy.send(emitter, signal)

    async def async_import(self, name: str, emitter: str, buttons: list[tuple[str, IrSignal, dict[str, Any]]],
                           remote_id: str | None = None) -> dict[str, Any]:
        async with self._save_lock:
            if self._hass.is_stopping:
                raise ModelError("ir_save_failed", "Home Assistant is shutting down")
            if not any(device["id"] == emitter for device in self.devices()["emitters"]):
                raise ModelError("ir_emitter_unavailable", "the selected infrared emitter is unavailable")
            return await self._library.async_import_ir(name, emitter, buttons, remote_id)

    async def async_diagnose(self, emitter: str, signal: IrSignal, receivers: dict[str, str]) -> dict[str, Any]:
        available = {device["id"] for device in self.devices()["receivers"]}
        for role, receiver in receivers.items():
            if receiver not in available or self._proxy.same_node(emitter, receiver) != (role == "self"):
                raise ModelError("invalid_receiver", "select a receiver on the appropriate node")
            if receiver in self._captures:
                raise ModelError("ir_capture_busy", "finish learning on the selected receiver first")

        armed = False
        self._diagnostic_receivers.update(receivers.values())
        ready = {role: asyncio.Event() for role in receivers}
        tasks = {role: asyncio.create_task(self._proxy.async_observe(receiver, ready[role], lambda: armed, DIAGNOSTIC_SECONDS))
                 for role, receiver in receivers.items()}
        try:
            await asyncio.gather(*(event.wait() for event in ready.values()))
            armed = True
            self._proxy.send(emitter, signal, reserve_seconds=DIAGNOSTIC_SECONDS if receivers else 0)
            observed = await asyncio.gather(*tasks.values(), return_exceptions=True)
        finally:
            for task in tasks.values():
                if not task.done():
                    task.cancel()
            await asyncio.gather(*tasks.values(), return_exceptions=True)
            self._diagnostic_receivers.difference_update(receivers.values())
        return {role: {"receiver": receiver, "status": "indeterminate" if isinstance(blocks, BaseException) else "observed" if blocks else "not_observed",
                       "blocks": [] if isinstance(blocks, BaseException) else blocks}
                for (role, receiver), blocks in zip(receivers.items(), observed, strict=True)}

    async def async_close(self) -> None:
        captures = [task for _, task in self._captures.values()]
        for task in captures:
            task.cancel()
        await asyncio.gather(*captures, return_exceptions=True)
        async with self._save_lock:
            for candidate_id in list(self._candidates):
                self._forget_candidate(candidate_id)
