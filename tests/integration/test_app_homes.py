"""Homes of the new program (app_homes.py, app_websocket.py, docs/app-home.md). All data is invented."""

import asyncio
import base64
from copy import deepcopy
from datetime import timedelta
import json
from pathlib import Path

import pytest

from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from custom_components.homemanager.app_homes import checked_document, moved_document, space_at
from custom_components.homemanager.app_validation import LIMITS
from custom_components.homemanager.const import (
    APP_HOME_STORAGE_KEY_PREFIX, APP_STORAGE_KEY, CONF_VIEWER_USER_IDS, MAX_CONFIGURATION_BYTES, MAX_HOMES, STORAGE_KEY, STORAGE_VERSION,
)
from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.images import UNSAVED_GRACE, prune_images, put_image, scope_key
from custom_components.homemanager.store import HomeManagerStore

from .conftest import configuration

FIXTURES = Path(__file__).parents[1] / "fixtures"
DEMO = json.loads((FIXTURES / "world-demo.json").read_text(encoding="utf-8"))
MINIMAL = json.loads((FIXTURES / "app-schema" / "valid" / "minimal.json").read_text(encoding="utf-8"))
VERSION = json.loads((Path(__file__).parents[2] / "custom_components" / "homemanager" / "manifest.json").read_text(encoding="utf-8"))["version"]
SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="10" height="10"/></svg>'


def _demo(home_id="demo"):
    return {**deepcopy(DEMO), "id": home_id}


def _minimal(home_id="empty"):
    return {**deepcopy(MINIMAL), "id": home_id}


def _image(width="10"):
    return {"format": "svg", "content": base64.b64encode(SVG.replace('width="10"', f'width="{width}"').encode()).decode()}


def _with_background(doc, light, dark=None):
    """The document showing these uploaded images (scope `plan`) as its only background."""
    ref = lambda image: {"scope": "plan", "sha256": image["sha256"], "format": "svg", "w": 120, "h": 80} if image else None
    background = {"id": "ground", "name": "Ground", "light": ref(light), "dark": ref(dark), "fit": {"scale": 100, "x": 0, "y": 0, "rotate": 0}, "color": "#FFFFFF"}
    return {**doc, "plan": {**doc["plan"], "backgrounds": [background], "active": "ground"}}


async def _ask(client, message):
    await client.send_json_auto_id(message)
    return await client.receive_json()


async def _ask_watching(client, message):
    """The answer and the event of the client's own subscription, which the server sends first."""
    await client.send_json_auto_id(message)
    event, answer = await client.receive_json(), await client.receive_json()
    assert event["type"] == "event" and answer["type"] == "result"
    return answer, event["event"]


def _save(home_id="demo", expected=None, document=None, version=VERSION):
    return {"type": "homemanager/app/home/save", "home_id": home_id, "expected_revision": expected,
            "document": document if document is not None else _demo(home_id), "app_version": version}


def _move(moves, expected, home_id="demo", version=VERSION):
    return {"type": "homemanager/app/home/move", "home_id": home_id, "expected_revision": expected, "moves": moves, "app_version": version}


def _delete(expected, home_id="demo", version=VERSION):
    return {"type": "homemanager/app/home/delete", "home_id": home_id, "expected_revision": expected, "app_version": version}


async def _stored_images(hass):
    return set(((await Store(hass, STORAGE_VERSION, scope_key("plan"), atomic_writes=True).async_load()) or {"images": {}})["images"])


# —— commands and permissions ————————————————————————————————————————————————


