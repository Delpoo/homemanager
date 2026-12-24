"""Helpers of the stage 5 tests (send settings, «Did it respond?», windows) in the fake world of tests/ha_fake.

All names, codes and timings are synthetic.
"""

from __future__ import annotations

from datetime import timedelta
import itertools
from typing import Any

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from custom_components.homemanager import ir_proxy
from custom_components.homemanager.absolute_profiles import MITSUBISHI, decode_frame, encode_frame

from pytest_homeassistant_custom_component.common import async_fire_time_changed

from .ha_fake_support import fake_call, until
# The synthetic Mitsubishi frame of test_absolute_remotes.py: an invented state, not a real household's.
from .test_absolute_remotes import FRAME

CODE = "101101011001011001110101"
OTHER_CODE = "111100001111000011110000"
IR_TIMINGS = [9000, -4500, 560, -560, 560, -1690, 560, -560, 560, -40_000]
RF = "homemanager/rf"
IR = "homemanager/remotes/ir"
SETTINGS = "homemanager/remotes/send_settings"


async def ws(client, message_type: str, **fields: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def ok(client, message_type: str, **fields: Any) -> Any:
    answer = await ws(client, message_type, **fields)
    assert answer["success"], answer
    return answer["result"]


async def rf_remote(client, transmitter: str = "test_rf_node", remote_id: str = "fan",
                    buttons: dict[str, str | None] | None = None, codes: dict[str, str] | None = None) -> None:
    """A learned RF remote; `buttons` maps a button name to its function."""
    await ok(client, f"{RF}/remote/save", remote_id=remote_id, remote={"name": remote_id.title(), "transmitter": transmitter})
    for index, (name, fn) in enumerate((buttons or {"Speed 1": None}).items()):
        code = (codes or {}).get(name) or CODE[index:] + CODE[:index]
        await ok(client, f"{RF}/button/save", remote_id=remote_id, button={"name": name, "fn": fn}, code=code)


async def ir_emitters(client) -> dict[str, str]:
    """`{device name: emitter id}` of the fake world's IR emitters."""
    devices = await ok(client, f"{IR}/devices")
    return {item["device_name"]: item["id"] for item in devices["emitters"]}


async def ir_remote(hass: HomeAssistant, client, emitter: str, name: str = "TV", button: str = "Power") -> str:
    """Learns one IR button through the combo node's receiver; returns the remote id."""
    devices = await ok(client, f"{IR}/devices")
    receiver = next(item["id"] for item in devices["receivers"] if item["device_name"] == "Test combo node")
    await ok(client, f"{IR}/capture", receiver_id=receiver)
    await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=IR_TIMINGS)
    learned = (await client.receive_json())["event"]
    saved = await ok(client, f"{IR}/save", candidate_id=learned["candidate_id"], carrier_hz=38_000, carrier_source="known",
                     emitter_id=emitter, remote_name=name, button_name=button)
    return saved["id"]


async def save_settings(client, control_id: str, **changes: Any) -> dict[str, Any]:
    return await ok(client, f"{SETTINGS}/save", control_id=control_id, **changes)


def later(hass: HomeAssistant, seconds: float) -> None:
    """Runs every timer due within `seconds` from now (the waits, the Stop of a window)."""
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=seconds))


async def done(hass: HomeAssistant, events: list[Any], count: int = 1) -> list[dict[str, Any]]:
    """The `done` steps of «Did it respond?», once there are `count` of them."""
    def finished() -> list[dict[str, Any]]:
        found = [event.data for event in events if event.data["phase"] == "done"]
        return found if len(found) >= count else []

    return await until(finished, hass)


async def sent(hass: HomeAssistant, kind: str = "rf") -> list[dict[str, Any]]:
    return (await fake_call(hass, "sent", kind=kind))["sent"]


# A full-state air (absolute_remotes.py) ----------------------------------------------------


async def no_pause(_seconds: float) -> None:
    return None


AIR_DOCUMENT = "uint8_t state[18] = {" + ",".join(str(byte) for byte in FRAME) + "};"


async def make_air(client, emitter: str, name: str = "Living AC") -> dict[str, Any]:
    imported = await ok(client, "homemanager/remotes/catalog/import", source="IRremoteESP8266", document=AIR_DOCUMENT, indexes=[0],
                        name="Example AC", brand="Example", model="144", entry="synthetic", revision="fixture", emitter=emitter)
    learned = next(row for row in (await ok(client, "homemanager/remotes/resources"))["learned"] if row["id"] == imported["id"])
    return await ok(client, "homemanager/remotes/absolute", command="create", fields={
        "profile": MITSUBISHI, "name": name, "brand": "Example", "model": "144",
        "remote_id": learned["id"], "button_id": learned["buttons"][0]["id"], "emitter": emitter})


async def link_powerful(client, air: dict[str, Any], emitter: str) -> None:
    """A learned POWERFUL COOL signal: the synthetic frame, powered and cooling."""
    frame = encode_frame(FRAME, {**decode_frame(FRAME), "power": True, "mode": "cool"})
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in frame) + "};"
    imported = await ok(client, "homemanager/remotes/catalog/import", source="IRremoteESP8266", document=document, indexes=[0],
                        name="Example powerful", brand="Example", model="144", entry="synthetic", revision="fixture", emitter=emitter)
    learned = next(row for row in (await ok(client, "homemanager/remotes/resources"))["learned"] if row["id"] == imported["id"])
    await ok(client, "homemanager/remotes/absolute", command="link-powerful", control_id=air["id"],
             fields={"remote_id": learned["id"], "button_id": learned["buttons"][0]["id"]})


@pytest.fixture
def quick_ir(monkeypatch: pytest.MonkeyPatch) -> None:
    """Each IR send long after the previous one: the fake emitter is never still busy."""
    clock = itertools.count(1000.0, 10.0)
    monkeypatch.setattr(ir_proxy, "monotonic", lambda: next(clock))
