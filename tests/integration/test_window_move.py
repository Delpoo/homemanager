"""A window or curtain to a percentage (stage 5), in the fake world of tests/ha_fake.

A learned control presses Open (or Close) and, after the share of «opens fully in N s» the move takes,
Stop; the position it assumes is saved. A Home Assistant cover gets `cover.set_cover_position`. All names
and codes are synthetic.
"""

from __future__ import annotations

from typing import Any

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv

from custom_components.homemanager import window
from custom_components.homemanager.responses import EVENT_RESPONSE

from pytest_homeassistant_custom_component.common import async_capture_events, async_mock_service

from .ha_fake_support import fake_call, until
from .sending_support import later, ok, rf_remote, save_settings, sent, ws

WINDOW = "homemanager/remotes/window"
BUTTONS = {"Up": "coverPad.open", "Down": "coverPad.close", "Halt": "coverPad.stop"}
CODES = {"Up": "110011001100110011001100", "Down": "101010101010101010101010", "Halt": "111000111000111000111000"}


async def presses(hass: HomeAssistant) -> list[str]:
    """Which button each RF send was, by its code."""
    names = {code: name for name, code in CODES.items()}
    return [names[item["data"]["code"]] for item in await sent(hass)]


async def pressed(hass: HomeAssistant, count: int) -> list[str]:
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) >= count, hass)
    return await presses(hass)


@pytest.fixture
async def admin(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client):
    client = await hass_ws_client(hass)
    await rf_remote(client, remote_id="blind", buttons=BUTTONS, codes=CODES)
    await save_settings(client, "rf:blind", travel_s=20)
    return client


async def state(client) -> dict[str, Any]:
    return (await ok(client, f"{WINDOW}/state", control_id="rf:blind"))["windows"][0]


async def test_a_window_goes_to_a_percentage_and_stops(hass: HomeAssistant, admin, hass_storage) -> None:
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=0)
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=40)
    # 40 % of 20 s.
    assert moved == {"result": "sent", "via": "rf", "from": 0, "to": 40, "direction": "open", "seconds": 8.0, "stop": True,
                     "calibrating": False}
    assert await presses(hass) == ["Up"]
    running = await state(admin)
    assert running["moving"]["direction"] == "open" and running["moving"]["to"] == 40
    assert 0 < running["moving"]["seconds_left"] <= 8
    # Saved as the end it runs to, in case Home Assistant stops before the Stop.
    assert hass_storage["homemanager.send_settings"]["data"]["positions"]["rf:blind"]["position"] == 100

    later(hass, 7)
    await hass.async_block_till_done()
    assert await presses(hass) == ["Up"]
    later(hass, 8)
    assert await pressed(hass, 2) == ["Up", "Halt"]
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is None, hass)
    stopped = await state(admin)
    assert (stopped["position"], stopped["moving"], stopped["travel_s"]) == (40, None, 20)
    assert hass_storage["homemanager.send_settings"]["data"]["positions"]["rf:blind"]["position"] == 40

    # Down to 10 %: Close for 30 % of the travel, then Stop.
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=10)
    assert (moved["from"], moved["direction"], moved["seconds"], moved["stop"]) == (40, "close", 6.0, True)
    later(hass, 6)
    assert await pressed(hass, 4) == ["Up", "Halt", "Down", "Halt"]
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["position"] == 10, hass)
    # Already there: nothing is sent.
    assert await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=10) == {"result": "unchanged", "from": 10, "to": 10}
    assert len(await presses(hass)) == 4


async def test_fully_open_or_closed_needs_no_stop(hass: HomeAssistant, admin) -> None:
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=50)
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=100)
    assert (moved["direction"], moved["seconds"], moved["stop"]) == ("open", 10.0, False)
    later(hass, 11)
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is None, hass)
    assert await presses(hass) == ["Up"]
    assert (await state(admin))["position"] == 100


