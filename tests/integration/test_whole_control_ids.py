"""An infrared and a radio control whose ids differ only in the prefix: `ir:lamp` and `rf:lamp`.

Both are called Lamp, with the same buttons and the same parts, so whatever drops the prefix finds the other one.
Every surface that names a control is used on one of them, in both directions, and everything known about the other
(`everything_about`) has to stay as it was. All names, codes and timings are synthetic, and only the fake emitters
of tests/ha_fake exist: nothing is sent to anything real.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util

from custom_components.homemanager.alerts import DATA_ALERTS
from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.responses import EVENT_RESPONSE
from custom_components.homemanager.state_source import DATA_STATE_SOURCE, OFF, ON

from pytest_homeassistant_custom_component.common import async_capture_events

from .app_world import DEMO, PLAIN_GESTURE, home, save, source, symbol
from .ha_fake_support import fake_call, until
from .sending_support import (IR, IR_TIMINGS, OTHER_CODE, RF, done, ir_emitters, ir_remote, later, ok, quick_ir, rf_remote,  # noqa: F401
                              save_settings, sent, ws)
from .test_app_homes import VERSION

CONTROLS = "homemanager/remotes"
DIAGNOSTICS = "homemanager/remotes/diagnostics"
RESPONSES = "homemanager/remotes/responses"
SEND_ONLY = source("sendOnly")
OTHER = {"ir": "rf", "rf": "ir"}
RF_NODE, IR_NODE = "test_rf_node", "Test IR node"
# The same parts for both: a fan switched by Power, and a light by Light.
PARTS = [{"id": "fan", "name": "Fan", "kind": "fan", "roles": {"toggle": "power"}},
         {"id": "light", "name": "Light", "kind": "light", "roles": {"toggle": "light"}}]
LAYOUT = [{"id": "w", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": "Power", "icon": None}]


@pytest.fixture(params=["ir", "rf"])
def one(request) -> str:
    """The control something is done to; the other one must not notice."""
    return request.param


async def learn_ir(hass: HomeAssistant, client, remote_id: str, button: str, emitter: str) -> None:
    """One more button for an infrared remote."""
    devices = await ok(client, f"{IR}/devices")
    receiver = next(item["id"] for item in devices["receivers"] if item["device_name"] == "Test combo node")
    await ok(client, f"{IR}/capture", receiver_id=receiver)
    await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=[*IR_TIMINGS[:-1], -30_000 - len(button)])
    learned = (await client.receive_json())["event"]
    await ok(client, f"{IR}/save", candidate_id=learned["candidate_id"], carrier_hz=38_000, carrier_source="known",
             emitter_id=emitter, remote_id=remote_id, button_name=button)


@pytest.fixture
async def admin(hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, quick_ir):  # noqa: F811
    """`ir:lamp` and `rf:lamp`: Power, Light and Up in both, with the same fan and light parts."""
    client = await hass_ws_client(hass)
    emitter = (await ir_emitters(client))[IR_NODE]
    await rf_remote(client, RF_NODE, "lamp", {"Power": None, "Light": None, "Up": None})
    assert await ir_remote(hass, client, emitter, name="Lamp") == "lamp"
    await learn_ir(hass, client, "lamp", "Light", emitter)
    await learn_ir(hass, client, "lamp", "Up", emitter)
    for kind in OTHER:
        await ok(client, f"{CONTROLS}/control/parts/save", control_id=f"{kind}:lamp", parts=PARTS)
    await hass.async_block_till_done()
    return client


async def listed(client) -> dict[str, dict[str, Any]]:
    rows = (await ok(client, f"{CONTROLS}/controls"))["controls"]
    assert len({row["id"] for row in rows}) == len(rows)
    return {row["id"]: row for row in rows}


async def signals(hass: HomeAssistant) -> tuple[int, int]:
    """How many signals the fake emitters were given: `(infrared, radio)`."""
    return len(await sent(hass, "ir")), len(await sent(hass, "rf"))


def only(kind: str, count: int = 1) -> tuple[int, int]:
    return (count, 0) if kind == "ir" else (0, count)


async def rename(client, kind: str, name: str) -> None:
    if kind == "rf":
        await ok(client, f"{RF}/remote/save", remote_id="lamp", remote={"name": name})
    else:
        await ok(client, f"{IR}/remote/edit", remote_id="lamp", changes={"name": name})


async def remove(client, kind: str, button_id: str | None = None) -> None:
    """Deletes the control, or one of its buttons."""
    target = {"remote_id": "lamp"} if button_id is None else {"remote_id": "lamp", "button_id": button_id}
    what = "remote" if button_id is None else "button"
    if kind == "rf":
        await ok(client, f"{RF}/{what}/delete", **target)
    else:
        await ok(client, f"{IR}/{what}/edit", **target, changes=None)


def own_entities(hass: HomeAssistant, kind: str) -> dict[str, str]:
    """`{unique id: entity id}` of a control's entities, by the attribute that says whose they are."""
    names = ("homemanager_ir_remote",) if kind == "ir" else ("homemanager_remote", "homemanager_remote_button")
    return {entry.unique_id: entry.entity_id for entry in er.async_get(hass).entities.values()
            if entry.platform == DOMAIN and (state := hass.states.get(entry.entity_id))
            and any(state.attributes.get(name) == "lamp" for name in names)}


