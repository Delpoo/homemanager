"""Two people changing a control at the same time (docs/app-home.md, «Controls saved at the same time»).

The second request reaches the server while the first is still being written (conftest.py `slow_disk`). With the
`expected_updated_at` both read, exactly one goes through, the other gets `revision_conflict` with the stored
revision, and the control is wholly the winner's, in memory and on disk. The same rules for the three kinds: `rf:`,
`ir:` and `hm:`. All names, codes and timings are synthetic, and only the fake emitters of tests/ha_fake exist.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import pytest

from .ha_fake_support import fake_call
from .sending_support import CODE, IR, IR_TIMINGS, OTHER_CODE, RF, SETTINGS, ir_emitters, ir_remote, ok, rf_remote, ws

CONTROLS = "homemanager/remotes"
HM_BUTTONS = [{"id": "power", "name": "Power"}, {"id": "mute", "name": "Mute"}]


@dataclass(frozen=True)
class Kind:
    """How one kind of control is made, saved and deleted; `lamp` is always its id."""

    source: str
    make: Callable[..., Any]
    save: Callable[[str], dict[str, Any]]
    delete: dict[str, Any]
    storage: str
    records: str


async def _make_rf(hass, client) -> None:
    await rf_remote(client, remote_id="lamp", buttons={"Power": None})


async def _make_ir(hass, client) -> None:
    assert await ir_remote(hass, client, (await ir_emitters(client))["Test combo node"], name="Lamp") == "lamp"


async def _make_hm(hass, client) -> None:
    made = await ok(client, f"{CONTROLS}/control/save", control={"name": "Lamp", "how": "none", "buttons": HM_BUTTONS})
    assert made["id"] == "hm:lamp"


def _about(name: str) -> dict[str, Any]:
    """Two fields that name who saved, so a mix of two shows."""
    return {"name": f"Lamp of {name}", "description": f"Saved by {name}"}


KINDS = {
    "rf": Kind("rf", _make_rf, lambda name: {"type": f"{RF}/remote/save", "remote_id": "lamp", "remote": _about(name)},
               {"type": f"{RF}/remote/delete", "remote_id": "lamp"}, "homemanager.rf", "remotes"),
    "ir": Kind("ir", _make_ir, lambda name: {"type": f"{IR}/remote/edit", "remote_id": "lamp", "changes": _about(name)},
               {"type": f"{IR}/remote/edit", "remote_id": "lamp", "changes": None}, "homemanager.ir", "remotes"),
    "hm": Kind("hm", _make_hm, lambda name: {"type": f"{CONTROLS}/control/save", "control_id": "hm:lamp", "control": _about(name)},
               {"type": f"{CONTROLS}/control/delete", "control_id": "hm:lamp"}, "homemanager.controls", "controls"),
}


@pytest.fixture(params=list(KINDS))
def kind(request) -> Kind:
    return KINDS[request.param]


@pytest.fixture
async def people(hass, setup_integration, ha_fake, hass_ws_client):
    return await hass_ws_client(hass), await hass_ws_client(hass)


async def _listed(client) -> dict[str, dict[str, Any]]:
    return {item["id"]: item for item in (await ok(client, f"{CONTROLS}/controls"))["controls"]}


async def _whole(client, hass_storage, kind: Kind, who: str) -> str:
    """The control is wholly `who`'s, the same in memory and on disk; answers its revision."""
    listed = (await _listed(client))[f"{kind.source}:lamp"]
    stored = hass_storage[kind.storage]["data"][kind.records]["lamp"]
    for item in (listed, stored):
        assert {key: item[key] for key in ("name", "description")} == _about(who)
    assert listed["updated_at"] == stored["updated_at"]
    return listed["updated_at"]


async def test_two_saves_at_once_one_wins_whole(hass, hass_storage, people, slow_disk, kind) -> None:
    ana, bea = people
    await kind.make(hass, ana)
    read = (await _listed(ana))[f"{kind.source}:lamp"]["updated_at"]
    won, lost = await slow_disk.together((ana, {**kind.save("Ana"), "expected_updated_at": read}),
                                         (bea, {**kind.save("Bea"), "expected_updated_at": read}))
    assert won["success"], won
    current = await _whole(bea, hass_storage, kind, "Ana")
    assert current > read and won["result"]["updated_at"] == current
    assert lost["error"] == {"code": "revision_conflict", "message": f"updated_at:{current}"}