async def test_an_unknown_position_closes_fully_first(hass: HomeAssistant, admin) -> None:
    assert (await ok(admin, f"{WINDOW}/state"))["windows"] == []
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=25)
    assert moved == {"result": "sent", "via": "rf", "from": None, "to": 25, "direction": "close", "seconds": 25.0, "stop": True,
                     "calibrating": True}
    assert await presses(hass) == ["Down"]
    later(hass, 20)
    assert await pressed(hass, 2) == ["Down", "Up"]
    later(hass, 5)
    assert await pressed(hass, 3) == ["Down", "Up", "Halt"]
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is None, hass)
    assert (await state(admin))["position"] == 25


async def test_a_new_move_takes_over_and_moves_are_not_checked(
        hass: HomeAssistant, admin, monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(window, "_now", lambda: clock[0])
    events = async_capture_events(hass, EVENT_RESPONSE)
    await save_settings(admin, "rf:blind", confirm={"method": "power", "power_sensor": "sensor.lamp_power", "on_fail": "retry"})
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=0)
    await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=80)
    # Correcting it while it moves is refused.
    assert (await ws(admin, f"{WINDOW}/assume", control_id="rf:blind", position=30))["error"]["code"] == "window_moving"
    # Halfway (8 of its 16 s) a new move starts from where it is assumed to be now.
    clock[0] += 8
    assert (await state(admin))["moving"] == {"direction": "open", "to": 80, "position": 40, "seconds_left": 8.0}
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=20)
    assert (moved["from"], moved["direction"], moved["seconds"], moved["stop"]) == (40, "close", 4.0, True)
    later(hass, 4)
    assert await pressed(hass, 3) == ["Up", "Down", "Halt"]
    later(hass, 30)
    await hass.async_block_till_done()
    # The first move's Stop never came; nothing was checked or retried.
    assert await presses(hass) == ["Up", "Down", "Halt"]
    assert (await state(admin))["position"] == 20
    assert events == []

    # Moving while it is assumed to be at the target already: Stop, there.
    await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=60)
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=20)
    assert (moved["from"], moved["direction"], moved["stop"]) == (20, None, True)
    assert await presses(hass) == ["Up", "Down", "Halt", "Up", "Halt"]
    assert (await state(admin))["moving"] is None


async def test_window_buttons_can_be_named_and_must_exist(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client) -> None:
    admin = await hass_ws_client(hass)
    await rf_remote(admin, remote_id="curtain", buttons={"A": None, "B": None, "C": None}, codes={
        "A": CODES["Up"], "B": CODES["Down"], "C": CODES["Halt"]})
    assert (await ws(admin, f"{WINDOW}/move", control_id="rf:curtain", position=50))["error"]["code"] == "window_buttons_unknown"
    assert (await ws(admin, f"{WINDOW}/move", control_id="rf:curtain", position=50, open="a", close="b",
                     stop="z"))["error"]["code"] == "button_not_found"
    await ok(admin, f"{WINDOW}/assume", control_id="rf:curtain", position=100)
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:curtain", position=50, open="a", close="b", stop="c")
    # 18 s when «opens fully in» was never set.
    assert (moved["direction"], moved["seconds"]) == ("close", 9.0)
    later(hass, 9)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 2, hass)


async def test_a_window_through_the_backup_emitter(hass: HomeAssistant, admin) -> None:
    await save_settings(admin, "rf:blind", emitter_backup="test_combo_node")
    await fake_call(hass, "set_online", node="test_rf_node", online=False)
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=0)
    moved = await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=50)
    assert moved["backup"] == {"emitter": "test_combo_node", "reason": "unavailable"}
    later(hass, 10)
    await until(lambda: len(hass.data["hm_fake"].sent("rf")) == 2, hass)
    assert {item["node"] for item in await sent(hass)} == {"test_combo_node"}