UNIQUE_IDS = {
    "ir": {"ir:lamp:power", "ir:lamp:light", "ir:lamp:up", "ir_lamp_fan", "ir_lamp_light"},
    # An RF button with a role in a part is not a button entity too.
    "rf": {"rf_lamp_button_up", "rf_lamp_fan", "rf_lamp_light"},
}


async def everything_about(hass: HomeAssistant, client, hass_storage, kind: str) -> dict[str, Any]:
    """All the server keeps or answers about a control."""
    control_id = f"{kind}:lamp"
    entities = own_entities(hass, kind)
    [device_id] = {er.async_get(hass).async_get(entity).device_id for entity in entities.values()}
    device = dr.async_get(hass).async_get(device_id)
    assert (DOMAIN, "ir:lamp" if kind == "ir" else "rf_lamp") in device.identifiers
    row = (await listed(client))[control_id]
    settings = hass_storage.get("homemanager.send_settings", {}).get("data", {})
    # What a button would send now is stamped with the time of the question: the rest of its sheet is what is kept.
    sheets = [await ok(client, f"{DIAGNOSTICS}/sheet", source=kind, remote_id="lamp", button_id=button["id"])
              for button in row["buttons"] if button["has_signal"]]
    return deepcopy({
        "listed": row,
        "got": await ok(client, f"{CONTROLS}/control/get", control_id=control_id),
        "stored": hass_storage[f"homemanager.{kind}"]["data"]["remotes"]["lamp"],
        "settings": await ok(client, f"{CONTROLS}/send_settings/get", control_id=control_id),
        "stored settings": {part: rows.get(control_id) for part, rows in settings.items() if isinstance(rows, dict)},
        "responses": await ok(client, f"{RESPONSES}/list", control_id=control_id),
        "evidence": [{key: sheet[key] for key in ("identity", "emitter", "original", "history")} for sheet in sheets],
        "device": [device.id, device.name],
        "entities": entities,
        "states": [[state.state, dict(state.attributes)] for entity in sorted(entities.values()) if (state := hass.states.get(entity))],
    })


