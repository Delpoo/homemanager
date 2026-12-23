"""Stage 5 · the full-state air in Home Assistant: the clock of every full-state send, «Resend state» (one signal,
button by button, or a climate's actions), the air's `button` entities and the one-time removal of the server's own
schedules. Invented names and signals only; nothing is sent to a real device (IrProxy.send is replaced)."""

from datetime import datetime
from unittest.mock import Mock

from homeassistant.auth.const import GROUP_ID_USER
from homeassistant.auth.models import Credentials
from homeassistant.components.climate.const import ClimateEntityFeature
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import CLIENT_ID, MockConfigEntry, MockUser

from custom_components.homemanager.absolute_profiles import (
    MITSUBISHI, checksum, decode_frame, decode_signal, encode_frame, encode_signal,
)
from custom_components.homemanager.absolute_remotes import DATA_ABSOLUTE, local_clock, signal_seconds
from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.controls import DATA_CONTROLS
from custom_components.homemanager.ir_proxy import IrProxy

TX = "esphome:44444444444444444444444444444444"
REFERENCE = bytes.fromhex("23 cb 26 01 00 20 18 08 36 c0 00 00 00 00 00 00 00 00")
FRAME = REFERENCE[:17] + bytes([checksum(REFERENCE)])
DEVICES = {"receivers": [], "emitters": [{"id": TX, "name": "Invented emitter"}]}


async def _call(client, message_type: str, **fields) -> dict:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def _ok(client, message_type: str, **fields) -> dict:
    response = await _call(client, message_type, **fields)
    assert response["success"], response
    return response["result"]


def _frames(send: Mock) -> list[dict]:
    return [decode_frame(decode_signal(call.args[1])) for call in send.call_args_list]


async def _air(hass: HomeAssistant, client, monkeypatch, name: str = "Invented AC") -> tuple[Mock, dict]:
    """A full-state air made from an invented 144-bit frame, as the administrator makes one."""
    monkeypatch.setattr(IrProxy, "devices", lambda self: DEVICES)
    send = Mock()
    monkeypatch.setattr(IrProxy, "send", send)
    document = "uint8_t state[18] = {" + ",".join(str(byte) for byte in FRAME) + "};"
    imported = await _ok(client, "homemanager/remotes/catalog/import", source="IRremoteESP8266", document=document,
                         indexes=[0], name="Invented remote", brand="Invented", model="X1", entry="synthetic",
                         revision="fixture", emitter=TX)
    learned = next(item for item in (await _ok(client, "homemanager/remotes/resources"))["learned"] if item["id"] == imported["id"])
    created = await _ok(client, "homemanager/remotes/absolute", command="create", fields={
        "profile": MITSUBISHI, "name": name, "brand": "Invented", "model": "X1",
        "remote_id": imported["id"], "button_id": learned["buttons"][0]["id"], "emitter": TX})
    await hass.async_block_till_done()
    return send, created


async def test_the_clock_is_home_assistants_local_time_rounded_to_ten_minutes(hass: HomeAssistant) -> None:
    await hass.config.async_set_time_zone("Asia/Tokyo")
    zone = dt_util.get_default_time_zone()
    # A moment given in another zone is read in Home Assistant's: 03:34 UTC is 12:34 in Tokyo.
    assert local_clock(datetime(2026, 11, 11, 3, 34, tzinfo=dt_util.UTC)) == "12:30"
    assert local_clock(datetime(2026, 11, 11, 12, 34, 59, tzinfo=zone)) == "12:30"
    assert local_clock(datetime(2026, 11, 11, 12, 35, 0, tzinfo=zone)) == "12:40"
    assert local_clock(datetime(2026, 11, 11, 23, 54, 59, tzinfo=zone)) == "23:50"
    assert local_clock(datetime(2026, 11, 11, 23, 55, 0, tzinfo=zone)) == "00:00"
    assert local_clock(datetime(2026, 11, 11, 0, 4, 0, tzinfo=zone)) == "00:00"


