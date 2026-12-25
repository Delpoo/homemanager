"""Timers run one action at a set moment, inside Home Assistant, and survive a restart. Synthetic entities only."""
import asyncio
from datetime import timedelta

import pytest

from homeassistant.core import ServiceCall
from homeassistant.exceptions import HomeAssistantError, Unauthorized
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_mock_service

from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.timers import DATA_TIMERS, Timers, timer_input


def test_input_takes_only_an_entity_one_action_a_known_value_and_minutes():
    assert timer_input({"entity_id": "climate.synthetic_ac", "service": "set_temperature", "data": {"temperature": 24}, "minutes": 30}) == {
        "entity_id": "climate.synthetic_ac", "service": "set_temperature", "data": {"temperature": 24}, "minutes": 30}
    assert timer_input({"entity_id": "button.synthetic_tv_power", "service": "press", "minutes": 1})["data"] == {}
    for bad in (
        {"entity_id": "climate.synthetic_ac", "service": "turn_off", "minutes": 0},
        {"entity_id": "climate.synthetic_ac", "service": "turn_off", "minutes": 24 * 60 + 1},
        {"entity_id": "climate.synthetic_ac", "service": "turn_off", "minutes": 1.5},
        {"entity_id": "Climate AC", "service": "turn_off", "minutes": 5},
        {"entity_id": "climate.synthetic_ac", "service": "turn off", "minutes": 5},
        {"entity_id": "button.synthetic_tv_power", "service": "turn_on", "minutes": 5},
        {"entity_id": "light.synthetic", "service": "turn_on", "data": {"rgb_color": [1, 2, 3]}, "minutes": 5},
        {"entity_id": "light.synthetic", "service": "turn_on", "data": {"brightness_pct": True}, "minutes": 5},
    ):
        with pytest.raises(ModelError):
            timer_input(bad)


async def test_a_timer_runs_once_at_its_moment_with_its_starter_context(hass, setup_integration, hass_admin_user):
    hass.states.async_set("climate.synthetic_ac", "cool")
    calls: list[ServiceCall] = async_mock_service(hass, "climate", "set_temperature")
    timers: Timers = hass.data[DATA_TIMERS]
    seen = []
    timers.async_subscribe(seen.append)
    started = await timers.async_start({"entity_id": "climate.synthetic_ac", "service": "set_temperature", "data": {"temperature": 25}, "minutes": 30}, hass_admin_user.id)
    assert [t["id"] for t in timers.public()] == [started["id"]] and "user_id" not in started
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=29))
    await hass.async_block_till_done()
    assert calls == []
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=31))
    await hass.async_block_till_done()
    assert len(calls) == 1
    assert calls[0].data["temperature"] == 25
    assert calls[0].context.user_id == hass_admin_user.id
    # Started, its moment came, and what came of it: that the action ran, not what the device did.
    assert timers.public() == [] and seen == [
        {"timers": [started]},
        {"timers": [], "ended": {"id": started["id"], "result": "running", "code": ""}},
        {"timers": [], "ended": {"id": started["id"], "result": "sent", "code": ""}},
    ]


@pytest.mark.parametrize(("error", "code"), [
    (HomeAssistantError("no answer"), "home_assistant_error"), (Unauthorized(), "unauthorized"), (RuntimeError("bug"), "unknown_error"),
    (None, "not_found"),
])
async def test_what_went_wrong_when_it_was_due_is_told(hass, setup_integration, error, code):
    async def fail(_call: ServiceCall) -> None:
        raise error

    hass.states.async_set("switch.synthetic_plug", "on")
    hass.services.async_register("switch", "turn_off", fail)
    timers: Timers = hass.data[DATA_TIMERS]
    started = await timers.async_start({"entity_id": "switch.synthetic_plug", "service": "turn_off", "minutes": 5}, None)
    if error is None:
        hass.services.async_remove("switch", "turn_off")
    seen = []
    timers.async_subscribe(seen.append)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=6))
    await hass.async_block_till_done()
    assert [event["ended"]["result"] for event in seen] == ["running", "failed"]
    assert seen[-1]["ended"] == {"id": started["id"], "result": "failed", "code": code}


async def test_one_that_already_runs_is_not_answered_as_cancelled(hass, setup_integration):
    """Its moment came and its removal is still being written: the action goes, so the cancel is refused."""
    hass.states.async_set("switch.synthetic_plug", "on")
    calls = async_mock_service(hass, "switch", "turn_off")
    timers: Timers = hass.data[DATA_TIMERS]
    started = await timers.async_start({"entity_id": "switch.synthetic_plug", "service": "turn_off", "minutes": 5}, None)
    written, save = asyncio.Event(), timers.store.async_save

    async def slow_save(data) -> None:
        await written.wait()
        await save(data)

    timers.store.async_save = slow_save
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=6))
    await asyncio.sleep(0)
    with pytest.raises(ModelError, match="no longer running"):
        await asyncio.wait_for(timers.async_cancel(started["id"]), 1)
    written.set()
    await hass.async_block_till_done()
    assert len(calls) == 1