async def test_saves_sent_together_never_mix(hass, hass_storage, people, slow_disk, kind) -> None:
    """Nobody waits for anybody here: whoever arrives first wins, round after round."""
    ana, bea = people
    await kind.make(hass, ana)
    read = (await _listed(ana))[f"{kind.source}:lamp"]["updated_at"]
    for _ in range(5):
        answers = await asyncio.gather(*(ws(client, **{"message_type": message.pop("type"), **message})
                                         for client, message in ((ana, {**kind.save("Ana"), "expected_updated_at": read}),
                                                                 (bea, {**kind.save("Bea"), "expected_updated_at": read}))))
        assert sorted(answer["success"] for answer in answers) == [False, True]
        winner = next(number for number, answer in enumerate(answers) if answer["success"])
        current = await _whole(ana, hass_storage, kind, ("Ana", "Bea")[winner])
        assert answers[1 - winner]["error"] == {"code": "revision_conflict", "message": f"updated_at:{current}"}
        # The next round starts from a control neither of the two has saved.
        read = (await ok(ana, **{"message_type": (reset := {**kind.save("Nobody"), "expected_updated_at": current}).pop("type"), **reset}))["updated_at"]


async def test_a_save_wins_over_a_delete_at_once(hass, hass_storage, people, slow_disk, kind) -> None:
    ana, bea = people
    await kind.make(hass, ana)
    read = (await _listed(ana))[f"{kind.source}:lamp"]["updated_at"]
    saved, deleted = await slow_disk.together((ana, {**kind.save("Ana"), "expected_updated_at": read}),
                                              (bea, {**kind.delete, "expected_updated_at": read}))
    assert saved["success"], saved
    current = await _whole(bea, hass_storage, kind, "Ana")
    assert deleted.get("error") == {"code": "revision_conflict", "message": f"updated_at:{current}"}


async def test_a_delete_wins_over_a_save_at_once(hass, hass_storage, people, slow_disk, kind) -> None:
    ana, bea = people
    await kind.make(hass, ana)
    read = (await _listed(ana))[f"{kind.source}:lamp"]["updated_at"]
    deleted, saved = await slow_disk.together((bea, {**kind.delete, "expected_updated_at": read}),
                                              (ana, {**kind.save("Ana"), "expected_updated_at": read}))
    assert deleted["success"], deleted
    # The same answer for every kind: the control changed since it was read, and now there is none.
    assert saved.get("error") == {"code": "revision_conflict", "message": "updated_at:null"}
    assert f"{kind.source}:lamp" not in await _listed(ana)
    assert "lamp" not in hass_storage[kind.storage]["data"][kind.records]


# —— creating at the same time ——————————————————————————————————————————————————


async def test_two_rf_controls_created_at_once_with_one_id(hass, hass_storage, people, slow_disk) -> None:
    ana, bea = people
    create = lambda who: {"type": f"{RF}/remote/save", "remote_id": "lamp", "expected_updated_at": None,
                          "remote": {**_about(who), "transmitter": "test_rf_node"}}
    won, lost = await slow_disk.together((bea, create("Bea")), (ana, create("Ana")))
    assert won["success"], won
    current = await _whole(ana, hass_storage, KINDS["rf"], "Bea")
    assert lost["error"] == {"code": "revision_conflict", "message": f"updated_at:{current}"}


