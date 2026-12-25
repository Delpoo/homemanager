"""RF remote manager: stores remotes and buttons, sends and captures codes.

Transmitters are ESPHome devices running the HomeManager RF package
(esphome/homemanager-rf.yaml), which exposes two device actions:

- `homemanager_rf_send(code, protocol, pulse_length, repeats, wait_us)`;
- `homemanager_rf_capture(seconds)`, after which the device fires
  `esphome.homemanager_rf_raw` events carrying the raw receiver timings.

No helper, script or template is involved: the remote's own settings say which
transmitter, protocol, pulse length, repeats and frame wait to use. Codes stay
in this process and in .storage; browsers only get names and fingerprints.
A press is reported as "sent", never as a confirmed physical state.

Echo: around each press, the receivers with the package (the transmitter
itself included) listen for a moment. Hearing the same code back shows the
signal went out on air; it never shows that the device received it or changed.
The result is published on the remote's entities as `homemanager_on_air`.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
import logging
import secrets
import time
from typing import Any

from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.loader import async_get_integration
from homeassistant.util import dt as dt_util
from homeassistant.util.file import WriteError
from homeassistant.util.json import SerializationError

from .const import DOMAIN
from .control_design import replaced_design
from .control_revision import NOT_SENT, ControlConflict, check, stamp
from .model import ModelError
from .piece_look import wanted_ids
from .rf_codec import decode, is_static, summarize
from .rf_model import (DEFAULTS, ID, MAX_REMOTES, PRESS, SIGNAL_PRESSED, Library, Pressed, Remote, fingerprint, migrate_remote_v1,
                       validate_layout)
from .signals import prepare_rf, sample

_LOGGER = logging.getLogger(__name__)

RF_STORAGE_KEY = "homemanager.rf"
RF_STORAGE_VERSION = 2
SEND_ACTION = "homemanager_rf_send"
CAPTURE_ACTION = "homemanager_rf_capture"
RAW_EVENT = "esphome.homemanager_rf_raw"
PACKAGE = "github://Delpoo/homemanager/esphome/homemanager-rf.yaml"
MAX_CAPTURE_SECONDS = 60
MAX_TIMINGS = 2000
# Receptions further apart than this are separate presses of the button.
BURST_GAP_SECONDS = 0.3
# A code is trusted once it arrives this many times in one press, or in two
# separate presses: either way it is not a partial or noisy read.
CONFIRM_FRAMES = 3
CANDIDATE_TTL_SECONDS = 15 * 60
# Undecodable receptions are reported at most this often.
NOISE_INTERVAL_SECONDS = 0.5
# Receiver hiss is reported at most this often: it changes nothing on screen.
STATIC_INTERVAL_SECONDS = 5
# Echo of a press: receivers listen this long (the device closes its window by
# itself), and the echo is awaited this long after the transmission ends.
ECHO_WINDOW_SECONDS = 3
ECHO_WAIT_SECONDS = 1.5
# A receiver that does not open its window in time is skipped, not awaited.
ECHO_OPEN_TIMEOUT_SECONDS = 1.0


def _now() -> float:
    return time.monotonic()


def entry_online(entry: ConfigEntry) -> bool:
    """Whether an ESPHome node is connected. Its config entry stays loaded while the device is away, so the
    entry's state is not enough: ESPHome's runtime data says whether the API connection is up."""
    if entry.state is not ConfigEntryState.LOADED:
        return False
    return getattr(getattr(entry, "runtime_data", None), "available", True) is not False


@dataclass(frozen=True, slots=True)
class Sent:
    """How a press went out: the node that sent it, and why the backup sent it instead of the main one."""

    emitter: str
    backup_reason: str | None = None

    def answer(self) -> dict[str, Any]:
        """`{"result": "sent"}`, plus `backup: {emitter, reason}` when the backup emitter sent it."""
        if self.backup_reason is None:
            return {"result": "sent"}
        return {"result": "sent", "backup": {"emitter": self.emitter, "reason": self.backup_reason}}


@dataclass
class Candidate:
    """A code heard during a capture. Its id is what the browser sees."""

    candidate_id: str
    transmitter: str
    protocol: int
    bits: str
    pulses: list[int] = field(default_factory=list)
    frames: int = 0
    bursts: int = 0
    # Frames of the current press and of the press with the most frames.
    burst_frames: int = 0
    best_burst: int = 0
    last_seen: float = 0.0
    observation: dict[str, Any] | None = None
    trials: list[dict[str, Any]] = field(default_factory=list)
    pending_trials: set[asyncio.Event] = field(default_factory=set)

    @property
    def pulse_us(self) -> int:
        ordered = sorted(self.pulses)
        return int(round(ordered[len(ordered) // 2] / 10) * 10)

    @property
    def confirmed_by(self) -> str | None:
        if self.best_burst >= CONFIRM_FRAMES:
            return "frames"
        if self.bursts >= 2:
            return "presses"
        return None

    def public(self, known: list[str]) -> dict[str, Any]:
        return {
            "candidate_id": self.candidate_id,
            "transmitter": self.transmitter,
            "protocol": self.protocol,
            "nbits": len(self.bits),
            "pulse_us": self.pulse_us,
            "frames": self.frames,
            "bursts": self.bursts,
            "burst_frames": self.burst_frames,
            "confirmed": self.confirmed_by is not None,
            "confirmed_by": self.confirmed_by,
            "fingerprint": fingerprint(self.bits),
            "known_as": known,
        }


def _content(remote: Remote) -> dict[str, Any]:
    """A remote's stored record without its revision."""
    data = remote.as_dict()
    data.pop("updated_at", None)
    return data


