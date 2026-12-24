"""«Did it respond?» (stage 5): after each press, the sensor its settings name is watched for the time they
say, the answer is published as the `homemanager_response` event and the last 200 answers of each button
are kept. In the fake world of tests/ha_fake; all names, codes and readings are synthetic.

Readings from before a press are written with a past timestamp, as a sensor that published then.
"""

from __future__ import annotations

import time
from typing import Any

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

from custom_components.homemanager.responses import DATA_RESPONSES, EVENT_RESPONSE, MAX_PER_BUTTON

from pytest_homeassistant_custom_component.common import async_capture_events

from .ha_fake_support import fake_call, until
from .sending_support import (OTHER_CODE, RF, SETTINGS, done, ir_emitters, ir_remote, later, ok, rf_remote, save_settings,
                              sent, ws)

LAMP = "sensor.lamp_power"
MIC = "sensor.living_sound"
ESPHOME_MIC = "sensor.test_combo_node_sound_level"
RESPONSES = "homemanager/remotes/responses"


def power(**fields: Any) -> dict[str, Any]:
    return {"method": "power", "power_sensor": LAMP, "power_w": 40, "wait_s": 4, **fields}


def sound(sensor: str = MIC, **fields: Any) -> dict[str, Any]:
    return {"method": "sound", "sound_sensor": sensor, "margin_db": 10, "wait_s": 4, **fields}


def write(hass: HomeAssistant, entity_id: str, value: float, seconds_ago: float) -> None:
    """A reading the sensor published `seconds_ago`."""
    state = hass.states.get(entity_id)
    hass.states.async_set(entity_id, str(value), state.attributes, timestamp=time.time() - seconds_ago)


async def press(client) -> None:
    assert await ok(client, f"{RF}/press", remote_id="fan", button_id="speed-1") == {"result": "sent"}


@pytest.fixture
async def admin(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client):
    client = await hass_ws_client(hass)
    await rf_remote(client)
    return client


@pytest.fixture
def events(hass: HomeAssistant) -> list[Any]:
    return async_capture_events(hass, EVENT_RESPONSE)


# Power ------------------------------------------------------------------------------


@pytest.mark.parametrize(("reading", "result"), [(40, "responded"), (39.5, "no_response")])
async def test_power_responds_when_it_rises_by_the_threshold(hass: HomeAssistant, admin, events, reading, result) -> None:
    await save_settings(admin, "rf:fan", confirm=power())
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=reading, delay=0.5)
    await press(admin)
    listening = await until(lambda: [event.data for event in events], hass)
    assert listening[0] == {"control_id": "rf:fan", "source": "rf", "remote_id": "fan", "button_id": "speed-1",
                            "at": listening[0]["at"], "method": "power", "wait_s": 4, "on_fail": "warn", "phase": "listening"}
    later(hass, 1)
    if result == "no_response":
        later(hass, 4)
    answer = (await done(hass, events))[0]
    assert answer["result"] == result and answer["attempts"] == 1
    assert answer["warn"] is (result == "no_response")
    assert answer["power"] == {"sensor": LAMP, "before_w": 0.0, "peak_w": float(reading), "change_w": float(reading),
                               "threshold_w": 40, "direction": "rise"}
    assert [event.data["phase"] for event in events] == ["listening", "done"]


async def test_power_can_watch_a_fall(hass: HomeAssistant, admin, events) -> None:
    await fake_call(hass, "set_value", entity_id=LAMP, value=60)
    await save_settings(admin, "rf:fan", confirm=power(power_direction="fall", power_w=50, on_fail="none"))
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=5, delay=0)
    await press(admin)
    later(hass, 0.1)
    answer = (await done(hass, events))[0]
    assert answer["result"] == "responded"
    assert answer["power"]["change_w"] == -55 and answer["power"]["direction"] == "fall"


async def test_nothing_is_watched_without_a_method(hass: HomeAssistant, admin, events) -> None:
    await press(admin)
    later(hass, 10)
    await hass.async_block_till_done()
    assert events == []


async def test_an_unavailable_sensor_is_said_at_once(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power())
    await fake_call(hass, "set_value", entity_id=LAMP, available=False)
    await press(admin)
    answer = (await done(hass, events))[0]
    assert answer["result"] == "sensor_unavailable" and answer["warn"] is True
    assert answer["power"]["before_w"] is None


# Sound ------------------------------------------------------------------------------


async def quiet_room(hass: HomeAssistant, sensor: str, level: float, *, every: float = 1.0) -> None:
    """The sensor heard `level` for the last 30 s, publishing every `every` seconds."""
    steps = int(30 / every)
    for index in range(steps, 0, -1):
        write(hass, sensor, level, index * every)
    await hass.async_block_till_done()


