"""Stage 3 · every control carries `updated_at`; a save may send the one it read. Synthetic data only."""

from copy import deepcopy
from unittest.mock import Mock

from custom_components.homemanager.absolute_profiles import MITSUBISHI, checksum
from custom_components.homemanager.absolute_remotes import DATA_ABSOLUTE
from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.control_revision import STAMP, stamp
from custom_components.homemanager.ir_proxy import IrProxy
from custom_components.homemanager.rf_websocket import DATA_RF
from pytest_homeassistant_custom_component.common import MockConfigEntry

CODE = "101101011001011001110101"
TX = "esphome:22222222222222222222222222222222"
LAYOUT = [{"id": "power-widget", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": None, "icon": None}]
IR_REMOTE = {
    "name": "Demo infrared", "emitter": TX, "icon": None, "description": None, "layout": None,
    "buttons": {"power": {"name": "Power", "icon": None, "signal": {"carrier_hz": 38_000, "carrier_source": "known", "timings_us": [500, -500, 500]}}},
}


async def _call(client, message_type: str, **fields) -> dict:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


def test_a_new_stamp_is_always_later_than_the_previous_one() -> None:
    future = "2999-01-01T00:00:00.000000+00:00"
    assert stamp(future) == "2999-01-01T00:00:00.000001+00:00"
    assert STAMP.fullmatch(stamp()) and stamp(None) > "2026-01-01"


async def test_rf_remote_saves_check_the_revision_they_read(hass, setup_integration, hass_ws_client, hass_storage) -> None:
    admin = await hass_ws_client(hass)
    created = await _call(admin, "homemanager/rf/remote/save", remote_id="fan", remote={"name": "Fan", "transmitter": "test_tx"})
    # Without `expected_updated_at` the answer is as before.
    assert created["success"] and "updated_at" not in created["result"]
    # A refused change restores the library object: always read the current one.
    def fan():
        return hass.data[DATA_RF].library.get("fan")

    first = fan().updated_at
    assert STAMP.fullmatch(first)
    # Learning a button changes the control: a new revision.
    assert (await _call(admin, "homemanager/rf/button/save", remote_id="fan", button={"name": "Power"}, code=CODE))["success"]
    second = fan().updated_at
    assert second > first

    stale = await _call(admin, "homemanager/rf/layout/save", remote_id="fan", layout=LAYOUT, expected_updated_at=first)
    assert stale["error"] == {"code": "revision_conflict", "message": f"updated_at:{second}"}
    assert fan().layout is None and fan().updated_at == second

    saved = await _call(admin, "homemanager/rf/layout/save", remote_id="fan", layout=LAYOUT, expected_updated_at=second)
    assert saved["success"] and saved["result"]["layout"] == LAYOUT
    third = saved["result"]["updated_at"]
    assert third > second and third == fan().updated_at
    await hass.async_block_till_done()
    assert hass_storage["homemanager.rf"]["data"]["remotes"]["fan"]["updated_at"] == third

    # Settings and parts take the same check.
    stale = await _call(admin, "homemanager/rf/remote/save", remote_id="fan", remote={"name": "Other"}, expected_updated_at=second)
    assert stale["error"]["code"] == "revision_conflict" and fan().name == "Fan"
    parts = [{"id": "fan", "name": "Fan", "kind": "fan", "roles": {"toggle": "power"}}]
    stale = await _call(admin, "homemanager/rf/parts/save", remote_id="fan", parts=parts, expected_updated_at=second)
    assert stale["error"]["code"] == "revision_conflict" and fan().parts == {}
    renamed = await _call(admin, "homemanager/rf/remote/save", remote_id="fan", remote={"name": "Other"}, expected_updated_at=third)
    assert renamed["result"]["name"] == "Other" and renamed["result"]["updated_at"] > third
    # Saving the same thing again is no change: the revision stays.
    again = await _call(admin, "homemanager/rf/remote/save", remote_id="fan", remote={"name": "Other"})
    assert again["success"] and fan().updated_at == renamed["result"]["updated_at"]

    # A change of the library that is not a remote's does not touch any revision.
    before = fan().updated_at
    assert (await _call(admin, "homemanager/rf/default_receiver", receiver="test_rx"))["success"]
    assert fan().updated_at == before
    # The revision is never part of what the old commands answer.
    assert "updated_at" not in (await _call(admin, "homemanager/rf/library"))["result"]["remotes"][0]


async def test_controls_saved_before_revisions_load_without_one_and_unchanged(hass, hass_storage, bundle_dir, hass_ws_client) -> None:
    rf = {"name": "Old fan", "transmitter": "test_tx", "protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0,
          "buttons": {"power": {"name": "Power", "code": CODE, "icon": None}}, "parts": {}, "layout": None}
    hass_storage["homemanager.rf"] = {"version": 2, "minor_version": 1, "key": "homemanager.rf", "data": {"remotes": {"old": deepcopy(rf)}, "default_receiver": None}}
    hass_storage["homemanager.ir"] = {"version": 1, "minor_version": 1, "key": "homemanager.ir", "data": {"remotes": {"old": deepcopy(IR_REMOTE)}}}
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)
    assert hass.data[DATA_RF].library.get("old").updated_at is None
    # Nothing is converted on load.
    assert hass_storage["homemanager.rf"]["data"]["remotes"]["old"] == rf
    assert hass_storage["homemanager.ir"]["data"]["remotes"]["old"] == IR_REMOTE

    # The revision read was none: a save that says so goes through; one that read another does not.
    stale = await _call(admin, "homemanager/remotes/ir/remote/edit", remote_id="old", changes={"name": "Renamed"},
                        expected_updated_at="2026-01-01T00:00:00.000000+00:00")
    assert stale["error"] == {"code": "revision_conflict", "message": "updated_at:null"}
    await hass.async_block_till_done()
    assert hass_storage["homemanager.ir"]["data"]["remotes"]["old"] == IR_REMOTE
    edited = await _call(admin, "homemanager/remotes/ir/remote/edit", remote_id="old", changes={"name": "Renamed"}, expected_updated_at=None)
    assert edited["result"]["name"] == "Renamed" and STAMP.fullmatch(edited["result"]["updated_at"])
    button = await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="old", button_id="power",
                         changes={"name": "On"}, expected_updated_at=None)
    assert button["error"]["code"] == "revision_conflict"
    button = await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="old", button_id="power",
                         changes={"name": "On"}, expected_updated_at=edited["result"]["updated_at"])
    assert button["result"]["buttons"][0]["name"] == "On" and button["result"]["updated_at"] > edited["result"]["updated_at"]
    # Without the field, an edit works as it always did, and its answer is the same as before.
    plain = await _call(admin, "homemanager/remotes/ir/remote/edit", remote_id="old", changes={"icon": "mdi:remote"})
    assert plain["success"] and "updated_at" not in plain["result"]

    saved = await _call(admin, "homemanager/rf/layout/save", remote_id="old", layout=LAYOUT, expected_updated_at=None)
    assert saved["success"] and STAMP.fullmatch(saved["result"]["updated_at"])