class _RfStore(Store[dict[str, Any]]):
    async def _async_migrate_func(self, old_major_version: int, old_minor_version: int, old_data: dict[str, Any]) -> dict[str, Any]:
        if old_major_version >= 2:
            return old_data
        # 0.4: button functions become parts with roles (same entities).
        light = "Luz" if str(self.hass.config.language).startswith("es") else "Light"
        remotes = {}
        for remote_id, raw in (old_data.get("remotes") or {}).items():
            try:
                remotes[remote_id] = migrate_remote_v1(raw, light)
            except (KeyError, TypeError, ValueError, AttributeError):
                _LOGGER.error("Could not migrate stored RF remote %s; it is kept as it was", remote_id)
                remotes[remote_id] = raw
        return {"remotes": remotes, "default_receiver": None}

    async def _async_write_data(self, data: dict[str, Any]) -> None:
        # The HA store logs these errors and returns by default: the save would answer success and be gone at the
        # next restart. Raised here, `_commit` puts the library back as it was.
        try:
            await super()._async_write_data(data)
        except (OSError, SerializationError, WriteError):
            raise ModelError("rf_save_failed", "could not save the RF library") from None


class _Echo:
    """Listens for one transmitted code on the receivers' raw events."""

    def __init__(self, manager: RfManager, code: str, receivers: dict[str, str]) -> None:
        self.manager = manager
        self.code = code
        # Device registry id -> name of each receiver that may hear it.
        self.receivers = receivers
        self.listening = False
        self.heard = False
        self.heard_by: str | None = None
        self._heard = asyncio.Event()
        self._unlisten = manager.hass.bus.async_listen(RAW_EVENT, self._received)

    @callback
    def _received(self, event: Event) -> None:
        device_id = event.data.get("device_id")
        if self._heard.is_set() or (device_id is not None and device_id not in self.receivers):
            return
        # Without a device id (older ESPHome) the only receiver listening is the one.
        name = self.receivers.get(device_id) if device_id is not None else (next(iter(self.receivers.values())) if len(self.receivers) == 1 else None)
        try:
            timings = [int(value) for value in str(event.data.get("timings", "")).split(",")[:MAX_TIMINGS] if value.strip()]
        except ValueError:
            return
        if any(frame.bits == self.code for frame in decode(timings)):
            self.heard = True
            self.heard_by = name
            self._heard.set()

    def cancel(self) -> None:
        self._unlisten()

    async def finish(self, remote_id: str) -> None:
        try:
            if self.listening:
                try:
                    async with asyncio.timeout(ECHO_WAIT_SECONDS):
                        await self._heard.wait()
                except TimeoutError:
                    pass
        finally:
            self._unlisten()
        result = "heard" if self.heard else "not_heard" if self.listening else "unverified"
        self.manager._report_echo(remote_id, result, self.heard_by)  # noqa: SLF001 - same module


