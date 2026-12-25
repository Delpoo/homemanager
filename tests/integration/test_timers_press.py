"""Timers that press a symbol's button (timers.py, docs/app-schema.md «How a timer presses a button»).
Invented remotes, codes and entities only."""

from datetime import timedelta

import pytest
import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import ServiceCall
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.controls import DATA_CONTROLS
from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.state_source import DATA_STATE_SOURCE
from custom_components.homemanager.timers import DATA_TIMERS, Timers, timer_input

from .app_world import delete, home, save, source, symbol

LAMP_ON, LAMP_OFF, FAN_TOGGLE = "101010101010101010100001", "101010101010101010100010", "101010101010101010100011"
RF_STORE = {"version": 2, "minor_version": 1, "key": "homemanager.rf", "data": {"default_receiver": None, "remotes": {"test-fan": {
    "name": "Test fan", "transmitter": "test_tx", "protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0,
    "buttons": {"lamp-on": {"name": "Lamp on", "code": LAMP_ON}, "lamp-off": {"name": "Lamp off", "code": LAMP_OFF},
                "fan": {"name": "Fan", "code": FAN_TOGGLE}},
    "parts": {"lamp": {"name": "Lamp", "kind": "light", "speeds": None, "roles": {"on": "lamp-on", "off": "lamp-off"}},
              "test-fan": {"name": "Test fan", "kind": "fan", "speeds": None, "roles": {"toggle": "fan"}}},
    "layout": None}}}}
HA_CONTROL = {"name": "Test heater remote", "how": "ha", "buttons": [
    {"id": "power", "name": "Power", "fn": "power", "service": "test.record", "data": {}},
]}


@pytest.fixture
async def world(hass, hass_storage, bundle_dir, hass_admin_user):
    """An RF remote (a light part and a fan part) on an invented transmitter, a Home Assistant control with a
    toggle, and HomeManager loaded."""
    hass_storage["homemanager.rf"] = RF_STORE
    esphome = MockConfigEntry(domain="esphome", data={"device_name": "test-tx"}, title="Test transmitter")
    esphome.add_to_hass(hass)
    dr.async_get(hass).async_get_or_create(config_entry_id=esphome.entry_id, identifiers={("esphome", "test-tx")}, name="Test transmitter")
    rf_sent: list[str] = []
    recorded: list[ServiceCall] = []

    async def rf_send(call: ServiceCall) -> None:
        rf_sent.append(call.data["code"])

    async def record(call: ServiceCall) -> None:
        recorded.append(call)

    hass.services.async_register("esphome", "test_tx_homemanager_rf_send", rf_send)
    hass.services.async_register("test", "record", record)
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[DATA_CONTROLS].async_save(None, HA_CONTROL)
    hass.states.async_set("switch.test_heater", "off")
    await save(hass, home("flat", [
        symbol("ceiling-lamp", "light", controls=["rf:test-fan"], state=source("sendOnly")),
        symbol("heater", entities=["switch.test_heater"], controls=["hm:test-heater-remote"]),
    ]))
    return {"timers": hass.data[DATA_TIMERS], "rf_sent": rf_sent, "recorded": recorded, "admin": hass_admin_user}


def _results(timers):
    """What came of each timer that was due, as `timers/subscribe` says it."""
    told = []
    timers.async_subscribe(lambda event: told.append((event["ended"]["result"], event["ended"]["code"])) if "ended" in event else None)
    return told


async def _later(hass, minutes):
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=minutes))
    await hass.async_block_till_done()


def test_a_button_timer_names_a_control_a_button_a_home_and_a_symbol():
    raw = {"control": "rf:test-fan", "button": "lamp-off", "home": "flat", "symbol": "ceiling-lamp", "minutes": 30}
    assert timer_input(raw) == {**raw, "when": None}
    assert timer_input({**raw, "when": "on"})["when"] == "on"
    for bad in ({"control": "test-fan"}, {"control": "xx:test-fan"}, {"button": "Lamp off"}, {"when": "maybe"}, {"when": True},
                {"home": "Flat"}, {"home": None}, {"symbol": "Ceiling lamp"}, {"minutes": 0}, {"minutes": 1441}, {"minutes": 2.0}):
        with pytest.raises(ModelError):
            timer_input({**raw, **bad})