async def fill(hass: HomeAssistant, client, kind: str, events: list[Any]) -> None:
    """A design, settings, a position, an answer to «Did it respond?» and a diagnostic note."""
    control_id = f"{kind}:lamp"
    if kind == "rf":
        await ok(client, f"{RF}/layout/save", remote_id="lamp", layout=LAYOUT)
    else:
        await ok(client, f"{IR}/remote/edit", remote_id="lamp", changes={"layout": LAYOUT})
    sensor = "sensor.lamp_power" if kind == "rf" else "sensor.tv_power"
    await save_settings(client, control_id, travel_s=11 if kind == "rf" else 22, buttons={"up": {"method": "none"}},
                        confirm={"method": "power", "power_sensor": sensor, "power_w": 40, "wait_s": 4})
    await ok(client, f"{CONTROLS}/window/assume", control_id=control_id, position=11 if kind == "rf" else 22)
    before = len(events)
    await ok(client, f"{CONTROLS}/press", control_id=control_id, button_id="power")
    later(hass, 5)
    await until(lambda: [event for event in events[before:] if event.data["phase"] == "done"], hass)
    await ok(client, f"{DIAGNOSTICS}/note", source=kind, remote_id="lamp", button_id="power", note=f"Seen by {kind}")
    await hass.async_block_till_done()


# The controls themselves ----------------------------------------------------------------------------------------


async def test_the_list_and_each_control_are_told_apart(hass: HomeAssistant, admin) -> None:
    rows = await listed(admin)
    assert set(rows) == {"ir:lamp", "rf:lamp"}
    for kind in OTHER:
        control = await ok(admin, f"{CONTROLS}/control/get", control_id=f"{kind}:lamp")
        assert (control["id"], control["signal"], control["remote_id"], control["name"]) == (f"{kind}:lamp", kind, "lamp", "Lamp")
        assert {button["id"] for button in control["buttons"]} == {"power", "light", "up"}
    assert rows["ir:lamp"]["emitter"] != rows["rf:lamp"]["emitter"]
    # Without its prefix, or with one of a control that is not there, it is nobody.
    for unknown in ("lamp", "hm:lamp", "abs:lamp"):
        for command, extra in (("control/get", {}), ("press", {"button_id": "power"}), ("send_settings/get", {})):
            assert not (await ws(admin, f"{CONTROLS}/{command}", control_id=unknown, **extra))["success"], (unknown, command)
    assert await signals(hass) == (0, 0)


@pytest.mark.parametrize("change", ["rename", "design", "settings", "delete a button", "delete"])
async def test_changing_one_leaves_the_other_and_all_about_it(hass: HomeAssistant, admin, hass_storage, setup_integration,
                                                             hass_ws_client, one, change) -> None:
    events = async_capture_events(hass, EVENT_RESPONSE)
    other = OTHER[one]
    for kind in (one, other):
        await fill(hass, admin, kind, events)
    mine, before = await everything_about(hass, admin, hass_storage, one), await everything_about(hass, admin, hass_storage, other)
    assert before["responses"]["responses"] and before["stored settings"]["controls"] and before["evidence"][0]["history"]
    if change == "rename":
        await rename(admin, one, "Desk lamp")
    elif change == "design":
        await ok(admin, f"{CONTROLS}/control/parts/save", control_id=f"{one}:lamp", parts=PARTS[:1])
    elif change == "settings":
        await save_settings(admin, f"{one}:lamp", travel_s=60, confirm=None, buttons={"up": None})
        await ok(admin, f"{CONTROLS}/window/assume", control_id=f"{one}:lamp", position=90)
        await ok(admin, f"{DIAGNOSTICS}/clear", source=one, remote_id="lamp", button_id="power")
    elif change == "delete a button":
        await remove(admin, one, "power")
    else:
        await remove(admin, one)
    await hass.async_block_till_done()
    assert await everything_about(hass, admin, hass_storage, other) == before
    if change == "delete":
        assert set(await listed(admin)) == {f"{other}:lamp"}
        assert not own_entities(hass, one) and set(own_entities(hass, other)) == UNIQUE_IDS[other]
        stored = hass_storage["homemanager.send_settings"]["data"]
        assert set(stored["controls"]) == set(stored["positions"]) == {f"{other}:lamp"}
        assert not (await ws(admin, f"{CONTROLS}/press", control_id=f"{one}:lamp", button_id="up"))["success"]
    else:
        assert await everything_about(hass, admin, hass_storage, one) != mine
    # And after a restart, which only forgets whether the last radio signal was heard on air (rf.py `echoes`).
    for state in before["states"]:
        state[1].pop("homemanager_on_air", None)
    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    await hass.async_block_till_done()
    assert await everything_about(hass, await hass_ws_client(hass), hass_storage, other) == before