async def test_two_controls_created_at_once_with_one_name_are_both_kept(hass, hass_storage, people, slow_disk) -> None:
    """The server chooses the id here: one name twice is two controls, never one over the other."""
    ana, bea = people
    own = lambda who: {"type": f"{CONTROLS}/control/save", "control": {"name": "Lamp", "description": who, "how": "none", "buttons": HM_BUTTONS}}
    answers = await slow_disk.together((ana, own("Ana")), (bea, own("Bea")))
    assert [answer["result"]["id"] for answer in answers] == ["hm:lamp", "hm:lamp-2"]
    radio = lambda who: {"type": f"{RF}/remote/save", "remote": {"name": "Heater", "description": who, "transmitter": "test_rf_node"}}
    answers = await slow_disk.together((ana, radio("Ana")), (bea, radio("Bea")))
    assert [answer["result"]["id"] for answer in answers] == ["heater", "heater-2"]
    listed = await _listed(ana)
    assert {ident: item["description"] for ident, item in listed.items()} == {
        "hm:lamp": "Ana", "hm:lamp-2": "Bea", "rf:heater": "Ana", "rf:heater-2": "Bea"}
    assert {ident: item["description"] for ident, item in hass_storage["homemanager.controls"]["data"]["controls"].items()} == {"lamp": "Ana", "lamp-2": "Bea"}
    assert {ident: item["description"] for ident, item in hass_storage["homemanager.rf"]["data"]["remotes"].items()} == {"heater": "Ana", "heater-2": "Bea"}


async def _captured(hass, client) -> str:
    """A capture of this client's own, ready to be saved."""
    devices = await ok(client, f"{IR}/devices")
    receiver = next(item["id"] for item in devices["receivers"] if item["device_name"] == "Test combo node")
    await ok(client, f"{IR}/capture", receiver_id=receiver)
    await fake_call(hass, "capture", node="test_combo_node", medium="ir", timings=IR_TIMINGS)
    return (await client.receive_json())["event"]["candidate_id"]


async def test_two_infrared_controls_learned_at_once_with_one_name_are_both_kept(hass, hass_storage, people, slow_disk) -> None:
    ana, bea = people
    emitter = (await ir_emitters(ana))["Test combo node"]
    learn = lambda candidate, button: {"type": f"{IR}/save", "candidate_id": candidate, "carrier_hz": 38_000, "carrier_source": "known",
                                       "emitter_id": emitter, "remote_name": "Lamp", "button_name": button}
    answers = await slow_disk.together((ana, learn(await _captured(hass, ana), "On")), (bea, learn(await _captured(hass, bea), "Off")))
    assert [answer["result"]["id"] for answer in answers] == ["lamp", "lamp-2"]
    stored = hass_storage["homemanager.ir"]["data"]["remotes"]
    assert {ident: list(item["buttons"]) for ident, item in stored.items()} == {"lamp": ["on"], "lamp-2": ["off"]}


async def test_two_buttons_learned_at_once_into_one_control_are_both_kept(hass, hass_storage, people, slow_disk) -> None:
    ana, bea = people
    await _make_ir(hass, ana)
    emitter = (await ir_emitters(ana))["Test combo node"]
    learn = lambda candidate, button: {"type": f"{IR}/save", "candidate_id": candidate, "carrier_hz": 38_000, "carrier_source": "known",
                                       "emitter_id": emitter, "remote_id": "lamp", "button_name": button}
    answers = await slow_disk.together((ana, learn(await _captured(hass, ana), "On")), (bea, learn(await _captured(hass, bea), "Off")))
    assert all(answer["success"] for answer in answers), answers
    await rf_remote(ana, remote_id="lamp", buttons={"Power": None})
    learn = lambda button, code: {"type": f"{RF}/button/save", "remote_id": "lamp", "button": {"name": button}, "code": code}
    answers = await slow_disk.together((ana, learn("On", CODE)), (bea, learn("Off", OTHER_CODE)))
    assert all(answer["success"] for answer in answers), answers
    for key in ("homemanager.ir", "homemanager.rf"):
        assert list(hass_storage[key]["data"]["remotes"]["lamp"]["buttons"]) == ["power", "on", "off"], key


# —— the other writes of a control ————————————————————————————————————————————————