async def test_every_full_state_send_carries_the_local_clock(
    hass: HomeAssistant, setup_integration, hass_ws_client, monkeypatch, freezer,
) -> None:
    await hass.config.async_set_time_zone("Asia/Tokyo")
    # Connected first: its access token is checked against the real time.
    client = await hass_ws_client(hass)
    freezer.move_to("2026-11-11T03:34:20+00:00")  # 12:34:20 in Tokyo
    send, created = await _air(hass, client, monkeypatch)
    ident = created["id"]
    # The air's own clock before any send is the one of the learned frame.
    assert created["state"]["clock"] == "00:00"

    # send: the built signal carries 12:30, and so do the state and what was requested.
    cool = {**created["state"], "power": True, "mode": "cool", "temperature": 24}
    sent = await _ok(client, "homemanager/remotes/absolute", command="send", control_id=ident, fields={"state": cool})
    assert _frames(send)[-1]["clock"] == "12:30" and _frames(send)[-1]["temperature"] == 24
    assert sent["state"] == {**cool, "clock": "12:30"} and sent["requested"]["state"]["clock"] == "12:30"

    # A program, through the same send.
    freezer.move_to("2026-11-11T03:35:00+00:00")  # 12:35 rounds up
    program = created["programs"][1]
    await _ok(client, "homemanager/remotes/absolute/send", command="run-program", control_id=ident, fields={"program_id": program["id"]})
    assert _frames(send)[-1] == {**program["state"], "clock": "12:40"}

    # «Resend state».
    freezer.move_to("2026-11-11T14:56:00+00:00")  # 23:56
    await _ok(client, "homemanager/remotes/resend", absolute_id=ident)
    assert _frames(send)[-1] == {**program["state"], "clock": "00:00"}

    # The air's buttons in Home Assistant.
    freezer.move_to("2026-11-11T21:02:00+00:00")  # 06:02
    for button in ("turn_off", "turn_on", "send_state", program["name"].lower()):
        await hass.services.async_call("button", "press", {"entity_id": f"button.invented_ac_{button}"}, blocking=True)
    frames = _frames(send)[-4:]
    assert [frame["clock"] for frame in frames] == ["06:00"] * 4
    assert [frame["power"] for frame in frames] == [False, True, True, True]
    assert send.call_count == 7
    # A profile's preset and configuration are not sends: they keep the clock they are given.
    kept = await _ok(client, "homemanager/remotes/absolute", command="preset", control_id=ident,
                     fields={"state": {**cool, "clock": "08:00"}})
    assert kept["preset"]["clock"] == "08:00" and send.call_count == 7


async def test_resend_state_sends_the_whole_state_one_to_three_times(
    hass: HomeAssistant, setup_integration, hass_ws_client, monkeypatch, freezer,
) -> None:
    client = await hass_ws_client(hass)
    send, created = await _air(hass, client, monkeypatch)
    absolute = hass.data[DATA_ABSOLUTE]
    pauses: list[float] = []

    async def sleep(seconds: float) -> None:
        pauses.append(seconds)

    absolute.sleep = sleep
    result = await _ok(client, "homemanager/remotes/absolute/send", command="resend", control_id=created["id"],
                       fields={"times": 3, "gap_ms": 800})
    assert send.call_count == 3
    signals = [call.args[1] for call in send.call_args_list]
    assert signals[0] == signals[1] == signals[2] and all(call.args[0] == TX for call in send.call_args_list)
    # Each repeat waits for the signal to end, then the pause.
    assert pauses == [signal_seconds(signals[0]) + 0.8] * 2
    assert result["requested"]["status"] == "sent"

    # Twice with the default pause; through `remotes/resend`, once when left out.
    await _ok(client, "homemanager/remotes/absolute/send", command="resend", control_id=created["id"], fields={"times": 2})
    assert send.call_count == 5 and pauses[-1] == signal_seconds(signals[0]) + 0.5
    answer = await _ok(client, "homemanager/remotes/resend", absolute_id=created["id"])
    assert (answer["how"], answer["sent"], answer["via"]) == ("full", 1, "ir") and send.call_count == 6
    assert answer["control"]["id"] == created["id"] and "seed" not in answer["control"]

    for wrong in ({"times": 4}, {"times": 0}, {"gap_ms": 100}, {"gap_ms": 2001}):
        refused = await _call(client, "homemanager/remotes/resend", absolute_id=created["id"], **wrong)
        assert refused["error"]["code"] == "invalid_resend", refused
    assert send.call_count == 6
    assert (await _call(client, "homemanager/remotes/resend", absolute_id="nope"))["error"]["code"] == "absolute_not_found"
    both = await _call(client, "homemanager/remotes/resend", absolute_id=created["id"], entity_id="climate.invented")
    assert not both["success"]


