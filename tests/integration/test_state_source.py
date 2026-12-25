"""The on/off state of each symbol, on the server (state_source.py): reported, measured, sendOnly. Invented data only."""

from datetime import timedelta

import pytest

from homeassistant.core import Context
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_fire_time_changed_exact, async_mock_service

from custom_components.homemanager.controls import DATA_CONTROLS
from custom_components.homemanager.state_source import (
    DATA_STATE_SOURCE, OFF, ON, TOGGLE, StateSources, power_watts, press_effect, reported_state, usable_buttons,
)

from .app_world import delete, home, save, source, symbol


def _row(button_id, fn, part=("", "", ""), has_signal=True):
    return {"id": button_id, "name": button_id, "icon": None, "fn": fn, "part": part[0], "part_kind": part[1],
            "part_entity": part[2], "has_signal": has_signal}


@pytest.fixture
async def sources(hass, setup_integration) -> StateSources:
    return hass.data[DATA_STATE_SOURCE]


def _events(sources: StateSources, home_id: str) -> list:
    seen: list = []
    sources.async_subscribe(home_id, lambda home, symbols, deleted: seen.append((symbols, deleted)))
    return seen


# —— reading a state ——

def test_a_reported_value_reads_as_on_off_or_unknown():
    cases = [
        ("switch.plug", "on", True, ON), ("switch.plug", "off", True, OFF), ("switch.plug", "unavailable", True, None),
        ("switch.plug", "unknown", True, None), ("light.lamp", "On ", True, ON),
        # A climate in any mode but off is on; a TV on standby is off; a vacuum is on only while it works.
        ("climate.air", "cool", True, ON), ("climate.air", "heat_cool", True, ON), ("climate.air", "off", True, OFF),
        ("media_player.tv", "standby", True, OFF), ("media_player.tv", "idle", True, ON), ("media_player.tv", "paused", True, ON),
        ("vacuum.robot", "cleaning", True, ON), ("vacuum.robot", "docked", True, OFF), ("vacuum.robot", "error", True, OFF),
        ("cover.blind", "open", True, ON), ("cover.blind", "closing", True, ON), ("cover.blind", "closed", True, OFF),
        # Numbers are on above zero, as text or as an attribute.
        ("sensor.power", "12.5", True, ON), ("sensor.power", "0", True, OFF), ("sensor.power", "-3", True, OFF),
        ("sensor.power", "nan", True, None), ("cover.blind", 40, False, ON), ("light.lamp", 0, False, OFF),
        ("light.lamp", True, False, ON), ("light.lamp", False, False, OFF), ("light.lamp", None, False, None),
        ("climate.air", "cooling", False, ON), ("climate.air", "idle", False, OFF), ("climate.air", [1], False, None),
        # Words it does not know say nothing.
        ("sensor.washer", "Finished", True, None), ("select.mode", "eco", True, None),
    ]
    for entity_id, value, main, expected in cases:
        assert reported_state(entity_id, value, main=main) == expected, (entity_id, value, main)


def test_power_is_read_in_watts():
    from homeassistant.core import State

    assert power_watts(State("sensor.p", "12.5", {"unit_of_measurement": "W"})) == 12.5
    assert power_watts(State("sensor.p", "0.25", {"unit_of_measurement": "kW"})) == 250
    assert power_watts(State("sensor.p", "40")) == 40
    for bad in ("unavailable", "unknown", "abc", "inf"):
        assert power_watts(State("sensor.p", bad)) is None
    assert power_watts(None) is None


def test_what_a_pressed_button_does_follows_the_keys_of_the_symbol_type():
    assert press_effect("light", "power.on") == ON and press_effect("light", "power.off") == OFF
    assert press_effect("light", "power") == TOGGLE and press_effect("light", "scene.read") is None
    assert press_effect("cover", "coverPad.open") == ON and press_effect("cover", "position.down") == OFF
    assert press_effect("robot", "clean") == TOGGLE and press_effect("robot", "clean.start") == ON
    assert press_effect("robot", "dock") == OFF and press_effect("robot", "clean.pause") == OFF
    assert press_effect("ac", "acMode.cool") is None and press_effect("fan", "lightOn.on") is None
    # Types without keys use power alone.
    assert press_effect("custom", "power.on") == ON and press_effect("fridge", "power") == TOGGLE