async def test_learning_and_saving_one_control_at_once(hass, hass_storage, people, slow_disk) -> None:
    ana, bea = people
    await _make_hm(hass, ana)
    read = (await _listed(ana))["hm:lamp"]["updated_at"]
    emitter = (await ir_emitters(ana))["Test combo node"]
    learn = {"type": f"{CONTROLS}/control/learn", "control_id": "hm:lamp", "button_id": "power", "expected_updated_at": read,
             "ir": {"candidate_id": await _captured(hass, ana), "emitter_id": emitter, "carrier_hz": 38_000, "carrier_source": "known"}}
    save = {**KINDS["hm"].save("Bea"), "expected_updated_at": read}
    learned, saved = await slow_disk.together((ana, learn), (bea, save))
    assert learned["success"], learned
    # It is an infrared control now, still under its `hm:` id: what Bea read is no longer there.
    current = (await _listed(ana))["hm:lamp"]
    assert (current["how"], current["signal"], current["name"]) == ("learn", "ir", "Lamp")
    assert saved.get("error") == {"code": "revision_conflict", "message": f"updated_at:{current['updated_at']}"}


@pytest.mark.parametrize("source", ["rf", "ir"])
async def test_every_write_of_a_learned_control_takes_the_revision(hass, hass_storage, people, source) -> None:
    """Design, parts, one button and the deletes: each refuses a stale revision and changes nothing."""
    ana, _bea = people
    kind = KINDS[source]
    await kind.make(hass, ana)
    read = (await _listed(ana))[f"{source}:lamp"]["updated_at"]
    current = (await ok(ana, **{"message_type": (first := {**kind.save("Ana"), "expected_updated_at": read}).pop("type"), **first}))["updated_at"]
    layout = [{"id": "w", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": None, "icon": None}]
    parts = [{"id": "fan", "name": "Fan", "kind": "fan", "roles": {"toggle": "power"}}]
    target = {"remote_id": "lamp"}
    writes = {
        "rf": [("layout/save", {**target, "layout": layout}), ("parts/save", {**target, "parts": parts}),
               ("button/save", {**target, "button_id": "power", "button": {"name": "Other"}}),
               ("button/save", {**target, "button": {"name": "New"}, "code": OTHER_CODE}),
               ("button/delete", {**target, "button_id": "power"}), ("remote/delete", target)],
        "ir": [("remote/edit", {**target, "changes": {"layout": layout}}), ("button/edit", {**target, "button_id": "power", "changes": {"name": "Other"}}),
               ("button/edit", {**target, "button_id": "power", "changes": None}), ("remote/edit", {**target, "changes": None})],
    }[source]
    base = RF if source == "rf" else IR
    before = hass_storage[kind.storage]["data"]["remotes"]["lamp"]
    for command, fields in writes:
        answer = await ws(ana, f"{base}/{command}", **fields, expected_updated_at=read)
        assert answer.get("error") == {"code": "revision_conflict", "message": f"updated_at:{current}"}, command
    answer = await ws(ana, f"{CONTROLS}/control/parts/save", control_id=f"{source}:lamp", parts=[], expected_updated_at=read)
    assert answer["error"] == {"code": "revision_conflict", "message": f"updated_at:{current}"}
    assert hass_storage[kind.storage]["data"]["remotes"]["lamp"] == before

    # With the revision just read each one goes through, and answers the next revision, except a delete of the control.
    for command, fields in writes[:-1]:
        saved = await ok(ana, f"{base}/{command}", **fields, expected_updated_at=current)
        assert saved["updated_at"] > current, command
        current = saved["updated_at"]
        assert (await _listed(ana))[f"{source}:lamp"]["updated_at"] == current, command
    await ok(ana, f"{base}/{writes[-1][0]}", **writes[-1][1], expected_updated_at=current)
    assert f"{source}:lamp" not in await _listed(ana)
    # Gone: every write that read it says so, and one that sent no revision answers as it always did.
    for command, fields in writes:
        answer = await ws(ana, f"{base}/{command}", **fields, expected_updated_at=current)
        assert answer.get("error") == {"code": "revision_conflict", "message": "updated_at:null"}, command
        if command != "remote/save":
            assert (await ws(ana, f"{base}/{command}", **fields))["error"]["code"] == "remote_not_found", command


async def test_the_answer_carries_the_revision_of_its_own_save(hass, hass_storage, people, kind) -> None:
    """A later save without a revision must not lend its own to the first answer: the first person would then save
    over it without a conflict. No slow disk here: the two saves follow each other as closely as they can."""
    ana, bea = people
    await kind.make(hass, ana)
    for _ in range(10):
        read = (await _listed(ana))[f"{kind.source}:lamp"]["updated_at"]
        await ana.send_json_auto_id({**kind.save("Ana"), "expected_updated_at": read})
        await bea.send_json_auto_id(kind.save("Bea"))
        first, second = await asyncio.gather(ana.receive_json(), bea.receive_json())
        assert first["success"] and second["success"], (first, second)
        current = (await _listed(ana))[f"{kind.source}:lamp"]
        assert current["name"] == "Lamp of Bea"
        assert read < first["result"]["updated_at"] < current["updated_at"]


async def test_after_a_write_that_failed_the_other_change_stays(hass, hass_storage, people, slow_disk, kind) -> None:
    """The first of two changes cannot be written: only that one is undone, and the second is not told a revision
    that was never stored."""
    ana, bea = people
    await kind.make(hass, ana)
    read = (await _listed(ana))[f"{kind.source}:lamp"]["updated_at"]
    slow_disk.fail_next.add(kind.storage)
    failed, saved = await slow_disk.together((ana, {**kind.save("Ana"), "expected_updated_at": read}),
                                             (bea, {**kind.save("Bea"), "expected_updated_at": read}))
    assert not failed["success"]
    assert saved["success"], saved
    assert await _whole(ana, hass_storage, kind, "Bea") == saved["result"]["updated_at"]


# —— how a control sends (send_settings.py) ————————————————————————————————————————————


async def test_settings_of_two_controls_saved_at_once_are_both_kept(hass, hass_storage, people, slow_disk) -> None:
    ana, bea = people
    await _make_rf(hass, ana)
    await _make_ir(hass, ana)
    save = lambda control_id, seconds: {"type": f"{SETTINGS}/save", "control_id": control_id, "travel_s": seconds}
    answers = await slow_disk.together((ana, save("rf:lamp", 20)), (bea, save("ir:lamp", 30)))
    assert [answer["result"]["travel_s"] for answer in answers] == [20, 30]
    assert [(await ok(ana, f"{SETTINGS}/get", control_id=control_id))["travel_s"] for control_id in ("rf:lamp", "ir:lamp")] == [20, 30]
    assert hass_storage["homemanager.send_settings"]["data"]["controls"] == {"rf:lamp": {"travel_s": 20}, "ir:lamp": {"travel_s": 30}}


async def test_two_settings_of_one_control_saved_at_once_are_both_kept(hass, hass_storage, people, slow_disk) -> None:
    ana, bea = people
    await _make_rf(hass, ana)
    save = lambda **changes: {"type": f"{SETTINGS}/save", "control_id": "rf:lamp", **changes}
    await slow_disk.together((ana, save(travel_s=20)), (bea, save(emitter_backup="test_combo_node")))
    assert hass_storage["homemanager.send_settings"]["data"]["controls"] == {"rf:lamp": {"travel_s": 20, "emitter_backup": "test_combo_node"}}


async def test_deleting_a_control_while_another_ones_settings_are_saved(hass, hass_storage, people, slow_disk) -> None:
    """The cleaning of a deleted control's settings never writes over a save of another control's."""
    ana, bea = people
    await _make_rf(hass, ana)
    await _make_ir(hass, ana)
    await ok(ana, f"{SETTINGS}/save", control_id="rf:lamp", travel_s=20)
    saved, deleted = await slow_disk.together((ana, {"type": f"{SETTINGS}/save", "control_id": "ir:lamp", "travel_s": 30}),
                                              (bea, KINDS["rf"].delete))
    assert saved["success"] and deleted["success"]
    await asyncio.sleep(0.1)
    await hass.async_block_till_done()
    assert hass_storage["homemanager.send_settings"]["data"]["controls"] == {"ir:lamp": {"travel_s": 30}}
