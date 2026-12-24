"""HomeManager-owned absolute controls: full-state airs, their programs and their buttons in Home Assistant.

Every full-state send (`send`, running a program, «Resend state» and the control's Home Assistant buttons)
carries Home Assistant's local time in `clock`, rounded to 10 minutes, for a profile that has a clock.

Stage 5 · every signal of an air goes through `IrManager.send_air`: an air has send settings like any learned
control (`abs:<id>`, send_settings.py), so its backup emitter sends when its own is offline (`requested.backup`
says so), and each send is announced as a press of `power_on`, `power_off` or `powerful` (the state sent says
which), so «Did it respond?» checks it and a symbol linked to the air follows it (state_source.py). Repeats of
«Resend state» are not new presses.

Stage 5 · the server's own schedules moved to Home Assistant automations: each full-state control has `button`
entities (button.py: Turn on, Turn off, Send state and one per program) that an automation presses. The
`schedule` command is gone (it answers `schedules_moved`), and so are the minute tick and each control's
`schedules` field: a control stored with schedules loses them when it is loaded, once, and Home Assistant shows a
notification that lists them (time, days and what each did) so the owner can make the automations.
"""
from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
from datetime import UTC, datetime, timedelta
import logging
import re
from typing import Any
from uuid import uuid4

from homeassistant.components import persistent_notification
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from .absolute_profiles import MITSUBISHI, PROFILES
from .control_revision import NOT_SENT, check, stamp, stored
from .errors import ModelError
from .ir import IrManager
from .ir_model import IrSignal
from .remotes import RemotesLibrary, _IrStore
from .rf_model import PRESS, REPEAT, RETRY, _text, validate_layout

DATA_ABSOLUTE = "homemanager_absolute"
_LOGGER = logging.getLogger(__name__)
MAX_CONTROLS = 64
# Old layouts may still name the schedules piece: it stays a valid reference.
_EXTRA_REFERENCES = ("schedules", "send", "power-on", "power-off", "screen", "programs")
# 0.14 · programs of the air: saved whole states, run with one tap.
MAX_PROGRAMS = 6
# 0.14 · as in the mockup, a full-state air arrives with four example programs, changeable and removable:
# (id, Spanish and English name, icon, what changes from the current state).
EXAMPLE_PROGRAMS = (
    ("example-sleep", ("Dormir", "Sleep"), "mdi:weather-night",
     {"mode": "cool", "temperature": 25, "fan": "low", "vane": "highest", "econo_cool": True}),
    ("example-dry", ("Humedad", "Dry"), "mdi:water-percent",
     {"mode": "dry", "temperature": 24, "fan": "auto", "vane": "auto", "econo_cool": False}),
    ("example-saving", ("Ahorro", "Saving"), "mdi:leaf",
     {"mode": "cool", "temperature": 26, "fan": "auto", "vane": "auto", "econo_cool": True}),
    ("example-quick", ("Rápido", "Quick"), "mdi:lightning-bolt",
     {"mode": "cool", "temperature": 20, "fan": "high", "vane": "swing", "econo_cool": False}),
)
PROGRAM_ICON = re.compile(r"mdi:[a-z0-9]+(?:-[a-z0-9]+)*\Z")
# Stage 3 · what a reader may do with a full-state air: send, not configure.
SEND_COMMANDS = ("send", "preset", "run-program", "resend", "powerful")
# Commands that change how a control is set up: they give it a new revision (`updated_at`).
CONFIGURE_COMMANDS = ("create", "configure", "design", "program", "link-powerful")
# Stage 5 · «Resend state»: the whole state sent 1 to 3 times, with a pause (ms) after each signal ends.
MAX_RESEND_TIMES = 3
RESEND_GAP_MS = (200, 2000)
DEFAULT_RESEND_GAP_MS = 500


def local_clock(now: datetime | None = None) -> str:
    """Home Assistant's local time rounded to the nearest 10 minutes (5 minutes round up), as `HH:MM`: what a
    full-state air's clock takes. 23:55 and later is 00:00."""
    local = dt_util.as_local(now) if now is not None else dt_util.now()
    seconds = local.hour * 3600 + local.minute * 60 + local.second
    rounded = (seconds + 300) // 600 * 600 % 86400
    return f"{rounded // 3600:02}:{rounded % 3600 // 60:02}"


def signal_seconds(signal: IrSignal) -> float:
    """How long a signal lasts on air."""
    return sum(map(abs, signal.timings_us)) / 1_000_000