async def test_a_failed_stop_assumes_the_end_of_travel(hass: HomeAssistant, admin) -> None:
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=0)
    await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=60)
    await fake_call(hass, "set_online", node="test_rf_node", online=False)
    later(hass, 12)
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is None, hass)
    assert (await state(admin))["position"] == 100


# A cover of Home Assistant -------------------------------------------------------------


async def test_a_home_assistant_cover_goes_to_a_position(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, hass_admin_user) -> None:
    admin = await hass_ws_client(hass)
    calls = async_mock_service(hass, "cover", "set_cover_position")
    hass.states.async_set("cover.test_blind", "open", {"supported_features": 15, "current_position": 100})
    hass.states.async_set("cover.test_awning", "open", {"supported_features": 3})
    assert await ok(admin, f"{WINDOW}/move", entity_id="cover.test_blind", position=35) == {"result": "sent", "via": "ha", "to": 35}
    assert len(calls) == 1
    assert calls[0].data["position"] == 35 and cv.ensure_list(calls[0].data["entity_id"]) == ["cover.test_blind"]
    # Run as the person who asked.
    assert calls[0].context.user_id == hass_admin_user.id
    assert (await ws(admin, f"{WINDOW}/move", entity_id="cover.test_awning", position=35))["error"]["code"] == "cover_no_position"
    assert (await ws(admin, f"{WINDOW}/move", entity_id="cover.nothing", position=35))["error"]["code"] == "entity_not_found"
    assert (await ws(admin, f"{WINDOW}/move", entity_id="light.test_blind", position=35))["error"]["code"] == "entity_not_found"
    assert (await ws(admin, f"{WINDOW}/move", position=35))["error"]["code"] == "invalid_window"
    assert len(calls) == 1


async def test_readers_move_windows(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client,
                                    hass_read_only_user, hass_read_only_access_token) -> None:
    from custom_components.homemanager.const import CONF_VIEWER_USER_IDS  # noqa: PLC0415

    admin = await hass_ws_client(hass)
    await rf_remote(admin, remote_id="blind", buttons=BUTTONS, codes=CODES)
    outsider = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await ws(outsider, f"{WINDOW}/move", control_id="rf:blind", position=50))["error"]["code"] == "unauthorized"
    hass.config_entries.async_update_entry(setup_integration, options={CONF_VIEWER_USER_IDS: [hass_read_only_user.id]})
    await hass.async_block_till_done()
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    await ok(reader, f"{WINDOW}/assume", control_id="rf:blind", position=100)
    assert (await ok(reader, f"{WINDOW}/move", control_id="rf:blind", position=100))["result"] == "unchanged"
    assert (await ws(reader, "homemanager/remotes/send_settings/get", control_id="rf:blind"))["error"]["code"] == "unauthorized"


# Presses from anywhere else ---------------------------------------------------------------


async def moved_by_hand(hass: HomeAssistant, admin, position: int) -> dict[str, Any]:
    """The window's state once a press from elsewhere took it over (its task saves where it is)."""
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["position"] == position, hass)
    return await state(admin)


async def test_a_stop_pressed_elsewhere_takes_over_a_move(
        hass: HomeAssistant, admin, hass_storage, monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(window, "_now", lambda: clock[0])
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=0)
    await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=80)
    # 5 of its 16 s: an automation presses the remote's Stop button entity.
    clock[0] += 5
    await hass.services.async_call("button", "press", target={"entity_id": "button.blind_halt"}, blocking=True)
    now = await moved_by_hand(hass, admin, 25)
    assert now["moving"] is None
    # The move's own Stop never comes.
    later(hass, 30)
    await hass.async_block_till_done()
    assert await presses(hass) == ["Up", "Halt"]
    assert (await state(admin))["position"] == 25
    assert hass_storage["homemanager.send_settings"]["data"]["positions"]["rf:blind"]["position"] == 25
    # A Stop of a window at rest changes nothing.
    await ok(admin, "homemanager/rf/press", remote_id="blind", button_id="halt")
    await hass.async_block_till_done()
    assert (await state(admin))["position"] == 25