async def test_readers_read_and_move_administrators_save_and_delete(hass, setup_integration, hass_ws_client, hass_read_only_user, hass_read_only_access_token):
    admin = await hass_ws_client(hass)
    created = await _ask(admin, _save())
    assert created["success"], created
    assert created["result"] == {**created["result"], "home_id": "demo", "name": "Demo home", "revision": 1, "spaces": 6, "symbols": 30}
    assert created["result"]["bytes"] > 0
    listed = await _ask(admin, {"type": "homemanager/app/homes"})
    assert listed["result"]["app_version"] == VERSION
    assert [home["home_id"] for home in listed["result"]["homes"]] == ["demo"]
    got = await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"})
    assert got["result"]["revision"] == 1 and got["result"]["document"] == _demo()
    # A separate namespace: the old homes do not see it.
    assert (await _ask(admin, {"type": "homemanager/homes"}))["result"]["homes"] == []

    # Not a chosen viewer: nothing at all.
    outsider = await hass_ws_client(hass, hass_read_only_access_token)
    for message in (
        {"type": "homemanager/app/homes"},
        {"type": "homemanager/app/home/get", "home_id": "demo"},
        {"type": "homemanager/app/home/subscribe", "home_id": "demo"},
        _move([{"symbol": "tower-fan", "x": 0.3, "y": 0.3}], 1),
        _save(expected=1),
        _delete(1),
    ):
        assert (await _ask(outsider, message))["error"]["code"] == "unauthorized", message["type"]

    # A chosen viewer reads, subscribes and moves a portable symbol; saving and deleting stay the administrator's.
    hass.config_entries.async_update_entry(setup_integration, options={CONF_VIEWER_USER_IDS: [hass_read_only_user.id]})
    await hass.async_block_till_done()
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    assert [home["home_id"] for home in (await _ask(reader, {"type": "homemanager/app/homes"}))["result"]["homes"]] == ["demo"]
    assert (await _ask(reader, {"type": "homemanager/app/home/get", "home_id": "demo"}))["result"]["document"]["name"] == "Demo home"
    assert (await _ask(reader, {"type": "homemanager/app/home/subscribe", "home_id": "demo"}))["success"]
    for message in (_save(expected=1), _delete(1)):
        assert (await _ask(reader, message))["error"]["code"] == "unauthorized", message["type"]
    moved, event = await _ask_watching(reader, _move([{"symbol": "tower-fan", "x": 0.3, "y": 0.3}], 1))
    assert moved["success"], moved
    assert event == {"home_id": "demo", "revision": 2, "deleted": False}

    assert (await _ask(admin, _delete(2)))["success"]
    assert (await reader.receive_json())["event"] == {"home_id": "demo", "revision": None, "deleted": True}
    assert (await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"}))["error"]["code"] == "home_not_found"
    assert (await _ask(admin, {"type": "homemanager/app/homes"}))["result"]["homes"] == []


async def test_revoking_a_viewer_stops_its_subscription(hass, setup_integration, hass_ws_client, hass_read_only_user, hass_read_only_access_token):
    admin = await hass_ws_client(hass)
    await _ask(admin, _save())
    hass.config_entries.async_update_entry(setup_integration, options={CONF_VIEWER_USER_IDS: [hass_read_only_user.id]})
    await hass.async_block_till_done()
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await _ask(reader, {"type": "homemanager/app/home/subscribe", "home_id": "demo"}))["success"]
    hass.config_entries.async_update_entry(setup_integration, options={})
    await hass.async_block_till_done()
    assert (await _ask(admin, _save(expected=1)))["success"]
    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(reader.receive_json(), 0.05)


async def test_subscribing_to_a_missing_home_is_refused(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    assert (await _ask(admin, {"type": "homemanager/app/home/subscribe", "home_id": "nowhere"}))["error"]["code"] == "home_not_found"
    assert (await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "Bad Id"}))["error"]["code"] == "invalid_home_id"


# —— validation, revision and size ————————————————————————————————————————————