async def test_the_air_has_buttons_that_follow_its_programs(
    hass: HomeAssistant, setup_integration, hass_ws_client, monkeypatch,
) -> None:
    client = await hass_ws_client(hass)
    send, created = await _air(hass, client, monkeypatch)
    ident = created["id"]
    registry = er.async_get(hass)
    entities = {entry.unique_id: entry.entity_id for entry in er.async_entries_for_config_entry(registry, setup_integration.entry_id)
                if entry.unique_id.startswith(f"abs:{ident}:")}
    programs = {program["name"]: program["id"] for program in created["programs"]}
    assert entities == {
        f"abs:{ident}:power_on": "button.invented_ac_turn_on",
        f"abs:{ident}:power_off": "button.invented_ac_turn_off",
        f"abs:{ident}:send_state": "button.invented_ac_send_state",
        **{f"abs:{ident}:program:{program_id}": f"button.invented_ac_{name.lower()}" for name, program_id in programs.items()},
    }
    state = hass.states.get("button.invented_ac_turn_on")
    assert state.attributes["homemanager_air"] == ident and state.attributes["icon"] == "mdi:power-on"
    assert hass.states.get("button.invented_ac_dry").attributes["homemanager_program"] == programs["Dry"]
    device = registry.async_get("button.invented_ac_turn_on").device_id
    assert registry.async_get("button.invented_ac_dry").device_id == device

    await hass.services.async_call("button", "press", {"entity_id": "button.invented_ac_dry"}, blocking=True)
    assert _frames(send)[-1]["mode"] == "dry" and hass.data[DATA_ABSOLUTE].items[ident]["state"]["mode"] == "dry"
    await hass.services.async_call("button", "press", {"entity_id": "button.invented_ac_send_state"}, blocking=True)
    assert _frames(send)[-1] == _frames(send)[-2]

    # A renamed program renames its button; a removed one takes it away; a new one adds one.
    await _ok(client, "homemanager/remotes/absolute", command="program", control_id=ident,
              fields={"program_id": programs["Dry"], "name": "Rainy day", "icon": "mdi:weather-rainy", "state": created["state"]})
    await hass.async_block_till_done()
    assert hass.states.get("button.invented_ac_dry").attributes["friendly_name"] == "Invented AC Rainy day"
    await _ok(client, "homemanager/remotes/absolute", command="program", control_id=ident,
              fields={"program_id": programs["Quick"], "remove": True})
    await hass.async_block_till_done()
    assert registry.async_get_entity_id("button", DOMAIN, f"abs:{ident}:program:{programs['Quick']}") is None
    new = await _ok(client, "homemanager/remotes/absolute", command="program", control_id=ident,
                    fields={"name": "Evening", "icon": None, "state": created["state"]})
    await hass.async_block_till_done()
    evening = next(program["id"] for program in new["programs"] if program["name"] == "Evening")
    assert registry.async_get_entity_id("button", DOMAIN, f"abs:{ident}:program:{evening}") == "button.invented_ac_evening"

    # Removing the air takes all its buttons away.
    await _ok(client, "homemanager/remotes/absolute", command="remove", control_id=ident)
    await hass.async_block_till_done()
    assert not [entry for entry in er.async_entries_for_config_entry(registry, setup_integration.entry_id)
                if entry.unique_id.startswith(f"abs:{ident}:")]


def _stored_air(name: str, schedules: dict | None) -> dict:
    state = decode_frame(FRAME)
    item = {"id": name, "profile": MITSUBISHI, "seed": FRAME.hex(), "name": name.replace("-", " ").title(),
            "brand": "Invented", "model": "X1", "emitter": TX, "carrier": 38000, "carrier_source": "known",
            "state": state, "requested": None, "preset": None, "updated_at": "2026-11-01T10:00:00.000000+00:00"}
    if schedules is not None:
        item["schedules"] = schedules
    return item