def test_a_symbol_presses_only_its_own_parts_as_the_schema_says():
    fan_part, lamp_part = ("fan", "fan", "fan.ceiling"), ("lamp", "light", "light.ceiling_lamp")
    rows = [_row("toggle", "power", fan_part), _row("lamp", "power", lamp_part), _row("all-off", "power.off", fan_part),
            _row("all-off", "power.off", lamp_part), _row("timer", "timer.2"), _row("wanted", "power.on", has_signal=False)]
    # A light symbol never presses the fan's part; its own light part's buttons are its power.
    assert usable_buttons("light", ["light.ceiling_lamp"], rows) == [("lamp", "power"), ("all-off", "power.off"), ("timer", "timer.2")]
    # The fan symbol naming its fan entity presses the fan part; the light part's buttons are its lightOn.
    assert usable_buttons("fan", ["fan.ceiling"], rows) == [("toggle", "power"), ("all-off", "power.off"), ("timer", "timer.2")]
    # Naming no part entity: a single part of a kind counts.
    assert usable_buttons("fan", ["fan.other"], rows) == [
        ("toggle", "power"), ("lamp", "lightOn"), ("all-off", "power.off"), ("all-off", "lightOn.off"), ("timer", "timer.2")]
    # A light on a fan remote with a loose lightOn button: loose power buttons are the fan's.
    loose = [_row("power", "power"), _row("light", "lightOn"), _row("light-off", "lightOn.off")]
    assert usable_buttons("light", [], loose) == [("light", "power"), ("light-off", "power.off")]
    assert usable_buttons("fan", [], loose) == [("power", "power"), ("light", "lightOn"), ("light-off", "lightOn.off")]


# —— reported ——

async def test_reported_follows_the_entity_or_its_attribute(hass, sources):
    hass.states.async_set("switch.test_plug", "off")
    hass.states.async_set("climate.test_air", "cool", {"hvac_action": "idle"})
    await save(hass, home("flat", [
        symbol("plug", entities=["switch.test_plug"]),
        symbol("air", "ac", entities=["climate.test_air"], state=source("reported", "climate.test_air", "hvac_action")),
        symbol("air-mode", "ac", entities=["climate.test_air"]),
    ]))
    assert {key: value["state"] for key, value in sources.public("flat").items()} == {"plug": OFF, "air": OFF, "air-mode": ON}
    assert sources.public("flat")["plug"]["reading_type"] == "reported"
    seen = _events(sources, "flat")
    hass.states.async_set("switch.test_plug", "on")
    hass.states.async_set("climate.test_air", "cool", {"hvac_action": "cooling"})
    await hass.async_block_till_done()
    assert [list(symbols) for symbols, _ in seen] == [["plug"], ["air"]]
    assert sources.state("flat", "plug") == ON and sources.state("flat", "air") == ON
    # A change that leaves on as on says nothing; unavailable is unknown.
    hass.states.async_set("climate.test_air", "heat", {"hvac_action": "heating"})
    hass.states.async_set("switch.test_plug", "unavailable")
    await hass.async_block_till_done()
    assert [list(symbols) for symbols, _ in seen[2:]] == [["plug"]]
    assert seen[-1][0]["plug"] == {"state": None, "reading_type": "reported", "since": None}
    assert sources.state("flat", "missing") is None and sources.state("nowhere", "plug") is None


# —— measured: on after 10 s above the threshold ——