async def test_an_rf_button_with_a_part_role_is_pressed(hass, world):
    """«Lamp off» is the light part's off: it has no button entity, and the timer still presses it."""
    registry = er.async_get(hass)
    assert registry.async_get_entity_id("button", DOMAIN, "rf_test-fan_lamp-off") is None
    assert registry.async_get_entity_id("light", DOMAIN, "rf_test-fan_lamp") is not None
    timer = await world["timers"].async_start(
        {"control": "rf:test-fan", "button": "lamp-off", "home": "flat", "symbol": "ceiling-lamp", "minutes": 20}, world["admin"].id)
    assert timer["control"] == "rf:test-fan" and timer["when"] is None and set(timer) == {
        "id", "control", "button", "when", "home", "symbol", "minutes", "end"}
    await _later(hass, 19)
    assert world["rf_sent"] == []
    await _later(hass, 21)
    assert world["rf_sent"] == [LAMP_OFF]
    # Pressed like remotes/press, the sendOnly lamp now assumes off.
    assert hass.data[DATA_STATE_SOURCE].state("flat", "ceiling-lamp") == "off"
    assert world["timers"].public() == []


@pytest.mark.parametrize(("when", "state", "pressed"), [("off", "off", True), ("off", "on", False), ("on", "on", True), ("on", "off", False)])
async def test_with_when_it_presses_only_if_the_device_is_off_or_on(hass, world, when, state, pressed):
    """`power` in 30 minutes with a toggle: press only if it is off then; `off` with a toggle: only if on."""
    await world["timers"].async_start({"control": "hm:test-heater-remote", "button": "power", "when": when, "home": "flat",
                                       "symbol": "heater", "minutes": 30}, world["admin"].id)
    # The state that counts is the one when the timer fires, not when it was started.
    hass.states.async_set("switch.test_heater", state)
    await hass.async_block_till_done()
    told = _results(world["timers"])
    await _later(hass, 31)
    assert told == [("running", ""), ("sent", "") if pressed else ("skipped", "other_state")]
    assert len(world["recorded"]) == (1 if pressed else 0)
    if pressed:
        assert world["recorded"][0].context.user_id == world["admin"].id


async def test_with_when_an_unknown_state_presses_nothing(hass, world):
    await world["timers"].async_start({"control": "rf:test-fan", "button": "fan", "when": "off", "home": "flat",
                                       "symbol": "ceiling-lamp", "minutes": 5}, None)
    told = _results(world["timers"])
    await _later(hass, 6)
    assert world["rf_sent"] == [] and told == [("running", ""), ("skipped", "unknown_state")]


async def test_a_timer_whose_symbol_or_home_is_gone_presses_nothing(hass, world):
    timers: Timers = world["timers"]
    for symbol_id in ("ceiling-lamp", "heater"):
        await timers.async_start({"control": "rf:test-fan" if symbol_id == "ceiling-lamp" else "hm:test-heater-remote",
                                  "button": "lamp-on" if symbol_id == "ceiling-lamp" else "power", "home": "flat",
                                  "symbol": symbol_id, "minutes": 10}, None)
    await save(hass, home("flat", [symbol("heater", entities=["switch.test_heater"], controls=["hm:test-heater-remote"])]))
    await _later(hass, 11)
    # The lamp was deleted: nothing sent; the heater still exists: pressed.
    assert world["rf_sent"] == [] and len(world["recorded"]) == 1
    await timers.async_start({"control": "hm:test-heater-remote", "button": "power", "home": "flat", "symbol": "heater", "minutes": 10}, None)
    await delete(hass, "flat")
    told = _results(timers)
    await _later(hass, 22)
    assert len(world["recorded"]) == 1 and timers.public() == [] and told == [("running", ""), ("skipped", "gone")]