async def test_save_refuses_what_the_schema_refuses_and_stores_nothing(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    broken = _demo()
    broken["symbols"][3]["position"]["x"] = 2
    broken["spaces"][0]["icon"] = "not an icon"
    refused = await _ask(admin, _save(document=broken))
    assert refused["error"]["code"] == "invalid_home"
    assert "symbols[3].position.x: range" in refused["error"]["message"]
    assert "spaces[0].icon: pattern" in refused["error"]["message"]
    # The document names its own home.
    assert (await _ask(admin, _save(document=_demo("other"))))["error"] == {"code": "invalid_home", "message": "id: reference"}
    unknown = {**_demo(), "draft": True}
    assert (await _ask(admin, _save(document=unknown)))["error"] == {"code": "invalid_home", "message": "draft: unknown"}
    assert (await _ask(admin, _save(document={**_demo(), "schemaVersion": 2})))["error"]["message"] == "schemaVersion: version"
    assert (await _ask(admin, _save(home_id="-bad")))["error"]["code"] == "invalid_home_id"
    assert (await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"}))["error"]["code"] == "home_not_found"


def test_many_problems_are_cut_in_the_message():
    broken = _demo()
    for symbol in broken["symbols"]:
        symbol["position"]["x"] = 5
    with pytest.raises(ModelError) as caught:
        checked_document("demo", broken)
    assert caught.value.code == "invalid_home"
    assert str(caught.value).startswith("symbols[0].position.x: range; symbols[1].position.x: range;")
    assert str(caught.value).endswith("(+20 more)") and len(caught.value.problems) == 30


def test_saved_documents_are_filled_and_rounded():
    doc = _demo()
    del doc["panels"]["own"][0]["name"]
    doc["symbols"][0]["position"]["x"] = 0.123456789
    clean = checked_document("demo", doc)
    assert clean["panels"]["own"][0]["name"] == ""
    assert clean["symbols"][0]["position"]["x"] == 0.12346
    # The request is left as it came.
    assert "name" not in doc["panels"]["own"][0] and doc["symbols"][0]["position"]["x"] == 0.123456789


async def test_a_stale_revision_never_overwrites(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    assert (await _ask(admin, _save()))["result"]["revision"] == 1
    assert (await _ask(admin, _save()))["error"] == {"code": "revision_conflict", "message": "revision:1"}
    renamed = {**_demo(), "name": "Renamed"}
    assert (await _ask(admin, _save(expected=1, document=renamed)))["result"]["revision"] == 2
    assert (await _ask(admin, _save(expected=1)))["error"] == {"code": "revision_conflict", "message": "revision:2"}
    assert (await _ask(admin, _save(expected=5, home_id="nowhere", document=_demo("nowhere"))))["error"] == {"code": "revision_conflict", "message": "revision:None"}
    assert (await _ask(admin, _delete(1)))["error"] == {"code": "revision_conflict", "message": "revision:2"}
    assert (await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"}))["result"]["document"]["name"] == "Renamed"
    # Two editors with the same revision: one wins.
    first, second = await hass_ws_client(hass), await hass_ws_client(hass)
    await first.send_json_auto_id(_save(expected=2, document={**_demo(), "name": "First"}))
    await second.send_json_auto_id(_save(expected=2, document={**_demo(), "name": "Second"}))
    results = await asyncio.gather(first.receive_json(), second.receive_json())
    assert sorted(result["success"] for result in results) == [False, True]
    assert [result["error"]["code"] for result in results if not result["success"]] == ["revision_conflict"]


# Two people at the same time: the second request reaches the server while the first is still being written
# (conftest.py `slow_disk`). Exactly one goes through, the other is told the stored revision, and the home is
# wholly the winner's, in memory and on disk.


def _by(name, home_id="demo"):
    """A document whose every part says who saved it, so a mix of two shows."""
    doc = {**_demo(home_id), "name": f"Home of {name}"}
    for space in doc["spaces"]:
        space["name"] = f"{space['name']} {name}"
    for symbol in doc["symbols"]:
        symbol["name"] = f"{symbol['name']} {name}"
    return doc


async def _stored(client, hass_storage, home_id="demo"):
    """`(revision, document)` of a home, the same in memory and on disk."""
    got = (await _ask(client, {"type": "homemanager/app/home/get", "home_id": home_id}))["result"]
    kept = hass_storage[f"{APP_HOME_STORAGE_KEY_PREFIX}{home_id}"]["data"]
    assert (kept["revision"], kept["document"]) == (got["revision"], got["document"])
    return got["revision"], got["document"]


async def test_two_administrators_saving_at_once_one_wins_whole(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    assert (await _ask(ana, _save()))["success"]
    won, lost = await slow_disk.together((ana, _save(expected=1, document=_by("Ana"))), (bea, _save(expected=1, document=_by("Bea"))))
    assert won["result"]["revision"] == 2 and won["result"]["name"] == "Home of Ana"
    assert lost["error"] == {"code": "revision_conflict", "message": "revision:2"}
    assert await _stored(bea, hass_storage) == (2, _by("Ana"))


async def test_saves_sent_together_never_mix_nor_skip_a_revision(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    """Nobody waits for anybody here: whoever arrives first wins, round after round."""
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    documents = [_by("Ana"), _by("Bea")]
    assert (await _ask(ana, _save()))["success"]
    for revision in range(1, 7):
        answers = await asyncio.gather(*(_ask(client, _save(expected=revision, document=document))
                                         for client, document in zip((ana, bea), documents, strict=True)))
        assert sorted(answer["success"] for answer in answers) == [False, True]
        winner = next(number for number, answer in enumerate(answers) if answer["success"])
        assert answers[1 - winner]["error"] == {"code": "revision_conflict", "message": f"revision:{revision + 1}"}
        assert await _stored(ana, hass_storage) == (revision + 1, documents[winner])


@pytest.mark.parametrize("save_first", [True, False])
async def test_a_save_and_a_move_at_once(hass, hass_storage, setup_integration, hass_ws_client, slow_disk, save_first):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    assert (await _ask(ana, _save()))["success"]
    save = (ana, _save(expected=1, document=_by("Ana")))
    move = (bea, _move([{"symbol": "tower-fan", "x": 0.3, "y": 0.3}], 1))
    won, lost = await slow_disk.together(*((save, move) if save_first else (move, save)))
    assert won["success"] and won["result"]["revision"] == 2
    assert lost["error"] == {"code": "revision_conflict", "message": "revision:2"}
    if save_first:
        # The saved document, its fan where the save left it.
        expected = _by("Ana")
    else:
        # The moved home, nothing of the save in it.
        expected = _demo()
        next(symbol for symbol in expected["symbols"] if symbol["id"] == "tower-fan").update(position={"x": 0.3, "y": 0.3}, space="lounge")
    assert await _stored(bea, hass_storage) == (2, expected)


async def test_a_save_wins_over_a_delete_at_once(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    assert (await _ask(ana, _save()))["success"]
    saved, deleted = await slow_disk.together((ana, _save(expected=1, document=_by("Ana"))), (bea, _delete(1)))
    assert saved["result"]["revision"] == 2
    assert deleted["error"] == {"code": "revision_conflict", "message": "revision:2"}
    assert await _stored(bea, hass_storage) == (2, _by("Ana"))
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": ["demo"]}


async def test_a_delete_wins_over_a_save_at_once(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    assert (await _ask(ana, _save()))["success"]
    deleted, saved = await slow_disk.together((bea, _delete(1)), (ana, _save(expected=1, document=_by("Ana"))))
    assert deleted["success"]
    # The home does not come back; the message says that there is none to compare with.
    assert saved["error"] == {"code": "revision_conflict", "message": "revision:None"}
    assert (await _ask(ana, {"type": "homemanager/app/homes"}))["result"]["homes"] == []
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": [], "revision_floor": 1}
    assert f"{APP_HOME_STORAGE_KEY_PREFIX}demo" not in hass_storage
    # Saving it again on purpose creates it, with a revision it never had.
    assert (await _ask(ana, _save(expected=None, document=_by("Ana"))))["result"]["revision"] == 2


async def test_two_homes_created_at_once_with_one_id(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    won, lost = await slow_disk.together((bea, _save(document=_by("Bea"))), (ana, _save(document=_by("Ana"))))
    assert won["result"]["revision"] == 1
    assert lost["error"] == {"code": "revision_conflict", "message": "revision:1"}
    assert await _stored(ana, hass_storage) == (1, _by("Bea"))
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": ["demo"]}


async def test_two_different_homes_created_at_once_are_both_kept(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    answers = await slow_disk.together((ana, _save("north", document=_by("Ana", "north"))), (bea, _save("south", document=_by("Bea", "south"))))
    assert [answer["result"]["revision"] for answer in answers] == [1, 1]
    assert await _stored(ana, hass_storage, "north") == (1, _by("Ana", "north"))
    assert await _stored(ana, hass_storage, "south") == (1, _by("Bea", "south"))
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": ["north", "south"]}


async def test_after_a_write_that_failed_the_other_save_is_whole(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    ana, bea = await hass_ws_client(hass), await hass_ws_client(hass)
    assert (await _ask(ana, _save()))["success"]
    slow_disk.fail_next.add(f"{APP_HOME_STORAGE_KEY_PREFIX}demo")
    failed, saved = await slow_disk.together((ana, _save(expected=1, document=_by("Ana"))), (bea, _save(expected=1, document=_by("Bea"))))
    assert failed["error"]["code"] == "storage_error"
    assert saved["result"]["revision"] == 2
    assert await _stored(ana, hass_storage) == (2, _by("Bea"))


# —— a home deleted and created again ——————————————————————————————————————————————


async def _restart(hass, entry, hass_ws_client):
    """HomeManager loaded again from what is stored; answers a new connection."""
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return await hass_ws_client(hass)


@pytest.mark.parametrize("restarted", [False, True])
async def test_a_home_created_again_never_brings_a_revision_back(hass, hass_storage, setup_integration, hass_ws_client, restarted):
    """A tab that still holds a revision of the deleted home cannot save, move or delete the new one."""
    tab = await hass_ws_client(hass)
    fan = [{"symbol": "tower-fan", "x": 0.3, "y": 0.3}]
    assert (await _ask(tab, _save(document=_by("Ana"))))["result"]["revision"] == 1
    # The first home had revisions 1 and 2, the second one 3 and 4 (the second of each is a move).
    for first in (1, 3):
        assert (await _ask(tab, _move(fan, first)))["result"]["revision"] == first + 1
        assert (await _ask(tab, _delete(first + 1)))["success"]
        assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": [], "revision_floor": first + 1}
        if restarted:
            tab = await _restart(hass, setup_integration, hass_ws_client)
        again = await _ask(tab, _save(document=_by("Bea")))
        assert again["success"] and again["result"]["revision"] == first + 2
        conflict = {"code": "revision_conflict", "message": f"revision:{first + 2}"}
        for held in range(1, first + 2):
            for message in (_save(expected=held, document=_by("Ana")), _move(fan, held), _delete(held)):
                assert (await _ask(tab, message)).get("error") == conflict, (message["type"], held)
        assert await _stored(tab, hass_storage) == (first + 2, _by("Bea"))


async def test_what_is_kept_of_deleted_homes_is_one_number(hass, hass_storage, setup_integration, hass_ws_client):
    """However many homes were deleted: the highest revision any of them had. A home that stays keeps its count."""
    admin = await hass_ws_client(hass)
    assert (await _ask(admin, _save("kept", document=_minimal("kept"))))["result"]["revision"] == 1
    revisions = []
    for number in range(MAX_HOMES + 5):
        home_id = f"home-{number}"
        revisions.append((await _ask(admin, _save(home_id, document=_minimal(home_id))))["result"]["revision"])
        assert (await _ask(admin, _delete(revisions[-1], home_id)))["success"]
    assert revisions == list(range(1, MAX_HOMES + 6))
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": ["kept"], "revision_floor": MAX_HOMES + 5}
    assert (await _ask(admin, _save("kept", expected=1, document=_minimal("kept"))))["result"]["revision"] == 2
    # Deleting a home with a lower revision never lowers it.
    assert (await _ask(admin, _delete(2, "kept")))["success"]
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": [], "revision_floor": MAX_HOMES + 5}


async def test_a_delete_that_cannot_be_written_keeps_the_home_and_its_revision(hass, hass_storage, setup_integration, hass_ws_client, slow_disk):
    admin = await hass_ws_client(hass)
    assert (await _ask(admin, _save()))["success"]
    slow_disk.fail_next.add(APP_STORAGE_KEY)
    assert (await _ask(admin, _delete(1)))["error"]["code"] == "storage_error"
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": ["demo"]}
    assert await _stored(admin, hass_storage) == (1, _demo())
    # Nothing was deleted, so another new home still starts at 1.
    assert (await _ask(admin, _save("other", document=_minimal("other"))))["result"]["revision"] == 1


@pytest.mark.parametrize("floor", ["7", -1, True, None])
async def test_an_unreadable_revision_floor_stops_the_writes_and_keeps_the_file(hass, hass_storage, floor):
    """Starting again at 1 could bring a revision back: nothing is written until a backup is restored."""
    kept = {"version": 1, "minor_version": 1, "key": APP_STORAGE_KEY, "data": {"home_ids": [], "revision_floor": floor}}
    hass_storage[APP_STORAGE_KEY] = deepcopy(kept)
    store = HomeManagerStore(hass)
    await store.async_load()
    with pytest.raises(ModelError) as caught:
        await store.app.async_save("demo", None, _demo(), None)
    assert caught.value.code == "storage_error"
    assert hass_storage[APP_STORAGE_KEY] == kept


async def test_each_home_fits_three_mebibytes(hass, setup_integration, hass_ws_client):
    assert LIMITS["homeBytes"] == MAX_CONFIGURATION_BYTES
    big = {**_minimal(), "padding": "x" * MAX_CONFIGURATION_BYTES}
    with pytest.raises(ModelError) as caught:
        checked_document("empty", big)
    assert caught.value.code == "configuration_too_large"
    admin = await hass_ws_client(hass)
    assert (await _ask(admin, _save("empty", document=big)))["error"]["code"] == "configuration_too_large"
    # Just under the cap is measured, not refused for its size (here an unknown field refuses it).
    near = {**_minimal(), "padding": "x" * (MAX_CONFIGURATION_BYTES - 2000)}
    with pytest.raises(ModelError) as caught:
        checked_document("empty", near)
    assert caught.value.code == "invalid_home"


async def test_at_most_twenty_homes(hass):
    store = HomeManagerStore(hass)
    await store.async_load()
    for number in range(MAX_HOMES):
        await store.app.async_save(f"home-{number}", None, _minimal(f"home-{number}"), None)
    with pytest.raises(ModelError) as caught:
        await store.app.async_save("one-more", None, _minimal("one-more"), None)
    assert caught.value.code == "too_many_homes"


# —— the program version ——————————————————————————————————————————————————————


async def test_a_tab_from_another_release_is_asked_to_reload(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    old = "0.0.1"
    refused = await _ask(admin, _save(version=old))
    assert refused["error"] == {"code": "version_mismatch", "message": f"server:{VERSION}"}
    assert (await _ask(admin, {"type": "homemanager/app/homes"}))["result"]["homes"] == []
    assert (await _ask(admin, _save()))["success"]
    assert (await _ask(admin, _move([{"symbol": "tower-fan", "x": 0.3, "y": 0.3}], 1, version=old)))["error"]["code"] == "version_mismatch"
    assert (await _ask(admin, _delete(1, version=old)))["error"]["code"] == "version_mismatch"
    got = await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"})
    assert got["result"]["revision"] == 1
    assert (await _ask(admin, {k: v for k, v in _save(expected=1).items() if k != "app_version"}))["error"]["code"] == "invalid_format"


# —— moving portable symbols ——————————————————————————————————————————————————


async def test_move_changes_only_portable_symbols(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    await _ask(admin, _save())
    # Into the lounge: the server sets its space from the zones and rounds the position.
    moved = await _ask(admin, _move([{"symbol": "tower-fan", "x": 0.300004, "y": 0.3}], 1))
    assert moved["result"]["revision"] == 2
    assert moved["result"]["symbols"] == [{"id": "tower-fan", "position": {"x": 0.3, "y": 0.3}, "space": "lounge"}]
    # Outside every zone it keeps the space it had; two at once.
    moved = await _ask(admin, _move([{"symbol": "basil", "x": 0.2, "y": 0.2}, {"symbol": "tower-fan", "x": 0.99, "y": 0.99}], 2))
    assert moved["result"]["symbols"] == [
        {"id": "tower-fan", "position": {"x": 0.99, "y": 0.99}, "space": "lounge"},
        {"id": "basil", "position": {"x": 0.2, "y": 0.2}, "space": "lounge"},
    ]
    document = (await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"}))["result"]["document"]
    expected = _demo()
    for symbol in expected["symbols"]:
        if symbol["id"] == "tower-fan":
            symbol.update(position={"x": 0.99, "y": 0.99}, space="lounge")
        if symbol["id"] == "basil":
            symbol.update(position={"x": 0.2, "y": 0.2}, space="lounge")
    assert document == expected

    # Fixed and editable symbols are the administrator's, even mixed with a portable one: nothing moves.
    for moves in ([{"symbol": "lounge-ac", "x": 0.5, "y": 0.5}], [{"symbol": "vacuum", "x": 0.5, "y": 0.5}],
                  [{"symbol": "fern", "x": 0.1, "y": 0.1}, {"symbol": "lounge-ac", "x": 0.5, "y": 0.5}]):
        assert (await _ask(admin, _move(moves, 3)))["error"]["code"] == "not_portable"
    assert (await _ask(admin, _move([{"symbol": "nobody", "x": 0.5, "y": 0.5}], 3)))["error"]["code"] == "symbol_not_found"
    assert (await _ask(admin, _move([{"symbol": "fern", "x": 0.1, "y": 0.1}, {"symbol": "fern", "x": 0.2, "y": 0.2}], 3)))["error"]["code"] == "invalid_move"
    assert (await _ask(admin, _move([{"symbol": "fern", "x": True, "y": 0.2}], 3)))["error"]["code"] == "invalid_move"
    # Only positions: anything else in a move, or outside the plan, is refused by the command's schema.
    for moves in ([{"symbol": "fern", "x": 0.1, "y": 0.1, "space": "den"}], [{"symbol": "fern", "x": 1.5, "y": 0.1}], []):
        assert (await _ask(admin, _move(moves, 3)))["error"]["code"] == "invalid_format"
    # The home's revision: a stale one is a conflict, the same position is no change.
    assert (await _ask(admin, _move([{"symbol": "fern", "x": 0.1, "y": 0.1}], 2)))["error"] == {"code": "revision_conflict", "message": "revision:3"}
    same = await _ask(admin, _move([{"symbol": "tower-fan", "x": 0.99, "y": 0.99}], 3))
    assert same["result"]["revision"] == 3 and same["result"]["symbols"] == []
    assert (await _ask(admin, {"type": "homemanager/app/home/get", "home_id": "demo"}))["result"]["document"] == expected
    # An administrator's save after a reader's move needs the new revision.
    assert (await _ask(admin, _save(expected=2)))["error"]["code"] == "revision_conflict"


def test_space_at_takes_the_smallest_zone_and_skips_holes():
    square = lambda x1, y1, x2, y2: [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]
    spaces = [
        {"id": "bedroom", "zone": [square(0, 0, 0.5, 0.5)]},
        {"id": "closet", "zone": [square(0.1, 0.1, 0.2, 0.2)]},
        {"id": "patio", "zone": [square(0.6, 0.6, 1, 1), square(0.7, 0.7, 0.9, 0.9)]},
        {"id": "pond", "zone": [square(0.75, 0.75, 0.85, 0.85)]},
        {"id": "nowhere", "zone": None},
        {"id": "twin-a", "zone": [square(0, 0.6, 0.2, 0.8)]},
        {"id": "twin-b", "zone": [square(0, 0.6, 0.2, 0.8)]},
    ]
    assert space_at(spaces, 0.3, 0.3) == "bedroom"
    assert space_at(spaces, 0.15, 0.15) == "closet"
    assert space_at(spaces, 0.65, 0.65) == "patio"
    assert space_at(spaces, 0.72, 0.72) is None  # in the patio's hole
    assert space_at(spaces, 0.8, 0.8) == "pond"
    assert space_at(spaces, 0.1, 0.7) == "twin-b"
    assert space_at(spaces, 0.55, 0.05) is None


def test_moved_document_leaves_the_stored_document_alone():
    document = checked_document("demo", _demo())
    before = deepcopy(document)
    moved, changed = moved_document(document, [{"symbol": "herb-pot", "x": 0.6, "y": 0.2}])
    assert changed == [{"id": "herb-pot", "position": {"x": 0.6, "y": 0.2}, "space": "office"}]
    assert document == before and moved != before


# —— images: a background of a new home is never pruned ————————————————————————


async def test_saving_an_old_home_or_pruning_keeps_a_new_homes_backgrounds(hass):
    store = HomeManagerStore(hass)
    await store.async_load()
    light, dark = await put_image(store, "plan", _image()), await put_image(store, "plan", _image("11"))
    await store.app.async_save("demo", None, _with_background(_demo(), light, dark), None)
    pending = await put_image(store, "plan", _image("12"))
    # An old home saved, deleted and purged: each runs the cleanup.
    old = await store.async_save("casa-ficticia", None, configuration(), None, None)
    assert await _stored_images(hass) == {light["sha256"], dark["sha256"], pending["sha256"]}
    await store.async_delete("casa-ficticia", old.revision)
    await store.async_purge_history("casa-ficticia")
    assert await _stored_images(hass) == {light["sha256"], dark["sha256"], pending["sha256"]}
    # The upload no home shows waits out its grace, as before.
    async with store._lock:
        await prune_images(store, store._image_sources(), dt_util.utcnow() + UNSAVED_GRACE + timedelta(minutes=1))
    assert await _stored_images(hass) == {light["sha256"], dark["sha256"]}
    # «Quitar imágenes sin uso» removes nothing a new home shows.
    assert await store.async_prune_images_now() == 0
    assert await _stored_images(hass) == {light["sha256"], dark["sha256"]}


async def test_images_prune_command_keeps_a_new_homes_background(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    shown = await _ask(admin, {"type": "homemanager/image/put", "scope": "plan", "image": _image()})
    unused = await _ask(admin, {"type": "homemanager/image/put", "scope": "plan", "image": _image("13")})
    shown, unused = shown["result"], unused["result"]
    assert (await _ask(admin, _save(document=_with_background(_demo(), shown))))["success"]
    # Saved: the unsaved upload still waits its grace.
    assert await _stored_images(hass) == {shown["sha256"], unused["sha256"]}
    assert (await _ask(admin, {"type": "homemanager/images/prune", "confirm": True}))["result"] == {"removed": 1}
    assert await _stored_images(hass) == {shown["sha256"]}
    got = await _ask(admin, {"type": "homemanager/image/get", "scope": "plan", "sha256": shown["sha256"]})
    assert got["result"]["sha256"] == shown["sha256"]


async def test_replacing_or_deleting_a_new_home_frees_its_images(hass):
    store = HomeManagerStore(hass)
    await store.async_load()
    first = await put_image(store, "plan", _image())
    home = await store.app.async_save("demo", None, _with_background(_demo(), first), None)
    second = await put_image(store, "plan", _image("14"))
    # The image a background replaced goes when the home is saved (undo never crosses a save).
    home = await store.app.async_save("demo", home.revision, _with_background(_demo(), second), None)
    assert await _stored_images(hass) == {second["sha256"]}
    await store.app.async_delete("demo", home.revision)
    assert await _stored_images(hass) == set()


async def test_an_unreadable_new_home_keeps_its_images(hass, hass_storage):
    store = HomeManagerStore(hass)
    await store.async_load()
    image = await put_image(store, "plan", _image())
    await store.app.async_save("demo", None, _with_background(_demo(), image), None)
    unused = await put_image(store, "plan", _image("15"))
    stored = deepcopy(hass_storage[f"{APP_HOME_STORAGE_KEY_PREFIX}demo"])
    # A field this release does not know (a newer program saved it): kept, not listed, its background still used.
    stored["data"]["document"]["future"] = True
    hass_storage[f"{APP_HOME_STORAGE_KEY_PREFIX}demo"] = stored
    restarted = HomeManagerStore(hass)
    await restarted.async_load()
    restarted._sizes.update(store._sizes)  # what the storage folder holds (the test storage has no files)
    assert restarted.app.summaries() == []
    assert await _stored_images(hass) == {image["sha256"], unused["sha256"]}
    assert await restarted.async_prune_images_now() == 1
    assert await _stored_images(hass) == {image["sha256"]}
    with pytest.raises(ModelError) as caught:
        await restarted.app.async_save("demo", None, _demo(), None)
    assert caught.value.code == "storage_error"
    assert hass_storage[f"{APP_HOME_STORAGE_KEY_PREFIX}demo"]["data"]["document"]["future"] is True


async def test_when_a_new_homes_images_are_unknown_nothing_is_pruned(hass, hass_storage):
    store = HomeManagerStore(hass)
    await store.async_load()
    image = await put_image(store, "plan", _image())
    await store.app.async_save("demo", None, _with_background(_demo(), image), None)
    hass_storage[APP_STORAGE_KEY]["data"] = {"home_ids": "not a list"}
    restarted = HomeManagerStore(hass)
    await restarted.async_load()
    restarted._sizes.update(store._sizes)  # what the storage folder holds (the test storage has no files)
    assert restarted.app.blind
    with pytest.raises(ModelError) as caught:
        await restarted.async_prune_images_now()
    assert caught.value.code == "storage_error"
    # An old home's save still works; its cleanup is skipped.
    await restarted.async_save("casa-ficticia", None, configuration(), None, None)
    assert await _stored_images(hass) == {image["sha256"]}
    with pytest.raises(ModelError) as caught:
        await restarted.app.async_save("other", None, _minimal("other"), None)
    assert caught.value.code == "storage_error"


# —— storage and restart ——————————————————————————————————————————————————————


async def test_storage_status_counts_the_new_homes(hass, setup_integration, hass_ws_client):
    admin = await hass_ws_client(hass)
    image = (await _ask(admin, {"type": "homemanager/image/put", "scope": "plan", "image": _image()}))["result"]
    empty = (await _ask(admin, {"type": "homemanager/storage/status"}))["result"]
    assert empty["breakdown"]["app_homes"] == 0 and empty["app_homes"] == 0
    await _ask(admin, _save(document=_with_background(_demo(), image)))
    status = (await _ask(admin, {"type": "homemanager/storage/status"}))["result"]
    assert status["app_homes"] == 1
    assert status["breakdown"]["app_homes"] > len(json.dumps(_demo()))
    assert status["breakdown"]["images"] == status["image_bytes"] > 0
    assert status["bytes"] >= status["breakdown"]["app_homes"] + status["image_bytes"]
    assert status["bytes"] - empty["bytes"] >= status["breakdown"]["app_homes"]


async def test_new_homes_survive_a_restart_and_old_homes_are_untouched(hass, setup_integration, hass_ws_client, hass_storage):
    admin = await hass_ws_client(hass)
    await _ask(admin, {"type": "homemanager/home/save", "home_id": "demo", "expected_revision": None, "configuration": configuration()})
    old = deepcopy(hass_storage[STORAGE_KEY])
    await _ask(admin, _save())
    assert hass_storage[STORAGE_KEY] == old
    assert hass_storage[APP_STORAGE_KEY]["data"] == {"home_ids": ["demo"]}
    stored = hass_storage[f"{APP_HOME_STORAGE_KEY_PREFIX}demo"]["data"]
    assert stored["revision"] == 1 and stored["document"] == _demo()
    # A field added later with a default (FIELD_DEFAULTS) is filled when an older stored home loads.
    del stored["document"]["panels"]["own"][0]["name"]
    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    await hass.async_block_till_done()
    reloaded = await hass_ws_client(hass)
    got = (await _ask(reloaded, {"type": "homemanager/app/home/get", "home_id": "demo"}))["result"]
    expected = _demo()
    expected["panels"]["own"][0]["name"] = ""
    assert got["revision"] == 1 and got["document"] == expected
    assert (await _ask(reloaded, {"type": "homemanager/home/get", "home_id": "demo"}))["result"]["revision"] == 1


# What is read and saved back is what was read. Compared as text, not as Python values: `0` and `false`, `1` and
# `1.0`, or another order of a list or of an object's keys are differences too.
ROUND_TRIPS = {
    "world-demo": DEMO,
    **{name: json.loads((FIXTURES / "app-schema" / "valid" / f"{name}.json").read_text(encoding="utf-8")) for name in ("minimal", "size", "full")},
}


def _text(document):
    return json.dumps(document, ensure_ascii=False)


@pytest.mark.parametrize("name", list(ROUND_TRIPS))
async def test_a_home_read_and_saved_back_is_identical(hass, setup_integration, hass_ws_client, hass_storage, name):
    document = ROUND_TRIPS[name]
    home_id, wanted = document["id"], _text(document)
    get = {"type": "homemanager/app/home/get", "home_id": home_id}
    client = await hass_ws_client(hass)
    assert (await _ask(client, _save(home_id, document=document)))["result"]["revision"] == 1
    # Read, save what was read, read: three times over, with a restart after each one.
    for revision in range(1, 4):
        read = (await _ask(client, get))["result"]
        assert read["revision"] == revision and _text(read["document"]) == wanted
        saved = await _ask(client, _save(home_id, expected=revision, document=read["document"]))
        assert saved["result"]["revision"] == revision + 1
        assert _text(hass_storage[f"{APP_HOME_STORAGE_KEY_PREFIX}{home_id}"]["data"]["document"]) == wanted
        assert await hass.config_entries.async_unload(setup_integration.entry_id)
        assert await hass.config_entries.async_setup(setup_integration.entry_id)
        await hass.async_block_till_done()
        client = await hass_ws_client(hass)
        again = (await _ask(client, get))["result"]
        assert again["revision"] == revision + 1 and _text(again["document"]) == wanted


async def test_moving_a_symbol_leaves_the_rest_of_a_home_identical(hass, setup_integration, hass_ws_client):
    document = deepcopy(ROUND_TRIPS["full"])
    client = await hass_ws_client(hass)
    await _ask(client, _save("full", document=document))
    number, symbol = next((number, symbol) for number, symbol in enumerate(document["symbols"]) if symbol["mobility"] == "portable")
    moved = await _ask(client, _move([{"symbol": symbol["id"], "x": 0.25, "y": 0.25}], 1, home_id="full"))
    assert moved["success"], moved
    document["symbols"][number] = {**symbol, "position": {"x": 0.25, "y": 0.25}, "space": "sala-2"}
    assert _text((await _ask(client, {"type": "homemanager/app/home/get", "home_id": "full"}))["result"]["document"]) == _text(document)


async def test_a_failed_write_stores_and_lists_nothing(hass, hass_storage, monkeypatch):
    store = HomeManagerStore(hass)
    await store.async_load()

    async def broken(data):
        raise OSError("disk full")

    # The list cannot be written: the new home's own file is taken back.
    monkeypatch.setattr(store.app._index, "async_save", broken)
    with pytest.raises(ModelError) as caught:
        await store.app.async_save("demo", None, _demo(), None)
    assert caught.value.code == "storage_error"
    assert store.app.summaries() == [] and f"{APP_HOME_STORAGE_KEY_PREFIX}demo" not in hass_storage
    monkeypatch.undo()
    home = await store.app.async_save("demo", None, _demo(), None)
    # The home's file cannot be written: the stored home and its revision stay as they were.
    monkeypatch.setattr(store.app._store("demo"), "async_save", broken)
    with pytest.raises(ModelError) as caught:
        await store.app.async_save("demo", home.revision, {**_demo(), "name": "Renamed"}, None)
    assert caught.value.code == "storage_error"
    assert store.app.get("demo").revision == 1 and store.app.get("demo").document["name"] == "Demo home"