async def test_a_copy_is_of_the_one_that_was_named(hass: HomeAssistant, admin, hass_storage, one) -> None:
    other = OTHER[one]
    await rename(admin, one, f"Lamp by {one}")
    before = await everything_about(hass, admin, hass_storage, other)
    base = f"{RF}/remote" if one == "rf" else f"{IR}/remote"
    made = await ok(admin, f"{base}/duplicate", remote_id="lamp", name="Lamp two")
    await hass.async_block_till_done()
    rows = await listed(admin)
    assert made["id"] == "lamp-two" and set(rows) == {"ir:lamp", "rf:lamp", f"{one}:lamp-two"}
    assert rows[f"{one}:lamp-two"]["signal"] == one and len(rows[f"{one}:lamp-two"]["buttons"]) == 3
    # The other can be copied to the same name, and is another control too.
    base = f"{RF}/remote" if other == "rf" else f"{IR}/remote"
    assert (await ok(admin, f"{base}/duplicate", remote_id="lamp", name="Lamp two"))["id"] == "lamp-two"
    assert set(await listed(admin)) == {"ir:lamp", "rf:lamp", "ir:lamp-two", "rf:lamp-two"}
    assert await everything_about(hass, admin, hass_storage, other) == before


async def test_a_control_that_learns_keeps_apart_from_the_other_one(
        hass: HomeAssistant, setup_integration, ha_fake, hass_ws_client, quick_ir, one) -> None:  # noqa: F811
    """`hm:lamp` learns and becomes the infrared (or radio) remote `lamp`, still under `hm:lamp`, beside the
    radio (or infrared) one that was there."""
    client, other = await hass_ws_client(hass), OTHER[one]
    emitter = (await ir_emitters(client))[IR_NODE]
    made = await ok(client, f"{CONTROLS}/control/save",
                    control={"name": "Lamp", "how": "none", "buttons": [{"id": "power", "name": "Power"}]})
    if other == "rf":
        await rf_remote(client, RF_NODE, "lamp", {"Power": None})
    else:
        assert await ir_remote(hass, client, emitter, name="Lamp") == "lamp"
    await save_settings(client, f"{other}:lamp", travel_s=11)
    there = (await listed(client))[f"{other}:lamp"]
    if one == "ir":
        devices = await ok(client, f"{IR}/devices")
        receiver = next(item["id"] for item in devices["receivers"] if item["device_name"] == "Test combo node")
        await ok(client, f"{IR}/capture", receiver_id=receiver)
        await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=IR_TIMINGS)
        candidate = (await client.receive_json())["event"]["candidate_id"]
        signal = {"ir": {"candidate_id": candidate, "emitter_id": emitter, "carrier_hz": 38_000, "carrier_source": "known"}}
    else:
        await ok(client, f"{RF}/capture", transmitter=RF_NODE, seconds=20)
        await fake_call(hass, "capture", node=RF_NODE, code=OTHER_CODE, pulse_length=400)
        signal = {"rf": {"candidate_id": (await client.receive_json())["event"]["candidate"]["candidate_id"]}}
    learned = await ok(client, f"{CONTROLS}/control/learn", control_id="hm:lamp", button_id="power", **signal)
    assert (made["id"], learned["id"], learned["signal"], learned["remote_id"]) == ("hm:lamp", "hm:lamp", one, "lamp")
    rows = await listed(client)
    assert set(rows) == {"hm:lamp", f"{other}:lamp"} and rows[f"{other}:lamp"] == there
    await save_settings(client, "hm:lamp", travel_s=22)
    for control_id, public_id, seconds, kind in (("hm:lamp", "hm:lamp", 22, one), (f"{other}:lamp", f"{other}:lamp", 11, other),
                                                 (f"{one}:lamp", "hm:lamp", 22, one)):
        settings = await ok(client, f"{CONTROLS}/send_settings/get", control_id=control_id)
        assert (settings["control_id"], settings["travel_s"]) == (public_id, seconds)
        before = await signals(hass)
        await ok(client, f"{CONTROLS}/press", control_id=control_id, button_id="power")
        after = await signals(hass)
        assert (after[0] - before[0], after[1] - before[1]) == only(kind)
    # Deleting the remote it became, then the id it kept, leaves the other one.
    await remove(client, one)
    await ok(client, f"{CONTROLS}/control/delete", control_id="hm:lamp")
    assert await listed(client) == {f"{other}:lamp": there}
    assert (await ok(client, f"{CONTROLS}/send_settings/get", control_id=f"{other}:lamp"))["travel_s"] == 11