@pytest.mark.parametrize(("peak", "result"), [(40, "no_response"), (40.5, "responded")])
async def test_sound_responds_when_the_level_passes_the_noise_plus_the_margin(
        hass: HomeAssistant, admin, events, peak, result) -> None:
    await fake_call(hass, "set_value", entity_id=MIC, value=30)
    await save_settings(admin, "rf:fan", confirm=sound())
    await quiet_room(hass, MIC, 30)
    await fake_call(hass, "react", kind="rf", entity_id=MIC, value=peak, delay=0.5)
    await press(admin)
    later(hass, 1)
    if result == "no_response":
        later(hass, 4)
    answer = (await done(hass, events))[0]
    assert answer["result"] == result
    # Equal to the noise plus the margin is not past it.
    assert answer["sound"] == {"sensor": MIC, "noise_db": 30.0, "peak_db": float(peak), "margin_db": 10, "threshold_db": 40.0,
                               "interval_ms": 1000, "slow": True}


async def test_the_noise_is_the_median_of_the_30_seconds_before_the_press(hass: HomeAssistant, admin, events) -> None:
    await fake_call(hass, "set_value", entity_id=MIC, value=30)
    await save_settings(admin, "rf:fan", confirm=sound(margin_db=12))
    # Loud long ago, then quiet for 28 s, then ten quick loud readings in the last second. Each value counts
    # for as long as it lasted: the noise is the quiet level, not the most frequent reading.
    write(hass, MIC, 90, 60)
    write(hass, MIC, 30, 29)
    for index in range(10, 0, -1):
        write(hass, MIC, 70 - index, index / 10)
    await hass.async_block_till_done()
    await fake_call(hass, "react", kind="rf", entity_id=MIC, value=43, delay=0.5)
    await press(admin)
    later(hass, 1)
    answer = (await done(hass, events))[0]
    assert answer["sound"]["noise_db"] == 30.0 and answer["sound"]["threshold_db"] == 42.0
    assert answer["result"] == "responded"


async def test_an_esphome_sound_level_in_dbfs(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=sound(ESPHOME_MIC, margin_db=15, on_fail="none"))
    await quiet_room(hass, ESPHOME_MIC, -62, every=0.2)
    await fake_call(hass, "react", kind="rf", entity_id=ESPHOME_MIC, value=-46, delay=0.5)
    await press(admin)
    later(hass, 1)
    answer = (await done(hass, events))[0]
    assert answer["result"] == "responded"
    assert (answer["sound"]["noise_db"], answer["sound"]["threshold_db"], answer["sound"]["peak_db"]) == (-62.0, -47.0, -46.0)
    # It publishes every 200 ms: fast enough to catch a beep.
    assert (answer["sound"]["interval_ms"], answer["sound"]["slow"]) == (200, False)


async def test_a_slow_sensor_says_how_often_it_publishes(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=sound())
    await quiet_room(hass, MIC, 35, every=2)
    # The settings say it, before any press, so the app can warn.
    settings = await ok(admin, f"{SETTINGS}/get", control_id="rf:fan")
    assert settings["sensors"] == {MIC: {"interval_ms": 2000, "slow": True}}
    await quiet_room(hass, MIC, 35, every=0.25)
    settings = await ok(admin, f"{SETTINGS}/get", control_id="rf:fan")
    assert settings["sensors"] == {MIC: {"interval_ms": 250, "slow": False}}


# Both, and any change ------------------------------------------------------------------


async def test_both_needs_power_and_sound(hass: HomeAssistant, admin, events) -> None:
    await fake_call(hass, "set_value", entity_id=MIC, value=30)
    await save_settings(admin, "rf:fan", confirm={**power(), **sound(), "method": "both"})
    await quiet_room(hass, MIC, 30)
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=80, delay=0.5)
    await press(admin)
    later(hass, 1)
    later(hass, 5)
    first = (await done(hass, events))[0]
    assert first["result"] == "no_response"
    assert first["power"]["change_w"] == 80 and first["sound"]["peak_db"] is None

    await fake_call(hass, "set_value", entity_id=LAMP, value=0)
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=80, delay=0.5)
    await fake_call(hass, "react", kind="rf", entity_id=MIC, value=55, delay=0.5)
    await press(admin)
    later(hass, 1)
    second = (await done(hass, events, 2))[1]
    assert second["result"] == "responded" and second["sound"]["peak_db"] == 55


