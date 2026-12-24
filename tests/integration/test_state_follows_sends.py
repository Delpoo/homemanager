"""The assumed state of a sendOnly symbol follows every send (state_source.py), in the fake world of tests/ha_fake.

Every RF and IR press is heard where it is sent, whatever pressed it (the panel, a remote's Home Assistant
button, fan or light entity, an automation), and so are a full-state air's sends and window moves. One physical
press counts once: a toggle heard both as an entity action and as its press flips once, and a retry of «Did it
respond?» is not a press. All names, codes and timings are synthetic.
"""

from __future__ import annotations

from typing import Any

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er

from custom_components.homemanager import window
from custom_components.homemanager.absolute_remotes import DATA_ABSOLUTE
from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.state_source import DATA_STATE_SOURCE, OFF, ON, StateSources

from .app_world import home, save, source, symbol
from .ha_fake_support import until
from .sending_support import (IR, RF, ir_emitters, ir_remote, later, link_powerful, make_air, no_pause, ok, quick_ir,  # noqa: F401
                              rf_remote, save_settings, sent)
from .test_window_move import BUTTONS as WINDOW_BUTTONS, CODES as WINDOW_CODES

SEND_ONLY = source("sendOnly")


@pytest.fixture
async def admin(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client):
    return await hass_ws_client(hass)


@pytest.fixture
def sources(hass: HomeAssistant, setup_integration) -> StateSources:
    return hass.data[DATA_STATE_SOURCE]


def entity(hass: HomeAssistant, platform: str, unique_id: str) -> str:
    entity_id = er.async_get(hass).async_get_entity_id(platform, DOMAIN, unique_id)
    assert entity_id, unique_id
    return entity_id


def changes(sources: StateSources, home_id: str = "flat") -> list[tuple[str, Any]]:
    """Every change of a symbol's state, as (symbol, state)."""
    seen: list[tuple[str, Any]] = []
    sources.async_subscribe(home_id, lambda _home, symbols, _deleted: seen.extend(
        (symbol_id, (row or {}).get("state")) for symbol_id, row in symbols.items()))
    return seen


async def heater(client) -> None:
    """An RF remote with loose buttons, so each is a Home Assistant `button` entity."""
    await rf_remote(client, remote_id="heater", buttons={"On": "power.on", "Off": "power.off", "Toggle": "power"},
                    codes={"On": "110011001100110011001100", "Off": "101010101010101010101010", "Toggle": "111000111000111000111000"})


async def test_presses_of_a_remotes_home_assistant_buttons_and_rf_press_move_the_state(
        hass: HomeAssistant, admin, sources) -> None:
    await heater(admin)
    await save(hass, home("flat", [symbol("heater", "custom", controls=["rf:heater"], state=SEND_ONLY)]))
    # An automation presses the remote's button entity.
    await hass.services.async_call("button", "press", target={"entity_id": "button.heater_on"}, blocking=True)
    assert sources.state("flat", "heater") == ON
    # The panel's RF press, not through the controls.
    await ok(admin, f"{RF}/press", remote_id="heater", button_id="off")
    assert sources.state("flat", "heater") == OFF
    await ok(admin, "homemanager/remotes/press", control_id="rf:heater", button_id="toggle")
    assert sources.state("flat", "heater") == ON


async def test_an_ir_remotes_button_entity_moves_the_state(hass: HomeAssistant, admin, sources, quick_ir) -> None:
    remote_id = await ir_remote(hass, admin, (await ir_emitters(admin))["Test IR node"])
    await ok(admin, f"{IR}/button/edit", remote_id=remote_id, button_id="power", changes={"fn": "power.on"})
    await hass.async_block_till_done()
    await save(hass, home("flat", [symbol("tv", "tv", controls=[f"ir:{remote_id}"], state=SEND_ONLY)]))
    await hass.services.async_call("button", "press", target={"entity_id": "button.tv_power"}, blocking=True)
    assert sources.state("flat", "tv") == ON


FAN_PARTS = [{"id": "fan", "name": "Fan", "kind": "fan", "roles": {"toggle": "power", "off": "off", "speed_1": "speed-1"}},
             {"id": "lamp", "name": "Lamp", "kind": "light", "roles": {"toggle": "lamp"}}]


async def ceiling_fan(hass: HomeAssistant, client) -> tuple[str, str]:
    """An RF fan with a light: its fan and light part entities."""
    await rf_remote(client, remote_id="ceiling", buttons={"Power": None, "Off": None, "Speed 1": None, "Lamp": None})
    await ok(client, "homemanager/remotes/control/parts/save", control_id="rf:ceiling", parts=FAN_PARTS)
    await hass.async_block_till_done()
    return entity(hass, "fan", "rf_ceiling_fan"), entity(hass, "light", "rf_ceiling_lamp")