# Sending --------------------------------------------------------------------------------------------------------


async def test_a_press_a_resend_and_a_window_send_through_their_own_emitter(hass: HomeAssistant, admin, one) -> None:
    control_id = f"{one}:lamp"
    await ok(admin, f"{CONTROLS}/press", control_id=control_id, button_id="power")
    assert await signals(hass) == only(one)
    await ok(admin, f"{CONTROLS}/resend", control_id=control_id, buttons=["power", "up"], gap_ms=200)
    assert await signals(hass) == only(one, 3)
    # A window goes up with one and is stopped by a press of that one, not of the other.
    await ok(admin, f"{CONTROLS}/window/assume", control_id=control_id, position=0)
    await ok(admin, f"{CONTROLS}/window/move", control_id=control_id, position=50, open="up", close="light", stop="power")
    state = {row["control_id"]: row for row in (await ok(admin, f"{CONTROLS}/window/state"))["windows"]}
    assert set(state) == {control_id} and state[control_id]["moving"]
    await ok(admin, f"{CONTROLS}/press", control_id=f"{OTHER[one]}:lamp", button_id="power")
    state = {row["control_id"]: row for row in (await ok(admin, f"{CONTROLS}/window/state"))["windows"]}
    assert set(state) == {control_id} and state[control_id]["moving"]
    later(hass, 20)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert not (await ok(admin, f"{CONTROLS}/window/state"))["windows"][0]["moving"]


async def test_did_it_respond_watches_each_at_the_same_time(hass: HomeAssistant, admin) -> None:
    """The check of one press is not ended by a press of the other, and each has its settings and its answers."""
    events = async_capture_events(hass, EVENT_RESPONSE)
    for kind, sensor in (("ir", "sensor.tv_power"), ("rf", "sensor.lamp_power")):
        await save_settings(admin, f"{kind}:lamp", confirm={"method": "power", "power_sensor": sensor, "power_w": 40, "wait_s": 4})
    await fake_call(hass, "react", kind="ir", entity_id="sensor.tv_power", value=90, delay=0.5)
    for kind in OTHER:
        await ok(admin, f"{CONTROLS}/press", control_id=f"{kind}:lamp", button_id="power")
    later(hass, 1)
    await done(hass, events, 1)
    later(hass, 5)
    answers = {answer["control_id"]: (answer["source"], answer["result"]) for answer in await done(hass, events, 2)}
    assert answers == {"ir:lamp": ("ir", "responded"), "rf:lamp": ("rf", "no_response")}
    for kind, result in (("ir", "responded"), ("rf", "no_response")):
        rows = (await ok(admin, f"{RESPONSES}/list", control_id=f"{kind}:lamp"))["responses"]
        assert [row["result"] for row in rows] == [result]


# Entities -------------------------------------------------------------------------------------------------------


