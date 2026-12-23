"""Verify absolute Mitsubishi state, local adapters, and sends through the air's Home Assistant buttons
(stage 5: the server's own schedules moved to Home Assistant automations)."""
from unittest.mock import Mock

from homeassistant.exceptions import HomeAssistantError
import pytest

from custom_components.homemanager.absolute_profiles import (
    MITSUBISHI, checksum, decode_frame, decode_signal, encode_frame, encode_signal,
)
from custom_components.homemanager.absolute_remotes import DATA_ABSOLUTE, AbsoluteRemotes
from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.ir_proxy import IrProxy
from custom_components.homemanager.remote_catalog import parse_catalog

TX = "esphome:22222222222222222222222222222222"
REFERENCE = bytes.fromhex("23 cb 26 01 00 20 18 08 36 c0 00 00 00 00 00 00 00 00")
FRAME = REFERENCE[:17] + bytes([checksum(REFERENCE)])
FLIPPER = """Filetype: IR signals file
Version: 1
#
name: Demo power
type: raw
frequency: 38000
duty_cycle: 0.330000
data: 500 700 500 800
#
name: Unsupported
type: parsed
protocol: Unknown
address: 00 00 00 00
command: 00 00 00 00
"""


def test_mitsubishi_wire_checksum_and_all_fields():
    assert decode_signal(encode_signal(FRAME)) == FRAME
    state = {**decode_frame(FRAME), "power": False, "temperature": 19.5, "mode": "heat",
             "fan": "quiet", "vane": "swing", "wide_vane": "left", "native_timer": "both",
             "clock": "20:30", "start_time": "22:00", "stop_time": "07:00"}
    frame = encode_frame(FRAME, state)
    assert decode_frame(frame) == state
    assert frame[-1] == checksum(frame)
    with pytest.raises(ModelError, match="valid Mitsubishi"):
        decode_frame(frame[:-1] + bytes([(frame[-1] + 1) & 255]))
    with pytest.raises(ModelError, match="10-minute"):
        encode_frame(FRAME, {**state, "clock": "20:31"})


def test_catalog_keeps_partial_match_and_never_treats_unknown_protocol_as_raw():
    rows = parse_catalog("Flipper-IRDB", FLIPPER)
    assert rows[0][0] == "Demo power"
    assert rows[0][1].timings_us == (500, -700, 500, -800)
    assert rows[1] == ("Unsupported", None, "unsupported_signal")
    smart = parse_catalog("SmartIR", '{"commands":{"off":[560,680,560]}}')
    assert smart[0][1].timings_us == (560, -680, 560)
    assert parse_catalog("IRremoteESP8266", "uint16_t rawData[3] = {560, 680, 560};")[0][1].timings_us == (560, -680, 560)


async def _call(client, suffix, **fields):
    await client.send_json_auto_id({"type": "homemanager/remotes/" + suffix, **fields})
    result = await client.receive_json()
    assert result["success"], result
    return result["result"]


