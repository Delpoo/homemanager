"""Saving a control's design for the new interface (`remotes/control/design/save`, control_design.py).

The designs are the interface's own templates (tests/fixtures/control-designs.json). The same rules for the three
kinds of control: `rf:`, `ir:` and `hm:`. All names, codes and timings are synthetic, and only the fake emitters of
tests/ha_fake exist.
"""

from __future__ import annotations

from copy import deepcopy
import json
from pathlib import Path
from typing import Any

import pytest

from custom_components.homemanager.const import CONF_VIEWER_USER_IDS
from custom_components.homemanager.control_design import MAX_DESIGN_BYTES, MAX_DESIGN_PIECES
from custom_components.homemanager.rf import Candidate
from custom_components.homemanager.rf_websocket import DATA_RF

from .sending_support import CODE, IR, OTHER_CODE, RF, ir_emitters, ok, ws
from .test_controls_at_once import CONTROLS, KINDS, _captured, _listed, kind, people  # noqa: F401 - fixtures

ROOT = Path(__file__).parents[2]
DESIGNS = json.loads((ROOT / "tests" / "fixtures" / "control-designs.json").read_text(encoding="utf-8"))
VERSION = json.loads((ROOT / "custom_components" / "homemanager" / "manifest.json").read_text(encoding="utf-8"))["version"]
SAVE = f"{CONTROLS}/control/design/save"
STALE = "2020-01-01T00:00:00.000000+00:00"


def _message(control_id: str, design: Any, expected: str | None, version: str = VERSION) -> dict[str, Any]:
    return {"type": SAVE, "control_id": control_id, "design": design, "expected_updated_at": expected, "app_version": version}


async def _save(client, control_id: str, design: Any, expected: str | None, version: str = VERSION) -> dict[str, Any]:
    message = _message(control_id, design, expected, version)
    return await ws(client, message.pop("type"), **message)


async def _made(hass, client, kind) -> str | None:  # noqa: F811
    """A new control `lamp` of this kind; answers its revision."""
    await kind.make(hass, client)
    return (await _listed(client))[f"{kind.source}:lamp"]["updated_at"]


def _record(hass_storage, kind) -> dict[str, Any]:  # noqa: F811
    return hass_storage[kind.storage]["data"][kind.records]["lamp"]


def _piece(**fields: Any) -> dict[str, Any]:
    return {"id": "power", "fn": "power", **fields}


def _design(*pieces: dict[str, Any], **fields: Any) -> dict[str, Any]:
    return {"controls": list(pieces), "canvas": {"cols": 4, "rows": 0, "gap": 8}, "tmpl": "", **fields}


async def test_a_design_is_kept_whole_beside_the_layout(hass, hass_storage, people, setup_integration, kind) -> None:  # noqa: F811
    ana, bea = people
    lamp = f"{kind.source}:lamp"
    read = await _made(hass, ana, kind)
    before = (await _listed(ana))[lamp]
    assert before["design"] is None
    for name in ("ac", "tv"):
        # What this release does not know is kept too.
        design = {**deepcopy(DESIGNS[name]), "later": {"new": [1, None, "ñ"]}}
        saved = await _save(ana, lamp, design, read)
        assert saved["success"], saved
        assert set(saved["result"]) == {"updated_at"} and saved["result"]["updated_at"] > (read or "")
        read = saved["result"]["updated_at"]
        # The other device reads it, whole, and nothing else of the control changed.
        assert (await _listed(bea))[lamp] == {**before, "design": design, "updated_at": read}
        assert (await ok(ana, f"{CONTROLS}/control/get", control_id=lamp))["design"] == design
        assert _record(hass_storage, kind)["design"] == design and _record(hass_storage, kind)["updated_at"] == read
    # The same design again is no change.
    assert (await _save(ana, lamp, design, read))["result"] == {"updated_at": read}

    assert await hass.config_entries.async_reload(setup_integration.entry_id)
    await hass.async_block_till_done()
    assert (await _listed(ana))[lamp] == {**before, "design": design, "updated_at": read}

    gone = (await _save(ana, lamp, None, read))["result"]["updated_at"]
    assert gone > read
    assert (await _listed(ana))[lamp] == {**before, "updated_at": gone}
    assert "design" not in _record(hass_storage, kind)