def resend_options(fields: dict[str, Any]) -> tuple[int, int]:
    """`times` (1 to 3, 1 when left out) and `gap_ms` (200 to 2000, 500 when left out) of «Resend state»."""
    times, gap = fields.get("times", 1), fields.get("gap_ms", DEFAULT_RESEND_GAP_MS)
    if type(times) is not int or not 1 <= times <= MAX_RESEND_TIMES:
        raise ModelError("invalid_resend", f"send the state 1 to {MAX_RESEND_TIMES} times")
    if type(gap) is not int or not RESEND_GAP_MS[0] <= gap <= RESEND_GAP_MS[1]:
        raise ModelError("invalid_resend", f"pause {RESEND_GAP_MS[0]} to {RESEND_GAP_MS[1]} ms between sends")
    return times, gap


# What the notification of the removed schedules says, in Home Assistant's language.
_DAYS = {"es": ("lun", "mar", "mié", "jue", "vie", "sáb", "dom"), "en": ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")}
_WORDS = {
    "es": {"mode": {"cool": "Frío", "heat": "Calor", "dry": "Seco", "fan": "Ventilación", "auto": "Automático"},
           "on": "encender", "off": "apagar", "fan": "ventilador", "vane": "aleta", "paused": "estaba pausada",
           "every": "todos los días", "unreadable": "una programación que no se pudo leer"},
    "en": {"mode": {"cool": "Cool", "heat": "Heat", "dry": "Dry", "fan": "Fan", "auto": "Auto"},
           "on": "turn on", "off": "turn off", "fan": "fan", "vane": "vane", "paused": "it was paused",
           "every": "every day", "unreadable": "a schedule that could not be read"},
}


def _language(hass: HomeAssistant) -> str:
    return "es" if str(hass.config.language or "").lower().startswith("es") else "en"


def describe_schedule(schedule: Any, language: str) -> str:
    """One removed schedule, for people: time, days, time zone and what it did."""
    words, days = _WORDS[language], _DAYS[language]
    if not isinstance(schedule, dict) or not isinstance(schedule.get("time"), str) or type(schedule.get("power")) is not bool:
        return words["unreadable"]
    picked = sorted({day for day in schedule.get("days") or [] if type(day) is int and 0 <= day <= 6})
    when = words["every"] if len(picked) == 7 else ", ".join(days[day] for day in picked)
    zone = schedule.get("zone") if isinstance(schedule.get("zone"), str) else None
    line = f"{schedule['time'][:5]} · {when}" + (f" ({zone})" if zone else "")
    if not schedule["power"]:
        line += f": {words['off']}"
    else:
        state = schedule.get("state") if isinstance(schedule.get("state"), dict) else {}
        what = [words["mode"].get(state.get("mode"), state.get("mode")) if isinstance(state.get("mode"), str) else None,
                f"{state['temperature']:g} °C" if type(state.get("temperature")) in (int, float) else None,
                f"{words['fan']} {state['fan']}" if isinstance(state.get("fan"), str) else None,
                f"{words['vane']} {state['vane']}" if isinstance(state.get("vane"), str) else None]
        line += f": {words['on']}" + (" · " + ", ".join(item for item in what if item) if any(what) else "")
    if schedule.get("enabled") is False:
        line += f" ({words['paused']})"
    return line


def schedules_notice(name: str, schedules: list[Any], language: str) -> tuple[str, str]:
    """Title and message of the notification that lists a control's removed schedules."""
    rows = "\n".join(f"- {describe_schedule(schedule, language)}" for schedule in schedules)
    if language == "es":
        return (f"HomeManager: programaciones de «{name}»",
                f"HomeManager ya no corre programaciones propias: ahora son automatizaciones de Home Assistant. "
                f"Se borraron estas de «{name}»:\n\n{rows}\n\n"
                "Para seguir usándolas, creá en Ajustes › Automatizaciones una por cada una: disparador «Hora» "
                "a esa hora y esos días, y acción «Pulsar» el botón «Encender», «Apagar» o «Enviar estado» de este "
                "aire. Para que encienda con un estado, guardalo como programa y pulsá el botón de ese programa.")
    return (f"HomeManager: schedules of «{name}»",
            f"HomeManager no longer runs schedules of its own: they are Home Assistant automations now. "
            f"These of «{name}» were removed:\n\n{rows}\n\n"
            "To keep them, create one automation for each in Settings › Automations: a «Time» trigger at that "
            "time on those days, and the action «Press» on this air's «Turn on», «Turn off» or «Send state» "
            "button. To turn it on with a given state, save that state as a program and press its button.")


def example_programs(codec: Any, seed: bytes, state: dict[str, Any], language: str | None) -> dict[str, dict[str, Any]]:
    """The four examples, in the language of Home Assistant, each a whole state the profile accepts.
    A profile without one of those settings keeps what it can; an example it cannot encode is left out."""
    spanish = (language or "").lower().startswith("es")
    programs: dict[str, dict[str, Any]] = {}
    for ident, names, icon, changes in EXAMPLE_PROGRAMS:
        target = {**deepcopy(state), "power": True,
                  **{key: value for key, value in changes.items() if key in state}}
        if "native_timer" in target:
            target["native_timer"] = "none"
        try:
            codec[3](seed, target)
        except (ModelError, KeyError, TypeError, ValueError):
            continue
        programs[ident] = {"id": ident, "name": names[0] if spanish else names[1], "icon": icon, "state": target}
    return programs


def _backup(sent: dict[str, Any]) -> dict[str, Any]:
    return {"backup": sent["backup"]} if "backup" in sent else {}


def _program(program: Any) -> None:
    """A program is an id, a short name, an optional mdi icon and a whole state."""
    if (not isinstance(program, dict) or set(program) != {"id", "name", "icon", "state"}
            or not isinstance(program["id"], str) or not 0 < len(program["id"]) <= 64
            or not isinstance(program["name"], str) or not 0 < len(program["name"].strip()) <= 40
            or not (program["icon"] is None or isinstance(program["icon"], str) and PROGRAM_ICON.fullmatch(program["icon"]))
            or not isinstance(program["state"], dict)):
        raise ModelError("invalid_program", "a program has a name, an icon and a state")

class AbsoluteRemotes:
    def __init__(self, hass: HomeAssistant, library: RemotesLibrary, ir: IrManager) -> None:
        self.hass, self.library, self.ir = hass, library, ir
        self.store = _IrStore(hass, 1, "homemanager.absolute_remotes", private=True, atomic_writes=True)
        self.items: dict[str, Any] = {}
        self.lock = asyncio.Lock()
        self.writable = True
        # Told after every save (the state subscription for readers, the button entities).
        self.listeners: set[Callable[[], None]] = set()
        # The pause between repeated signals (tests record it).
        self.sleep: Callable[[float], Any] = asyncio.sleep
        # The last signal sent to each air as a press, and which (`power_on`, `power_off`, `powerful`): a retry of
        # «Did it respond?» sends it again.
        self.last_sent: dict[str, tuple[IrSignal, str]] = {}

    async def async_load(self) -> None:
        removed: dict[str, list[Any]] = {}
        try:
            data = await self.store.async_load()
            if data is not None:
                if not isinstance(data, dict) or not isinstance(data.get("controls"), dict) or len(data["controls"]) > MAX_CONTROLS:
                    raise ValueError("invalid control store")
                for ident, item in data["controls"].items():
                    if not isinstance(item, dict) or item.get("profile") not in PROFILES:
                        raise ValueError("invalid control record")
                    profile = PROFILES[item["profile"]]
                    profile[3](bytes.fromhex(item["seed"]), item["state"])
                    validate_layout(item.get("layout"), set(profile[0]) | set(_EXTRA_REFERENCES))
                    # Stage 5 · the server's own schedules are gone: kept aside to tell the owner, never run.
                    if "schedules" in item:
                        old = item.pop("schedules")
                        if isinstance(old, dict) and old:
                            removed[ident] = list(old.values())
                    if "programs" not in item:
                        item["programs"] = example_programs(profile, bytes.fromhex(item["seed"]), item["state"],
                                                            self.hass.config.language)
                    programs = item["programs"]
                    if not isinstance(programs, dict) or len(programs) > MAX_PROGRAMS:
                        raise ValueError("invalid program store")
                    for program in programs.values():
                        _program(program)
                        profile[3](bytes.fromhex(item["seed"]), program["state"])
                    self.items[ident] = item
        except (HomeAssistantError, ValueError, TypeError, KeyError, ModelError, NotImplementedError, OSError):
            self.items.clear()
            self.writable = False
            _LOGGER.warning("HomeManager absolute controls storage is unavailable")
            return
        if removed:
            await self._async_forget_schedules(removed)

    async def _async_forget_schedules(self, removed: dict[str, list[Any]]) -> None:
        """Once: saves the controls without their schedules and lists them in a notification per control. If the
        file cannot be written now, the next start tells again (the same notification, replaced)."""
        try:
            await self.store.async_save({"controls": self.items})
        except (HomeAssistantError, ModelError, OSError):
            _LOGGER.warning("Could not save the HomeManager airs without their old schedules")
        language = _language(self.hass)
        for ident, schedules in removed.items():
            title, message = schedules_notice(str(self.items[ident].get("name") or ident), schedules, language)
            persistent_notification.async_create(self.hass, message, title, f"homemanager_air_schedules_{ident}")
        _LOGGER.info("Removed the schedules of %s HomeManager air(s); they are listed in a notification", len(removed))

    async def async_close(self) -> None:
        async with self.lock:
            self.writable = False

    async def _save(self, items: dict[str, Any]) -> None:
        if not self.writable or self.hass.is_stopping:
            raise ModelError("absolute_unavailable", "absolute control storage is unavailable")
        await self.store.async_save({"controls": items})
        self.items = items
        for listener in tuple(self.listeners):
            listener()

    def subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        self.listeners.add(listener)
        return lambda: self.listeners.discard(listener)

    def public(self, item: dict[str, Any]) -> dict[str, Any]:
        result = {key: deepcopy(item[key]) for key in
                  ("id", "name", "profile", "brand", "model", "emitter", "state", "requested", "preset", "powerful", "layout") if key in item}
        result["programs"] = [deepcopy(program) for program in item.get("programs", {}).values()]
        result["capabilities"] = PROFILES[item["profile"]][0]
        result["powerful_configured"] = bool(item.get("powerful_signal"))
        # Stage 5 · schedules are Home Assistant automations now; the list stays, empty, for older interfaces.
        result["schedules"] = []
        return result

    def emitter_name(self, emitter: Any) -> str | None:
        """The name of an emitter, for people; None when it is not available now."""
        return next((row["name"] for row in self.ir.devices()["emitters"] if row["id"] == emitter), None)

    def reader_state(self) -> dict[str, Any]:
        """Stage 3 · what readers see of each full-state control: its state, programs and design, the emitter's
        name and its revision. No signal and no configuration (seed, carrier, emitter id, links)."""
        controls = []
        for item in self.items.values():
            controls.append({
                **{key: deepcopy(item.get(key)) for key in ("id", "name", "state", "requested", "preset", "powerful", "layout")},
                "programs": [deepcopy(program) for program in item.get("programs", {}).values()],
                "capabilities": PROFILES[item["profile"]][0],
                "powerful_available": bool(item.get("powerful_signal")),
                "emitter": self.emitter_name(item.get("emitter")),
                "updated_at": stored(item.get("updated_at")),
            })
        return {"controls": controls}

    def resources(self) -> dict[str, Any]:
        return {
            "controls": [self.public(item) for item in self.items.values()],
            "profiles": list(PROFILES),
            "zone": self.hass.config.time_zone,
            "emitters": self.ir.devices()["emitters"],
            "learned": [remote.public() for remote in self.library.ir_remotes()],
        }

    async def async_command(self, command: str, ident: str | None, fields: dict[str, Any],
                            expected: Any = NOT_SENT) -> dict[str, Any]:
        if command == "schedule":
            # Stage 5 · the planned exception: schedules are Home Assistant automations of the control's buttons.
            raise ModelError("schedules_moved", "schedules are Home Assistant automations now: press this air's "
                                                "button entities (Turn on, Turn off, Send state, a program) from one")
        async with self.lock:
            if not self.writable or self.hass.is_stopping:
                raise ModelError("absolute_unavailable", "absolute control storage is unavailable")
            repeat: tuple[IrSignal, int, int] | None = None
            if command == "create":
                if len(self.items) >= MAX_CONTROLS or fields.get("profile") not in PROFILES:
                    raise ModelError("invalid_profile", "unknown profile or too many controls")
                remote = self.library.ir_remote(fields.get("remote_id", ""))
                button = remote.buttons.get(fields.get("button_id", ""))
                if button is None:
                    raise ModelError("invalid_profile", "select a learned infrared signal")
                if button.signal.carrier_hz in (0, None):
                    raise ModelError("invalid_profile", "configure the carrier of the learned signal")
                ident = uuid4().hex
                codec = PROFILES[fields["profile"]]
                seed = codec[1](button.signal)
                item = {"id": ident, "profile": fields["profile"], "seed": seed.hex(),
                        "name": _text(fields.get("name"), "name"), "brand": _text(fields.get("brand"), "brand"),
                        "model": _text(fields.get("model"), "model"),
                        "emitter": fields.get("emitter"), "carrier": button.signal.carrier_hz,
                        "carrier_source": button.signal.carrier_source, "state": codec[2](seed),
                        "requested": None, "preset": None}
                item["programs"] = example_programs(codec, seed, item["state"], self.hass.config.language)
                self._check_emitter(item["emitter"])
                item["updated_at"] = stamp()
            else:
                if ident not in self.items:
                    # Deleted since it was read: a conflict, as for every control (control_revision.py).
                    check(expected, None)
                    raise ModelError("absolute_not_found", "unknown absolute control")
                check(expected, stored(self.items[ident].get("updated_at")))
                item = deepcopy(self.items[ident])
                codec = PROFILES[item["profile"]]
                seed = bytes.fromhex(item["seed"])
                if command == "remove":
                    await self._save({key: value for key, value in self.items.items() if key != ident})
                    self.last_sent.pop(ident, None)
                    return {}
                if command in ("configure", "send", "preset"):
                    target = fields.get("state")
                    codec[3](seed, target)
                    if command == "preset":
                        item["preset"] = target
                    elif command == "configure":
                        item["state"] = target
                    if command == "send":
                        self._send_state(item, target)
                    if command == "configure" and "emitter" in fields:
                        self._check_emitter(fields["emitter"])
                        item["emitter"] = fields["emitter"]
                    if command == "configure" and "name" in fields:
                        item["name"] = _text(fields["name"], "name")
                elif command == "link-powerful" and item["profile"] == MITSUBISHI:
                    if fields.get("remove"):
                        item.pop("powerful_signal", None)
                    else:
                        remote = self.library.ir_remote(fields.get("remote_id", ""))
                        button = remote.buttons.get(fields.get("button_id", ""))
                        if button is None or button.signal.carrier_hz in (None, 0):
                            raise ModelError("invalid_profile", "select a learned POWERFUL COOL signal")
                        state = codec[2](codec[1](button.signal))
                        if not state["power"] or state["mode"] != "cool":
                            raise ModelError("invalid_profile", "the learned signal must request powered cooling")
                        item["powerful_signal"] = {"remote_id": remote.remote_id, "button_id": button.button_id,
                                                   "fingerprint": button.signal.fingerprint}
                elif command == "powerful" and item["profile"] == MITSUBISHI:
                    link = item.get("powerful_signal")
                    if not link:
                        raise ModelError("invalid_profile", "link a learned POWERFUL COOL signal first")
                    remote = self.library.ir_remote(link["remote_id"])
                    button = remote.buttons.get(link["button_id"])
                    if button is None or button.signal.fingerprint != link["fingerprint"]:
                        raise ModelError("invalid_profile", "the learned POWERFUL COOL signal has changed")
                    state = codec[2](codec[1](button.signal))
                    sent = self._send_signal(item, button.signal, "powerful")
                    now = datetime.now(UTC)
                    item["requested"] = {"state": state, "at": now.isoformat(), "status": "sent", **_backup(sent)}
                    item["powerful"] = (now + timedelta(minutes=15)).isoformat()
                elif command == "program":
                    programs = item.setdefault("programs", {})
                    program_id = fields.get("program_id")
                    if program_id is not None and program_id not in programs:
                        raise ModelError("invalid_program", "unknown program")
                    if fields.get("remove") is True and program_id:
                        del programs[program_id]
                    else:
                        if not program_id and len(programs) >= MAX_PROGRAMS:
                            raise ModelError("invalid_program", "at most six programs")
                        target = fields.get("state")
                        if not isinstance(target, dict):
                            raise ModelError("invalid_program", "select an absolute state")
                        codec[3](seed, target)
                        program_id = program_id or uuid4().hex
                        program = {"id": program_id, "name": _text(fields.get("name"), "name"),
                                   "icon": fields.get("icon"), "state": target}
                        _program(program)
                        programs[program_id] = program
                elif command == "resend":
                    # Stage 3 · the state the air should be in, sent again as one whole-state signal; stage 5 · 1 to 3
                    # times, with a pause after each signal ends.
                    times, gap_ms = resend_options(fields)
                    signal = self._send_state(item, deepcopy(item["state"]))
                    if times > 1:
                        repeat = (signal, times - 1, gap_ms)
                elif command == "run-program":
                    # A program sends its whole state through the same path as `send`.
                    program = item.get("programs", {}).get(fields.get("program_id"))
                    if program is None:
                        raise ModelError("invalid_program", "unknown program")
                    target = deepcopy(program["state"])
                    codec[3](seed, target)
                    self._send_state(item, target)
                elif command == "design":
                    item["layout"] = validate_layout(fields.get("layout"), set(codec[0]) | set(_EXTRA_REFERENCES))
                else:
                    raise ModelError("invalid_profile", "unknown absolute control action")
                if command in CONFIGURE_COMMANDS:
                    item["updated_at"] = stamp(stored(item.get("updated_at")))
            await self._save({**self.items, ident: item})
            if repeat is not None:
                await self._repeat(item, *repeat)
            # The revision of this save, read before the next one may start.
            return {**self.public(item), **({} if expected is NOT_SENT else {"updated_at": stored(item.get("updated_at"))})}

    async def _repeat(self, item: dict[str, Any], signal: IrSignal, times: int, gap_ms: int) -> None:
        """The same signal again, each after the previous one ended and the pause passed: repeats of one press."""
        for _ in range(times):
            await self.sleep(signal_seconds(signal) + gap_ms / 1000)
            if not self.writable or self.hass.is_stopping:
                raise ModelError("absolute_unavailable", "absolute control storage is unavailable")
            self._send_signal(item, signal, self.last_sent.get(item["id"], (signal, "power_on"))[1], origin=REPEAT)

    def _send_signal(self, item: dict[str, Any], signal: IrSignal, button_id: str, *, origin: str = PRESS) -> dict[str, Any]:
        """Every signal of an air goes out here: through its emitter or the backup of its send settings
        (send_settings.py), announced as a press (`power_on`, `power_off` or `powerful`), so the assumed state
        (state_source.py) and «Did it respond?» (responses.py) follow it."""
        sent = self.ir.send_air(item["id"], item["emitter"], signal, button_id, origin=origin)
        if origin == PRESS:
            self.last_sent[item["id"]] = (signal, button_id)
        return sent

    def send_again(self, ident: str) -> None:
        """«Did it respond?» sends the air's last signal once more (a retry, not a new press)."""
        item = self.items.get(ident)
        last = self.last_sent.get(ident)
        if item is None or last is None:
            raise ModelError("absolute_not_found", "nothing was sent to this air")
        self._send_signal(item, last[0], last[1], origin=RETRY)

    def _check_emitter(self, emitter: Any) -> None:
        if not isinstance(emitter, str) or not any(row["id"] == emitter for row in self.ir.devices()["emitters"]):
            raise ModelError("ir_emitter_unavailable", "select an available infrared emitter")

    def _send_state(self, item: dict[str, Any], target: dict[str, Any]) -> IrSignal:
        """Every full-state send: the state with Home Assistant's local time in its clock (when the profile has
        one), sent as one signal; it becomes the control's state and what was requested."""
        stamped = {**target, "clock": local_clock()} if "clock" in PROFILES[item["profile"]][0] else dict(target)
        signal = self._transmit(item, stamped)
        item["state"] = stamped
        return signal

    def _transmit(self, item: dict[str, Any], target: dict[str, Any]) -> IrSignal:
        if not self.writable or self.hass.is_stopping:
            raise ModelError("absolute_unavailable", "absolute control storage is unavailable")
        _, _, _, encode, waveform = PROFILES[item["profile"]]
        signal = waveform(encode(bytes.fromhex(item["seed"]), target), item["carrier"], item["carrier_source"])
        sent = self._send_signal(item, signal, "power_on" if target.get("power") else "power_off")
        item.pop("powerful", None)
        # `backup: {emitter, reason}` when the backup emitter sent it (stage 5).
        item["requested"] = {"state": target, "at": datetime.now(UTC).isoformat(), "status": "sent", **_backup(sent)}
        return signal

    # The control's buttons in Home Assistant (button.py) ----------------------------------------------------

    async def async_power(self, ident: str, on: bool) -> None:
        """Turn on / Turn off: the control's state with power on or off, sent whole."""
        item = self.items.get(ident)
        if item is None:
            raise ModelError("absolute_not_found", "unknown absolute control")
        await self.async_command("send", ident, {"state": {**deepcopy(item["state"]), "power": on}})

    async def async_send_state(self, ident: str) -> None:
        """Send state: the control's state again, as «Resend state» sends it once."""
        await self.async_command("resend", ident, {})

    async def async_run_program(self, ident: str, program_id: str) -> None:
        await self.async_command("run-program", ident, {"program_id": program_id})
