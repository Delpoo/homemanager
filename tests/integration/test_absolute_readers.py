"""Stage 3 · a full-state air for readers: sending is theirs, configuring stays the administrator's,
and its state comes without signals or configuration. Synthetic data only."""

from unittest.mock import Mock

from homeassistant.auth.const import GROUP_ID_USER
from homeassistant.auth.models import Credentials
import pytest
from pytest_homeassistant_custom_component.common import CLIENT_ID, MockConfigEntry, MockUser

from custom_components.homemanager.absolute_profiles import MITSUBISHI, checksum, decode_frame, decode_signal
from custom_components.homemanager.absolute_remotes import DATA_ABSOLUTE
from custom_components.homemanager.const import CONF_VIEWER_USER_IDS, DOMAIN
from custom_components.homemanager.ir_proxy import IrProxy

TX = "esphome:22222222222222222222222222222222"
REFERENCE = bytes.fromhex("23 cb 26 01 00 20 18 08 36 c0 00 00 00 00 00 00 00 00")
FRAME = REFERENCE[:17] + bytes([checksum(REFERENCE)])
STATE_KEYS = {"id", "name", "state", "requested", "preset", "powerful", "layout", "programs", "capabilities",
              "powerful_available", "emitter", "updated_at"}


async def _call(client, message_type: str, **fields) -> dict:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def _user(hass, name: str) -> tuple[MockUser, str]:
    group = await hass.auth.async_get_group(GROUP_ID_USER)
    user = MockUser(name=name, groups=[group]).add_to_hass(hass)
    credential = Credentials(id=f"mock-{name}-credential", auth_provider_type="homeassistant", auth_provider_id=None,
                             data={"username": name}, is_new=False)
    user.credentials.append(credential)
    refresh = await hass.auth.async_create_refresh_token(user, CLIENT_ID, credential=credential)
    return user, hass.auth.async_create_access_token(refresh)


@pytest.fixture
async def air(hass, bundle_dir, hass_ws_client, local_auth, monkeypatch):
    monkeypatch.setattr(IrProxy, "devices", lambda self: {"receivers": [], "emitters": [{"id": TX, "name": "Demo emitter"}]})
    send = Mock()
    monkeypatch.setattr(IrProxy, "send", send)
    reader_user, reader_token = await _user(hass, "reader")
    _, outsider_token = await _user(hass, "outsider")
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN, options={CONF_VIEWER_USER_IDS: [reader_user.id]})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    admin = await hass_ws_client(hass)
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in FRAME) + "};"
    imported = (await _call(admin, "homemanager/remotes/catalog/import", source="IRremoteESP8266", document=document, indexes=[0],
                            name="Example AC", brand="Example", model="144", entry="synthetic", revision="fixture", emitter=TX))["result"]
    learned = (await _call(admin, "homemanager/remotes/resources"))["result"]["learned"][0]
    created = (await _call(admin, "homemanager/remotes/absolute", command="create", fields={
        "profile": MITSUBISHI, "name": "Synthetic AC", "brand": "Example", "model": "144",
        "remote_id": imported["id"], "button_id": learned["buttons"][0]["id"], "emitter": TX,
    }))["result"]
    send.reset_mock()
    return {"admin": admin, "reader": await hass_ws_client(hass, reader_token), "outsider": await hass_ws_client(hass, outsider_token),
            "control": created, "send": send, "entry": entry}


async def test_readers_read_the_state_without_signals_or_configuration(hass, air) -> None:
    state = await _call(air["reader"], "homemanager/remotes/absolute/state")
    [control] = state["result"]["controls"]
    assert set(control) == STATE_KEYS
    assert (control["id"], control["name"], control["emitter"]) == (air["control"]["id"], "Synthetic AC", "Demo emitter")
    assert control["state"] == air["control"]["state"] and len(control["programs"]) == 4
    assert control["powerful_available"] is False and control["updated_at"] == hass.data[DATA_ABSOLUTE].items[control["id"]]["updated_at"]
    text = str(state["result"])
    for private in ("seed", "carrier", TX, "schedules", "12:30", "powerful_signal", "brand", "profile"):
        assert private not in text
    assert (await _call(air["outsider"], "homemanager/remotes/absolute/state"))["error"]["code"] == "unauthorized"