async def test_old_schedules_are_removed_once_and_listed_in_a_notification(
    hass: HomeAssistant, bundle_dir, hass_storage, hass_ws_client, monkeypatch,
) -> None:
    hass.config.language = "es"
    assert await async_setup_component(hass, "persistent_notification", {})
    monkeypatch.setattr(IrProxy, "devices", lambda self: DEVICES)
    send = Mock()
    monkeypatch.setattr(IrProxy, "send", send)
    morning = {**decode_frame(FRAME), "power": True, "mode": "cool", "temperature": 24, "fan": "auto", "vane": "auto"}
    schedules = {
        "a1": {"id": "a1", "days": [0, 2, 4], "time": "07:30", "power": True, "zone": "UTC", "enabled": True,
               "state": morning, "last": "2026-11-09T07:30", "result": "sent"},
        "a2": {"id": "a2", "days": [0, 1, 2, 3, 4, 5, 6], "time": "23:00", "power": False, "zone": "UTC", "enabled": False,
               "state": {**morning, "power": False}, "last": None, "result": None},
        "a3": "not a schedule",
    }
    hass_storage["homemanager.absolute_remotes"] = {"version": 1, "minor_version": 1, "key": "homemanager.absolute_remotes",
                                                    "data": {"controls": {"test-air": _stored_air("test-air", schedules),
                                                                          "quiet-air": _stored_air("quiet-air", {})}}}
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    client = await hass_ws_client(hass)
    notices = (await _ok(client, "persistent_notification/get"))
    assert [notice["notification_id"] for notice in notices] == ["homemanager_air_schedules_test-air"]
    notice = notices[0]
    assert notice["title"] == "HomeManager: programaciones de «Test Air»"
    message = notice["message"]
    assert "- 07:30 · lun, mié, vie (UTC): encender · Frío, 24 °C, ventilador auto, aleta auto\n" in message
    assert "- 23:00 · todos los días (UTC): apagar (estaba pausada)\n" in message
    assert "- una programación que no se pudo leer\n" in message
    assert "«Encender», «Apagar» o «Enviar estado»" in message

    # Deleted from the stored controls (the other air had none and loses the empty field); nothing was sent.
    stored = hass_storage["homemanager.absolute_remotes"]["data"]["controls"]
    assert "schedules" not in stored["test-air"] and "schedules" not in stored["quiet-air"]
    assert stored["test-air"]["state"] == decode_frame(FRAME) and len(stored["test-air"]["programs"]) == 4
    send.assert_not_called()
    resources = await _ok(client, "homemanager/remotes/resources")
    assert [control["schedules"] for control in resources["controls"]] == [[], []]
    # Its buttons are there, named in Home Assistant's language.
    assert hass.states.get("button.test_air_encender") is not None
    assert hass.states.get("button.test_air_enviar_estado") is not None

    # Once: dismissed and restarted, nothing comes back.
    await hass.services.async_call("persistent_notification", "dismiss",
                                   {"notification_id": "homemanager_air_schedules_test-air"}, blocking=True)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert await _ok(await hass_ws_client(hass), "persistent_notification/get") == []
    send.assert_not_called()


async def test_the_notification_in_english_and_when_the_file_cannot_be_written(
    hass: HomeAssistant, bundle_dir, hass_storage, monkeypatch,
) -> None:
    from homeassistant.components import persistent_notification

    from custom_components.homemanager.remotes import _IrStore

    created = []
    monkeypatch.setattr(persistent_notification, "async_create",
                        lambda hass, message, title, notification_id: created.append((notification_id, title, message)))
    original = _IrStore.async_save

    async def refuse(self, data):
        if self.key == "homemanager.absolute_remotes":
            raise OSError("read-only disk")
        await original(self, data)

    monkeypatch.setattr(_IrStore, "async_save", refuse)
    schedules = {"b1": {"id": "b1", "days": [5, 6], "time": "09:10", "power": True, "zone": "UTC", "enabled": True,
                        "state": {**decode_frame(FRAME), "power": True, "mode": "heat", "temperature": 21.5}}}
    hass_storage["homemanager.absolute_remotes"] = {"version": 1, "minor_version": 1, "key": "homemanager.absolute_remotes",
                                                    "data": {"controls": {"den-air": _stored_air("den-air", schedules)}}}
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    [(notification_id, title, message)] = created
    assert notification_id == "homemanager_air_schedules_den-air" and title == "HomeManager: schedules of «Den Air»"
    assert "- 09:10 · Sat, Sun (UTC): turn on · Heat, 21.5 °C, fan auto, vane auto\n" in message
    # Not written: still in the file, so the next start tells again (the same notification, replaced).
    assert "schedules" in hass_storage["homemanager.absolute_remotes"]["data"]["controls"]["den-air"]
    assert "den-air" in hass.data[DATA_ABSOLUTE].items


# «Resend state» button by button and through a climate --------------------------------------------------------