async def test_the_old_commands_neither_show_nor_lose_a_design(hass, people, kind) -> None:  # noqa: F811
    ana, _bea = people
    lamp = f"{kind.source}:lamp"
    read = (await _save(ana, lamp, DESIGNS["ac"], await _made(hass, ana, kind)))["result"]["updated_at"]
    change = {**kind.save("Ana"), "expected_updated_at": read}
    await ok(ana, change.pop("type"), **change)
    listed = (await _listed(ana))[lamp]
    assert (listed["name"], listed["design"]) == ("Lamp of Ana", DESIGNS["ac"])
    # Its new revision is the one to save the design over.
    assert (await _save(ana, lamp, DESIGNS["tv"], read))["error"]["code"] == "revision_conflict"
    assert (await _save(ana, lamp, DESIGNS["tv"], listed["updated_at"]))["success"]
    assert "design" not in str(await ok(ana, f"{RF}/library")) and "design" not in str(await ok(ana, f"{CONTROLS}/library"))


# —— Whose turn it is ————————————————————————————————————————————————————————————


async def test_two_designs_at_once_one_wins_whole(hass, hass_storage, people, slow_disk, kind) -> None:  # noqa: F811
    ana, bea = people
    lamp = f"{kind.source}:lamp"
    read = await _made(hass, ana, kind)
    won, lost = await slow_disk.together((ana, _message(lamp, DESIGNS["ac"], read)), (bea, _message(lamp, DESIGNS["tv"], read)))
    assert won["success"], won
    current = won["result"]["updated_at"]
    assert lost["error"] == {"code": "revision_conflict", "message": f"updated_at:{current}"}
    assert _record(hass_storage, kind)["design"] == DESIGNS["ac"]
    listed = (await _listed(bea))[lamp]
    assert (listed["design"], listed["updated_at"]) == (DESIGNS["ac"], current)


async def test_a_design_and_another_change_at_once(hass, people, slow_disk, kind) -> None:  # noqa: F811
    ana, bea = people
    lamp = f"{kind.source}:lamp"
    read = await _made(hass, ana, kind)
    renamed, design = await slow_disk.together((ana, {**kind.save("Ana"), "expected_updated_at": read}), (bea, _message(lamp, DESIGNS["ac"], read)))
    assert renamed["success"], renamed
    listed = (await _listed(bea))[lamp]
    assert design["error"] == {"code": "revision_conflict", "message": f"updated_at:{listed['updated_at']}"}
    assert (listed["name"], listed["design"]) == ("Lamp of Ana", None)

    deleted, late = await slow_disk.together((ana, {**kind.delete, "expected_updated_at": listed["updated_at"]}),
                                             (bea, _message(lamp, DESIGNS["ac"], listed["updated_at"])))
    assert deleted["success"], deleted
    # A design never brings a deleted control back.
    assert late["error"] == {"code": "revision_conflict", "message": "updated_at:null"}
    assert lamp not in await _listed(ana)


async def test_a_design_that_could_not_be_written_changes_nothing(hass, people, slow_disk, kind) -> None:  # noqa: F811
    ana, bea = people
    lamp = f"{kind.source}:lamp"
    read = await _made(hass, ana, kind)
    before = (await _listed(ana))[lamp]
    slow_disk.fail_next.add(kind.storage)
    assert not (await _save(ana, lamp, DESIGNS["ac"], read))["success"]
    assert (await _listed(bea))[lamp] == before
    assert (await _save(ana, lamp, DESIGNS["ac"], read))["success"]