class RfManager:
    """Event-loop only, like HomeManagerStore."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store = _RfStore(hass, RF_STORAGE_VERSION, RF_STORAGE_KEY, atomic_writes=True)
        self.library = Library()
        # One change of the library at a time, from the check of its revision to the end of its write.
        self._changing = asyncio.Lock()
        self._locks: dict[str, asyncio.Lock] = {}
        self._candidates: dict[str, Candidate] = {}
        self._unknown_samples: dict[str, tuple[float, dict[str, Any]]] = {}
        self._listeners: set[Callable[[], None]] = set()
        # Entities built from remotes (rf_entity.py), by unique id.
        self.entities: dict[str, Any] = {}
        # Nodes in a learning capture: an echo must not shorten their window.
        self._learning: dict[str, int] = {}
        # Last echo of each remote: {"at", "result": heard|not_heard|unverified, "by"}.
        self.echoes: dict[str, dict[str, Any]] = {}
        self._echo_tasks: set[asyncio.Task[None]] = set()
        self.on_learned: Callable[[str, str, str, Candidate], None] | None = None
        # Stage 5 (send_settings.py): the backup node of a remote, as ("rf", remote id) → node.
        self.backup_for: Callable[[str, str], str | None] | None = None

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        for remote_id, raw in (data.get("remotes") or {}).items():
            try:
                self.library.remotes[remote_id] = Remote.from_dict(remote_id, raw)
            except (KeyError, TypeError, ValueError, AttributeError, ModelError):
                self.library.unreadable[remote_id] = raw
                _LOGGER.error("Ignoring unreadable stored RF remote %s; its record is kept as it is", remote_id)
        try:
            self.library.set_default_receiver(data.get("default_receiver"))
        except ModelError:
            self.library.default_receiver = None
        kept = data.get("had_no_revision")
        self.library.had_no_revision = {item for item in kept if isinstance(item, str) and ID.fullmatch(item)} if isinstance(kept, list) else set()

    async def _commit(self, change: Callable[[], Any]) -> Any:
        """Applies a change and persists it, restoring the previous state on failure.
        Every remote whose stored record changed gets a new `updated_at`.
        A change waits for the one being written: undoing a failed write must not undo the next change too, and
        a revision that was never stored must not refuse it. What the caller reads right after belongs to its
        own change: nothing else runs until the caller waits for something."""
        async with self._changing:
            before = self.library.copy()
            try:
                result = change()
                for remote_id, remote in self.library.remotes.items():
                    previous = before.remotes.get(remote_id)
                    if previous is None or _content(previous) != _content(remote):
                        remote.updated_at = stamp(previous.updated_at if previous else remote.updated_at)
                for remote_id, previous in before.remotes.items():
                    remote = self.library.remotes.get(remote_id)
                    if previous.updated_at is None and (remote is None or remote.updated_at is not None):
                        self.library.had_no_revision.add(remote_id)
                await self._store.async_save(self.library.as_dict())
            except Exception:
                self.library = before
                raise
            for listener in list(self._listeners):
                listener()
            return result

    @property
    def subscriber_count(self) -> int:
        return len(self._listeners)

    @callback
    def async_subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        self._listeners.add(listener)
        return lambda: self._listeners.discard(listener)

    # Transmitters and ESPHome devices -------------------------------------

    def transmitters(self) -> list[dict[str, Any]]:
        """ESPHome devices that expose the HomeManager send action. A disconnected node keeps its actions
        registered, as ESPHome does: it stays in the list with `online: false` and sends nothing."""
        found = []
        for service in sorted(self.hass.services.async_services_for_domain("esphome")):
            if not service.endswith(f"_{SEND_ACTION}"):
                continue
            node = service[: -len(SEND_ACTION) - 1]
            device = self._device(node)
            found.append(
                {
                    "id": node,
                    "name": (device.name_by_user or device.name) if device else node,
                    "device_id": device.id if device else None,
                    "can_capture": self.hass.services.has_service("esphome", f"{node}_{CAPTURE_ACTION}"),
                    "online": not self.node_offline(node),
                }
            )
        return found

    async def async_devices(self) -> dict[str, Any]:
        """Every ESPHome device, with or without the package, for the setup page."""
        registry = dr.async_get(self.hass)
        devices = []
        for entry in self.hass.config_entries.async_entries("esphome"):
            node = str(entry.data.get("device_name") or "").replace("-", "_")
            if not node:
                continue
            found = dr.async_entries_for_config_entry(registry, entry.entry_id)
            device = found[0] if found else None
            devices.append(
                {
                    "id": node,
                    "name": (device.name_by_user or device.name) if device and (device.name_by_user or device.name) else entry.title or node,
                    "device_id": device.id if device else None,
                    "manufacturer": device.manufacturer if device else None,
                    "model": device.model if device else None,
                    "online": entry_online(entry),
                    "has_package": self.hass.services.has_service("esphome", f"{node}_{SEND_ACTION}"),
                    "can_capture": self.hass.services.has_service("esphome", f"{node}_{CAPTURE_ACTION}"),
                }
            )
        devices.sort(key=lambda item: (not item["has_package"], str(item["name"]).lower()))
        integration = await async_get_integration(self.hass, DOMAIN)
        return {
            "devices": devices,
            "default_receiver": self.library.default_receiver,
            "package": f"{PACKAGE}@v{integration.version}" if integration.version else f"{PACKAGE}@main",
            "builder_url": self._builder_url(),
        }

    def _builder_url(self) -> str | None:
        """Ingress path of the ESPHome Builder app, when Supervisor runs it."""
        if "hassio" not in self.hass.config.components:
            return None
        try:
            from homeassistant.components.hassio import get_addons_list  # noqa: PLC0415

            addons = get_addons_list(self.hass)
        except Exception:  # noqa: BLE001 - Supervisor not ready or API changed
            return None
        slugs = sorted((addon.get("state") != "started", str(addon.get("slug"))) for addon in addons if "esphome" in str(addon.get("slug", "")))
        return f"/hassio/ingress/{slugs[0][1]}" if slugs else None

    def _entry(self, node: str) -> ConfigEntry | None:
        for entry in self.hass.config_entries.async_entries("esphome"):
            if str(entry.data.get("device_name", "")).replace("-", "_") == node:
                return entry
        return None

    def _device(self, node: str) -> dr.DeviceEntry | None:
        entry = self._entry(node)
        if entry is None:
            return None
        devices = dr.async_entries_for_config_entry(dr.async_get(self.hass), entry.entry_id)
        return devices[0] if devices else None

    def node_offline(self, node: str) -> bool:
        """Whether ESPHome says the node is disconnected (its runtime data, while the entry stays loaded).
        A node HomeManager knows nothing more about is not called offline: only its action tells."""
        entry = self._entry(node)
        return entry is not None and getattr(getattr(entry, "runtime_data", None), "available", None) is False

    def node_name(self, node: str) -> str:
        device = self._device(node)
        return (device.name_by_user or device.name or node) if device else node

    def _require(self, node: str, action: str) -> None:
        if not self.hass.services.has_service("esphome", f"{node}_{action}"):
            raise ModelError("transmitter_unavailable", f"{node} does not expose {action}; install the HomeManager RF package on it")

    async def async_set_default_receiver(self, node: str | None) -> None:
        await self._commit(lambda: self.library.set_default_receiver(node))

    # Library ------------------------------------------------------------

    def _check(self, remote_id: str | None, expected: Any) -> None:
        """Before anything else of a change: a remote deleted since it was read is a conflict too
        (`updated_at:null`); without a revision it stays `remote_not_found`. A null for a remote that is not there
        creates it, unless it is one that was read with `updated_at: null`: then it was deleted since."""
        current = self.library.remotes.get(remote_id) if remote_id is not None else None
        if expected is None and current is None and remote_id in self.library.had_no_revision:
            raise ControlConflict(None)
        check(expected, current.updated_at if current else None)

    async def async_put_remote(self, remote_id: str | None, raw: dict[str, Any], expected: Any = NOT_SENT) -> Remote:
        def change() -> Remote:
            self._check(remote_id, expected)
            return self.library.put_remote(remote_id, raw)

        return await self._commit(change)

    async def async_duplicate_remote(self, remote_id: str, name: str, transmitter: str | None) -> Remote:
        return await self._commit(lambda: self.library.duplicate(remote_id, name, transmitter))

    async def async_delete_remote(self, remote_id: str, expected: Any = NOT_SENT) -> None:
        def change() -> None:
            self._check(remote_id, expected)
            self.library.get(remote_id)
            del self.library.remotes[remote_id]

        await self._commit(change)

    async def async_put_button(
        self, remote_id: str, button_id: str | None, raw: dict[str, Any], candidate_id: str | None, code: str | None, role: dict[str, Any] | None = None,
        expected: Any = NOT_SENT,
    ) -> dict[str, Any]:
        candidate: Candidate | None = None

        def change() -> Any:
            nonlocal candidate
            self._check(remote_id, expected)
            remote = self.library.get(remote_id)
            if candidate_id is None:
                return remote.put_button(button_id, raw, code, role)
            candidate = self._candidate(candidate_id)
            if candidate.protocol != remote.protocol:
                raise ModelError("invalid_code", "the captured code uses another protocol than this remote")
            return remote.put_button(button_id, raw, candidate.bits, role)

        button = await self._commit(change)
        if candidate is not None and self.on_learned is not None:
            self.on_learned(remote_id, button.button_id, fingerprint(button.code), candidate)
        return button.public()

    async def async_create_from(self, remote_id: str, base: dict[str, Any], button_id: str, button: dict[str, Any],
                                candidate_id: str, settings: dict[str, Any]) -> Remote:
        """Stage 3 · a control without signals becomes RF: a new remote with this id, measured from the
        capture (protocol, length and pulse), the button just learned and the rest of the control (`base`:
        name, icon, description and design). `settings` may choose the transmitter, pulse, repeats and wait."""
        candidate = self._candidate(candidate_id)

        def change() -> Remote:
            self.library.check_unreadable(remote_id)
            if remote_id in self.library.remotes:
                raise ModelError("invalid_rf", "that remote id is taken")
            if len(self.library.taken_ids()) >= MAX_REMOTES:
                raise ModelError("too_many_remotes", f"at most {MAX_REMOTES} remotes")
            remote = Remote.from_dict(remote_id, {
                **base,
                "transmitter": settings.get("transmitter", candidate.transmitter),
                "protocol": candidate.protocol,
                "nbits": len(candidate.bits),
                "pulse_us": settings.get("pulse_us", candidate.pulse_us),
                "repeats": settings.get("repeats", DEFAULTS["repeats"]),
                "wait_us": settings.get("wait_us", DEFAULTS["wait_us"]),
                "measured_pulse_us": candidate.pulse_us,
                "buttons": {button_id: {**button, "code": candidate.bits}},
                "parts": {},
            })
            self.library.remotes[remote_id] = remote
            return remote

        remote = await self._commit(change)
        if self.on_learned is not None:
            self.on_learned(remote_id, button_id, fingerprint(candidate.bits), candidate)
        return remote

    async def async_delete_button(self, remote_id: str, button_id: str, expected: Any = NOT_SENT) -> None:
        def change() -> None:
            self._check(remote_id, expected)
            self.library.get(remote_id).delete_button(button_id)

        await self._commit(change)

    async def async_put_parts(self, remote_id: str, parts: list[dict[str, Any]], expected: Any = NOT_SENT) -> dict[str, Any]:
        def change() -> None:
            self._check(remote_id, expected)
            self.library.get(remote_id).put_parts(parts)

        await self._commit(change)
        return self.library.get(remote_id).public()

    async def async_put_layout(self, remote_id: str, layout: list[dict[str, Any]] | None, expected: Any = NOT_SENT) -> dict[str, Any]:
        def change() -> None:
            self._check(remote_id, expected)
            remote = self.library.get(remote_id)
            remote.layout = validate_layout(layout, remote.buttons)

        await self._commit(change)
        return self.library.get(remote_id).public()

    async def async_put_design(self, remote_id: str, design: dict[str, Any] | None, expected: Any = NOT_SENT) -> str | None:
        """The new interface's design of a remote (control_design.py); null takes it away. Answers the revision."""
        def change() -> None:
            self._check(remote_id, expected)
            remote = self.library.get(remote_id)
            remote.design = replaced_design(remote.design, design, set(remote.buttons) | wanted_ids(remote.layout))

        await self._commit(change)
        return self.library.get(remote_id).updated_at

    # Sending ------------------------------------------------------------

    async def _send(self, transmitter: str, protocol: int, bits: str, pulse_us: int, repeats: int, wait_us: int) -> None:
        """A press or a trial. A node that is away answers `transmitter_offline`, and an action Home Assistant
        could not run `transmitter_failed`: codes of HomeManager's own, never Home Assistant's error."""
        self._require(transmitter, SEND_ACTION)
        if self.node_offline(transmitter):
            raise ModelError("transmitter_offline", f"{transmitter} is not connected")
        # One transmission at a time per transmitter: a second press waits
        # instead of interleaving its frames with the first one.
        async with self._locks.setdefault(transmitter, asyncio.Lock()):
            try:
                await self._dispatch(transmitter, protocol, bits, pulse_us, repeats, wait_us)
            except HomeAssistantError:
                if self.node_offline(transmitter):
                    raise ModelError("transmitter_offline", f"{transmitter} is not connected") from None
                raise ModelError("transmitter_failed", f"{transmitter} did not accept the transmission") from None

    async def _send_remote(self, remote_id: str, remote: Remote, bits: str) -> Sent:
        """Sends through the remote's transmitter, or through its backup (send_settings.py) when the main one
        is offline or its send fails. The backup is never tried for a code the firmware rejects."""
        main = remote.transmitter
        backup = self.backup_for("rf", remote_id) if self.backup_for else None
        if backup == main:
            backup = None
        if backup is not None and (self.node_offline(main) or not self.hass.services.has_service("esphome", f"{main}_{SEND_ACTION}")):
            await self._send(backup, remote.protocol, bits, remote.pulse_us, remote.repeats, remote.wait_us)
            return Sent(backup, "unavailable")
        try:
            await self._send(main, remote.protocol, bits, remote.pulse_us, remote.repeats, remote.wait_us)
        except ModelError as error:
            if backup is None or error.code not in ("transmitter_offline", "transmitter_failed", "transmitter_unavailable"):
                raise
            _LOGGER.debug("Sending %s through its backup transmitter: %s", remote_id, error.code)
            await self._send(backup, remote.protocol, bits, remote.pulse_us, remote.repeats, remote.wait_us)
            return Sent(backup, "failed")
        return Sent(main)

    async def _dispatch(self, transmitter: str, protocol: int, bits: str, pulse_us: int, repeats: int, wait_us: int) -> None:
        await self.hass.services.async_call(
            "esphome",
            f"{transmitter}_{SEND_ACTION}",
            {"code": bits, "protocol": protocol, "pulse_length": pulse_us, "repeats": repeats, "wait_us": wait_us},
            blocking=True,
        )

    async def async_diagnose(self, remote: Remote, bits: str, transmitter: str,
                             receivers: dict[str, str]) -> dict[str, Any]:
        """Observe only receivers with registry identity, after dispatch begins."""
        self._require(transmitter, SEND_ACTION)
        devices = {tag: self._device(node) for tag, node in receivers.items()}
        assigned = {device.id: tag for tag, device in devices.items() if device is not None}
        emitter_device = self._device(transmitter)
        if len(assigned) != sum(device is not None for device in devices.values()) or (
            emitter_device is not None and any(device is not None and (device.id == emitter_device.id) != (tag == "self")
                                              for tag, device in devices.items())
        ):
            raise ModelError("invalid_receiver", "select distinct physical receivers")
        ready: set[str] = set()
        blocks: dict[str, list[dict[str, Any]]] = {tag: [] for tag in receivers}
        armed = False

        @callback
        def received(event: Event) -> None:
            tag = assigned.get(event.data.get("device_id"))
            if not armed or tag not in ready or len(blocks[tag]) >= 4:
                return
            values = str(event.data.get("timings", "")).split(",", MAX_TIMINGS)
            try:
                timings = [int(value) for value in values[:MAX_TIMINGS] if value.strip()]
            except ValueError:
                return
            if timings and all(abs(value) <= 2_000_000 for value in timings):
                blocks[tag].append(sample(timings, receivers[tag], at=event.time_fired.isoformat(),
                                          integrity="possibly_truncated" if len(timings) >= 1500 else "received"))

        unlisten = self.hass.bus.async_listen(RAW_EVENT, received) if receivers else None
        try:
            async with self._locks.setdefault(transmitter, asyncio.Lock()):
                for tag, node in receivers.items():
                    if devices[tag] and await self._open_echo_window(node):
                        ready.add(tag)
                armed = True
                await self._dispatch(transmitter, remote.protocol, bits, remote.pulse_us, remote.repeats, remote.wait_us)
                if ready:
                    await asyncio.sleep(ECHO_WAIT_SECONDS)
        finally:
            if unlisten is not None:
                unlisten()
        return {tag: {"receiver": node, "status": "observed" if blocks[tag] else "not_observed" if tag in ready else "indeterminate",
                      "blocks": blocks[tag]} for tag, node in receivers.items()}

    async def async_press(self, remote_id: str, button_id: str, *, origin: str = PRESS) -> dict[str, Any]:
        """Every press of an RF button comes here: the websocket, the remote's entities (so automations and
        timers), the controls, the diagnostics and window moves. Answers `{"result": "sent"}`, with `backup` when
        the backup transmitter sent it. Once sent, it is announced (SIGNAL_PRESSED, rf_model.py) with its
        `origin`: the assumed state, «Did it respond?» and the windows follow it."""
        remote = self.library.get(remote_id)
        button = remote.buttons.get(button_id)
        if button is None:
            raise ModelError("button_not_found", "unknown button")
        listen = await self._listen_for(button.code)
        began = dt_util.utcnow().timestamp()
        try:
            sent = await self._send_remote(remote_id, remote, button.code)
        except Exception:
            listen.cancel()
            raise
        task = self.hass.async_create_background_task(listen.finish(remote_id), f"homemanager rf echo {remote_id}")
        self._echo_tasks.add(task)
        task.add_done_callback(self._echo_tasks.discard)
        async_dispatcher_send(self.hass, SIGNAL_PRESSED, Pressed("rf", remote_id, button_id, began, origin))
        return sent.answer()

    async def _listen_for(self, code: str) -> _Echo:
        """Opens a short receive window on every receiver with the package and
        listens for `code`. Receivers already learning keep their own window."""
        nodes = [item["id"] for item in self.transmitters() if item["can_capture"] and item["online"]]
        devices = {node: self._device(node) for node in nodes}
        echo = _Echo(self, code, {device.id: (device.name_by_user or device.name or node) for node, device in devices.items() if device})

        opened = await asyncio.gather(*(self._open_echo_window(node) for node in nodes))
        echo.listening = any(opened) and bool(echo.receivers)
        return echo

    async def _open_echo_window(self, node: str) -> bool:
        if self._learning.get(node):
            return True
        try:
            async with asyncio.timeout(ECHO_OPEN_TIMEOUT_SECONDS):
                await self.hass.services.async_call("esphome", f"{node}_{CAPTURE_ACTION}", {"seconds": ECHO_WINDOW_SECONDS}, blocking=True)
            return True
        except Exception:  # An echo never blocks or fails a press.
            _LOGGER.debug("Could not open an echo window on %s", node)
            return False

    def _report_echo(self, remote_id: str, result: str, by: str | None) -> None:
        self.echoes[remote_id] = {"at": datetime.now(UTC).isoformat(timespec="milliseconds"), "result": result, "by": by}
        for entity in list(self.entities.values()):
            # The parts of infrared remotes are here too (rf_entity.py), and one may have the same id.
            if entity.source.kind == "rf" and entity.remote_id == remote_id and entity.hass is not None:
                entity.async_write_ha_state()

    def assume(self, entity_id: str, is_on: bool) -> None:
        """Corrects an RF entity's assumed state; nothing is transmitted."""
        for entity in self.entities.values():
            if entity.entity_id == entity_id:
                entity.assume(is_on)
                return
        raise ModelError("entity_not_found", "not an RF entity of HomeManager")

    async def async_test(self, candidate_id: str, settings: dict[str, Any]) -> dict[str, Any]:
        """Sends a captured code with trial settings, before anything is saved.
        This is how a pulse length or repeat count is chosen: try, then ask."""
        candidate = self._candidate(candidate_id)
        trial = Remote.from_input(
            "trial",
            {"name": "trial", "transmitter": settings.get("transmitter", candidate.transmitter), "protocol": candidate.protocol, "nbits": len(candidate.bits), **{key: settings[key] for key in ("pulse_us", "repeats", "wait_us") if key in settings}},
        )
        if "pulse_us" not in settings:
            trial.pulse_us = candidate.pulse_us
        row = {"at": datetime.now(UTC).isoformat(), "kind": "send", "status": "error",
               "emitter": trial.transmitter, "settings": trial.settings()}
        complete = asyncio.Event()
        candidate.pending_trials.add(complete)
        candidate.trials = [*candidate.trials[-5:], row]
        try:
            await self._send(trial.transmitter, trial.protocol, candidate.bits, trial.pulse_us, trial.repeats, trial.wait_us)
            row["status"] = "sent"
        finally:
            candidate.pending_trials.discard(complete)
            complete.set()
        return {"result": "sent", **trial.settings()}

    def note_candidate(self, candidate_id: str, response: str) -> None:
        trials = self._candidate(candidate_id).trials
        if not trials or trials[-1]["status"] != "sent":
            raise ModelError("diagnostic_not_found", "the capture has no successful send to verify")
        trials[-1]["response"] = response

    # Capturing ----------------------------------------------------------

    def _candidate(self, candidate_id: str) -> Candidate:
        self._expire()
        candidate = self._candidates.get(candidate_id)
        if candidate is None:
            raise ModelError("candidate_not_found", "the capture expired; press the button again")
        return candidate

    def _expire(self) -> None:
        limit = _now() - CANDIDATE_TTL_SECONDS
        for key in [key for key, item in self._candidates.items() if item.last_seen < limit]:
            del self._candidates[key]

    def candidate_evidence(self, candidate_id: str, *, include_trial: bool) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
        if unknown := self._unknown_samples.get(candidate_id):
            if unknown[0] > _now():
                return unknown[1], None
            self._unknown_samples.pop(candidate_id, None)
        candidate = self._candidate(candidate_id)
        original = ({**candidate.observation, "receptions": {"frames": candidate.frames, "presses": candidate.bursts}}
                    if candidate.observation else None)
        if include_trial and candidate.trials:
            trial = candidate.trials[-1]
            return original, prepare_rf(candidate.bits, trial["settings"], at=trial["at"])
        return original, None

    async def async_capture(self, transmitter: str, seconds: int, report: Callable[[dict[str, Any]], None], done: Callable[[], None], *, diagnostics: bool = False) -> Callable[[], None]:
        """Listens for `seconds`. Reports `{"candidate": ...}` for every heard code
        as it accumulates frames and presses, `{"noise": n}` when signals
        arrive that no supported protocol explains, and `{"static": n}` (every
        few seconds at most) for receiver hiss, which never gets a sample.
        Returns a stop function (also called when time runs out)."""
        self._require(transmitter, CAPTURE_ACTION)
        seconds = max(1, min(MAX_CAPTURE_SECONDS, seconds))
        self._learning[transmitter] = self._learning.get(transmitter, 0) + 1
        device = self._device(transmitter)
        device_id = device.id if device else None
        heard: dict[tuple[int, str], Candidate] = {}
        noise = {"count": 0, "reported": -NOISE_INTERVAL_SECONDS, "static": 0, "static_reported": -STATIC_INTERVAL_SECONDS}

        @callback
        def received(event: Event) -> None:
            if device_id and event.data.get("device_id") not in (None, device_id):
                return
            try:
                timings = [int(value) for value in str(event.data.get("timings", "")).split(",")[:MAX_TIMINGS] if value.strip()]
            except ValueError:
                return
            frames = decode(timings)
            reading = summarize(frames)
            now = _now()
            attributable = device_id is not None and event.data.get("device_id") == device_id
            integrity = "possibly_truncated" if len(timings) >= 1500 else "received" if attributable else "unattributed"
            if reading is None and is_static(timings):
                noise["static"] += 1
                if now - noise["static_reported"] >= STATIC_INTERVAL_SECONDS:
                    noise["static_reported"] = now
                    report({"static": noise["static"]})
                return
            if reading is None:
                noise["count"] += 1
                if now - noise["reported"] >= NOISE_INTERVAL_SECONDS:
                    noise["reported"] = now
                    response: dict[str, Any] = {"noise": noise["count"]}
                    if diagnostics and timings and all(abs(value) <= 2_000_000 for value in timings):
                        if len(self._unknown_samples) >= 16:
                            self._unknown_samples.pop(next(iter(self._unknown_samples)))
                        signal_id = secrets.token_hex(8)
                        self._unknown_samples[signal_id] = (now + 120, sample(timings, transmitter if attributable else None,
                                                                               at=event.time_fired.isoformat(), integrity=integrity))
                        response["signal_id"] = signal_id
                    report(response)
                return
            candidate = heard.get((reading.protocol, reading.bits))
            if candidate is None:
                candidate = Candidate(secrets.token_hex(8), transmitter, reading.protocol, reading.bits)
                candidate.observation = sample(timings, transmitter if attributable else None, at=event.time_fired.isoformat(),
                                               integrity=integrity)
                heard[(reading.protocol, reading.bits)] = candidate
                self._candidates[candidate.candidate_id] = candidate
            if now - candidate.last_seen > BURST_GAP_SECONDS:
                candidate.bursts += 1
                candidate.burst_frames = 0
            candidate.last_seen = now
            candidate.frames += reading.frames
            candidate.burst_frames += reading.frames
            candidate.best_burst = max(candidate.best_burst, candidate.burst_frames)
            candidate.pulses.extend(frame.pulse_us for frame in frames if frame.bits == reading.bits)
            report({"candidate": candidate.public(self.library.buttons_with_code(candidate.bits))})

        unlisten = self.hass.bus.async_listen(RAW_EVENT, received)
        stopped = False

        @callback
        def stop() -> None:
            """Ends the capture; what the client gets back when unsubscribing.
            It must not call `done`: the connection may be iterating its
            subscriptions while it closes."""
            nonlocal stopped
            if stopped:
                return
            stopped = True
            self._learning[transmitter] = max(0, self._learning.get(transmitter, 1) - 1)
            unlisten()
            cancel_timer()
            self.hass.async_create_task(self._stop_device_capture(transmitter))

        @callback
        def expired(*_: Any) -> None:
            if not stopped:
                stop()
                done()

        cancel_timer = async_call_later(self.hass, seconds, expired)
        try:
            await self.hass.services.async_call("esphome", f"{transmitter}_{CAPTURE_ACTION}", {"seconds": seconds}, blocking=True)
        except Exception:
            stop()
            raise
        return stop

    async def _stop_device_capture(self, transmitter: str) -> None:
        try:
            await self.hass.services.async_call("esphome", f"{transmitter}_{CAPTURE_ACTION}", {"seconds": 0}, blocking=True)
        except Exception:  # The device stops by itself when its window ends.
            _LOGGER.debug("Could not end the capture window on %s early", transmitter)