async def test_open_or_close_pressed_elsewhere_runs_to_the_end(
        hass: HomeAssistant, admin, monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(window, "_now", lambda: clock[0])
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=100)
    await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=20)
    # 4 of its 16 s (at 80 %), the panel presses Open: it runs to 100 % over the rest of the travel.
    clock[0] += 4
    await ok(admin, "homemanager/rf/press", remote_id="blind", button_id="up")
    await until(lambda: (hass.data["homemanager_window"].state("rf:blind")[0]["moving"] or {}).get("direction") == "open", hass)
    assert (await state(admin))["moving"] == {"direction": "open", "to": 100, "position": 80, "seconds_left": 4.0}
    clock[0] += 2
    assert (await state(admin))["position"] == 90
    later(hass, 30)
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is None, hass)
    # No Stop of the first move, none of the press.
    assert await presses(hass) == ["Down", "Up"]
    assert (await state(admin))["position"] == 100

    # Close pressed by its entity at rest, then Stop through the controls 5 s later: frozen at 75 %.
    await hass.services.async_call("button", "press", target={"entity_id": "button.blind_down"}, blocking=True)
    await until(lambda: hass.data["homemanager_window"].state("rf:blind")[0]["moving"] is not None, hass)
    clock[0] += 5
    await ok(admin, "homemanager/remotes/press", control_id="rf:blind", button_id="halt")
    now = await moved_by_hand(hass, admin, 75)
    assert now["moving"] is None
    later(hass, 30)
    await hass.async_block_till_done()
    assert await presses(hass) == ["Down", "Up", "Down", "Halt"]
    assert (await state(admin))["position"] == 75


async def test_a_press_elsewhere_follows_the_buttons_a_move_named(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(window, "_now", lambda: clock[0])
    admin = await hass_ws_client(hass)
    await rf_remote(admin, remote_id="curtain", buttons={"A": None, "B": None, "C": None}, codes={
        "A": CODES["Up"], "B": CODES["Down"], "C": CODES["Halt"]})
    await ok(admin, f"{WINDOW}/assume", control_id="rf:curtain", position=0)
    await ok(admin, f"{WINDOW}/move", control_id="rf:curtain", position=50, open="a", close="b", stop="c")
    clock[0] += 3
    await ok(admin, "homemanager/rf/press", remote_id="curtain", button_id="c")
    # 3 of 18 s: a sixth of the travel.
    await until(lambda: hass.data["homemanager_window"].state("rf:curtain")[0]["moving"] is None, hass)
    assert hass.data["homemanager_window"].state("rf:curtain")[0]["position"] == 17
    later(hass, 30)
    await hass.async_block_till_done()
    assert len(hass.data["hm_fake"].sent("rf")) == 2


async def test_a_press_while_the_position_is_saved_takes_over_too(
        hass: HomeAssistant, admin, monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [1000.0]
    monkeypatch.setattr(window, "_now", lambda: clock[0])
    await ok(admin, f"{WINDOW}/assume", control_id="rf:blind", position=0)
    settings = hass.data["homemanager_window"].settings
    save, pressed_open = settings.async_set_position, []

    async def slow_save(source: str, remote_id: str, value: dict[str, Any] | None) -> None:
        await save(source, remote_id, value)
        if not pressed_open:
            # The move was sent and is being saved: someone presses Open.
            pressed_open.append(True)
            await hass.data["homemanager_window"].rf.async_press("blind", "up")

    monkeypatch.setattr(settings, "async_set_position", slow_save)
    await ok(admin, f"{WINDOW}/move", control_id="rf:blind", position=40)
    # It runs to the end: the Stop at 40 % never comes.
    assert (await state(admin))["moving"]["to"] == 100
    later(hass, 30)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert await presses(hass) == ["Up", "Up"]
    assert (await state(admin))["position"] == 100