async def test_a_write_that_failed_is_no_conflict_for_the_next_design(hass, people, slow_disk, kind) -> None:  # noqa: F811
    ana, bea = people
    lamp = f"{kind.source}:lamp"
    read = await _made(hass, ana, kind)
    slow_disk.fail_next.add(kind.storage)
    failed, saved = await slow_disk.together((ana, _message(lamp, DESIGNS["ac"], read)), (bea, _message(lamp, DESIGNS["tv"], read)))
    assert not failed["success"]
    # Nobody ever saw the revision of the write that failed.
    assert saved["success"], saved
    listed = (await _listed(ana))[lamp]
    assert (listed["design"], listed["updated_at"]) == (DESIGNS["tv"], saved["result"]["updated_at"])


async def test_the_revision_and_the_release_are_required(hass, people, kind) -> None:  # noqa: F811
    ana, _bea = people
    lamp = f"{kind.source}:lamp"
    read = await _made(hass, ana, kind)
    for missing in ("expected_updated_at", "app_version", "design"):
        message = _message(lamp, DESIGNS["ac"], read)
        del message[missing]
        assert (await ws(ana, message.pop("type"), **message))["error"]["code"] == "invalid_format", missing
    answer = await _save(ana, lamp, DESIGNS["ac"], read, "0.0.1")
    assert answer["error"] == {"code": "version_mismatch", "message": f"server:{VERSION}"}
    answer = await _save(ana, lamp, DESIGNS["ac"], STALE)
    assert answer["error"] == {"code": "revision_conflict", "message": f"updated_at:{read or 'null'}"}
    assert (await _listed(ana))[lamp]["design"] is None


# —— Ids ——————————————————————————————————————————————————————————————————————————


async def test_only_a_control_that_exists_takes_a_design(hass, hass_storage, people) -> None:
    ana, _bea = people
    await KINDS["rf"].make(hass, ana)
    before = deepcopy(hass_storage["homemanager.rf"]["data"])
    # One name in two kinds is two controls; an id is always whole.
    codes = {"ir:lamp": "remote_not_found", "rf:other": "remote_not_found", "hm:lamp": "control_not_found"}
    for control_id, code in codes.items():
        assert (await _save(ana, control_id, DESIGNS["ac"], None))["error"]["code"] == code, control_id
        assert (await _save(ana, control_id, DESIGNS["ac"], STALE))["error"] == {"code": "revision_conflict", "message": "updated_at:null"}
    for control_id in ("lamp", "xx:lamp", "rf:Lamp", "rf:lamp ", "rf:../lamp", "rf:lamp:2"):
        assert (await _save(ana, control_id, DESIGNS["ac"], None))["error"]["code"] == "control_not_found", control_id
    assert hass_storage["homemanager.rf"]["data"] == before and set(await _listed(ana)) == {"rf:lamp"}


BAD = {
    "no pieces": {"canvas": {}, "tmpl": ""},
    "pieces that are no list": _design(controls={}),
    "no canvas": {"controls": [], "tmpl": ""},
    "no template": {"controls": [], "canvas": {}},
    "a template that is no type": _design(tmpl="Not a type"),
    "a piece that is no object": _design("power"),
    "a piece without an id": _design({"fn": "power"}),
    "a piece's id in capitals": _design(_piece(id="Power")),
    "a piece's id with a line": _design(_piece(id="power\n")),
    "a piece's id too long": _design(_piece(id="p" * 65)),
    "a piece's id that is a number": _design(_piece(id=1)),
    "one id twice": _design(_piece(), _piece(fn="mute")),
    "a piece without a function": _design({"id": "power"}),
    "a function that is no name": _design(_piece(fn="a b")),
    "a button of nobody": _design(_piece(buttons=["power", "nobody"])),
    "a button by its name": _design(_piece(buttons=["Power"])),
    "a button that is no text": _design(_piece(buttons=[None])),
    "a held button of nobody": _design(_piece(holdButton="nobody")),
    "a step's button of nobody": _design(_piece(sequence=[{"button": "power"}, {"wait": 800}, {"button": "nobody"}])),
    "buttons that are no list": _design(_piece(buttons="power")),
    "steps that are no list": _design(_piece(sequence={"button": "power"})),
    "too many pieces": _design(*(_piece(id=f"p-{n}") for n in range(MAX_DESIGN_PIECES + 1))),
    "too large": _design(_piece(name="x" * MAX_DESIGN_BYTES)),
    "too deep": _design(_piece(look=json.loads("[" * 20 + "]" * 20))),
}