async def test_readers_send_apply_programs_resend_and_save_the_favourite(hass, air, freezer) -> None:
    # Frozen time: a resend carries the same clock as the send before it.
    reader, send, ident = air["reader"], air["send"], air["control"]["id"]
    before = hass.data[DATA_ABSOLUTE].items[ident]["updated_at"]
    warm = {**air["control"]["state"], "power": True, "mode": "heat", "temperature": 23, "econo_cool": False}
    sent = await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="send", fields={"state": warm})
    # Stage 5 · the clock carries Home Assistant's local time (test_absolute_buttons.py checks the time itself).
    frame = decode_frame(decode_signal(send.call_args.args[1]))
    assert sent["result"]["state"] == {**warm, "clock": frame["clock"]} and sent["result"]["requested"]["status"] == "sent"
    assert send.call_count == 1 and frame["mode"] == "heat"
    assert set(sent["result"]) == STATE_KEYS

    again = await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="resend")
    assert again["success"] and send.call_count == 2 and send.call_args.args == send.call_args_list[0].args

    program = air["control"]["programs"][0]
    ran = await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="run-program", fields={"program_id": program["id"]})
    clock = decode_frame(decode_signal(send.call_args.args[1]))["clock"]
    assert ran["result"]["state"] == {**program["state"], "clock": clock} and send.call_count == 3

    favourite = await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="preset", fields={"state": warm})
    assert favourite["result"]["preset"] == warm and send.call_count == 3

    # Sending is no change of the control: the revision stays.
    assert favourite["result"]["updated_at"] == before == hass.data[DATA_ABSOLUTE].items[ident]["updated_at"]

    refused = await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="powerful")
    assert refused["error"]["code"] == "invalid_profile"
    invalid = await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="send", fields={"state": {"power": True}})
    assert invalid["error"]["code"] == "invalid_profile" and send.call_count == 3
    # Configuring is not sending: neither a configuring command here nor the administrator's command.
    assert not (await _call(reader, "homemanager/remotes/absolute/send", control_id=ident, command="design", fields={}))["success"]
    assert (await _call(reader, "homemanager/remotes/absolute", command="design", control_id=ident, fields={"layout": None}))["error"]["code"] == "unauthorized"
    assert (await _call(air["outsider"], "homemanager/remotes/absolute/send", control_id=ident, command="resend"))["error"]["code"] == "unauthorized"
    assert send.call_count == 3


async def test_the_state_subscription_follows_every_change_while_the_reader_is_chosen(hass, air) -> None:
    reader, admin, ident = air["reader"], air["admin"], air["control"]["id"]
    subscription = await _call(reader, "homemanager/remotes/absolute/state/subscribe")
    assert subscription["success"]
    first = await reader.receive_json()
    assert first["id"] == subscription["id"] and first["event"]["controls"][0]["id"] == ident
    await _call(admin, "homemanager/remotes/absolute/send", control_id=ident, command="resend")
    pushed = (await reader.receive_json())["event"]["controls"][0]
    assert pushed["requested"]["status"] == "sent"
    await _call(admin, "homemanager/remotes/absolute", command="configure", control_id=ident, fields={"name": "Renamed", "state": pushed["state"]})
    assert (await reader.receive_json())["event"]["controls"][0]["name"] == "Renamed"
    hass.config_entries.async_update_entry(air["entry"], options={CONF_VIEWER_USER_IDS: []})
    await hass.async_block_till_done()
    await _call(admin, "homemanager/remotes/absolute/send", control_id=ident, command="resend")
    # Nothing more for someone who is no longer a reader; the next message is the answer to a new request.
    answer = await _call(reader, "homemanager/remotes/absolute/state")
    assert answer["error"]["code"] == "unauthorized"
