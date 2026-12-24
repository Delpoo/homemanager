"""Real availability of ESPHome nodes (stage 5), with the fake nodes of tests/ha_fake.

ESPHome keeps a node's config entry loaded and its actions registered while the device is away; only its
runtime data (`available`) and its entities (`unavailable`) say so. HomeManager must read that:

- `rf/devices` reports the node offline;
- `rf/transmitters` keeps it, offline, and a press answers `transmitter_offline`, never Home Assistant's
  `home_assistant_error`; an action that fails on a node that is online answers `transmitter_failed`;
- `remotes/ir/devices` keeps its IR emitters and receivers, offline, and nothing is sent to them.

All names, codes and timings are synthetic.
"""

from __future__ import annotations

from typing import Any

import pytest

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError

from .ha_fake_support import fake_call

CODE = "101101011001011001110101"
IR_TIMINGS = [9000, -4500, 560, -560, 560, -1690, 560, -560, 560, -40_000]
RF = "homemanager/rf"
IR = "homemanager/remotes/ir"


async def _ws(client, message_type: str, **fields: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def _rf_remote(client, transmitter: str, remote_id: str = "fan") -> None:
    assert (await _ws(client, f"{RF}/remote/save", remote_id=remote_id, remote={"name": "Fan", "transmitter": transmitter}))["success"]
    assert (await _ws(client, f"{RF}/button/save", remote_id=remote_id, button={"name": "Speed 1"}, code=CODE))["success"]


async def test_a_disconnected_rf_node_stays_listed_offline_and_answers_our_own_code(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await _rf_remote(admin, "test_rf_node")
    await fake_call(hass, "set_online", node="test_rf_node", online=False)

    listed = {item["id"]: item for item in (await _ws(admin, f"{RF}/transmitters"))["result"]["transmitters"]}
    assert set(listed) == {"test_rf_node", "test_combo_node"}
    assert (listed["test_rf_node"]["online"], listed["test_combo_node"]["online"]) == (False, True)

    # Every way of pressing gets HomeManager's code: rf/press, the controls' press and the trial send.
    pressed = await _ws(admin, f"{RF}/press", remote_id="fan", button_id="speed-1")
    assert pressed["error"]["code"] == "transmitter_offline"
    pressed = await _ws(admin, "homemanager/remotes/press", control_id="rf:fan", button_id="speed-1")
    assert pressed["error"]["code"] == "transmitter_offline"
    # The remote's HA button entity raises a Home Assistant error with the reason.
    with pytest.raises(HomeAssistantError, match="not connected"):
        await hass.services.async_call("button", "press", target={"entity_id": "button.fan_speed_1"}, blocking=True)
    assert (await fake_call(hass, "sent", kind="rf"))["sent"] == []

    capture = await _ws(admin, f"{RF}/capture", transmitter="test_combo_node", seconds=5)
    assert capture["success"]
    await fake_call(hass, "capture", node="test_combo_node", code=CODE)
    candidate = (await admin.receive_json())["event"]["candidate"]
    trial = await _ws(admin, f"{RF}/test", candidate_id=candidate["candidate_id"], transmitter="test_rf_node")
    assert trial["error"]["code"] == "transmitter_offline"

    # The diagnostics' test send keeps answering as it did.
    tested = await _ws(admin, "homemanager/remotes/diagnostics/rf_test", remote_id="fan", button_id="speed-1")
    assert tested["error"]["code"] == "diagnostic_send_failed"

    await fake_call(hass, "set_online", node="test_rf_node", online=True)
    listed = {item["id"]: item for item in (await _ws(admin, f"{RF}/transmitters"))["result"]["transmitters"]}
    assert listed["test_rf_node"]["online"] is True
    assert (await _ws(admin, f"{RF}/press", remote_id="fan", button_id="speed-1"))["result"] == {"result": "sent"}


@pytest.mark.parametrize("ha_fake_config", [{"nodes": [{"name": "lab-node", "rf": ["transmitter"]}]}])
async def test_a_failing_action_on_an_online_node_answers_transmitter_failed(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await _rf_remote(admin, "lab_node")

    async def refuse(call: ServiceCall) -> None:
        raise HomeAssistantError("the device refused it")

    # The node is connected, but its action fails.
    hass.services.async_register("esphome", "lab_node_homemanager_rf_send", refuse)
    pressed = await _ws(admin, f"{RF}/press", remote_id="fan", button_id="speed-1")
    assert pressed["error"]["code"] == "transmitter_failed"
    assert "refused" not in pressed["error"]["message"]


async def test_the_ir_list_shows_a_disconnected_node_offline_and_never_sends_to_it(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    before = (await _ws(admin, f"{IR}/devices"))["result"]
    await fake_call(hass, "set_online", node="test_ir_node", online=False)
    after = (await _ws(admin, f"{IR}/devices"))["result"]
    # The same rows in the same order; only the disconnected node's ones say `online: false`.
    for kind in ("receivers", "emitters"):
        assert [item["id"] for item in after[kind]] == [item["id"] for item in before[kind]]
        assert {item["device_name"]: item.get("online", True) for item in after[kind]} == {
            "Test IR node": False, "Test combo node": True}
    emitter = next(item["id"] for item in after["emitters"] if item["device_name"] == "Test IR node")
    receiver = next(item["id"] for item in after["receivers"] if item["device_name"] == "Test IR node")

    # Nothing is captured from it, nor saved for it, nor sent through it.
    capture = await _ws(admin, f"{IR}/capture", receiver_id=receiver)
    assert capture["error"]["code"] == "ir_receiver_unavailable"
    other = next(item["id"] for item in after["receivers"] if item["device_name"] == "Test combo node")
    capture = await _ws(admin, f"{IR}/capture", receiver_id=other)
    assert capture["success"]
    assert await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=IR_TIMINGS) == {"delivered": 1}
    learned = (await admin.receive_json())["event"]
    signal = {"candidate_id": learned["candidate_id"], "carrier_hz": 38_000, "carrier_source": "known"}
    assert (await _ws(admin, f"{IR}/test", **signal, emitter_id=emitter))["error"]["code"] == "ir_emitter_unavailable"
    saved = await _ws(admin, f"{IR}/save", **signal, emitter_id=emitter, remote_name="TV", button_name="Power")
    assert saved["error"]["code"] == "ir_emitter_unavailable"
    assert (await fake_call(hass, "sent", kind="ir"))["sent"] == []


async def test_an_ir_control_keeps_its_emitter_name_while_the_node_is_away(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    devices = (await _ws(admin, f"{IR}/devices"))["result"]
    emitter = next(item["id"] for item in devices["emitters"] if item["device_name"] == "Test IR node")
    receiver = next(item["id"] for item in devices["receivers"] if item["device_name"] == "Test combo node")
    assert (await _ws(admin, f"{IR}/capture", receiver_id=receiver))["success"]
    await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=IR_TIMINGS)
    learned = (await admin.receive_json())["event"]
    saved = await _ws(admin, f"{IR}/save", candidate_id=learned["candidate_id"], carrier_hz=38_000, carrier_source="known",
                      emitter_id=emitter, remote_name="TV", button_name="Power")
    assert saved["success"], saved

    await fake_call(hass, "set_online", node="test_ir_node", online=False)
    controls = (await _ws(admin, "homemanager/remotes/controls"))["result"]["controls"]
    assert next(item for item in controls if item["id"] == f"ir:{saved['result']['id']}")["emitter"] == "Test IR node · IR transmitter"
    pressed = await _ws(admin, "homemanager/remotes/press", control_id=f"ir:{saved['result']['id']}", button_id="power")
    assert pressed["error"]["code"] == "ir_emitter_unavailable"
