"""How a learned control sends (stage 5): its settings and its backup emitter, in the fake world of tests/ha_fake.

A control may name a backup emitter (`emitter_backup`): when its own emitter is offline (its ESPHome node is
disconnected) or its send fails, the backup sends it, and the answer of the press says so. All names, codes
and timings are synthetic.
"""

from __future__ import annotations

from copy import deepcopy
import itertools
from typing import Any

import pytest

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError

from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.homemanager import ir_proxy
from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.remotes import IR_STORAGE_KEY
from custom_components.homemanager.rf import RF_STORAGE_KEY
from custom_components.homemanager.send_settings import DEFAULT_CONFIRM

from .ha_fake_support import fake_call
from .sending_support import CODE, IR, RF, SETTINGS, ir_emitters, ir_remote, ok, rf_remote, save_settings, sent, ws


async def test_a_control_starts_with_the_default_settings_and_saves_its_own(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, hass_storage) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin, buttons={"Speed 1": None, "Speed 2": None})
    assert await ok(admin, f"{SETTINGS}/get", control_id="rf:fan") == {
        "control_id": "rf:fan", "confirm": DEFAULT_CONFIRM, "buttons": {}, "emitter_backup": None, "travel_s": None, "sensors": {}}

    saved = await save_settings(admin, "rf:fan", confirm={"method": "power", "power_sensor": "sensor.lamp_power", "power_w": 25},
                                buttons={"speed-2": {"method": "sound", "sound_sensor": "sensor.living_sound", "on_fail": "retry"}},
                                emitter_backup="test_combo_node", travel_s=21.5)
    assert saved["confirm"] == {**DEFAULT_CONFIRM, "method": "power", "power_sensor": "sensor.lamp_power", "power_w": 25}
    assert saved["buttons"] == {"speed-2": {"method": "sound", "sound_sensor": "sensor.living_sound", "on_fail": "retry"}}
    assert (saved["emitter_backup"], saved["travel_s"]) == ("test_combo_node", 21.5)
    # How often each sensor publishes: one reading so far, so it cannot say.
    assert saved["sensors"] == {"sensor.lamp_power": {"interval_ms": None, "slow": True},
                                "sensor.living_sound": {"interval_ms": None, "slow": True}}
    await hass.async_block_till_done()
    assert hass_storage["homemanager.send_settings"]["data"]["controls"]["rf:fan"]["emitter_backup"] == "test_combo_node"

    # A field given replaces the stored one; the others stay.
    again = await save_settings(admin, "rf:fan", buttons=None, travel_s=None)
    assert (again["buttons"], again["travel_s"], again["emitter_backup"]) == ({}, None, "test_combo_node")
    assert again["confirm"]["power_w"] == 25

    # Settings survive a restart of the integration.
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)
    assert (await ok(admin, f"{SETTINGS}/get", control_id="rf:fan"))["confirm"]["power_sensor"] == "sensor.lamp_power"


@pytest.mark.parametrize(("changes", "code"), [
    ({"confirm": {"method": "power"}}, "invalid_send_settings"),
    ({"confirm": {"method": "both", "power_sensor": "sensor.lamp_power"}}, "invalid_send_settings"),
    ({"confirm": {"method": "loud"}}, "invalid_send_settings"),
    ({"confirm": {"wait_s": 31}}, "invalid_send_settings"),
    ({"confirm": {"wait_s": 2.5}}, "invalid_send_settings"),
    ({"confirm": {"margin_db": 0}}, "invalid_send_settings"),
    ({"confirm": {"power_w": True}}, "invalid_send_settings"),
    ({"confirm": {"frequency_hz": 2000}}, "invalid_send_settings"),
    ({"confirm": {"method": "power", "power_sensor": "light.lamp"}}, "invalid_send_settings"),
    ({"confirm": {"method": "power", "power_sensor": "sensor.living_sound"}}, "invalid_sensor"),
    ({"confirm": {"method": "sound", "sound_sensor": "sensor.lamp_power"}}, "invalid_sensor"),
    ({"confirm": {"method": "sound", "sound_sensor": "sensor.no_such_microphone"}}, "invalid_sensor"),
    ({"confirm": {"method": "state", "state_entity": "switch.no_such_switch"}}, "invalid_sensor"),
    ({"buttons": {"speed-9": {"method": "none"}}}, "button_not_found"),
    ({"buttons": {"speed-1": {"method": "power"}}}, "invalid_send_settings"),
    ({"emitter_backup": "test_rf_node"}, "invalid_emitter_backup"),
    ({"emitter_backup": "test_ir_node"}, "invalid_emitter_backup"),
    ({"emitter_backup": "no-such-node"}, "invalid_emitter_backup"),
    ({"travel_s": 0}, "invalid_send_settings"),
    ({"travel_s": 601}, "invalid_send_settings"),
])
async def test_settings_are_checked_before_they_are_saved(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, changes, code) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin)
    answer = await ws(admin, f"{SETTINGS}/save", control_id="rf:fan", **changes)
    assert answer["error"]["code"] == code
    assert (await ok(admin, f"{SETTINGS}/get", control_id="rf:fan"))["confirm"] == DEFAULT_CONFIRM