async def test_import_and_create_absolute_then_turn_off_with_its_button_persists_the_request(
    hass, setup_integration, hass_ws_client, hass_storage, monkeypatch,
):
    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Synthetic"}]})
    send = Mock()
    monkeypatch.setattr(IrProxy, "send", send)
    admin = await hass_ws_client(hass)
    partial = await _call(admin, "catalog/preview", source="Flipper-IRDB", document=FLIPPER)
    assert [row["supported"] for row in partial] == [True, False]
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in FRAME) + "};"
    info = dict(source="IRremoteESP8266", document=document, indexes=[0], name="Example AC",
                brand="Mitsubishi Electric", model="Example 144", entry="synthetic vector", revision="fixture", emitter=TX)
    imported = await _call(admin, "catalog/import", **info)
    assert imported["added"] == 1
    assert (await _call(admin, "catalog/import", **info, remote_id=imported["id"]))["duplicates"] == 1
    saved = (await _call(admin, "resources"))["learned"][0]
    assert saved["buttons"][0]["provenance"]["revision"] == "fixture"
    assert saved["buttons"][0]["provenance"]["protocol"] == MITSUBISHI
    created = await _call(admin, "absolute", command="create", fields={
        "profile": MITSUBISHI, "name": "Synthetic AC", "brand": "Mitsubishi Electric", "model": "144",
        "remote_id": saved["id"], "button_id": saved["buttons"][0]["id"], "emitter": TX,
    })
    assert "seed" not in created and created["requested"] is None
    # Stage 5 · the planned exception: schedules are Home Assistant automations of the air's buttons now.
    assert created["schedules"] == []
    await admin.send_json_auto_id({"type": "homemanager/remotes/absolute", "command": "schedule", "control_id": created["id"],
                                   "fields": {"days": [2], "zone": "UTC", "time": "12:34", "power": False, "state": created["state"]}})
    assert (await admin.receive_json())["error"]["code"] == "schedules_moved"
    assert "schedules" not in hass_storage["homemanager.absolute_remotes"]["data"]["controls"][created["id"]]
    await hass.async_block_till_done()
    send.assert_not_called()
    await hass.services.async_call("button", "press", {"entity_id": "button.synthetic_ac_turn_off"}, blocking=True)
    assert send.call_count == 1
    assert not decode_frame(decode_signal(send.call_args.args[1]))["power"]
    absolute: AbsoluteRemotes = hass.data[DATA_ABSOLUTE]
    result = absolute.resources()["controls"][0]
    assert result["requested"]["status"] == "sent" and result["state"]["power"] is False
    assert hass_storage["homemanager.absolute_remotes"]["data"]["controls"][created["id"]]["requested"]["state"]["power"] is False
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    restored = hass.data[DATA_ABSOLUTE]
    assert restored.resources()["controls"][0]["requested"]["status"] == "sent"
    assert send.call_count == 1


async def test_an_emitter_that_fails_on_one_air_does_not_stop_another(
    hass, setup_integration, hass_ws_client, monkeypatch,
):
    """An automation pressing two airs' buttons: the first emitter failing leaves the second one working."""
    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Synthetic"}]})
    calls = []

    def send(self, emitter, signal, **kwargs):
        calls.append(emitter)
        if len(calls) == 1:
            raise ModelError("ir_emitter_unavailable", "emitter not ready")

    monkeypatch.setattr(IrProxy, "send", send)
    admin = await hass_ws_client(hass)
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in FRAME) + "};"
    imported = await _call(admin, "catalog/import", source="IRremoteESP8266", document=document, indexes=[0],
                           name="Example AC", brand="Example", model="144", entry="synthetic", revision="fixture", emitter=TX)
    saved = (await _call(admin, "resources"))["learned"][0]
    assert imported["added"] == 1
    for name in ("First AC", "Second AC"):
        await _call(admin, "absolute", command="create", fields={
            "profile": MITSUBISHI, "name": name, "brand": "Example", "model": "144",
            "remote_id": saved["id"], "button_id": saved["buttons"][0]["id"], "emitter": TX,
        })
    await hass.async_block_till_done()
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call("button", "press", {"entity_id": "button.first_ac_turn_on"}, blocking=True)
    await hass.services.async_call("button", "press", {"entity_id": "button.second_ac_turn_on"}, blocking=True)
    assert len(calls) == 2
    results = {row["name"]: row["requested"] for row in hass.data[DATA_ABSOLUTE].resources()["controls"]}
    assert results["First AC"] is None and results["Second AC"]["status"] == "sent"