async def test_any_change_of_a_chosen_entity(hass: HomeAssistant, admin, events) -> None:
    hass.states.async_set("input_boolean.test_fan_running", "off")
    await save_settings(admin, "rf:fan", confirm={"method": "state", "state_entity": "input_boolean.test_fan_running"})
    await press(admin)
    hass.states.async_set("input_boolean.test_fan_running", "unavailable")
    hass.states.async_set("input_boolean.test_fan_running", "on")
    answer = (await done(hass, events))[0]
    assert answer["result"] == "responded"
    assert answer["state"] == {"entity": "input_boolean.test_fan_running", "before": "off", "after": "on"}


async def test_one_button_can_have_its_own_settings(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, events) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin, buttons={"Speed 1": None, "Speed 2": None})
    await save_settings(admin, "rf:fan", confirm=power(), buttons={"speed-2": {"method": "none"}})
    await ok(admin, f"{RF}/press", remote_id="fan", button_id="speed-2")
    later(hass, 5)
    await hass.async_block_till_done()
    assert events == []
    await ok(admin, f"{RF}/press", remote_id="fan", button_id="speed-1")
    later(hass, 5)
    assert (await done(hass, events))[0]["button_id"] == "speed-1"


# Retry -----------------------------------------------------------------------------------


async def test_retry_sends_once_more_and_watches_again(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power(on_fail="retry"))
    await press(admin)
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=45, delay=0.5)
    later(hass, 5)
    await until(lambda: any(event.data["phase"] == "retrying" for event in events), hass)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 2, hass)
    later(hass, 1)
    answer = (await done(hass, events))[0]
    assert answer["result"] == "responded" and answer["attempts"] == 2 and answer["warn"] is False
    assert [event.data["phase"] for event in events] == ["listening", "retrying", "done"]
    assert len(await sent(hass)) == 2


async def test_retry_sends_only_once_more(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power(on_fail="retry"))
    await press(admin)
    later(hass, 5)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 2, hass)
    later(hass, 5)
    answer = (await done(hass, events))[0]
    assert (answer["result"], answer["attempts"], answer["warn"]) == ("no_response", 2, True)
    later(hass, 30)
    await hass.async_block_till_done()
    assert len(await sent(hass)) == 2


async def test_a_retry_that_cannot_send_says_why(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power(on_fail="retry"))
    await press(admin)
    await fake_call(hass, "set_online", node="test_rf_node", online=False)
    later(hass, 5)
    answer = (await done(hass, events))[0]
    assert (answer["result"], answer["attempts"], answer["retry_error"]) == ("no_response", 1, "transmitter_offline")


async def test_a_new_press_ends_the_check_still_running(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power(on_fail="retry"))
    await press(admin)
    await press(admin)
    first = (await done(hass, events))[0]
    assert first["result"] == "superseded"
    later(hass, 5)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 3, hass)
    later(hass, 5)
    assert [item["result"] for item in await done(hass, events, 2)] == ["superseded", "no_response"]


# Every way of pressing --------------------------------------------------------------------


async def test_an_automation_pressing_the_button_is_checked(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power())
    assert await async_setup_component(hass, "automation", {"automation": {
        "trigger": {"platform": "event", "event_type": "test_fan_time"},
        "action": {"action": "button.press", "target": {"entity_id": "button.fan_speed_1"}},
    }})
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=50, delay=0.5)
    hass.bus.async_fire("test_fan_time")
    await until(lambda: hass.data["hm_fake"].sent("rf"), hass)
    later(hass, 1)
    answer = (await done(hass, events))[0]
    assert (answer["control_id"], answer["result"]) == ("rf:fan", "responded")


async def test_the_controls_and_ir_buttons_are_checked(hass: HomeAssistant, admin, events) -> None:
    emitter = (await ir_emitters(admin))["Test IR node"]
    remote_id = await ir_remote(hass, admin, emitter)
    await save_settings(admin, f"ir:{remote_id}", confirm=power(power_sensor="sensor.tv_power"))
    await fake_call(hass, "react", kind="ir", entity_id="sensor.tv_power", value=90, delay=0.5)
    await ok(admin, "homemanager/remotes/press", control_id=f"ir:{remote_id}", button_id="power")
    later(hass, 1)
    answer = (await done(hass, events))[0]
    assert (answer["control_id"], answer["source"], answer["result"]) == (f"ir:{remote_id}", "ir", "responded")


