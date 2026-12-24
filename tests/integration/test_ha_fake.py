"""The test integration of tests/ha_fake with HomeManager's real code.

hm_fake's fake ESPHome nodes (RF package and native IR proxy), sensors, robot
and discovery are loaded next to HomeManager in the in-process Home
Assistant. All names, codes and timings are synthetic.
"""

from __future__ import annotations

import asyncio
from typing import Any

import pytest

from homeassistant.core import Event, HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.service import async_get_all_descriptions

from custom_components.homemanager.rf_websocket import DATA_RF

from .ha_fake_support import fake_call, until

CODE = "101101011001011001110101"
IR_TIMINGS = [9000, -4500, 560, -560, 560, -1690, 560, -560, 560, -40_000]
RF_SEND = "homemanager/rf"
IR_API = "homemanager/remotes/ir"


async def _ws(client, message_type: str, **fields: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def _rf_remote(client, transmitter: str, remote_id: str = "fan") -> None:
    saved = await _ws(client, f"{RF_SEND}/remote/save", remote_id=remote_id,
                      remote={"name": "Fan", "transmitter": transmitter, "pulse_us": 400, "repeats": 6})
    assert saved["success"], saved
    assert (await _ws(client, f"{RF_SEND}/button/save", remote_id=remote_id, button={"name": "Speed 1"}, code=CODE))["success"]


async def test_standard_world(hass: HomeAssistant, ha_fake) -> None:
    status = await fake_call(hass, "status")
    assert set(status["nodes"]) == {"test_ir_node", "test_rf_node", "test_combo_node"}
    assert status["nodes"]["test_rf_node"]["rf"] == ["receiver", "transmitter"]
    assert status["nodes"]["test_ir_node"]["ir_entities"] == ["infrared.test_ir_node_ir_receiver", "infrared.test_ir_node_ir_transmitter"]
    assert status["robots"] == ["robot"]
    assert status["sensors"] == ["sensor.lamp_power", "sensor.living_sound", "sensor.test_combo_node_sound_level", "sensor.tv_power"]
    assert {entry.data["device_name"] for entry in hass.config_entries.async_loaded_entries("esphome")} == {
        "test-ir-node", "test-rf-node", "test-combo-node"}
    # ESPHome's device actions of the RF package, only on nodes with RF.
    assert {name for name in hass.services.async_services_for_domain("esphome")} == {
        f"{node}_homemanager_rf_{action}" for node in ("test_rf_node", "test_combo_node") for action in ("send", "capture")}
    # Every service has a description, as `get_services` gives them to the panel.
    descriptions = await async_get_all_descriptions(hass)
    assert set(descriptions["hm_fake"]) == set(hass.services.async_services_for_domain("hm_fake"))
    assert set(descriptions["esphome"]["test_rf_node_homemanager_rf_send"]["fields"]) == {"code", "protocol", "pulse_length", "repeats", "wait_us"}
    assert descriptions["roborock"]["get_maps"]["response"] == {"optional": False}


@pytest.mark.parametrize("ha_fake_config", [{"nodes": [{"name": "lab-node", "rf": "transmitter"}], "record_services": ["light"]}])
async def test_a_configured_world_replaces_the_standard_one(hass: HomeAssistant, ha_fake) -> None:
    status = await fake_call(hass, "status")
    assert list(status["nodes"]) == ["lab_node"]
    assert status["robots"] == [] and status["sensors"] == []
    assert hass.services.has_service("esphome", "lab_node_homemanager_rf_send")
    assert not hass.services.has_service("esphome", "lab_node_homemanager_rf_capture")
    assert ha_fake.recorded_domains == {"light"}
    assert not hass.config_entries.flow.async_progress()


async def test_rf_learning_and_press_through_homemanager(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, monkeypatch) -> None:
    monkeypatch.setattr("custom_components.homemanager.rf.ECHO_WAIT_SECONDS", 0.05)
    admin = await hass_ws_client(hass)
    node = ha_fake.node("test_rf_node")
    transmitters = (await _ws(admin, f"{RF_SEND}/transmitters"))["result"]["transmitters"]
    assert sorted((item["id"], item["name"], item["can_capture"]) for item in transmitters) == [
        ("test_combo_node", "Test combo node", True), ("test_rf_node", "Test RF node", True)]
    assert next(item for item in transmitters if item["id"] == "test_rf_node")["device_id"] == node.device_id

    # Outside a capture window the package sends nothing to Home Assistant.
    assert await fake_call(hass, "capture", node="test_rf_node", code=CODE, pulse_length=400) == {"delivered": 0}
    capture = await _ws(admin, f"{RF_SEND}/capture", transmitter="test_rf_node", seconds=20)
    assert capture["success"]
    assert 19 < node.rf_window_seconds() <= 20
    assert await fake_call(hass, "capture", node="test_rf_node", code=CODE, pulse_length=400) == {"delivered": 1}
    candidate = (await admin.receive_json())["event"]["candidate"]
    assert (candidate["protocol"], candidate["nbits"], candidate["pulse_us"], candidate["confirmed"]) == (1, 24, 400, True)
    assert CODE not in str(candidate)
    # Stopping the capture closes the node's window.
    assert (await _ws(admin, "unsubscribe_events", subscription=capture["id"]))["success"]
    await hass.async_block_till_done()
    assert node.rf_window_seconds() == 0

    assert (await _ws(admin, f"{RF_SEND}/remote/save", remote_id="fan",
                      remote={"name": "Fan", "transmitter": "test_rf_node", "pulse_us": 400, "repeats": 6}))["success"]
    saved = await _ws(admin, f"{RF_SEND}/button/save", remote_id="fan", button={"name": "Speed 1"}, candidate_id=candidate["candidate_id"])
    assert saved["success"]

    await fake_call(hass, "clear_sent")
    events: list[Event] = []
    hass.bus.async_listen("hm_fake_sent", events.append)
    assert (await _ws(admin, f"{RF_SEND}/press", remote_id="fan", button_id=saved["result"]["id"]))["result"] == {"result": "sent"}
    await hass.async_block_till_done(wait_background_tasks=True)
    [record] = (await fake_call(hass, "sent", kind="rf"))["sent"]
    assert record["node"] == "test_rf_node"
    assert record["service"] == "esphome.test_rf_node_homemanager_rf_send"
    assert record["data"] == {"code": CODE, "protocol": 1, "pulse_length": 400, "repeats": 6, "wait_us": 0}
    assert "rejected" not in record
    assert [event.data for event in events] == [record]
    # Nobody heard it: the receivers opened their window, none has echo on.
    assert hass.data[DATA_RF].echoes["fan"]["result"] == "not_heard"


async def test_rf_echo_is_heard_by_homemanager(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, monkeypatch) -> None:
    monkeypatch.setattr("custom_components.homemanager.rf.ECHO_WAIT_SECONDS", 0.05)
    admin = await hass_ws_client(hass)
    await _rf_remote(admin, "test_rf_node")
    await fake_call(hass, "set_echo", node="test_combo_node", echo=True)
    assert (await _ws(admin, f"{RF_SEND}/press", remote_id="fan", button_id="speed-1"))["success"]
    await hass.async_block_till_done(wait_background_tasks=True)
    echo = hass.data[DATA_RF].echoes["fan"]
    assert echo["result"] == "heard" and echo["by"] == "Test combo node"


async def test_ir_learning_and_press_through_homemanager(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    node = ha_fake.node("test_ir_node")
    devices = (await _ws(admin, f"{IR_API}/devices"))["result"]
    assert sorted(item["name"] for item in devices["receivers"]) == ["Test IR node · IR receiver", "Test combo node · IR receiver"]
    assert sorted(item["name"] for item in devices["emitters"]) == ["Test IR node · IR transmitter", "Test combo node · IR transmitter"]
    receiver = next(item for item in devices["receivers"] if item["device_name"] == "Test IR node")
    emitter = next(item for item in devices["emitters"] if item["device_name"] == "Test IR node")
    # Both found in the entity registry, on the node's device.
    assert receiver["device"] == emitter["device"] == node.device_id

    capture = await _ws(admin, f"{IR_API}/capture", receiver_id=receiver["id"])
    assert capture["success"]
    await until(lambda: node.ir_listeners, hass)
    assert await fake_call(hass, "capture", node="test_ir_node", timings=IR_TIMINGS) == {"delivered": 1}
    learned = (await admin.receive_json())["event"]
    assert learned["count"] == len(IR_TIMINGS) and learned["duration_us"] == sum(map(abs, IR_TIMINGS))
    assert hass.states.get("infrared.test_ir_node_ir_receiver").state not in ("unknown", "unavailable")
    assert (await _ws(admin, "unsubscribe_events", subscription=capture["id"]))["success"]

    # A trial send to the emitter named by its entity id, then saved and pressed.
    signal = {"candidate_id": learned["candidate_id"], "carrier_hz": 38_000, "carrier_source": "known"}
    assert (await _ws(admin, f"{IR_API}/test", **signal, emitter_id="infrared.test_ir_node_ir_transmitter"))["result"] == {"result": "sent"}
    saved = await _ws(admin, f"{IR_API}/save", **signal, emitter_id=emitter["id"], remote_name="TV", button_name="Power")
    assert saved["success"], saved
    await fake_call(hass, "clear_sent")
    # HomeManager paces a node: right after the trial it is still busy.
    pressed = await _ws(admin, f"{IR_API}/press", remote_id=saved["result"]["id"], button_id="power")
    assert pressed["error"]["code"] == "ir_transmitter_busy"
    await asyncio.sleep(0.2)
    pressed = await _ws(admin, f"{IR_API}/press", remote_id=saved["result"]["id"], button_id="power")
    assert pressed["result"] == {"result": "sent"}
    [record] = (await fake_call(hass, "sent", kind="ir"))["sent"]
    key = next(spec.key for spec in node.ir_specs if spec.object_id == "ir_transmitter")
    assert record["node"] == "test_ir_node" and record["entity_id"] == "infrared.test_ir_node_ir_transmitter"
    assert record["data"] == {"key": key, "carrier_frequency": 38_000, "timings": IR_TIMINGS, "repeat_count": 1, "device_id": 0}
    assert hass.states.get("infrared.test_ir_node_ir_transmitter").state not in ("unknown", "unavailable")


async def test_an_offline_node_is_unavailable_to_homemanager(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await _rf_remote(admin, "test_combo_node")
    combo = ha_fake.node("test_combo_node")
    devices = (await _ws(admin, f"{IR_API}/devices"))["result"]
    receiver = next(item for item in devices["receivers"] if item["device_name"] == "Test combo node")
    capture = await _ws(admin, f"{IR_API}/capture", receiver_id=receiver["id"])
    assert capture["success"]
    await until(lambda: combo.ir_listeners, hass)

    await fake_call(hass, "set_online", node="test_combo_node", online=False)
    # A capture on it ends as a disconnected receiver does.
    assert (await admin.receive_json())["event"] == {"status": "error", "code": "ir_receiver_unavailable"}
    # Its IR emitter and receiver stay in the list, offline (ir_proxy.py); the others are listed as before.
    devices = (await _ws(admin, f"{IR_API}/devices"))["result"]
    combo = [item for item in devices["receivers"] + devices["emitters"] if item["device_name"] == "Test combo node"]
    assert sorted(item["name"] for item in combo) == ["Test combo node · IR receiver", "Test combo node · IR transmitter"]
    assert all(item["online"] is False for item in combo)
    assert all("online" not in item for item in devices["receivers"] + devices["emitters"] if item not in combo)
    for entity_id in ("infrared.test_combo_node_ir_transmitter", "infrared.test_combo_node_ir_receiver", "sensor.test_combo_node_sound_level"):
        assert hass.states.get(entity_id).state == "unavailable"
    # Its entry stays loaded and its RF actions stay registered, as with ESPHome; a press answers an error code of
    # HomeManager's own (rf.py) and nothing is sent.
    pressed = await _ws(admin, f"{RF_SEND}/press", remote_id="fan", button_id="speed-1")
    assert not pressed["success"] and pressed["error"]["code"] == "transmitter_offline"
    assert (await fake_call(hass, "sent", kind="rf"))["sent"] == []
    assert await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=IR_TIMINGS) == {"delivered": 0}

    await fake_call(hass, "set_online", node="test_combo_node", online=True)
    devices = (await _ws(admin, f"{IR_API}/devices"))["result"]
    assert "Test combo node" in {item["device_name"] for item in devices["emitters"]}
    assert all("online" not in item for item in devices["receivers"] + devices["emitters"])
    assert hass.states.get("sensor.test_combo_node_sound_level").state == "-60.0"
    assert (await _ws(admin, f"{RF_SEND}/press", remote_id="fan", button_id="speed-1"))["result"] == {"result": "sent"}
    await hass.async_block_till_done(wait_background_tasks=True)
    assert [record["node"] for record in (await fake_call(hass, "sent", kind="rf"))["sent"]] == ["test_combo_node"]


async def test_rf_devices_lists_the_nodes(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    devices = {item["id"]: item for item in (await _ws(admin, f"{RF_SEND}/devices"))["result"]["devices"]}
    assert set(devices) == {"test_ir_node", "test_rf_node", "test_combo_node"}
    assert devices["test_rf_node"] | {"device_id": None} == {
        "id": "test_rf_node", "name": "Test RF node", "device_id": None, "manufacturer": "Espressif", "model": "hm_fake node",
        "online": True, "has_package": True, "can_capture": True}
    assert devices["test_ir_node"]["has_package"] is False
    device = dr.async_get(hass).async_get(devices["test_rf_node"]["device_id"])
    host = ha_fake.node("test_rf_node").host
    assert host.startswith("192.0.2.") and device.configuration_url == f"http://{host}:80"


async def test_rf_devices_reports_a_disconnected_node(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    # An ESPHome entry stays loaded while its device is disconnected: rf.py reads ESPHome's runtime data.
    admin = await hass_ws_client(hass)
    await fake_call(hass, "set_online", node="test_rf_node", online=False)
    devices = {item["id"]: item for item in (await _ws(admin, f"{RF_SEND}/devices"))["result"]["devices"]}
    assert devices["test_rf_node"]["online"] is False
    assert devices["test_combo_node"]["online"] is True
    await fake_call(hass, "set_online", node="test_rf_node", online=True)
    devices = {item["id"]: item for item in (await _ws(admin, f"{RF_SEND}/devices"))["result"]["devices"]}
    assert devices["test_rf_node"]["online"] is True


async def test_roborock_maps_entities_and_recorded_commands(hass: HomeAssistant, ha_fake, hass_ws_client, hass_admin_user) -> None:
    rooms = {16: "Kitchen", 17: "Living", 18: "Bedroom", 19: "Hall"}
    maps = await hass.services.async_call("roborock", "get_maps", target={"entity_id": "vacuum.robot"}, blocking=True, return_response=True)
    assert maps == {"vacuum.robot": {"maps": [{"flag": 0, "name": "Floor 1", "rooms": rooms}]}}
    # As the panel reads it, over the websocket (JSON keys are strings).
    admin = await hass_ws_client(hass)
    answer = await _ws(admin, "call_service", domain="roborock", service="get_maps", target={"entity_id": "vacuum.robot"}, return_response=True)
    assert answer["result"]["response"]["vacuum.robot"]["maps"][0]["rooms"] == {str(key): name for key, name in rooms.items()}

    registry = er.async_get(hass)
    vacuum = registry.async_get("vacuum.robot")
    assert vacuum.platform == "roborock"
    on_device = er.async_entries_for_device(registry, vacuum.device_id)
    assert sorted(item.entity_id for item in on_device if item.domain == "button" and item.entity_category is None) == [
        "button.robot_after_dinner", "button.robot_morning_clean"]
    assert [item.entity_id for item in on_device if item.entity_category is not None] == ["button.robot_reset_main_brush_consumable"]
    assert hass.states.get("select.robot_mop_mode").attributes["options"] == ["standard", "deep", "deep_plus", "fast"]
    assert hass.states.get("select.robot_mop_intensity").attributes["options"] == ["off", "mild", "moderate", "intense"]
    robot = hass.states.get("vacuum.robot")
    assert robot.state == "docked" and robot.attributes["fan_speed"] == "balanced" and "max" in robot.attributes["fan_speed_list"]

    await fake_call(hass, "clear_sent")
    params = [{"segments": [16, 18], "repeat": 2}]
    await hass.services.async_call("vacuum", "send_command", {"command": "app_segment_clean", "params": params},
                                   target={"entity_id": "vacuum.robot"}, blocking=True)
    assert (await _ws(admin, "call_service", domain="select", service="select_option", service_data={"option": "deep"},
                      target={"entity_id": "select.robot_mop_mode"}))["success"]
    await hass.services.async_call("vacuum", "set_fan_speed", {"fan_speed": "max"}, target={"entity_id": "vacuum.robot"}, blocking=True)
    await hass.services.async_call("button", "press", target={"entity_id": "button.robot_morning_clean"}, blocking=True)
    records = (await fake_call(hass, "sent", kind="service"))["sent"]
    assert [(item["service"], item["data"]) for item in records] == [
        ("vacuum.send_command", {"command": "app_segment_clean", "params": params, "entity_id": "vacuum.robot"}),
        ("select.select_option", {"option": "deep", "entity_id": ["select.robot_mop_mode"]}),
        ("vacuum.set_fan_speed", {"fan_speed": "max", "entity_id": "vacuum.robot"}),
        ("button.press", {"entity_id": "button.robot_morning_clean"}),
    ]
    # Who asked: the websocket call carries its user.
    assert records[1]["user_id"] == hass_admin_user.id
    assert hass.states.get("vacuum.robot").state == "cleaning"
    assert hass.states.get("select.robot_mop_mode").state == "deep"

    # New routines in the app: they appear after the robot is reloaded.
    await fake_call(hass, "set_robot", robot="vacuum.robot", routines=["Morning clean", "After dinner", "Weekend"])
    await hass.async_block_till_done()
    assert hass.states.get("button.robot_weekend") is not None
    assert registry.async_get("button.robot_weekend").device_id == vacuum.device_id


async def test_power_and_sound_sensors(hass: HomeAssistant, ha_fake) -> None:
    lamp = hass.states.get("sensor.lamp_power")
    assert float(lamp.state) == 0
    assert (lamp.attributes["device_class"], lamp.attributes["unit_of_measurement"], lamp.attributes["state_class"]) == ("power", "W", "measurement")
    sound = hass.states.get("sensor.living_sound")
    assert (sound.attributes["device_class"], sound.attributes["unit_of_measurement"], sound.attributes["state_class"]) == ("sound_pressure", "dB", "measurement")
    registry = er.async_get(hass)
    plug = dr.async_get(hass).async_get(registry.async_get("sensor.lamp_power").device_id)
    assert plug.name == "Lamp plug"
    # The microphone of an ESPHome node, like a `sound_level` sensor (dBFS values in dB).
    level = registry.async_get("sensor.test_combo_node_sound_level")
    assert level.platform == "esphome" and level.device_id == ha_fake.node("test_combo_node").device_id
    assert float(hass.states.get(level.entity_id).state) == -60

    await fake_call(hass, "set_value", entity_id="sensor.lamp_power", value=42.5)
    assert hass.states.get("sensor.lamp_power").state == "42.5"
    await fake_call(hass, "set_value", entity_id="sensor.lamp_power", value=None)
    assert hass.states.get("sensor.lamp_power").state == "unknown"
    await fake_call(hass, "set_value", entity_id="sensor.lamp_power", available=False)
    assert hass.states.get("sensor.lamp_power").state == "unavailable"
    await fake_call(hass, "set_value", entity_id="sensor.lamp_power", value=3, available=True)
    assert hass.states.get("sensor.lamp_power").state == "3.0"

    # A sensor can answer the next transmission, for "did it respond?".
    await fake_call(hass, "react", entity_id="sensor.tv_power", value=85, delay=0, kind="rf", node="test-rf-node")
    await hass.services.async_call("esphome", "test_rf_node_homemanager_rf_send",
                                   {"code": CODE, "protocol": 1, "pulse_length": 350, "repeats": 4, "wait_us": 0}, blocking=True)
    await until(lambda: hass.states.get("sensor.tv_power").state == "85.0", hass)
    assert ha_fake.reactions == []


async def test_the_package_rejects_what_its_firmware_rejects(hass: HomeAssistant, ha_fake) -> None:
    await hass.services.async_call("esphome", "test_rf_node_homemanager_rf_send",
                                   {"code": "10201", "protocol": 1, "pulse_length": 350, "repeats": 4, "wait_us": 0}, blocking=True)
    await hass.services.async_call("esphome", "test_rf_node_homemanager_rf_send",
                                   {"code": CODE, "protocol": 3, "pulse_length": 350, "repeats": 4, "wait_us": 0}, blocking=True)
    assert [item["rejected"] for item in (await fake_call(hass, "sent"))["sent"]] == ["code must be binary", "unsupported protocol"]


async def test_a_discovered_esphome_node_waits_in_flow_progress(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    progress = (await _ws(admin, "config_entries/flow/progress"))["result"]
    [flow] = [item for item in progress if item["handler"] == "esphome"]
    assert flow["step_id"] == "discovery_confirm"
    assert flow["context"]["source"] == "zeroconf"
    assert flow["context"]["title_placeholders"] == {"name": "Test new node"}

    assert (await fake_call(hass, "discover", name="test-other-node"))["type"] == "form"
    progress = (await _ws(admin, "config_entries/flow/progress"))["result"]
    assert len([item for item in progress if item["handler"] == "esphome"]) == 2
    # Discovering a node that is already set up finds nothing new.
    assert (await fake_call(hass, "discover", name="test-rf-node"))["reason"] == "already_configured"

    # Adding it makes an ESPHome device without the RF package.
    result = await hass.config_entries.flow.async_configure(flow["flow_id"], {})
    assert result["type"] == "create_entry"
    await hass.async_block_till_done()
    devices = {item["id"]: item for item in (await _ws(admin, f"{RF_SEND}/devices"))["result"]["devices"]}
    assert devices["test_new_node"]["has_package"] is False and devices["test_new_node"]["name"] == "Test new node"


async def test_churn_makes_the_changes(hass: HomeAssistant, ha_fake) -> None:
    changes: list[str] = []

    def changed(event: Event) -> None:
        if event.data["old_state"] is not None and event.data["entity_id"].startswith("sensor.hm_fake_churn_"):
            changes.append(event.data["entity_id"])

    hass.bus.async_listen("state_changed", changed)
    result = await fake_call(hass, "churn", changes=30, entities=3)
    await hass.async_block_till_done()
    assert result["changes"] == 30 and result["entity_ids"] == [f"sensor.hm_fake_churn_{index}" for index in range(3)]
    assert len(changes) == 30 and {changes.count(entity_id) for entity_id in result["entity_ids"]} == {10}
    assert float(hass.states.get("sensor.hm_fake_churn_0").state) == 10

    # At a rate: 10 changes at 200 per second take about 45 ms; a second run still changes every value.
    result = await fake_call(hass, "churn", changes=10, entities=2, rate=200)
    await hass.async_block_till_done()
    assert result["seconds"] >= 0.04 and len(changes) == 40

    # hm_fake's own sensors change through their entities.
    await fake_call(hass, "churn", changes=4, entity_ids=["sensor.lamp_power"])
    assert float(hass.states.get("sensor.lamp_power").state) == 4


async def test_raw_rf_timings_and_a_forced_reception(hass: HomeAssistant, ha_fake) -> None:
    heard: list[Event] = []
    hass.bus.async_listen("esphome.homemanager_rf_raw", heard.append)
    timings = ",".join(str(value) for value in [350, -1050] * 20)
    assert await fake_call(hass, "capture", node="test_rf_node", timings=timings) == {"delivered": 0}
    assert await fake_call(hass, "capture", node="test_rf_node", timings=timings, force=True) == {"delivered": 1}
    # Fewer than 32 timings never leave the node, as with the package.
    assert await fake_call(hass, "capture", node="test_rf_node", timings="350,-1050", force=True) == {"delivered": 0}
    await hass.async_block_till_done()
    assert [event.data for event in heard] == [{"device_id": ha_fake.node("test_rf_node").device_id, "timings": timings}]


async def test_the_configuration_is_the_truth_on_restart(hass: HomeAssistant, ha_fake) -> None:
    from custom_components.hm_fake import _async_apply, world  # noqa: PLC0415

    await _async_apply(hass, world({"nodes": [{"name": "test-rf-node", "rf": ["transmitter"]}]}))
    await hass.async_block_till_done()
    assert [entry.data["device_name"] for entry in hass.config_entries.async_entries("esphome") if entry.source == "import"] == ["test-rf-node"]
    assert set(ha_fake.nodes) == {"test_rf_node"} and ha_fake.node("test_rf_node").rf == {"transmitter"}
    assert set(hass.services.async_services_for_domain("esphome")) == {"test_rf_node_homemanager_rf_send"}
    assert hass.config_entries.async_entries("roborock") == []