async def test_a_button_timer_is_checked_when_started(hass, world):
    timers = world["timers"]
    base = {"control": "rf:test-fan", "button": "lamp-on", "home": "flat", "symbol": "ceiling-lamp", "minutes": 5}
    for change, message in (({"home": "nowhere"}, "not in that home"), ({"symbol": "nobody"}, "not in that home"),
                            ({"control": "hm:test-heater-remote", "button": "power"}, "not one of the symbol's"),
                            ({"button": "missing"}, "cannot be sent")):
        with pytest.raises(ModelError, match=message):
            await timers.async_start({**base, **change}, None)
    assert timers.public() == []


async def test_a_button_timer_comes_back_after_a_restart(hass, world, hass_storage):
    started = await world["timers"].async_start(
        {"control": "rf:test-fan", "button": "lamp-on", "home": "flat", "symbol": "ceiling-lamp", "minutes": 15}, None)
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.timers"]["data"]["timers"][started["id"]]
    assert stored["control"] == "rf:test-fan" and stored["symbol"] == "ceiling-lamp"
    await world["timers"].async_close()
    again = Timers(hass)
    await again.async_load()
    hass.data[DATA_TIMERS] = again
    await hass.async_block_till_done()
    assert [timer["id"] for timer in again.public()] == [started["id"]]
    await _later(hass, 16)
    assert world["rf_sent"] == [LAMP_ON]
    await again.async_close()


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager_test/timers_start_before",
    vol.Required("entity_id"): str,
    vol.Required("service"): str,
    vol.Optional("data"): dict,
    vol.Required("minutes"): int,
})
@websocket_api.async_response
async def _start_before(hass, connection, msg):
    """`homemanager/timers/start` as it was declared before button timers, to compare its answers."""
    connection.send_result(msg["id"])


async def test_websocket_starts_both_shapes_and_answers_today_s_shape_as_before(hass, world, hass_ws_client):
    websocket_api.async_register_command(hass, _start_before)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homemanager/timers/start", "control": "rf:test-fan", "button": "lamp-off",
                                    "when": "on", "home": "flat", "symbol": "ceiling-lamp", "minutes": 45})
    answer = await client.receive_json()
    assert answer["success"] and answer["result"]["when"] == "on" and answer["result"]["minutes"] == 45
    hass.states.async_set("switch.test_service_plug", "on")
    hass.services.async_register("switch", "turn_off", lambda call: None)
    await client.send_json_auto_id({"type": "homemanager/timers/start", "entity_id": "switch.test_service_plug", "service": "turn_off", "minutes": 5})
    answer = await client.receive_json()
    assert answer["success"] and set(answer["result"]) == {"id", "entity_id", "service", "data", "minutes", "end"}
    # A message of today's shape that is wrong gets today's answer, word for word, in this Home Assistant's wording.
    for message in (
        {"service": "turn_off", "minutes": 5},
        {"entity_id": "switch.x", "service": "turn_off", "minutes": "5"},
        {"entity_id": "switch.x", "service": "turn_off", "minutes": 5, "extra": 1},
        {"entity_id": "switch.x", "minutes": 5},
        {"entity_id": "switch.x", "service": "turn_off", "data": [], "minutes": 5},
        {"entity_id": "switch.x", "service": "turn_off", "minutes": 5, "home": "flat"},
    ):
        await client.send_json_auto_id({"type": "homemanager_test/timers_start_before", **message})
        before = (await client.receive_json())["error"]
        await client.send_json_auto_id({"type": "homemanager/timers/start", **message})
        assert (await client.receive_json())["error"] == before
        assert before["code"] == "invalid_format" and (message.get("extra") is None or "extra" in before["message"])
    # The button shape is checked as strictly.
    await client.send_json_auto_id({"type": "homemanager/timers/start", "control": "rf:test-fan", "button": "lamp-off",
                                    "when": "later", "home": "flat", "symbol": "ceiling-lamp", "minutes": 5})
    assert (await client.receive_json())["error"]["code"] == "invalid_format"
    await client.send_json_auto_id({"type": "homemanager/timers/start", "control": "rf:test-fan", "button": "lamp-off",
                                    "entity_id": "switch.x", "home": "flat", "symbol": "ceiling-lamp", "minutes": 5})
    assert (await client.receive_json())["error"]["code"] == "invalid_format"