async def test_a_design_with_wrong_ids_or_shape_stores_nothing(hass, hass_storage, people, kind) -> None:  # noqa: F811
    ana, _bea = people
    lamp = f"{kind.source}:lamp"
    read = (await _save(ana, lamp, DESIGNS["ac"], await _made(hass, ana, kind)))["result"]["updated_at"]
    before = deepcopy(_record(hass_storage, kind))
    for what, design in BAD.items():
        answer = await _save(ana, lamp, design, read)
        assert not answer["success"] and answer["error"]["code"] == "invalid_design", what
    assert (await ws(ana, SAVE, control_id=lamp, design=[], expected_updated_at=read, app_version=VERSION))["error"]["code"] == "invalid_format"
    assert _record(hass_storage, kind) == before
    listed = (await _listed(ana))[lamp]
    assert (listed["design"], listed["updated_at"]) == (DESIGNS["ac"], read)


async def test_a_deleted_button_is_an_empty_slot(hass, people, kind) -> None:  # noqa: F811
    """A piece names buttons by id; `cmds` are names, also of buttons nobody learned, and stay."""
    ana, _bea = people
    lamp = f"{kind.source}:lamp"
    await _made(hass, ana, kind)
    if kind.source == "rf":
        await ok(ana, f"{RF}/button/save", remote_id="lamp", button={"name": "Mute"}, code=OTHER_CODE)
    elif kind.source == "ir":
        await ok(ana, f"{IR}/save", candidate_id=await _captured(hass, ana), carrier_hz=38_000, carrier_source="known",
                 emitter_id=(await ir_emitters(ana))["Test combo node"], remote_id="lamp", button_name="Mute")
    read = (await _listed(ana))[lamp]["updated_at"]
    piece = lambda gone: _piece(buttons=["power", "", gone], holdButton=gone, sequence=[{"button": gone, "times": 2}, {"wait": 800}], cmds=["Mute"])
    read = (await ok(ana, SAVE, control_id=lamp, design=_design(piece("mute")), expected_updated_at=read, app_version=VERSION))["updated_at"]
    assert (await _listed(ana))[lamp]["design"] == _design(piece("mute"))

    if kind.source == "rf":
        await ok(ana, f"{RF}/button/delete", remote_id="lamp", button_id="mute")
    elif kind.source == "ir":
        await ok(ana, f"{IR}/button/edit", remote_id="lamp", button_id="mute", changes=None)
    else:
        await ok(ana, f"{CONTROLS}/control/save", control_id=lamp, control={"buttons": [{"id": "power", "name": "Power"}]})
    listed = (await _listed(ana))[lamp]
    assert listed["updated_at"] > read and listed["design"] == _design(piece(""))
    # What is read can be saved again.
    assert (await _save(ana, lamp, listed["design"], listed["updated_at"]))["success"]


# —— The control goes on ————————————————————————————————————————————————————————————


@pytest.mark.parametrize("medium", ["ir", "rf"])
async def test_a_control_that_learns_its_first_button_keeps_its_design(hass, hass_storage, people, medium) -> None:
    ana, _bea = people
    read = await _made(hass, ana, KINDS["hm"])
    # The button that is not learned yet keeps its place too.
    design = _design(_piece(buttons=["power", "mute"]), *DESIGNS["ac"]["controls"][1:])
    read = (await _save(ana, "hm:lamp", design, read))["result"]["updated_at"]
    if medium == "ir":
        how = {"ir": {"candidate_id": await _captured(hass, ana), "emitter_id": (await ir_emitters(ana))["Test combo node"],
                      "carrier_hz": 38_000, "carrier_source": "known"}}
    else:
        # A captured code, as listening leaves it.
        hass.data[DATA_RF]._candidates["c1"] = Candidate("c1", "test_rf_node", 1, CODE, [350])
        how = {"rf": {"candidate_id": "c1"}}
    learned = await ok(ana, f"{CONTROLS}/control/learn", control_id="hm:lamp", button_id="power", expected_updated_at=read, **how)
    assert (learned["how"], learned["signal"], learned["design"]) == ("learn", medium, design)
    # It is still saved by its `hm:` id, on the remote that has its signals now.
    assert (await _save(ana, "hm:lamp", DESIGNS["tv"], read))["error"]["code"] == "revision_conflict"
    assert (await _save(ana, "hm:lamp", DESIGNS["tv"], learned["updated_at"]))["success"]
    assert hass_storage[f"homemanager.{medium}"]["data"]["remotes"]["lamp"]["design"] == DESIGNS["tv"]
    assert "design" not in hass_storage["homemanager.controls"]["data"]["controls"]["lamp"]