async def test_measured_is_on_after_ten_seconds_strictly_above_the_threshold(hass, sources, freezer):
    hass.states.async_set("sensor.test_power", "0", {"unit_of_measurement": "W"})
    await save(hass, home("flat", [symbol("heater", entities=["switch.test_heater"],
                                          state=source("measured", sensor="sensor.test_power", threshold=10))]))
    assert sources.state("flat", "heater") == OFF

    async def power(value, seconds=0.0):
        if seconds:
            freezer.tick(timedelta(seconds=seconds))
            async_fire_time_changed_exact(hass)
        if value is not None:
            hass.states.async_set("sensor.test_power", value, {"unit_of_measurement": "W"})
        await hass.async_block_till_done()
        return sources.state("flat", "heater")

    # Exactly the threshold is not above it, however long it lasts.
    assert await power("10") == OFF
    assert await power(None, 60) == OFF
    # Just above it: still off at 9.9 s, on at 10 s, and on since it went above.
    went_above = dt_util.utcnow()
    assert await power("10.1") == OFF
    assert await power(None, 9.9) == OFF
    assert await power(None, 0.1) == ON
    assert sources.since("flat", "heater") == went_above
    # More power keeps it on; back to the threshold is off at once.
    assert await power("900", 5) == ON
    assert await power("10", 1) == OFF
    # A dip under the threshold starts the 10 s again.
    assert await power("50", 1) == OFF
    assert await power("5", 9) == OFF
    assert await power("50", 1) == OFF
    assert await power(None, 9) == OFF
    assert await power(None, 1) == ON
    # No number is unknown, and coming back starts again from off.
    assert await power("unavailable", 1) is None
    assert await power("30", 1) == OFF
    assert await power(None, 10) == ON