def _ir_storage() -> dict:
    """An invented learned air: one raw signal per button, of different lengths."""
    buttons = {key: {"name": name, "icon": None, "fn": fn, "signal": {"carrier_hz": 38000, "carrier_source": "known",
                                                                        "timings_us": [3000 + index * 100, -1500, 500, -500] * (index + 1)}}
               for index, (key, name, fn) in enumerate([("cool", "Cool", "acMode.cool"), ("t24", "24", "temp.24"),
                                                        ("fanauto", "Fan auto", "acFan.auto")])}
    return {"version": 1, "minor_version": 1, "key": "homemanager.ir", "data": {"remotes": {"den-ac": {
        "name": "Den AC", "emitter": TX, "icon": None, "description": None, "buttons": buttons,
        "layout": [{"id": "canvas", "type": "canvas", "x": 0, "y": 0, "w": 4, "h": 4, "buttons": [], "label": None, "icon": None,
                    "wanted": [{"id": "dry", "name": "Dry", "fn": "acMode.dry"}]}]}}}}


async def _outsider_token(hass: HomeAssistant) -> str:
    """A Home Assistant user who is no administrator and no viewer chosen for HomeManager."""
    group = await hass.auth.async_get_group(GROUP_ID_USER)
    user = MockUser(name="outsider", groups=[group]).add_to_hass(hass)
    credential = Credentials(id="mock-outsider-credential", auth_provider_type="homeassistant", auth_provider_id=None,
                             data={"username": "outsider"}, is_new=False)
    user.credentials.append(credential)
    refresh = await hass.auth.async_create_refresh_token(user, CLIENT_ID, credential=credential)
    return hass.auth.async_create_access_token(refresh)


async def test_resend_state_button_by_button_with_a_pause(
    hass: HomeAssistant, bundle_dir, hass_storage, hass_ws_client, hass_admin_user, local_auth, monkeypatch,
) -> None:
    hass_storage["homemanager.ir"] = _ir_storage()
    monkeypatch.setattr(IrProxy, "devices", lambda self: DEVICES)
    sent = []
    monkeypatch.setattr(IrProxy, "send", lambda self, emitter, signal, **kwargs: sent.append(signal))
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    controls = hass.data[DATA_CONTROLS]
    pauses: list[float] = []

    async def sleep(seconds: float) -> None:
        pauses.append(seconds)

    controls.sleep = sleep
    client = await hass_ws_client(hass)
    answer = await _ok(client, "homemanager/remotes/resend", control_id="ir:den-ac", buttons=["cool", "t24", "fanauto"],
                       times=2, gap_ms=300)
    assert answer == {"result": "sent", "via": "ir", "how": "each", "sent": 6}
    remote = hass.data["homemanager_remotes"].ir_remote("den-ac")
    order = [remote.buttons[key].signal for key in ("cool", "t24", "fanauto")]
    assert sent == order * 2
    # Each button waits for the one before to end, then the pause.
    assert pauses == [signal_seconds(signal) + 0.3 for signal in (order * 2)[:5]]

    # Everything is checked before anything is sent.
    for buttons, code in ((["cool", "nope"], "button_not_found"), (["cool", "dry"], "no_signal")):
        refused = await _call(client, "homemanager/remotes/resend", control_id="ir:den-ac", buttons=buttons)
        assert refused["error"]["code"] == code, refused
    assert (await _call(client, "homemanager/remotes/resend", control_id="ir:den-ac"))["error"]["code"] == "invalid_resend"
    assert not (await _call(client, "homemanager/remotes/resend", control_id="ir:den-ac", buttons=["cool"] * 13))["success"]
    assert len(sent) == 6

    # A person who is not a reader of HomeManager cannot send.
    outsider = await hass_ws_client(hass, await _outsider_token(hass))
    refused = await _call(outsider, "homemanager/remotes/resend", control_id="ir:den-ac", buttons=["cool"])
    assert refused["error"]["code"] == "unauthorized" and len(sent) == 6

    # A Home Assistant control's buttons run their actions in order, with the context of who asked.
    calls: list[ServiceCall] = []
    hass.states.async_set("switch.invented_fan", "off")
    for service in ("turn_on", "turn_off"):
        hass.services.async_register("switch", service, calls.append)
    made = await _ok(client, "homemanager/remotes/control/save", control={"name": "Invented switch", "how": "ha", "buttons": [
        {"id": "on", "name": "On", "service": "switch.turn_on", "target": {"entity_id": "switch.invented_fan"}},
        {"id": "off", "name": "Off", "service": "switch.turn_off", "target": {"entity_id": "switch.invented_fan"}}]})
    answer = await _ok(client, "homemanager/remotes/resend", control_id=made["id"], buttons=["off", "on"])
    assert answer["via"] == "ha" and [call.service for call in calls] == ["turn_off", "turn_on"]
    assert {call.context.user_id for call in calls} == {hass_admin_user.id}