@pytest.mark.parametrize("source", ["rf", "ir"])
async def test_a_copy_of_a_remote_has_its_design(hass, people, source) -> None:
    ana, _bea = people
    read = await _made(hass, ana, KINDS[source])
    assert (await _save(ana, f"{source}:lamp", DESIGNS["ac"], read))["success"]
    copied = await ok(ana, f"{RF if source == 'rf' else IR}/remote/duplicate", remote_id="lamp", name="Second lamp")
    second = f"{source}:{copied['id']}"
    listed = await _listed(ana)
    assert listed[second]["design"] == DESIGNS["ac"]
    # Two designs from here on.
    assert (await _save(ana, second, DESIGNS["tv"], listed[second]["updated_at"]))["success"]
    listed = await _listed(ana)
    assert (listed[f"{source}:lamp"]["design"], listed[second]["design"]) == (DESIGNS["ac"], DESIGNS["tv"])


async def test_a_stored_design_this_release_cannot_read_is_never_saved_over(hass, hass_storage, people, setup_integration, kind) -> None:  # noqa: F811
    """The control works as always; only taking the design away on purpose removes it."""
    ana, _bea = people
    lamp = f"{kind.source}:lamp"
    read = (await _save(ana, lamp, DESIGNS["ac"], await _made(hass, ana, kind)))["result"]["updated_at"]
    later = {"version": 9, "layers": []}
    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    _record(hass_storage, kind)["design"] = later
    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    await hass.async_block_till_done()
    listed = (await _listed(ana))[lamp]
    assert (listed["design"], listed["updated_at"]) == (None, read)
    assert (await _save(ana, lamp, DESIGNS["ac"], read))["error"]["code"] == "design_unreadable"
    change = {**kind.save("Ana"), "expected_updated_at": read}
    read = (await ok(ana, change.pop("type"), **change))["updated_at"]
    assert _record(hass_storage, kind)["design"] == later
    assert (await _save(ana, lamp, None, read))["success"]
    assert "design" not in _record(hass_storage, kind)


async def test_a_reader_sees_the_design_and_cannot_save_it(hass, people, setup_integration, hass_ws_client, hass_read_only_access_token,
                                                          hass_read_only_user) -> None:
    ana, _bea = people
    read = (await _save(ana, "rf:lamp", DESIGNS["ac"], await _made(hass, ana, KINDS["rf"])))["result"]["updated_at"]
    hass.config_entries.async_update_entry(setup_integration, options={CONF_VIEWER_USER_IDS: [hass_read_only_user.id]})
    await hass.async_block_till_done()
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _listed(reader))["rf:lamp"]["design"] == DESIGNS["ac"]
    assert (await _save(reader, "rf:lamp", DESIGNS["tv"], read))["error"]["code"] == "unauthorized"
    # Whoever is subscribed to the list is told of a new design.
    assert (await ws(reader, f"{CONTROLS}/controls/subscribe"))["success"]
    assert (await _save(ana, "rf:lamp", DESIGNS["tv"], read))["success"]
    assert (await reader.receive_json())["event"] == {}
    assert (await _listed(reader))["rf:lamp"]["design"] == DESIGNS["tv"]