async def test_programs_of_the_air_are_whole_states_run_with_one_tap(
    hass, setup_integration, hass_ws_client, monkeypatch,
):
    """0.14: up to six programs; running one sends its whole state and becomes the state."""
    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Synthetic"}]})
    send = Mock()
    monkeypatch.setattr(IrProxy, "send", send)
    admin = await hass_ws_client(hass)
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in FRAME) + "};"
    imported = await _call(admin, "catalog/import", source="IRremoteESP8266", document=document, indexes=[0],
                           name="Example AC", brand="Mitsubishi Electric", model="Example 144",
                           entry="synthetic vector", revision="fixture", emitter=TX)
    saved = (await _call(admin, "resources"))["learned"][0]
    created = await _call(admin, "absolute", command="create", fields={
        "profile": MITSUBISHI, "name": "Synthetic AC", "brand": "Mitsubishi Electric", "model": "144",
        "remote_id": imported["id"], "button_id": saved["buttons"][0]["id"], "emitter": TX,
    })
    # It arrives with the four examples of the mockup, each a whole state the air accepts.
    assert [(item["name"], item["icon"], item["state"]["mode"]) for item in created["programs"]] == [
        ("Sleep", "mdi:weather-night", "cool"), ("Dry", "mdi:water-percent", "dry"),
        ("Saving", "mdi:leaf", "cool"), ("Quick", "mdi:lightning-bolt", "cool")]
    for example in created["programs"]:
        control = await _call(admin, "absolute", command="program", control_id=created["id"],
                              fields={"program_id": example["id"], "remove": True})
    assert control["programs"] == []
    night = {**created["state"], "power": True, "temperature": 26}
    control = await _call(admin, "absolute", command="program", control_id=created["id"],
                          fields={"name": "Dormir", "icon": "mdi:weather-night", "state": night})
    assert [(item["name"], item["icon"], item["state"]["temperature"]) for item in control["programs"]] == [
        ("Dormir", "mdi:weather-night", 26)]
    program = control["programs"][0]["id"]
    ran = await _call(admin, "absolute", command="run-program", control_id=created["id"], fields={"program_id": program})
    assert send.call_count == 1 and ran["state"]["temperature"] == 26
    for i in range(5):
        await _call(admin, "absolute", command="program", control_id=created["id"],
                    fields={"name": f"P{i}", "state": created["state"]})
    await admin.send_json({"id": 999, "type": "homemanager/remotes/absolute", "command": "program",
                           "control_id": created["id"], "fields": {"name": "Uno más", "state": created["state"]}})
    assert not (await admin.receive_json())["success"]
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    assert len(hass.data[DATA_ABSOLUTE].resources()["controls"][0]["programs"]) == 6


async def test_my_libraries_recognise_a_signal_and_bring_buttons_with_template_names(
    hass, setup_integration, hass_ws_client, monkeypatch,
):
    """0.14: a kept library says which button a capture probably is, and its buttons come in named as asked."""
    from custom_components.homemanager.ir_libraries import DATA_IR_LIBRARIES, _reachable, similarity

    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Synthetic"}]})
    admin = await hass_ws_client(hass)
    added = await _call(admin, "libraries/add", source="Flipper-IRDB", document=FLIPPER,
                        name="Demo TV", brand="Ejemplo", model="T1")
    assert added["count"] == 1 and added["brand"] == "Ejemplo"
    assert [row["name"] for row in await _call(admin, "libraries/entries", library_id=added["id"])] == ["Demo power"]
    assert similarity([500, -700, 500, -800], [520, -690, 480, -810]) == 1.0
    assert similarity([500, -700, 500, -800], [2000, -3000, 2000, -3000]) < 0.5
    found = hass.data[DATA_IR_LIBRARIES].match((510, -705, 495, -790))
    assert found[0]["entry"] == "Demo power" and found[0]["model"] == "T1" and found[0]["score"] >= 0.75
    # Off the event loop, with the same answer; a signal of another length is never compared.
    assert await hass.data[DATA_IR_LIBRARIES].async_match((510, -705, 495, -790)) == found
    # A library switched off is not compared; on again, it is.
    assert added["recognise"] is True
    off = await _call(admin, "libraries/recognise", library_id=added["id"], enabled=False)
    assert off["recognise"] is False and (await _call(admin, "libraries/list"))[0]["recognise"] is False
    assert await hass.data[DATA_IR_LIBRARIES].async_match((510, -705, 495, -790)) == []
    await _call(admin, "libraries/recognise", library_id=added["id"], enabled=True)
    assert await hass.data[DATA_IR_LIBRARIES].async_match((510, -705, 495, -790)) == found
    assert _reachable(4, 4) and _reachable(100, 98) and not _reachable(4, 60) and not _reachable(200, 40)
    brought = await _call(admin, "libraries/bring", library_id=added["id"], indexes=[0],
                          names={"0": "Encender / apagar"}, emitter=TX, remote_name="Tele")
    learned = (await _call(admin, "resources"))["learned"]
    remote = next(item for item in learned if item["id"] == brought["id"])
    assert remote["name"] == "Tele" and remote["buttons"][0]["name"] == "Encender / apagar"
    assert remote["buttons"][0]["provenance"]["revision"] == "Mis bibliotecas"
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)
    assert [row["name"] for row in await _call(admin, "libraries/list")] == ["Demo TV"]
    await _call(admin, "libraries/remove", library_id=added["id"])
    assert await _call(admin, "libraries/list") == []
