"""Stopping an automation's run, and what the interface reads of Home Assistant's own automations. Synthetic only."""
import asyncio

import pytest

from homeassistant.core import Context, HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import async_mock_service

from custom_components.homemanager.automations import async_cancel
from custom_components.homemanager.errors import ModelError

RUN = "automation.synthetic_run"


async def _automation(hass: HomeAssistant, *actions, **more) -> None:
    await async_setup_component(hass, "trace", {})
    assert await async_setup_component(hass, "automation", {"automation": {
        "id": "synthetic_run", "alias": "Synthetic run", "triggers": [{"trigger": "event", "event_type": "synthetic_event"}],
        "actions": list(actions), **more}})
    await hass.async_block_till_done()


async def _ask(client, **message):
    await client.send_json_auto_id(message)
    return (await asyncio.wait_for(client.receive_json(), 5))


def _run():
    return {"type": "call_service", "domain": "automation", "service": "trigger", "target": {"entity_id": RUN}}


async def _going(hass: HomeAssistant, runs: int = 1) -> None:
    async with asyncio.timeout(5):
        while hass.states.get(RUN).attributes["current"] != runs:
            await asyncio.sleep(0)


async def _outcome(client, context_id: str):
    """What the interface does to know how its own run ended: the trace whose context came from its call."""
    listed = await _ask(client, type="trace/list", domain="automation", item_id="synthetic_run")
    for trace in listed["result"]:
        whole = await _ask(client, type="trace/get", domain="automation", item_id="synthetic_run", run_id=trace["run_id"])
        if whole["result"]["context"]["parent_id"] == context_id:
            return trace
    return None


async def test_a_cancelled_run_stops_and_the_automation_is_as_active_as_it_was(hass, setup_integration, hass_ws_client):
    calls: list[ServiceCall] = async_mock_service(hass, "light", "turn_on")
    await _automation(hass, {"delay": "01:00:00"}, {"action": "light.turn_on"})
    runner, client = await hass_ws_client(hass), await hass_ws_client(hass)
    await runner.send_json_auto_id(_run())
    await _going(hass)
    assert hass.states.get(RUN).attributes["last_triggered"] is not None

    answer = await _ask(client, type="homemanager/automations/cancel", entity_id=RUN)
    assert answer["result"] == {"stopped": 1, "on": True}
    state = hass.states.get(RUN)
    assert (state.state, state.attributes["current"], calls) == ("on", 0, [])
    # Home Assistant answers the run only now that it is over, and says no more than that
    ran = await asyncio.wait_for(runner.receive_json(), 5)
    assert ran["success"] and set(ran["result"]) >= {"context"}
    trace = await _outcome(client, ran["result"]["context"]["id"])
    assert (trace["state"], trace["script_execution"]) == ("stopped", "cancelled")
    # it still answers to its own trigger
    hass.bus.async_fire("synthetic_event")
    await _going(hass)
    # one that was paused while it ran stays paused
    await hass.services.async_call("automation", "turn_off", {"entity_id": RUN, "stop_actions": False}, blocking=True)
    assert hass.states.get(RUN).attributes["current"] == 1, "pausing alone stops nothing"
    answer = await _ask(client, type="homemanager/automations/cancel", entity_id=RUN)
    assert answer["result"] == {"stopped": 1, "on": False} and hass.states.get(RUN).state == "off"


async def test_how_a_run_ended_is_only_in_its_trace(hass, setup_integration, hass_ws_client):
    async def fail(_call: ServiceCall) -> None:
        raise HomeAssistantError("the synthetic light does not answer")

    hass.services.async_register("light", "turn_on", fail)
    await _automation(hass, {"action": "light.turn_on"})
    client = await hass_ws_client(hass)
    ran = await _ask(client, **_run())
    assert ran["success"], "Home Assistant answers as if it had gone well"
    trace = await _outcome(client, ran["result"]["context"]["id"])
    assert trace["script_execution"] == "error" and "does not answer" in trace["error"]
    assert await _outcome(client, Context().id) is None

    hass.services.async_remove("light", "turn_on")
    async_mock_service(hass, "light", "turn_on")
    ran = await _ask(client, **_run())
    assert (await _outcome(client, ran["result"]["context"]["id"]))["script_execution"] == "finished"


async def test_a_run_that_does_not_start_because_another_is_going(hass, setup_integration, hass_ws_client):
    await _automation(hass, {"delay": "01:00:00"}, mode="single", max_exceeded="silent")
    runner, client = await hass_ws_client(hass), await hass_ws_client(hass)
    await runner.send_json_auto_id(_run())
    await _going(hass)
    ran = await _ask(client, **_run())
    assert (await _outcome(client, ran["result"]["context"]["id"]))["script_execution"] == "failed_single"
    await _ask(client, type="homemanager/automations/cancel", entity_id=RUN)


async def test_what_cannot_be_stopped_says_why(hass, setup_integration, hass_ws_client, hass_read_only_access_token, monkeypatch):
    await _automation(hass, {"delay": "01:00:00"})
    client = await hass_ws_client(hass)
    for entity_id, code in ((RUN, "not_running"), ("automation.synthetic_gone", "unknown_automation"), ("light.synthetic", "unknown_automation")):
        hass.states.async_set("light.synthetic", "on", {"current": 1})
        answer = await _ask(client, type="homemanager/automations/cancel", entity_id=entity_id)
        assert answer["error"]["code"] == code
    stranger = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _ask(stranger, type="homemanager/automations/cancel", entity_id=RUN))["error"]["code"] == "unauthorized"

    # it was stopped, but it cannot be turned on again: that is told, not that it went well
    await client.send_json_auto_id(_run())
    await _going(hass)

    async def refuse(_call: ServiceCall) -> None:
        raise HomeAssistantError("refused")

    hass.services.async_register("automation", "turn_on", refuse)
    with pytest.raises(ModelError) as error:
        await async_cancel(hass, RUN, Context())
    assert error.value.code == "left_paused"
    assert (hass.states.get(RUN).state, hass.states.get(RUN).attributes["current"]) == ("off", 0)


async def test_unloaded_it_cancels_nothing(hass, setup_integration, hass_ws_client):
    await _automation(hass, {"delay": "01:00:00"})
    client = await hass_ws_client(hass)
    entry = hass.config_entries.async_entries("homemanager")[0]
    assert await hass.config_entries.async_unload(entry.entry_id)
    answer = await _ask(client, type="homemanager/automations/cancel", entity_id=RUN)
    assert answer["error"]["code"] == "not_loaded"