async def test_full_state_controls_get_a_new_revision_when_configured_not_when_sending(
    hass, setup_integration, hass_ws_client, monkeypatch,
) -> None:
    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Synthetic"}]})
    send = Mock()
    monkeypatch.setattr(IrProxy, "send", send)
    admin = await hass_ws_client(hass)
    reference = bytes.fromhex("23 cb 26 01 00 20 18 08 36 c0 00 00 00 00 00 00 00 00")
    frame = reference[:17] + bytes([checksum(reference)])
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in frame) + "};"
    imported = await _call(admin, "homemanager/remotes/catalog/import", source="IRremoteESP8266", document=document, indexes=[0],
                           name="Example AC", brand="Example", model="144", entry="synthetic", revision="fixture", emitter=TX)
    learned = (await _call(admin, "homemanager/remotes/resources"))["result"]["learned"][0]
    created = (await _call(admin, "homemanager/remotes/absolute", command="create", fields={
        "profile": MITSUBISHI, "name": "Synthetic AC", "brand": "Example", "model": "144",
        "remote_id": imported["result"]["id"], "button_id": learned["buttons"][0]["id"], "emitter": TX,
    }))["result"]
    assert "updated_at" not in created
    manager = hass.data[DATA_ABSOLUTE]
    first = manager.items[created["id"]]["updated_at"]
    assert STAMP.fullmatch(first)

    sent = await _call(admin, "homemanager/remotes/absolute", command="send", control_id=created["id"], fields={"state": created["state"]})
    assert sent["success"] and send.call_count == 1 and manager.items[created["id"]]["updated_at"] == first

    designed = await _call(admin, "homemanager/remotes/absolute", command="design", control_id=created["id"],
                           fields={"layout": [{"id": "send", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["send"]}]},
                           expected_updated_at=first)
    assert designed["success"] and designed["result"]["updated_at"] > first
    stale = await _call(admin, "homemanager/remotes/absolute", command="design", control_id=created["id"],
                        fields={"layout": None}, expected_updated_at=first)
    assert stale["error"] == {"code": "revision_conflict", "message": f"updated_at:{designed['result']['updated_at']}"}
    assert manager.items[created["id"]]["layout"] is not None