async def test_settings_belong_to_learned_controls_and_administrators(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, hass_read_only_access_token) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin)
    assert (await ws(admin, f"{SETTINGS}/get", control_id="rf:nothing"))["error"]["code"] == "control_not_found"
    made = await ok(admin, "homemanager/remotes/control/save", control={"name": "Lamp", "how": "ha", "buttons": []})
    assert (await ws(admin, f"{SETTINGS}/get", control_id=made["id"]))["error"]["code"] == "not_a_learned_control"
    outsider = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await ws(outsider, f"{SETTINGS}/get", control_id="rf:fan"))["error"]["code"] == "unauthorized"
    assert (await ws(outsider, f"{SETTINGS}/save", control_id="rf:fan", travel_s=10))["error"]["code"] == "unauthorized"


async def test_settings_of_a_deleted_remote_or_button_are_dropped(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, hass_storage) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin, buttons={"Speed 1": None, "Speed 2": None})
    await save_settings(admin, "rf:fan", buttons={"speed-1": {"wait_s": 9}, "speed-2": {"wait_s": 8}}, travel_s=30)
    await ok(admin, f"{RF}/button/delete", remote_id="fan", button_id="speed-2")
    await hass.async_block_till_done()
    assert (await ok(admin, f"{SETTINGS}/get", control_id="rf:fan"))["buttons"] == {"speed-1": {"wait_s": 9}}
    await ok(admin, f"{RF}/remote/delete", remote_id="fan")
    await hass.async_block_till_done()
    assert hass_storage["homemanager.send_settings"]["data"]["controls"] == {}


async def test_settings_of_a_control_this_version_cannot_read_are_kept(
        hass: HomeAssistant, hass_storage, bundle_dir, ha_fake, hass_ws_client) -> None:
    """Only what belongs to a remote that is really gone is dropped; a record that cannot be read is written back."""
    remote = {"name": "Lamp", "transmitter": "test_rf_node", "protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0,
              "buttons": {"power": {"name": "Power", "code": CODE, "icon": None}}, "parts": {}, "layout": None}
    kept = {
        # A control with a protocol of a later version, one that is no record, and an air in a file that cannot be read.
        "rf:heater": {"emitter_backup": "test_rf_node_2", "travel_s": 30, "buttons": {"power": {"wait_s": 9}}},
        "ir:old-tv": {"confirm": {"wait_s": 7}},
        "abs:bedroom": {"emitter_backup": "ir-emitter"},
        # A control that can be read with a setting of a later version, and a kind of control of a later version.
        "rf:fan": {"confirm": {"method": "smell"}, "travel_s": 25},
        "zigbee:plug": {"travel_s": 11},
    }
    kept_positions = {"rf:heater": {"position": 40, "at": "2026-05-01T10:00:00+00:00"}, "rf:fan": {"position": "half"}}
    stored = {
        RF_STORAGE_KEY: (2, {"remotes": {"lamp": remote, "fan": {**remote, "name": "Fan"}, "heater": {**remote, "protocol": 99}},
                             "default_receiver": None}),
        IR_STORAGE_KEY: (1, {"remotes": {"old-tv": ["not", "a", "remote"]}}),
        "homemanager.absolute_remotes": (1, {"controls": {"bedroom": {"profile": "of a later version"}}}),
        "homemanager.send_settings": (1, {
            "controls": {**kept, "rf:lamp": {"travel_s": 20}, "rf:gone": {"travel_s": 5}, "ir:gone": {"travel_s": 6}},
            "positions": {**kept_positions, "rf:gone": {"position": 10, "at": "2026-05-01T10:00:00+00:00"}}}),
    }
    for key, (version, data) in stored.items():
        hass_storage[key] = {"version": version, "minor_version": 1, "key": key, "data": deepcopy(data)}
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)

    async def rename(name: str) -> dict[str, Any]:
        await ok(admin, f"{RF}/remote/save", remote_id="lamp", remote={"name": name})
        await hass.async_block_till_done()
        return hass_storage["homemanager.send_settings"]["data"]

    after = await rename("Renamed")
    assert after == {"controls": {**kept, "rf:lamp": {"travel_s": 20}}, "positions": kept_positions}
    # What cannot be read is not used: the control has the default settings until the owner saves its own.
    assert (await ok(admin, f"{SETTINGS}/get", control_id="rf:fan"))["travel_s"] is None

    assert await hass.config_entries.async_unload(entry.entry_id)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)
    await save_settings(admin, "rf:lamp", travel_s=21)
    assert await rename("Again") == {"controls": {**kept, "rf:lamp": {"travel_s": 21}}, "positions": kept_positions}

    # The owner's new settings replace the ones that could not be read, and taking them away does not bring those back.
    await save_settings(admin, "rf:fan", travel_s=12)
    assert (await rename("Fan's own"))["controls"] == {**kept, "rf:fan": {"travel_s": 12}, "rf:lamp": {"travel_s": 21}}
    await save_settings(admin, "rf:fan", travel_s=None)
    assert "rf:fan" not in (await rename("Fan's own taken away"))["controls"]