async def test_each_has_its_own_entities_and_device(hass: HomeAssistant, admin, one) -> None:
    entities = {kind: own_entities(hass, kind) for kind in OTHER}
    assert {kind: set(found) for kind, found in entities.items()} == UNIQUE_IDS
    assert not set(entities["ir"].values()) & set(entities["rf"].values())
    registry = er.async_get(hass)
    devices = {kind: {registry.async_get(entity).device_id for entity in found.values()} for kind, found in entities.items()}
    assert all(len(found) == 1 for found in devices.values()) and devices["ir"] != devices["rf"]
    # Each entity sends its own signal, and only the one that was used changes its assumed state.
    mine, others = entities[one], entities[OTHER[one]]
    before = {entity: hass.states.get(entity).last_reported for entity in others.values()}
    pressed = "ir:lamp:up" if one == "ir" else "rf_lamp_button_up"
    await hass.services.async_call("button", "press", target={"entity_id": mine[pressed]}, blocking=True)
    await hass.services.async_call("light", "turn_on", target={"entity_id": mine[f"{one}_lamp_light"]}, blocking=True)
    await hass.services.async_call("fan", "turn_on", target={"entity_id": mine[f"{one}_lamp_fan"]}, blocking=True)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert await signals(hass) == only(one, 3)
    assert {hass.states.get(mine[f"{one}_lamp_{part}"]).state for part in ("light", "fan")} == {"on"}
    # A press of one says nothing about the other: its entities are not even written again (last_reported).
    assert {entity: hass.states.get(entity).last_reported for entity in others.values()} == before
    # «Correct the state» takes the entity it is given.
    await ok(admin, f"{RF}/assume", entity_id=mine[f"{one}_lamp_light"], is_on=False)
    assert hass.states.get(mine[f"{one}_lamp_light"]).state == "off"
    assert await signals(hass) == only(one, 3)


# Homes ----------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("link", ["control", "entity", "device"])
async def test_the_assumed_state_follows_the_press_of_its_own_control(hass: HomeAssistant, admin, one, link) -> None:
    symbols = []
    for kind in OTHER:
        entities = own_entities(hass, kind)
        light = entities[f"{kind}_lamp_light"]
        if link == "control":
            item = symbol(f"{kind}-light", "light", controls=[f"{kind}:lamp"], state=SEND_ONLY)
        elif link == "entity":
            item = symbol(f"{kind}-light", "light", entities=["light.test_wall", light], state=SEND_ONLY)
        else:
            item = symbol(f"{kind}-light", "light", state=SEND_ONLY)
            item.update(haDevices=[er.async_get(hass).async_get(light).device_id], standalone=False)
        symbols.append(item)
    hass.states.async_set("light.test_wall", "off")
    await save(hass, home("flat", symbols))
    states = hass.data[DATA_STATE_SOURCE]
    for kind in OTHER:
        await states.async_assume("flat", f"{kind}-light", False)
    await ok(admin, f"{CONTROLS}/press", control_id=f"{one}:lamp", button_id="light")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert (states.state("flat", f"{one}-light"), states.state("flat", f"{OTHER[one]}-light")) == (ON, OFF)


async def test_a_timer_presses_the_control_it_names(hass: HomeAssistant, admin, one) -> None:
    other = OTHER[one]
    await save(hass, home("flat", [symbol("both", "light", controls=["ir:lamp", "rf:lamp"], state=SEND_ONLY),
                                   symbol("single", "light", controls=[f"{other}:lamp"], state=SEND_ONLY)]))
    timer = {"button": "power", "home": "flat", "symbol": "both", "minutes": 1}
    started = await ok(admin, "homemanager/timers/start", **timer, control=f"{one}:lamp")
    assert started["control"] == f"{one}:lamp"
    # The control has to be one of the symbol's: the same id with the other prefix is not.
    refused = await ws(admin, "homemanager/timers/start", **{**timer, "symbol": "single"}, control=f"{one}:lamp")
    assert refused["error"]["code"] == "invalid_timer"
    later(hass, 61)
    await until(lambda: hass.data["hm_fake"].sent(None, None), hass)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert await signals(hass) == only(one)