async def test_a_part_entity_that_is_not_the_main_one_moves_the_state(hass: HomeAssistant, admin, sources) -> None:
    fan_entity, light_entity = await ceiling_fan(hass, admin)
    hass.states.async_set("light.test_room", "off")
    # A light whose main entity is another one: the fan's light part is only one of its entities.
    await save(hass, home("flat", [symbol("room-light", "light", entities=["light.test_room", light_entity], state=SEND_ONLY),
                                   symbol("ceiling", "fan", entities=["switch.test_wall", fan_entity], state=SEND_ONLY)]))
    await sources.async_assume("flat", "room-light", False)
    await sources.async_assume("flat", "ceiling", True)
    # The light part's toggle, pressed by its light entity.
    await hass.services.async_call("light", "turn_on", target={"entity_id": light_entity}, blocking=True)
    assert (sources.state("flat", "room-light"), sources.state("flat", "ceiling")) == (ON, ON)
    # The fan part's Off, pressed by its fan entity.
    await hass.services.async_call("fan", "turn_off", target={"entity_id": fan_entity}, blocking=True)
    assert (sources.state("flat", "room-light"), sources.state("flat", "ceiling")) == (ON, OFF)
    assert len(await sent(hass)) == 2


async def test_a_toggle_heard_as_an_action_and_as_its_press_flips_once(hass: HomeAssistant, admin, sources) -> None:
    _fan, light_entity = await ceiling_fan(hass, admin)
    made = await ok(admin, "homemanager/remotes/control/save", control={"name": "Lamp switch", "how": "ha", "buttons": [
        {"id": "toggle", "name": "Toggle", "fn": "power", "service": "light.toggle", "target": {"entity_id": [light_entity]}, "data": {}}]})
    await save(hass, home("flat", [
        # Its main entity is the RF light part, and its control toggles that entity.
        symbol("lamp", "light", entities=[light_entity], controls=[made["id"]], state=SEND_ONLY),
        # The same light part, as a second entity, with the Home Assistant control too.
        symbol("corner", "light", entities=["light.test_corner", light_entity], controls=[made["id"]], state=SEND_ONLY),
    ]))
    await sources.async_assume("flat", "lamp", False)
    await sources.async_assume("flat", "corner", False)
    seen = changes(sources)
    # The action on the main entity, the control's press and the RF send are one press.
    await hass.services.async_call("light", "toggle", target={"entity_id": light_entity}, blocking=True)
    assert (sources.state("flat", "lamp"), sources.state("flat", "corner")) == (ON, ON)
    await ok(admin, "homemanager/remotes/press", control_id=made["id"], button_id="toggle")
    assert (sources.state("flat", "lamp"), sources.state("flat", "corner")) == (OFF, OFF)
    assert sorted(seen) == sorted([("lamp", ON), ("corner", ON), ("lamp", OFF), ("corner", OFF)])
    assert len(await sent(hass)) == 2


async def test_a_home_assistant_controls_button_entity_moves_the_state(hass: HomeAssistant, admin, sources) -> None:
    hass.services.async_register("test", "record", lambda call: None)
    made = await ok(admin, "homemanager/remotes/control/save", control={"name": "Lamp remote", "how": "ha", "buttons": [
        {"id": "on", "name": "On", "fn": "power.on", "service": "test.record", "data": {}}]})
    await hass.async_block_till_done()
    await save(hass, home("flat", [symbol("lamp", "light", controls=[made["id"]], state=SEND_ONLY)]))
    await hass.services.async_call("button", "press", target={"entity_id": "button.lamp_remote_on"}, blocking=True)
    assert sources.state("flat", "lamp") == ON


async def test_a_retry_of_did_it_respond_is_not_a_second_press(hass: HomeAssistant, admin, sources) -> None:
    await heater(admin)
    await save(hass, home("flat", [symbol("heater", "custom", controls=["rf:heater"], state=SEND_ONLY)]))
    await save_settings(admin, "rf:heater", confirm={"method": "power", "power_sensor": "sensor.lamp_power", "on_fail": "retry"})
    await sources.async_assume("flat", "heater", False)
    seen = changes(sources)
    await ok(admin, f"{RF}/press", remote_id="heater", button_id="toggle")
    later(hass, 5)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 2, hass)
    later(hass, 5)
    await hass.async_block_till_done()
    assert sources.state("flat", "heater") == ON
    assert seen == [("heater", ON)]


async def test_window_moves_move_the_state_of_a_window(hass: HomeAssistant, admin, sources) -> None:
    await rf_remote(admin, remote_id="blind", buttons=WINDOW_BUTTONS, codes=WINDOW_CODES)
    await save(hass, home("flat", [symbol("blind", "cover", controls=["rf:blind"], state=SEND_ONLY)]))
    await ok(admin, "homemanager/remotes/window/assume", control_id="rf:blind", position=0)
    assert sources.state("flat", "blind") == OFF
    await ok(admin, "homemanager/remotes/window/move", control_id="rf:blind", position=40)
    assert sources.state("flat", "blind") == ON
    later(hass, 8)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 2, hass)
    # Closing to 10 % presses Close, but the window stays open.
    await ok(admin, "homemanager/remotes/window/move", control_id="rf:blind", position=10)
    assert sources.state("flat", "blind") == ON
    later(hass, 6)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 4, hass)
    await ok(admin, "homemanager/remotes/window/move", control_id="rf:blind", position=0)
    assert sources.state("flat", "blind") == OFF


