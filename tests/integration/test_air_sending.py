"""A full-state air sends like any learned control (stage 5): its own send settings (`abs:<id>`), its backup
emitter when its own is down, «Did it respond?» with its retry, its saved answers and the `homemanager_response`
event. In the fake world of tests/ha_fake; the air's frame and every name are synthetic.
"""

from __future__ import annotations

from typing import Any

import pytest

from homeassistant.core import HomeAssistant

from custom_components.homemanager.absolute_remotes import DATA_ABSOLUTE
from custom_components.homemanager.responses import EVENT_RESPONSE

from pytest_homeassistant_custom_component.common import async_capture_events

from .ha_fake_support import fake_call, until
from .sending_support import SETTINGS, done, ir_emitters, later, make_air, no_pause, ok, quick_ir, save_settings, sent, ws  # noqa: F401

LAMP = "sensor.lamp_power"
RESPONSES = "homemanager/remotes/responses"


@pytest.fixture
async def admin(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client):
    return await hass_ws_client(hass)


@pytest.fixture
def events(hass: HomeAssistant) -> list[Any]:
    return async_capture_events(hass, EVENT_RESPONSE)


def nodes(rows: list[dict[str, Any]]) -> list[str]:
    return [row["node"] for row in rows]


async def test_an_air_sends_through_its_backup_emitter_while_its_own_is_down(hass: HomeAssistant, admin, quick_ir) -> None:
    emitters = await ir_emitters(admin)
    air = await make_air(admin, emitters["Test IR node"])
    control = f"abs:{air['id']}"
    # Its send settings, as a learned control's: the backup is another infrared emitter.
    for wrong in ("test_combo_node", emitters["Test IR node"]):
        assert (await ws(admin, f"{SETTINGS}/save", control_id=control, emitter_backup=wrong))["error"]["code"] == "invalid_emitter_backup"
    saved = await save_settings(admin, control, emitter_backup=emitters["Test combo node"])
    assert saved["control_id"] == control and saved["emitter_backup"] == emitters["Test combo node"]
    assert (await ok(admin, f"{SETTINGS}/get", control_id=control))["emitter_backup"] == emitters["Test combo node"]
    await hass.async_block_till_done()

    await hass.services.async_call("button", "press", target={"entity_id": "button.living_ac_turn_on"}, blocking=True)
    assert nodes(await sent(hass, "ir")) == ["test_ir_node"]
    assert "backup" not in hass.data[DATA_ABSOLUTE].items[air["id"]]["requested"]

    await fake_call(hass, "set_online", node="test_ir_node", online=False)
    # The Home Assistant button, the panel's send, a program, «Resend state»: all through the backup.
    await hass.services.async_call("button", "press", target={"entity_id": "button.living_ac_turn_off"}, blocking=True)
    answer = await ok(admin, "homemanager/remotes/absolute", command="send", control_id=air["id"],
                      fields={"state": {**air["state"], "power": True}})
    assert answer["requested"]["backup"] == {"emitter": emitters["Test combo node"], "reason": "unavailable"}
    hass.data[DATA_ABSOLUTE].sleep = no_pause
    await ok(admin, "homemanager/remotes/absolute/send", command="resend", control_id=air["id"], fields={"times": 2})
    assert nodes(await sent(hass, "ir")) == ["test_ir_node"] + ["test_combo_node"] * 4
    # A backup that is down too: the air's own error, nothing sent.
    await fake_call(hass, "set_online", node="test_combo_node", online=False)
    refused = await ws(admin, "homemanager/remotes/absolute", command="send", control_id=air["id"],
                       fields={"state": {**air["state"], "power": False}})
    assert refused["error"]["code"] == "ir_emitter_unavailable"
    assert len(await sent(hass, "ir")) == 5


async def test_an_air_is_checked_retried_and_its_answers_kept(
        hass: HomeAssistant, admin, events, quick_ir) -> None:
    emitters = await ir_emitters(admin)
    air = await make_air(admin, emitters["Test IR node"])
    control = f"abs:{air['id']}"
    await save_settings(admin, control, emitter_backup=emitters["Test combo node"],
                        confirm={"method": "power", "power_sensor": LAMP, "power_w": 40, "wait_s": 4, "on_fail": "retry"},
                        buttons={"power_off": {"method": "none"}})
    await fake_call(hass, "set_online", node="test_ir_node", online=False)
    await hass.async_block_till_done()

    await hass.services.async_call("button", "press", target={"entity_id": "button.living_ac_turn_on"}, blocking=True)
    listening = await until(lambda: [event.data for event in events], hass)
    assert listening[0] == {"control_id": control, "source": "abs", "remote_id": air["id"], "button_id": "power_on",
                            "at": listening[0]["at"], "method": "power", "wait_s": 4, "on_fail": "retry", "phase": "listening"}
    # Nothing rose: the same signal again, through the backup, then it responds.
    await fake_call(hass, "react", kind="ir", entity_id=LAMP, value=45, delay=0.5)
    later(hass, 5)
    await until(lambda: len(hass.data["hm_fake"].sent("ir")) == 2, hass)
    first, again = await sent(hass, "ir")
    assert nodes([first, again]) == ["test_combo_node"] * 2 and first["data"] == again["data"]
    later(hass, 1)
    answer = (await done(hass, events))[0]
    assert answer["result"] == "responded" and answer["attempts"] == 2
    assert [event.data["phase"] for event in events] == ["listening", "retrying", "done"]
    rows = (await ok(admin, f"{RESPONSES}/list", control_id=control))["responses"]
    assert [(row["button_id"], row["result"]) for row in rows] == [("power_on", "responded")]

    # Its buttons can say otherwise: turning it off is not checked.
    events.clear()
    await hass.services.async_call("button", "press", target={"entity_id": "button.living_ac_turn_off"}, blocking=True)
    later(hass, 5)
    await hass.async_block_till_done()
    assert events == []
    assert (await ws(admin, f"{RESPONSES}/list", control_id=control, button_id="nope"))["error"]["code"] == "button_not_found"