async def test_readers_follow_the_answers(hass: HomeAssistant, admin, events, hass_ws_client) -> None:
    await save_settings(admin, "rf:fan", confirm=power())
    follower = await hass_ws_client(hass)
    await ok(follower, f"{RESPONSES}/subscribe", control_id="rf:fan")
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=50, delay=0.5)
    await press(admin)
    assert (await follower.receive_json())["event"]["phase"] == "listening"
    later(hass, 1)
    message = await follower.receive_json()
    assert message["event"]["phase"] == "done" and message["event"]["result"] == "responded"


# Saved answers ------------------------------------------------------------------------------


async def test_the_answers_are_kept_and_listed_newest_first(
        hass: HomeAssistant, setup_integration, admin, events, hass_storage, hass_ws_client) -> None:
    await save_settings(admin, "rf:fan", confirm=power())
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=50, delay=0.5)
    await press(admin)
    later(hass, 1)
    await done(hass, events)
    await fake_call(hass, "set_value", entity_id=LAMP, value=0)
    await press(admin)
    later(hass, 5)
    await done(hass, events, 2)
    listed = await ok(admin, f"{RESPONSES}/list", control_id="rf:fan")
    assert listed["control_id"] == "rf:fan"
    rows = listed["responses"]
    assert [row["result"] for row in rows] == ["no_response", "responded"]
    assert rows[1] == {"button_id": "speed-1", "at": rows[1]["at"], "method": "power", "result": "responded", "attempts": 1,
                       "power_w": 50.0, "power_change_w": 50.0}
    assert (await ok(admin, f"{RESPONSES}/list", control_id="rf:fan", button_id="speed-1", limit=1))["responses"] == rows[:1]
    assert (await ws(admin, f"{RESPONSES}/list", control_id="rf:fan", button_id="speed-9"))["error"]["code"] == "button_not_found"
    # They are written a few seconds later, and when HomeManager stops: they survive a restart.
    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.responses"]["data"]["buttons"]["rf:fan:speed-1"]["responses"]
    assert [row["result"] for row in stored] == ["no_response", "responded"]
    again = await hass_ws_client(hass)
    assert (await ok(again, f"{RESPONSES}/list", control_id="rf:fan"))["responses"] == rows


async def test_at_most_200_answers_are_kept_per_button(hass: HomeAssistant, admin, events) -> None:
    await save_settings(admin, "rf:fan", confirm=power())
    responses = hass.data[DATA_RESPONSES]
    old = [{"at": f"2026-01-01T00:{index // 60:02d}:{index % 60:02d}.000+00:00", "method": "power", "result": "no_response",
            "attempts": 1} for index in range(MAX_PER_BUTTON)][::-1]
    signal = responses.settings.buttons("rf", "fan")["speed-1"]
    responses._data["rf:fan:speed-1"] = {"fingerprint": signal, "responses": old}  # noqa: SLF001 - 200 answers at once
    await fake_call(hass, "react", kind="rf", entity_id=LAMP, value=50, delay=0.5)
    await press(admin)
    later(hass, 1)
    await done(hass, events)
    rows = (await ok(admin, f"{RESPONSES}/list", control_id="rf:fan"))["responses"]
    assert len(rows) == MAX_PER_BUTTON == 200
    assert rows[0]["result"] == "responded"
    # The oldest one went.
    assert rows[-1]["at"] == old[-2]["at"]


async def test_the_answers_go_with_the_signal(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, events) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin, buttons={"Speed 1": None, "Speed 2": None})
    await save_settings(admin, "rf:fan", confirm=power())

    async def answered(button_id: str, count: int) -> None:
        await ok(admin, f"{RF}/press", remote_id="fan", button_id=button_id)
        later(hass, 5)
        await done(hass, events, count)

    await answered("speed-1", 1)
    await answered("speed-2", 2)
    assert {row["button_id"] for row in (await ok(admin, f"{RESPONSES}/list", control_id="rf:fan"))["responses"]} == {"speed-1", "speed-2"}

    # Clearing a button's diagnostics clears its answers.
    await ok(admin, "homemanager/remotes/diagnostics/clear", source="rf", remote_id="fan", button_id="speed-1")
    assert [row["button_id"] for row in (await ok(admin, f"{RESPONSES}/list", control_id="rf:fan"))["responses"]] == ["speed-2"]
    # A new signal: the answers of the old one are no answers of it.
    await ok(admin, f"{RF}/button/save", remote_id="fan", button_id="speed-2", button={"name": "Speed 2"}, code=OTHER_CODE)
    await hass.async_block_till_done()
    assert (await ok(admin, f"{RESPONSES}/list", control_id="rf:fan"))["responses"] == []
    assert hass.data[DATA_RESPONSES]._data == {}  # noqa: SLF001 - nothing kept behind
