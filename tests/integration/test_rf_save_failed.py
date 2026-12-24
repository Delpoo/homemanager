"""A radio (RF) library that cannot be written (rf.py, docs/remotes.md).

Home Assistant's storage logs a failed write and goes on, so a save would answer success and be gone at the next
restart. Every command that writes the library must answer `rf_save_failed` instead and leave the remotes as they
were, in memory and on disk. All names and codes are synthetic, and only the fake emitters of tests/ha_fake exist.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest

from homeassistant.helpers.storage import Store
from homeassistant.util.file import WriteError

from custom_components.homemanager.rf import RF_STORAGE_KEY
from custom_components.homemanager.rf_websocket import DATA_RF

from .ha_fake_support import fake_call
from .sending_support import CODE, OTHER_CODE, RF, ok, rf_remote, ws

CONTROLS = "homemanager/remotes"
LAYOUT = [{"id": "w", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": None, "icon": None}]
PARTS = [{"id": "fan", "name": "Fan", "kind": "fan", "roles": {"toggle": "power"}}]
LAMP = {"remote_id": "lamp"}
CANDIDATE = "the capture of the test"

# Every command that writes the RF library, its own (`rf/*`) and the controls' (`remotes/control/*`).
WRITES: dict[str, tuple[str, dict[str, Any]]] = {
    "create": (f"{RF}/remote/save", {"remote": {"name": "Heater", "transmitter": "test_rf_node"}}),
    "change": (f"{RF}/remote/save", {**LAMP, "remote": {"name": "Renamed"}}),
    "duplicate": (f"{RF}/remote/duplicate", {**LAMP, "name": "Second lamp"}),
    "delete": (f"{RF}/remote/delete", LAMP),
    "new button": (f"{RF}/button/save", {**LAMP, "button": {"name": "New"}, "code": OTHER_CODE}),
    "learned button": (f"{RF}/button/save", {**LAMP, "button": {"name": "New"}, "candidate_id": CANDIDATE}),
    "change button": (f"{RF}/button/save", {**LAMP, "button_id": "power", "button": {"name": "Renamed"}}),
    "delete button": (f"{RF}/button/delete", {**LAMP, "button_id": "power"}),
    "parts": (f"{RF}/parts/save", {**LAMP, "parts": PARTS}),
    "layout": (f"{RF}/layout/save", {**LAMP, "layout": LAYOUT}),
    "receiver": (f"{RF}/default_receiver", {"receiver": "test_combo_node"}),
    "control parts": (f"{CONTROLS}/control/parts/save", {"control_id": "rf:lamp", "parts": PARTS}),
    "control learned": (f"{CONTROLS}/control/learn", {"control_id": "hm:template", "button_id": "power", "rf": {"candidate_id": CANDIDATE}}),
}


@pytest.fixture
async def admin(hass, setup_integration, ha_fake, hass_ws_client):
    return await hass_ws_client(hass)


@pytest.fixture
def broken_disk(hass_storage):
    """The keys whose files cannot be written, as Home Assistant's storage meets a full disk."""
    broken: set[str] = set()
    write = Store._async_write_data

    async def fail_write(store, data):
        if store.key in broken:
            raise WriteError("synthetic write failure")
        await write(store, data)

    # Undone before the test storage, whose own stand-in for the disk this one calls.
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(Store, "_async_write_data", fail_write)
        yield broken


async def _captured(hass, client) -> str:
    await ok(client, f"{RF}/capture", transmitter="test_rf_node", seconds=10)
    await fake_call(hass, "capture", node="test_rf_node", medium="rf", code=OTHER_CODE, protocol=1, pulse_length=350, repeats=5, wait_us=0)
    return (await client.receive_json())["event"]["candidate"]["candidate_id"]


@pytest.mark.parametrize("name", list(WRITES))
async def test_a_write_that_fails_answers_an_error_and_changes_nothing(hass, hass_storage, admin, hass_ws_client, setup_integration, broken_disk, name) -> None:
    command, fields = WRITES[name]
    await rf_remote(admin, remote_id="lamp", buttons={"Power": None}, codes={"Power": CODE})
    await ok(admin, f"{CONTROLS}/control/save", control={"name": "Template", "how": "none", "buttons": [{"id": "power", "name": "Power"}]})
    candidate = await _captured(hass, await hass_ws_client(hass))
    fields = deepcopy(fields)
    for holder in (fields, fields.get("rf", {})):
        if holder.get("candidate_id") == CANDIDATE:
            holder["candidate_id"] = candidate
    manager = hass.data[DATA_RF]
    told: list[None] = []
    manager.async_subscribe(lambda: told.append(None))
    listed, library, kept = await ok(admin, f"{CONTROLS}/controls"), manager.library.as_dict(), deepcopy(hass_storage[RF_STORAGE_KEY])

    broken_disk.add(RF_STORAGE_KEY)
    failed = await ws(admin, command, **fields)
    assert failed.get("error", {}).get("code") == "rf_save_failed", failed
    await hass.async_block_till_done()
    assert told == []
    assert manager.library.as_dict() == library
    assert await ok(admin, f"{CONTROLS}/controls") == listed
    assert hass_storage[RF_STORAGE_KEY] == kept

    # The disk works again: the same command goes through (a capture was not spent) and is there after a restart.
    broken_disk.clear()
    await ok(admin, command, **fields)
    await hass.async_block_till_done()
    assert told == [None]
    changed = manager.library.as_dict()
    assert changed != library
    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    await hass.async_block_till_done()
    assert hass.data[DATA_RF].library.as_dict() == changed