async def test_resend_state_of_a_climate_through_its_actions(
    hass: HomeAssistant, setup_integration, hass_ws_client, hass_admin_user,
) -> None:
    calls: list[ServiceCall] = []
    for service in ("turn_on", "turn_off", "set_hvac_mode", "set_temperature", "set_fan_mode", "set_swing_mode"):
        hass.services.async_register("climate", service, calls.append)
    features = (ClimateEntityFeature.TARGET_TEMPERATURE | ClimateEntityFeature.FAN_MODE | ClimateEntityFeature.SWING_MODE
                | ClimateEntityFeature.TURN_ON | ClimateEntityFeature.TURN_OFF)
    hass.states.async_set("climate.invented_air", "cool", {"supported_features": features, "temperature": 24,
                                                           "fan_mode": "low", "swing_mode": "on"})
    controls = hass.data[DATA_CONTROLS]
    pauses: list[float] = []

    async def sleep(seconds: float) -> None:
        pauses.append(seconds)

    controls.sleep = sleep
    client = await hass_ws_client(hass)
    answer = await _ok(client, "homemanager/remotes/resend", entity_id="climate.invented_air", times=2, gap_ms=1000)
    sequence = ["climate.turn_on", "climate.set_hvac_mode", "climate.set_temperature", "climate.set_fan_mode", "climate.set_swing_mode"]
    assert answer == {"result": "sent", "via": "ha", "how": "climate", "sent": 10, "services": sequence}
    assert [f"{call.domain}.{call.service}" for call in calls] == sequence * 2
    target = {"entity_id": "climate.invented_air"}
    assert [dict(call.data) for call in calls[:5]] == [
        target, {**target, "hvac_mode": "cool"}, {**target, "temperature": 24}, {**target, "fan_mode": "low"},
        {**target, "swing_mode": "on"}]
    assert pauses == [1.0] * 9
    # With the context of the person who asked.
    assert {call.context.user_id for call in calls} == {hass_admin_user.id}

    calls.clear()
    only = await _ok(client, "homemanager/remotes/resend", entity_id="climate.invented_air", parts=["temperature"])
    assert only["services"] == ["climate.turn_on", "climate.set_temperature"] and len(calls) == 2

    # Off: it is turned off again; without the features, only what it supports.
    hass.states.async_set("climate.invented_air", "off", {"supported_features": features, "temperature": 24})
    assert (await _ok(client, "homemanager/remotes/resend", entity_id="climate.invented_air"))["services"] == ["climate.turn_off"]
    hass.states.async_set("climate.invented_air", "off", {"supported_features": 0})
    off = await _ok(client, "homemanager/remotes/resend", entity_id="climate.invented_air")
    assert off["services"] == ["climate.set_hvac_mode"] and calls[-1].data["hvac_mode"] == "off"
    hass.states.async_set("climate.invented_air", "heat", {"supported_features": int(ClimateEntityFeature.TARGET_TEMPERATURE),
                                                           "temperature": 20, "fan_mode": "high"})
    assert (await _ok(client, "homemanager/remotes/resend", entity_id="climate.invented_air"))["services"] == [
        "climate.set_hvac_mode", "climate.set_temperature"]

    hass.states.async_set("light.invented_lamp", "on")
    for entity_id in ("climate.nope", "light.invented_lamp"):
        refused = await _call(client, "homemanager/remotes/resend", entity_id=entity_id)
        assert refused["error"]["code"] == "entity_not_found"
    assert not (await _call(client, "homemanager/remotes/resend", entity_id="climate.invented_air", parts=["power"]))["success"]
    # A climate whose action fails says so.
    hass.services.async_remove("climate", "set_hvac_mode")
    assert (await _call(client, "homemanager/remotes/resend", entity_id="climate.invented_air"))["error"]["code"] == "unknown_service"


def test_an_invented_frame_is_a_valid_full_state() -> None:
    """The invented frame the tests start from decodes, and a state with a clock encodes back."""
    state = {**decode_frame(FRAME), "clock": "06:00"}
    assert decode_frame(decode_signal(encode_signal(encode_frame(FRAME, state))))["clock"] == "06:00"