async def test_measured_uses_its_threshold_and_the_sensor_unit(hass, sources, freezer):
    hass.states.async_set("sensor.test_power_kw", "0.02", {"unit_of_measurement": "kW"})
    await save(hass, home("flat", [symbol("oven", entities=["switch.test_oven"],
                                          state=source("measured", sensor="sensor.test_power_kw", threshold=25))]))
    freezer.tick(timedelta(seconds=30))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert sources.state("flat", "oven") == OFF  # 20 W
    hass.states.async_set("sensor.test_power_kw", "0.026", {"unit_of_measurement": "kW"})
    await hass.async_block_till_done()
    freezer.tick(timedelta(seconds=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert sources.state("flat", "oven") == ON  # 26 W


async def test_a_reading_already_above_for_long_is_on_when_homemanager_starts(hass, setup_integration, freezer):
    hass.states.async_set("sensor.test_power", "120")
    hass.states.async_set("sensor.fresh_power", "120")
    await save(hass, home("flat", [
        symbol("old", entities=["switch.test_old"], state=source("measured", sensor="sensor.test_power")),
        symbol("fresh", entities=["switch.test_fresh"], state=source("measured", sensor="sensor.fresh_power")),
    ]))
    freezer.tick(timedelta(minutes=5))
    hass.states.async_set("sensor.fresh_power", "130")
    sources = StateSources(hass, hass.data["homemanager"].app)
    await sources.async_load()
    # Unchanged for five minutes: on since 10 s after it changed. Changed just now: off for 10 s more.
    assert sources.state("flat", "old") == ON
    assert sources.state("flat", "fresh") == OFF
    freezer.tick(timedelta(seconds=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert sources.state("flat", "fresh") == ON
    await sources.async_close()


# —— sendOnly: what was last sent ——

HA_CONTROL = {"name": "Test lamp remote", "how": "ha", "buttons": [
    {"id": "on", "name": "On", "fn": "power.on", "service": "test.record", "data": {}},
    {"id": "off", "name": "Off", "fn": "power.off", "service": "test.record", "data": {}},
    {"id": "toggle", "name": "Toggle", "fn": "power", "service": "test.record", "data": {}},
    {"id": "scene", "name": "Read", "fn": "scene.read", "service": "test.record", "data": {}},
]}


async def test_send_only_assumes_what_its_controls_sent_and_survives_a_restart(hass, sources, hass_storage):
    async_mock_service(hass, "test", "record")
    controls = hass.data[DATA_CONTROLS]
    await controls.async_save(None, HA_CONTROL)
    await save(hass, home("flat", [symbol("lamp", "light", controls=["hm:test-lamp-remote"]),
                                   symbol("other", "light", controls=[])]))
    assert sources.public("flat")["lamp"] == {"state": None, "reading_type": "sendOnly", "since": None}
    seen = _events(sources, "flat")

    async def press(button):
        await controls.async_press("hm:test-lamp-remote", button, Context())
        await hass.async_block_till_done()
        return sources.state("flat", "lamp")

    # A toggle from an unknown state still knows nothing; a scene says nothing about on or off.
    assert await press("toggle") is None
    assert await press("scene") is None
    assert await press("on") == ON
    assert await press("toggle") == OFF
    assert await press("toggle") == ON
    assert await press("off") == OFF
    assert sources.state("flat", "other") is None
    assert [symbols for symbols, _ in seen] == [{"lamp": {"state": state, "reading_type": "sendOnly", "since": symbols["lamp"]["since"]}}
                                                for (symbols, _), state in zip(seen, [ON, OFF, ON, OFF])]
    assert hass_storage["homemanager.state_source"]["data"]["assumed"]["flat"]["lamp"]["state"] == OFF

    # Corrected by hand, then read back by a new instance as after a restart.
    await sources.async_assume("flat", "lamp", True)
    await hass.async_block_till_done()
    again = StateSources(hass, hass.data["homemanager"].app)
    await again.async_load()
    assert again.state("flat", "lamp") == ON
    await again.async_close()


async def test_send_only_follows_actions_on_its_main_entity_only(hass, sources):
    async_mock_service(hass, "light", "turn_on")
    async_mock_service(hass, "light", "toggle")
    async_mock_service(hass, "climate", "set_hvac_mode")
    await save(hass, home("flat", [
        symbol("strip", "light", entities=["light.test_strip", "light.test_other"], state=source("sendOnly")),
        symbol("ir-air", "ac", entities=["climate.test_ir_air"], state=source("sendOnly")),
    ]))
    await hass.services.async_call("light", "turn_on", {"entity_id": "light.test_other"}, blocking=True)
    assert sources.state("flat", "strip") is None
    await hass.services.async_call("light", "turn_on", target={"entity_id": ["light.test_strip"]}, blocking=True)
    assert sources.state("flat", "strip") == ON
    await hass.services.async_call("light", "toggle", {"entity_id": "light.test_strip"}, blocking=True)
    assert sources.state("flat", "strip") == OFF
    await hass.services.async_call("climate", "set_hvac_mode", {"entity_id": "climate.test_ir_air", "hvac_mode": "cool"}, blocking=True)
    assert sources.state("flat", "ir-air") == ON
    await hass.services.async_call("climate", "set_hvac_mode", {"entity_id": "climate.test_ir_air", "hvac_mode": "off"}, blocking=True)
    assert sources.state("flat", "ir-air") == OFF


async def test_only_send_only_symbols_are_corrected(hass, sources):
    from custom_components.homemanager.errors import ModelError

    hass.states.async_set("switch.test_plug", "on")
    await save(hass, home("flat", [symbol("plug", entities=["switch.test_plug"])]))
    with pytest.raises(ModelError, match="sendOnly"):
        await sources.async_assume("flat", "plug", False)
    with pytest.raises(ModelError, match="unknown symbol"):
        await sources.async_assume("flat", "nothing", False)
    with pytest.raises(ModelError, match="unknown home"):
        await sources.async_assume("nowhere", "plug", False)


# —— following the homes ——

async def test_edits_and_deletes_of_homes_are_followed(hass, sources):
    hass.states.async_set("switch.test_plug", "on")
    hass.states.async_set("switch.test_other", "off")
    await save(hass, home("flat", [symbol("plug", entities=["switch.test_plug"]), symbol("lamp", "light", state=source("sendOnly"))]))
    await sources.async_assume("flat", "lamp", True)
    seen = _events(sources, "flat")
    # The plug now reads another entity; the lamp is gone, and so is its assumed state.
    await save(hass, home("flat", [symbol("plug", entities=["switch.test_other"])]))
    assert seen[-1] == ({"plug": {"state": OFF, "reading_type": "reported", "since": seen[-1][0]["plug"]["since"]}, "lamp": None}, False)
    assert "flat" not in sources.assumed
    hass.states.async_set("switch.test_plug", "off")
    await hass.async_block_till_done()
    assert len(seen) == 1
    await delete(hass, "flat")
    assert seen[-1] == ({}, True) and sources.public("flat") == {}


async def test_websocket_sends_the_home_then_each_change(hass, sources, hass_ws_client):
    hass.states.async_set("switch.test_plug", "off")
    await save(hass, home("flat", [symbol("plug", entities=["switch.test_plug"]), symbol("lamp", "light", state=source("sendOnly"))]))
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homemanager/state/subscribe", "home_id": "flat"})
    assert (await client.receive_json())["success"]
    first = (await client.receive_json())["event"]
    assert first["home_id"] == "flat" and first["deleted"] is False
    assert {key: value["state"] for key, value in first["symbols"].items()} == {"plug": "off", "lamp": None}
    hass.states.async_set("switch.test_plug", "on")
    event = (await client.receive_json())["event"]
    assert event["symbols"]["plug"]["state"] == "on" and list(event["symbols"]) == ["plug"]
    await client.send_json_auto_id({"type": "homemanager/state/assume", "home_id": "flat", "symbol": "lamp", "is_on": False})
    replies = [await client.receive_json(), await client.receive_json()]
    assert any(reply.get("success") for reply in replies if reply["type"] == "result")
    assert any(reply.get("event", {}).get("symbols", {}).get("lamp", {}).get("state") == "off" for reply in replies)
    await client.send_json_auto_id({"type": "homemanager/state/assume", "home_id": "flat", "symbol": "plug", "is_on": False})
    assert (await client.receive_json())["error"]["code"] == "not_assumable"
    await client.send_json_auto_id({"type": "homemanager/state/subscribe", "home_id": "nowhere"})
    assert (await client.receive_json())["error"]["code"] == "home_not_found"


async def test_a_reload_says_it_is_over_and_keeps_what_was_assumed(hass, sources, setup_integration, hass_ws_client):
    await save(hass, home("flat", [symbol("lamp", "light", state=source("sendOnly"))]))
    await sources.async_assume("flat", "lamp", True)
    since = sources.public("flat")["lamp"]["since"]
    client = await hass_ws_client(hass)

    async def subscribe():
        await client.send_json_auto_id({"type": "homemanager/state/subscribe", "home_id": "flat"})
        return await client.receive_json()

    assert (await subscribe())["success"]
    first = (await client.receive_json())["event"]
    assert first["symbols"] == {"lamp": {"state": "on", "reading_type": "sendOnly", "since": since}}

    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert (await client.receive_json(timeout=5))["event"] == {"home_id": "flat", "closed": True}
    assert (await subscribe())["error"]["code"] == "not_loaded"

    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert (await subscribe())["success"]
    assert (await client.receive_json())["event"] == first
    # The subscription from before the reload hears nothing any more: one event, for the new one.
    await hass.data[DATA_STATE_SOURCE].async_assume("flat", "lamp", False)
    assert (await client.receive_json())["event"]["symbols"]["lamp"]["state"] == "off"
    await client.send_json_auto_id({"type": "homemanager/state/subscribe", "home_id": "nowhere"})
    assert (await client.receive_json())["error"]["code"] == "home_not_found"


async def test_the_state_keeps_going_with_no_one_subscribed(hass, sources):
    """The app is closed: nobody subscribes, and the state is still followed (alerts and timers read it)."""
    hass.states.async_set("switch.test_plug", "off")
    await save(hass, home("flat", [symbol("plug", entities=["switch.test_plug"])]))
    assert not sources._listeners  # noqa: SLF001
    hass.states.async_set("switch.test_plug", "on")
    await hass.async_block_till_done()
    assert sources.state("flat", "plug") == ON


async def test_readers_only(hass, setup_integration, hass_ws_client, hass_read_only_access_token):
    await save(hass, home("flat", []))
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": "homemanager/state/subscribe", "home_id": "flat"})
    assert (await client.receive_json())["error"]["code"] == "unauthorized"
    await client.send_json_auto_id({"type": "homemanager/state/assume", "home_id": "flat", "symbol": "x", "is_on": True})
    assert (await client.receive_json())["error"]["code"] == "unauthorized"