async def test_gestures_and_side_pieces_name_the_whole_id(hass: HomeAssistant, admin, hass_storage, one) -> None:
    other = OTHER[one]
    both = symbol("both", "light", controls=["ir:lamp", "rf:lamp"], state=SEND_ONLY)
    piece = deepcopy(next(item["pieces"][0] for item in DEMO["symbols"] if item["pieces"]))
    both["gestures"] = {"tap": {**PLAIN_GESTURE, "do": "@piece", "control": f"{one}:lamp", "piece": "power"},
                        "hold": {**PLAIN_GESTURE, "do": "@piece", "control": f"{other}:lamp", "piece": "power"}}
    # The same piece of each control is two pieces.
    both["pieces"] = [{**piece, "id": f"p-{kind}", "control": f"{kind}:lamp", "piece": "power"} for kind in (one, other)]
    document = home("flat", [both])
    saved = await ws(admin, "homemanager/app/home/save", home_id="flat", expected_revision=None, document=document, app_version=VERSION)
    assert saved["success"], saved
    got = (await ok(admin, "homemanager/app/home/get", home_id="flat"))["document"]
    assert got == document
    # Deleting or renaming a control does not touch a home: it keeps naming the same two.
    await rename(admin, other, "Other name")
    await remove(admin, one)
    after = await ok(admin, "homemanager/app/home/get", home_id="flat")
    assert (after["document"], after["revision"]) == (document, 1)
    # A symbol with only one of them cannot use the other.
    for part in ("gestures", "pieces"):
        wrong = deepcopy(document)
        wrong["id"] = "wrong"
        wrong["symbols"][0]["controls"] = [f"{one}:lamp"]
        wrong["symbols"][0]["gestures" if part == "pieces" else "pieces"] = (
            {"tap": dict(PLAIN_GESTURE), "hold": dict(PLAIN_GESTURE)} if part == "pieces" else [])
        refused = await ws(admin, "homemanager/app/home/save", home_id="wrong", expected_revision=None, document=wrong,
                           app_version=VERSION)
        assert refused["error"]["code"] == "invalid_home" and part in refused["error"]["message"], refused


async def test_the_alerts_give_a_node_to_the_home_whose_control_sends_through_it(hass: HomeAssistant, admin) -> None:
    """The offline alert of a node goes to the homes that send through it: that of `rf:lamp` for the radio node."""
    alerts = hass.data[DATA_ALERTS]
    now = dt_util.utcnow()
    alerts._equipment_tick(now)
    assert {"test_rf_node", "test_ir_node"} <= set(alerts.nodes)
    for kind in OTHER:
        await save(hass, home(f"{kind}-home", [symbol("lamp", "light", controls=[f"{kind}:lamp"], state=SEND_ONLY)]))
    assert alerts.node_homes["test_rf_node"] == {"rf-home"}
    assert alerts.node_homes["test_ir_node"] == {"ir-home"}
    # Without the infrared control its node is no home's in particular: every home hears of it.
    await remove(admin, "ir")
    await hass.async_block_till_done()
    alerts._equipment_tick(now)
    assert alerts.node_homes["test_rf_node"] == {"rf-home"}
    assert alerts.node_homes["test_ir_node"] == {"ir-home", "rf-home"}


# Diagnostics ----------------------------------------------------------------------------------------------------


async def test_diagnostics_keep_the_evidence_of_each(hass: HomeAssistant, admin, one) -> None:
    async def sheet(kind: str) -> dict[str, Any]:
        return await ok(admin, f"{DIAGNOSTICS}/sheet", source=kind, remote_id="lamp", button_id="power")

    for kind in (one, OTHER[one]):
        await ok(admin, f"{DIAGNOSTICS}/note", source=kind, remote_id="lamp", button_id="power", note=f"Seen by {kind}")
    for kind in OTHER:
        found = await sheet(kind)
        assert (found["identity"]["source"], [row["note"] for row in found["history"]]) == (kind, [f"Seen by {kind}"])
    await ok(admin, f"{DIAGNOSTICS}/clear", source=one, remote_id="lamp", button_id="power")
    assert [(await sheet(kind))["history"] == [] for kind in (one, OTHER[one])] == [True, False]
    # The test of an RF button is an RF send, whatever infrared button has its name.
    await ok(admin, f"{DIAGNOSTICS}/rf_test", remote_id="lamp", button_id="power")
    assert await signals(hass) == (0, 1)