async def test_cancel_stops_it_and_unknown_devices_or_actions_are_refused(hass, setup_integration):
    hass.states.async_set("switch.synthetic_plug", "on")
    calls = async_mock_service(hass, "switch", "turn_off")
    timers: Timers = hass.data[DATA_TIMERS]
    started = await timers.async_start({"entity_id": "switch.synthetic_plug", "service": "turn_off", "minutes": 5}, None)
    await timers.async_cancel(started["id"])
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=6))
    await hass.async_block_till_done()
    assert calls == [] and timers.public() == []
    with pytest.raises(ModelError, match="no longer running"):
        await timers.async_cancel(started["id"])
    with pytest.raises(ModelError, match="not in Home Assistant"):
        await timers.async_start({"entity_id": "switch.missing", "service": "turn_off", "minutes": 5}, None)
    with pytest.raises(ModelError, match="no such action"):
        await timers.async_start({"entity_id": "switch.synthetic_plug", "service": "explode", "minutes": 5}, None)


async def test_saved_timers_come_back_after_a_restart_and_late_ones_run_or_drop(hass, setup_integration, hass_storage):
    hass.states.async_set("switch.synthetic_plug", "on")
    calls = async_mock_service(hass, "switch", "turn_off")
    now = dt_util.utcnow()
    record = lambda ident, end: {"id": ident, "entity_id": "switch.synthetic_plug", "service": "turn_off", "data": {},
                                 "minutes": 10, "end": end.isoformat(), "user_id": None}
    hass_storage["homemanager.timers"] = {"version": 1, "key": "homemanager.timers", "data": {"timers": {
        "later": record("later", now + timedelta(minutes=10)),
        "late": record("late", now - timedelta(minutes=5)),
        "stale": record("stale", now - timedelta(hours=2)),
    }}}
    timers = Timers(hass)
    await timers.async_load()
    await hass.async_block_till_done()
    assert len(calls) == 1
    assert [t["id"] for t in timers.public()] == ["later"]
    async_fire_time_changed(hass, now + timedelta(minutes=11))
    await hass.async_block_till_done()
    assert len(calls) == 2 and timers.public() == []
    seen = []
    timers.async_subscribe(seen.append)
    await timers.async_close()
    # Nobody hears more from it, so whoever listens is told that what it said may no longer hold.
    assert seen == [{"closed": True}] and not timers.listeners


async def test_a_broken_store_is_left_alone_and_nothing_runs(hass, setup_integration, hass_storage):
    hass_storage["homemanager.timers"] = {"version": 1, "key": "homemanager.timers", "data": {"timers": {"x": {"id": "y"}}}}
    timers = Timers(hass)
    await timers.async_load()
    assert timers.public() == [] and timers.writable is False
    hass.states.async_set("switch.synthetic_plug", "on")
    async_mock_service(hass, "switch", "turn_off")
    with pytest.raises(ModelError, match="cannot be saved"):
        await timers.async_start({"entity_id": "switch.synthetic_plug", "service": "turn_off", "minutes": 5}, None)


async def test_websocket_lists_starts_and_cancels_for_admins(hass, setup_integration, hass_ws_client):
    hass.states.async_set("switch.synthetic_plug", "on")
    async_mock_service(hass, "switch", "turn_off")
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": "homemanager/timers/subscribe"})
    assert (await client.receive_json())["success"]
    assert (await client.receive_json())["event"] == {"timers": []}
    await client.send_json({"id": 2, "type": "homemanager/timers/start", "entity_id": "switch.synthetic_plug", "service": "turn_off", "minutes": 15})
    pushed = await client.receive_json()
    result = await client.receive_json()
    if pushed.get("id") == 2:
        pushed, result = result, pushed
    assert result["success"] and result["result"]["minutes"] == 15
    assert [t["id"] for t in pushed["event"]["timers"]] == [result["result"]["id"]]
    await client.send_json({"id": 3, "type": "homemanager/timers/cancel", "timer_id": result["result"]["id"]})
    replies = [await client.receive_json(), await client.receive_json()]
    assert any(r.get("success") for r in replies if r.get("type") == "result")
    assert {"timers": [], "ended": {"id": result["result"]["id"], "result": "cancelled", "code": ""}} in [r.get("event") for r in replies]
    await client.send_json({"id": 4, "type": "homemanager/timers/cancel", "timer_id": "gone"})
    assert (await client.receive_json())["error"]["code"] == "unknown_timer"


async def test_websocket_refuses_people_who_are_not_admins_or_viewers(hass, setup_integration, hass_ws_client, hass_read_only_access_token):
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json({"id": 1, "type": "homemanager/timers/start", "entity_id": "switch.synthetic_plug", "service": "turn_off", "minutes": 5})
    assert (await client.receive_json())["error"]["code"] == "unauthorized"