# The backup emitter ---------------------------------------------------------------


async def test_rf_sends_through_the_backup_while_the_main_node_is_down(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin)
    await save_settings(admin, "rf:fan", emitter_backup="test_combo_node")

    # With the main node up, it sends; the backup stays quiet.
    assert await ok(admin, f"{RF}/press", remote_id="fan", button_id="speed-1") == {"result": "sent"}
    assert [item["node"] for item in await sent(hass)] == ["test_rf_node"]
    await fake_call(hass, "clear_sent")

    await fake_call(hass, "set_online", node="test_rf_node", online=False)
    assert await ok(admin, f"{RF}/press", remote_id="fan", button_id="speed-1") == {
        "result": "sent", "backup": {"emitter": "test_combo_node", "reason": "unavailable"}}
    pressed = await ok(admin, "homemanager/remotes/press", control_id="rf:fan", button_id="speed-1")
    assert pressed == {"result": "sent", "via": "rf", "emitter": "Test combo node",
                       "backup": {"emitter": "test_combo_node", "name": "Test combo node", "reason": "unavailable"}}
    # The remote's Home Assistant button (automations, timers) uses the backup too.
    await hass.services.async_call("button", "press", target={"entity_id": "button.fan_speed_1"}, blocking=True)
    records = await sent(hass)
    assert [item["node"] for item in records] == ["test_combo_node"] * 3
    assert {item["data"]["code"] for item in records} == {"101101011001011001110101"}

    # With the backup down too, the press fails with our own code.
    await fake_call(hass, "set_online", node="test_combo_node", online=False)
    assert (await ws(admin, f"{RF}/press", remote_id="fan", button_id="speed-1"))["error"]["code"] == "transmitter_offline"
    # Without a backup, as before.
    await save_settings(admin, "rf:fan", emitter_backup=None)
    await fake_call(hass, "set_online", node="test_combo_node", online=True)
    assert (await ws(admin, f"{RF}/press", remote_id="fan", button_id="speed-1"))["error"]["code"] == "transmitter_offline"


async def test_rf_sends_through_the_backup_when_the_main_send_fails(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin)
    await save_settings(admin, "rf:fan", emitter_backup="test_combo_node")

    async def refuse(call: ServiceCall) -> None:
        raise HomeAssistantError("the device refused it")

    hass.services.async_register("esphome", "test_rf_node_homemanager_rf_send", refuse)
    assert await ok(admin, f"{RF}/press", remote_id="fan", button_id="speed-1") == {
        "result": "sent", "backup": {"emitter": "test_combo_node", "reason": "failed"}}
    assert [item["node"] for item in await sent(hass)] == ["test_combo_node"]

    # The main node lost its HomeManager action: the backup sends without trying it.
    hass.services.async_remove("esphome", "test_rf_node_homemanager_rf_send")
    assert await ok(admin, f"{RF}/press", remote_id="fan", button_id="speed-1") == {
        "result": "sent", "backup": {"emitter": "test_combo_node", "reason": "unavailable"}}


async def test_ir_sends_through_the_backup_emitter_while_the_main_one_is_down(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, monkeypatch: pytest.MonkeyPatch) -> None:
    # Each send finds the emitter idle again (it is busy for a moment after a send).
    clock = itertools.count(1000.0, 10.0)
    monkeypatch.setattr(ir_proxy, "monotonic", lambda: next(clock))
    admin = await hass_ws_client(hass)
    emitters = await ir_emitters(admin)
    remote_id = await ir_remote(hass, admin, emitters["Test IR node"])
    control = f"ir:{remote_id}"
    # The backup is another infrared emitter: not an RF node, not its own.
    for wrong in ("test_combo_node", emitters["Test IR node"]):
        assert (await ws(admin, f"{SETTINGS}/save", control_id=control, emitter_backup=wrong))["error"]["code"] == "invalid_emitter_backup"
    await save_settings(admin, control, emitter_backup=emitters["Test combo node"])

    assert await ok(admin, f"{IR}/press", remote_id=remote_id, button_id="power") == {"result": "sent"}
    assert [item["node"] for item in await sent(hass, "ir")] == ["test_ir_node"]
    await fake_call(hass, "clear_sent")

    await fake_call(hass, "set_online", node="test_ir_node", online=False)
    assert await ok(admin, f"{IR}/press", remote_id=remote_id, button_id="power") == {
        "result": "sent", "backup": {"emitter": emitters["Test combo node"], "reason": "unavailable"}}
    pressed = await ok(admin, "homemanager/remotes/press", control_id=control, button_id="power")
    assert pressed["emitter"] == pressed["backup"]["name"] == "Test combo node · IR transmitter"
    assert pressed["backup"]["reason"] == "unavailable"
    assert [item["node"] for item in await sent(hass, "ir")] == ["test_combo_node"] * 2
    # A backup that is offline too: our own code, nothing sent.
    await fake_call(hass, "set_online", node="test_combo_node", online=False)
    assert (await ws(admin, f"{IR}/press", remote_id=remote_id, button_id="power"))["error"]["code"] == "ir_emitter_unavailable"
    assert len(await sent(hass, "ir")) == 2