async def test_a_stop_pressed_while_a_window_closes_leaves_it_open(hass: HomeAssistant, admin, sources, monkeypatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(window, "_now", lambda: clock[0])
    await rf_remote(admin, remote_id="blind", buttons=WINDOW_BUTTONS, codes=WINDOW_CODES)
    await save(hass, home("flat", [symbol("blind", "cover", controls=["rf:blind"], state=SEND_ONLY)]))
    await ok(admin, "homemanager/remotes/window/assume", control_id="rf:blind", position=100)
    assert sources.state("flat", "blind") == ON
    # An automation presses Close, then Stop 5 s later: of the 18 s it takes, the window is still open.
    await hass.services.async_call("button", "press", target={"entity_id": "button.blind_down"}, blocking=True)
    assert sources.state("flat", "blind") == OFF
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is not None, hass)
    clock[0] += 5
    await hass.services.async_call("button", "press", target={"entity_id": "button.blind_halt"}, blocking=True)
    await until(lambda: sources.state("flat", "blind") == ON, hass)
    assert hass.data["homemanager_window"].state("rf:blind")[0]["position"] == 72


async def test_a_home_assistant_cover_moved_to_a_position(hass: HomeAssistant, admin, sources) -> None:
    hass.services.async_register("cover", "set_cover_position", lambda call: None)
    hass.states.async_set("cover.test_awning", "open", {"supported_features": 4})
    await save(hass, home("flat", [symbol("awning", "cover", entities=["cover.test_awning"], state=SEND_ONLY)]))
    await ok(admin, "homemanager/remotes/window/move", entity_id="cover.test_awning", position=30)
    assert sources.state("flat", "awning") == ON
    await ok(admin, "homemanager/remotes/window/move", entity_id="cover.test_awning", position=0)
    assert sources.state("flat", "awning") == OFF


# A full-state air --------------------------------------------------------------------------


async def test_every_full_state_send_of_an_air_moves_the_state(hass: HomeAssistant, admin, sources, quick_ir) -> None:
    emitter = (await ir_emitters(admin))["Test IR node"]
    air = await make_air(admin, emitter)
    await hass.async_block_till_done()
    button = er.async_get(hass).async_get("button.living_ac_turn_on")
    device = dr.async_get(hass).async_get(button.device_id)
    assert (DOMAIN, f"abs:{air['id']}") in device.identifiers
    room = symbol("air", "ac", state=SEND_ONLY)
    await save(hass, home("flat", [
        # The schema has no control id for an air: a symbol points to it by one of its entities or its device.
        symbol("air", "ac", entities=["button.living_ac_send_state"], state=SEND_ONLY),
        {**room, "id": "air-by-device", "haDevices": [device.id], "standalone": False},
    ]))
    both = lambda: (sources.state("flat", "air"), sources.state("flat", "air-by-device"))  # noqa: E731

    await hass.services.async_call("button", "press", target={"entity_id": "button.living_ac_turn_on"}, blocking=True)
    assert both() == (ON, ON)
    await hass.services.async_call("button", "press", target={"entity_id": "button.living_ac_turn_off"}, blocking=True)
    assert both() == (OFF, OFF)
    await ok(admin, "homemanager/remotes/absolute", command="send", control_id=air["id"],
             fields={"state": {**air["state"], "power": True}})
    assert both() == (ON, ON)
    await ok(admin, "homemanager/remotes/absolute", command="send", control_id=air["id"],
             fields={"state": {**air["state"], "power": False}})
    made = await ok(admin, "homemanager/remotes/absolute", command="program", control_id=air["id"],
                    fields={"name": "Evening", "state": {**air["state"], "power": True, "temperature": 24}})
    await ok(admin, "homemanager/remotes/absolute", command="run-program", control_id=air["id"],
             fields={"program_id": made["programs"][-1]["id"]})
    assert both() == (ON, ON)
    # «Resend state» sends the state it is in (on), here twice: one press.
    hass.data[DATA_ABSOLUTE].sleep = no_pause
    await sources.async_assume("flat", "air", False)
    seen = changes(sources)
    await ok(admin, "homemanager/remotes/absolute/send", command="resend", control_id=air["id"], fields={"times": 2})
    assert sources.state("flat", "air") == ON and seen == [("air", ON)]
    # Powerful (a learned signal of powered cooling): on.
    await ok(admin, "homemanager/remotes/absolute", command="send", control_id=air["id"],
             fields={"state": {**air["state"], "power": False}})
    assert both() == (OFF, OFF)
    await link_powerful(admin, air, emitter)
    await ok(admin, "homemanager/remotes/absolute", command="powerful", control_id=air["id"], fields={})
    assert both() == (ON, ON)
    assert len(await sent(hass, "ir")) == 9
