"""Stage 3 · the controls of the new program: one list, press, Home Assistant controls and controls
without signals, with three users. Synthetic data only; no household device appears here."""

import asyncio
from copy import deepcopy
from unittest.mock import AsyncMock, Mock

from homeassistant.auth.const import GROUP_ID_READ_ONLY, GROUP_ID_USER
from homeassistant.auth.models import Credentials
from homeassistant.core import Context, HomeAssistant, ServiceCall
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
import pytest
from pytest_homeassistant_custom_component.common import CLIENT_ID, MockConfigEntry, MockUser
import voluptuous as vol

from custom_components.homemanager.const import CONF_VIEWER_USER_IDS, DOMAIN
from custom_components.homemanager.control_revision import STAMP
from custom_components.homemanager.controls import DATA_CONTROLS, _record, learned_layout, split_key
from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.ir_model import IrButton, IrSignal
from custom_components.homemanager.ir_proxy import IrProxy
from custom_components.homemanager.rf import RAW_EVENT
from custom_components.homemanager.rf_websocket import DATA_RF
from custom_components.homemanager.rf_codec import encode_timings
from custom_components.homemanager.rf_model import ID, Remote

RF_CODE = "010110010011101001010110"
TX = "esphome:22222222222222222222222222222222"
RX = "esphome:11111111111111111111111111111111"
TIMINGS = (1350, -479, 610, -32_100, 505, -8_040)
SIGNAL = {"carrier_hz": 38_000, "carrier_source": "known", "timings_us": list(TIMINGS)}
CANVAS = {"id": "canvas", "type": "canvas", "x": 0, "y": 0, "w": 4, "h": 4, "buttons": [], "label": None, "icon": None,
          "wanted": [{"id": "mute", "name": "Mute", "fn": "mute"}]}
UNKNOWN_CARRIER = {"carrier_hz": None, "carrier_source": "unknown", "timings_us": list(TIMINGS)}
LIST_KEYS = {"id", "how", "signal", "remote_id", "name", "icon", "description", "buttons", "layout", "design", "emitter", "updated_at"}
DEVICES = {"receivers": [{"id": RX, "name": "Demo receiver"}], "emitters": [{"id": TX, "name": "Demo emitter"}]}


def _storage() -> tuple[dict, dict]:
    rf = {"version": 2, "minor_version": 1, "key": "homemanager.rf", "data": {"default_receiver": None, "remotes": {"demo-fan": {
        "name": "Demo fan", "transmitter": "demo_tx", "protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0,
        "buttons": {"power": {"name": "Power", "code": RF_CODE, "icon": "mdi:power"}}, "parts": {}, "layout": None}}}}
    ir = {"version": 1, "minor_version": 1, "key": "homemanager.ir", "data": {"remotes": {"demo-fan": {
        "name": "Demo TV", "emitter": TX, "icon": None, "description": None, "layout": [deepcopy(CANVAS)],
        "buttons": {"power": {"name": "Power", "icon": None, "signal": deepcopy(SIGNAL)},
                    "input": {"name": "Input", "icon": None, "signal": deepcopy(UNKNOWN_CARRIER)}}}}}}
    return rf, ir


def _row(button_id: str, name: str, icon: str | None = None, fn: str = "", has_signal: bool = True,
         part: tuple[str, str, str] = ("", "", "")) -> dict:
    """A button as the controls list gives it."""
    return {"id": button_id, "name": name, "icon": icon, "fn": fn, "part": part[0], "part_kind": part[1],
            "part_entity": part[2], "has_signal": has_signal}


async def _call(client, message_type: str, **fields) -> dict:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def _user(hass: HomeAssistant, name: str, group_id: str = GROUP_ID_USER) -> tuple[MockUser, str]:
    group = await hass.auth.async_get_group(group_id)
    user = MockUser(name=name, groups=[group]).add_to_hass(hass)
    credential = Credentials(id=f"mock-{name}-credential", auth_provider_type="homeassistant", auth_provider_id=None,
                             data={"username": name}, is_new=False)
    user.credentials.append(credential)
    refresh = await hass.auth.async_create_refresh_token(user, CLIENT_ID, credential=credential)
    return user, hass.auth.async_create_access_token(refresh)


@pytest.fixture
async def world(hass, hass_storage, bundle_dir, hass_ws_client, hass_admin_user, local_auth, monkeypatch):
    """RF and IR remotes as today, a transmitter with a name, a Home Assistant entity and three people:
    an administrator, a chosen reader and a user who is neither."""
    rf, ir = _storage()
    hass_storage["homemanager.rf"], hass_storage["homemanager.ir"] = rf, ir
    monkeypatch.setattr(IrProxy, "devices", lambda self: deepcopy(DEVICES))
    ir_send = Mock()
    monkeypatch.setattr(IrProxy, "send", ir_send)
    monkeypatch.setattr(IrProxy, "async_capture", AsyncMock(return_value=TIMINGS))
    esphome = MockConfigEntry(domain="esphome", data={"device_name": "demo-tx"}, title="Demo transmitter")
    esphome.add_to_hass(hass)
    dr.async_get(hass).async_get_or_create(config_entry_id=esphome.entry_id, identifiers={("esphome", "demo")}, name="Demo transmitter")
    rf_sent: list[dict] = []

    async def rf_send(call: ServiceCall) -> None:
        rf_sent.append(dict(call.data))

    hass.services.async_register("esphome", "demo_tx_homemanager_rf_send", rf_send)
    recorded: list[ServiceCall] = []

    async def record(call: ServiceCall) -> None:
        recorded.append(call)

    hass.services.async_register("test", "record", record, schema=vol.Schema({vol.Required("level"): vol.All(int, vol.Range(min=0, max=10))}))
    assert await async_setup_component(hass, "input_boolean", {"input_boolean": {"demo": {"name": "Demo switch"}}})

    reader_user, reader_token = await _user(hass, "reader")
    outsider_user, outsider_token = await _user(hass, "outsider")
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN, options={CONF_VIEWER_USER_IDS: [reader_user.id]})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return {
        "entry": entry, "admin": await hass_ws_client(hass), "reader": await hass_ws_client(hass, reader_token),
        "outsider": await hass_ws_client(hass, outsider_token), "admin_user": hass_admin_user, "reader_user": reader_user, "outsider_user": outsider_user,
        "rf_sent": rf_sent, "ir_send": ir_send, "recorded": recorded,
    }


HA_CONTROL = {"name": "Demo HA", "how": "ha", "icon": "mdi:remote", "buttons": [
    {"id": "on", "name": "On", "icon": "mdi:power", "service": "input_boolean.turn_on", "target": {"entity_id": "input_boolean.demo"}},
    {"id": "level", "name": "Level", "service": "test.record", "data": {"level": 3}},
    {"id": "later", "name": "Not yet"},
]}
NONE_CONTROL = {"name": "Template", "how": "none", "buttons": [{"id": "power", "name": "Power", "fn": "power"},
                                                                {"id": "input", "name": "Input", "fn": "source.hdmi1"}]}


async def test_one_list_of_every_kind_with_the_emitter_name_and_no_configuration(hass, world) -> None:
    admin, reader = world["admin"], world["reader"]
    ha = (await _call(admin, "homemanager/remotes/control/save", control=HA_CONTROL))["result"]
    template = (await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL))["result"]
    assert (ha["id"], template["id"]) == ("hm:demo-ha", "hm:template")
    assert STAMP.fullmatch(ha["updated_at"])
    # The administrator's answer carries what each Home Assistant button does.
    assert ha["buttons"][0] == {**_row("on", "On", "mdi:power"), "service": "input_boolean.turn_on",
                                "target": {"entity_id": "input_boolean.demo"}, "data": {}}

    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    assert [item["id"] for item in listed] == ["rf:demo-fan", "ir:demo-fan", "hm:demo-ha", "hm:template"]
    assert all(set(item) == LIST_KEYS for item in listed)
    rf, ir, own, empty = listed
    assert (rf["how"], rf["signal"], rf["remote_id"], rf["emitter"], rf["updated_at"]) == ("learn", "rf", "demo-fan", "Demo transmitter", None)
    assert rf["buttons"] == [_row("power", "Power", "mdi:power")]
    assert (ir["how"], ir["signal"], ir["emitter"]) == ("learn", "ir", "Demo emitter")
    # A button the design waits for is listed without a signal, and so is one whose carrier is unknown.
    assert ir["buttons"] == [_row("power", "Power"), _row("input", "Input", has_signal=False),
                             _row("mute", "Mute", fn="mute", has_signal=False)]
    assert (own["how"], own["signal"], own["emitter"]) == ("ha", None, None)
    assert [(button["id"], button["has_signal"]) for button in own["buttons"]] == [("on", True), ("level", True), ("later", False)]
    assert (empty["how"], [button["has_signal"] for button in empty["buttons"]]) == ("none", [False, False])
    # Nothing of the configuration: no code, transmitter, emitter id or action.
    text = str(listed)
    for private in (RF_CODE, "demo_tx", TX, "input_boolean", "test.record", "level\": 3", "'level': 3", "pulse_us", "protocol"):
        assert private not in text
    # The old reader list is exactly as before.
    old = (await _call(reader, "homemanager/remotes/library"))["result"]["remotes"]
    assert [(item["source"], item["id"]) for item in old] == [("rf", "demo-fan"), ("ir", "demo-fan")]


async def test_press_every_kind_with_the_presser_context(hass, world) -> None:
    admin, reader = world["admin"], world["reader"]
    await _call(admin, "homemanager/remotes/control/save", control=HA_CONTROL)
    await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL)

    for client, user_id in ((admin, world["admin_user"].id), (reader, world["reader_user"].id)):
        pressed = await _call(client, "homemanager/remotes/press", control_id="rf:demo-fan", button_id="power")
        assert pressed["result"] == {"result": "sent", "via": "rf", "emitter": "Demo transmitter"}
        assert world["rf_sent"][-1] == {"code": RF_CODE, "protocol": 1, "pulse_length": 350, "repeats": 5, "wait_us": 0}
        pressed = await _call(client, "homemanager/remotes/press", control_id="ir:demo-fan", button_id="power")
        assert pressed["result"] == {"result": "sent", "via": "ir", "emitter": "Demo emitter"}
        assert world["ir_send"].call_args.args == (TX, IrSignal.from_dict(SIGNAL))
        pressed = await _call(client, "homemanager/remotes/press", control_id="hm:demo-ha", button_id="level")
        assert pressed["result"] == {"result": "sent", "via": "ha", "emitter": None}
        call = world["recorded"][-1]
        assert call.data == {"level": 3}
        assert call.context.user_id == user_id
        # Buttons with no signal answer so, and send nothing.
        for control_id, button_id in (("hm:demo-ha", "later"), ("hm:template", "power"), ("ir:demo-fan", "mute")):
            assert (await _call(client, "homemanager/remotes/press", control_id=control_id, button_id=button_id))["error"]["code"] == "no_signal"
        assert (await _call(client, "homemanager/remotes/press", control_id="hm:demo-ha", button_id="missing"))["error"]["code"] == "button_not_found"
        assert (await _call(client, "homemanager/remotes/press", control_id="xx:demo", button_id="power"))["error"]["code"] == "control_not_found"
    assert len(world["recorded"]) == 2 and world["recorded"][1].context.user_id == world["reader_user"].id

    assert hass.states.get("input_boolean.demo").state == "off"
    assert (await _call(reader, "homemanager/remotes/press", control_id="hm:demo-ha", button_id="on"))["success"]
    await hass.async_block_till_done()
    assert hass.states.get("input_boolean.demo").state == "on"


async def test_home_assistant_applies_the_permissions_of_who_presses(hass, world, hass_ws_client) -> None:
    """A chosen reader whose Home Assistant user may only read: HomeManager lets them press, Home Assistant refuses."""
    await _call(world["admin"], "homemanager/remotes/control/save", control=HA_CONTROL)
    limited_user, limited_token = await _user(hass, "limited", GROUP_ID_READ_ONLY)
    hass.config_entries.async_update_entry(world["entry"], options={CONF_VIEWER_USER_IDS: [world["reader_user"].id, limited_user.id]})
    await hass.async_block_till_done()
    limited = await hass_ws_client(hass, limited_token)
    refused = await _call(limited, "homemanager/remotes/press", control_id="hm:demo-ha", button_id="on")
    assert refused["error"]["code"] == "ha_unauthorized"
    await hass.async_block_till_done()
    assert hass.states.get("input_boolean.demo").state == "off"


async def test_new_commands_follow_the_one_rule_with_three_users(hass, world, monkeypatch) -> None:
    admin, reader, outsider = world["admin"], world["reader"], world["outsider"]
    await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL)
    reads = [("homemanager/remotes/controls", {}), ("homemanager/remotes/controls/subscribe", {}),
             ("homemanager/remotes/press", {"control_id": "rf:demo-fan", "button_id": "power"}),
             ("homemanager/remotes/absolute/state", {}), ("homemanager/remotes/absolute/state/subscribe", {}),
             ("homemanager/remotes/absolute/send", {"control_id": "missing", "command": "resend"})]
    writes = [("homemanager/remotes/control/get", {"control_id": "hm:template"}),
              ("homemanager/remotes/control/save", {"control": {"name": "Other", "how": "none"}}),
              ("homemanager/remotes/control/delete", {"control_id": "hm:template"}),
              ("homemanager/remotes/control/learn", {"control_id": "hm:template", "button_id": "power", "rf": {"candidate_id": "x"}}),
              ("homemanager/remotes/control/design/save", {"control_id": "hm:template", "design": None, "expected_updated_at": None,
                                                           "app_version": "x"})]
    sent = len(world["rf_sent"])
    for message_type, fields in reads + writes:
        refused = await _call(outsider, message_type, **fields)
        assert refused["error"]["code"] == "unauthorized", message_type
    assert len(world["rf_sent"]) == sent
    for message_type, fields in writes:
        assert (await _call(reader, message_type, **fields))["error"]["code"] == "unauthorized", message_type
    for message_type, fields in reads[:-1]:
        answer = await _call(reader, message_type, **fields)
        assert answer["success"], message_type
        if message_type.endswith("/subscribe"):
            if "absolute" in message_type:
                assert (await reader.receive_json())["event"] == {"controls": []}
            assert (await _call(reader, "unsubscribe_events", subscription=answer["id"]))["success"]
    assert (await _call(reader, *reads[-1][:1], **reads[-1][1]))["error"]["code"] == "absolute_not_found"
    # The administrator's full-state command stays the administrator's.
    assert (await _call(reader, "homemanager/remotes/absolute", command="remove", control_id="missing"))["error"]["code"] == "unauthorized"
    for message_type, fields in writes[:2]:
        assert (await _call(admin, message_type, **fields))["success"], message_type
    # An open subscription stops pushing as soon as the reader is no longer chosen.
    subscription = await _call(reader, "homemanager/remotes/controls/subscribe")
    assert subscription["success"]
    await _call(admin, "homemanager/remotes/control/save", control={"name": "Third", "how": "none"})
    assert (await reader.receive_json())["event"] == {}
    hass.config_entries.async_update_entry(world["entry"], options={CONF_VIEWER_USER_IDS: []})
    await hass.async_block_till_done()
    await _call(admin, "homemanager/remotes/control/save", control={"name": "Fourth", "how": "none"})
    with pytest.raises(TimeoutError):
        async with asyncio.timeout(0.2):
            await reader.receive_json()
    assert (await _call(reader, "homemanager/remotes/controls"))["error"]["code"] == "unauthorized"


async def test_home_assistant_controls_are_checked_when_saved(hass, world) -> None:
    admin = world["admin"]

    async def save(**control) -> dict:
        return await _call(admin, "homemanager/remotes/control/save", control={"name": "Checked", "how": "ha", **control})

    def button(**fields) -> list[dict]:
        return [{"id": "b", "name": "B", **fields}]

    assert (await save(buttons=button(service="missing.action")))["error"]["code"] == "unknown_service"
    assert (await save(buttons=button(service="input_boolean.turn_on", target={"entity_id": "input_boolean.absent"})))["error"]["code"] == "invalid_target"
    assert (await save(buttons=button(service="input_boolean.turn_on", target={"device_id": "0123456789abcdef"})))["error"]["code"] == "invalid_target"
    assert (await save(buttons=button(service="test.record", data={"level": 30})))["error"]["code"] == "invalid_ha_command"
    assert (await save(buttons=button(service="test.record", data={"level": "{{ 3 }}"})))["error"]["code"] == "invalid_control"
    assert (await save(buttons=button(service="test.record", data={"entity_id": "input_boolean.demo"})))["error"]["code"] == "invalid_control"
    assert (await save(buttons=button(service="not an action")))["error"]["code"] == "invalid_control"
    assert (await save(buttons=button(data={"level": 3})))["error"]["code"] == "invalid_control"
    none = await _call(admin, "homemanager/remotes/control/save", control={"name": "No signals", "how": "none", "buttons": button(service="test.record", data={"level": 3})})
    assert none["error"]["code"] == "invalid_control"
    assert not hass.data[DATA_CONTROLS].records()
    # A control without signals may become a Home Assistant control, and its buttons get actions.
    created = (await _call(admin, "homemanager/remotes/control/save", control={"name": "Later", "how": "none", "buttons": button()}))["result"]
    changed = await _call(admin, "homemanager/remotes/control/save", control_id=created["id"],
                          control={"how": "ha", "buttons": button(service="test.record", data={"level": 1})})
    assert changed["result"]["how"] == "ha" and changed["result"]["buttons"][0]["has_signal"] is True
    # A learned control is changed with today's IR and RF commands.
    assert (await _call(admin, "homemanager/remotes/control/save", control_id="ir:demo-fan", control={"name": "X"}))["error"]["code"] == "control_is_learned"


async def test_own_controls_check_the_revision_they_read(hass, world, hass_storage) -> None:
    admin = world["admin"]
    created = (await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL))["result"]
    layout = [{"id": "p", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": None, "icon": None}]
    saved = await _call(admin, "homemanager/remotes/control/save", control_id=created["id"], control={"layout": layout},
                        expected_updated_at=created["updated_at"])
    assert saved["result"]["layout"] == layout and saved["result"]["updated_at"] > created["updated_at"]
    stale = await _call(admin, "homemanager/remotes/control/save", control_id=created["id"], control={"name": "Other"},
                        expected_updated_at=created["updated_at"])
    assert stale["error"] == {"code": "revision_conflict", "message": f"updated_at:{saved['result']['updated_at']}"}
    assert (await _call(admin, "homemanager/remotes/control/delete", control_id=created["id"],
                        expected_updated_at=created["updated_at"]))["error"]["code"] == "revision_conflict"
    # Removing a button takes it out of the design too.
    fewer = await _call(admin, "homemanager/remotes/control/save", control_id=created["id"], control={"buttons": [{"id": "input", "name": "Input"}]})
    assert fewer["result"]["layout"] == [] and [button["id"] for button in fewer["result"]["buttons"]] == ["input"]
    assert (await _call(admin, "homemanager/remotes/control/delete", control_id=created["id"]))["success"]
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.controls"]["data"]
    assert stored["controls"] == {} and stored["retired"] == ["template"]
    # A deleted control's id is never given again.
    again = (await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL))["result"]
    assert again["id"] == "hm:template-2"


async def test_buttons_of_home_assistant_controls_are_button_entities(hass, world) -> None:
    admin = world["admin"]
    await _call(admin, "homemanager/remotes/control/save", control=HA_CONTROL)
    await hass.async_block_till_done()
    registry = er.async_get(hass)
    entity_id = registry.async_get_entity_id("button", DOMAIN, "hm:demo-ha:level")
    assert entity_id and registry.async_get_entity_id("button", DOMAIN, "hm:demo-ha:on")
    # A button with no action has no entity.
    assert registry.async_get_entity_id("button", DOMAIN, "hm:demo-ha:later") is None
    state = hass.states.get(entity_id)
    assert state.attributes["homemanager_control"] == "hm:demo-ha" and state.attributes["friendly_name"] == "Demo HA Level"
    await hass.services.async_call("button", "press", {"entity_id": entity_id}, blocking=True,
                                   context=Context(user_id=world["reader_user"].id))
    assert world["recorded"][-1].data == {"level": 3} and world["recorded"][-1].context.user_id == world["reader_user"].id
    # Taking the action away removes the entity.
    without = [dict(button) for button in HA_CONTROL["buttons"] if button["id"] != "level"]
    assert (await _call(admin, "homemanager/remotes/control/save", control_id="hm:demo-ha", control={"buttons": without}))["success"]
    await hass.async_block_till_done()
    assert registry.async_get_entity_id("button", DOMAIN, "hm:demo-ha:level") is None


def test_a_learned_template_keeps_its_other_buttons_waiting_in_the_design() -> None:
    buttons = {"power": {"name": "Power", "icon": "mdi:power"}, "input": {"name": "Input", "icon": None, "fn": "source.hdmi1"}}
    pieces = [{"id": "p", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": None, "icon": None}]
    layout = learned_layout(pieces, buttons, "power")
    # A waiting button keeps the function it will have once learned.
    assert layout[0]["type"] == "canvas" and layout[0]["wanted"] == [{"id": "input", "name": "Input", "fn": "source.hdmi1"}]
    assert layout[1] == pieces[0]
    # A learned button no piece uses gets one; with nothing else to wait for, no canvas is added.
    assert learned_layout(None, {"power": buttons["power"]}, "power") is None
    alone = learned_layout([], {"power": buttons["power"]}, "power")
    assert [piece["buttons"] for piece in alone] == [["power"]]


async def test_learning_a_button_of_a_control_without_signals_makes_it_infrared(hass, world, hass_storage) -> None:
    admin, reader = world["admin"], world["reader"]
    created = (await _call(admin, "homemanager/remotes/control/save", control={
        **NONE_CONTROL, "layout": [{"id": "p", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["input"], "label": None, "icon": None}],
    }))["result"]
    capture = await _call(admin, "homemanager/remotes/ir/capture", receiver_id=RX)
    candidate = (await admin.receive_json())["event"]["candidate_id"]
    await _call(admin, "unsubscribe_events", subscription=capture["id"])
    learned = await _call(admin, "homemanager/remotes/control/learn", control_id=created["id"], button_id="power",
                          ir={"candidate_id": candidate, "emitter_id": TX, "carrier_hz": 38_000, "carrier_source": "known"},
                          expected_updated_at=created["updated_at"])
    control = learned["result"]
    # Same id, now a learned infrared control; the other button waits in its design.
    assert (control["id"], control["how"], control["signal"], control["remote_id"], control["emitter"]) == ("hm:template", "learn", "ir", "template", "Demo emitter")
    assert [(button["id"], button["has_signal"]) for button in control["buttons"]] == [("power", True), ("input", False)]
    # Each button keeps its function: the learned one on the infrared button, the other while it waits.
    assert [(button["id"], button["fn"]) for button in control["buttons"]] == [("power", "power"), ("input", "source.hdmi1")]
    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    assert [item["id"] for item in listed] == ["rf:demo-fan", "ir:demo-fan", "hm:template"]
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.ir"]["data"]["remotes"]["template"]
    assert stored["buttons"]["power"]["signal"]["timings_us"] == list(TIMINGS)
    assert stored["buttons"]["power"]["fn"] == "power"
    assert stored["layout"][0]["wanted"] == [{"id": "input", "name": "Input", "fn": "source.hdmi1"}]
    assert hass_storage["homemanager.controls"]["data"]["controls"]["template"] == {"how": "learn", "source": "ir", "remote_id": "template"}
    # Pressing it by its id sends the learned signal; the other button still has none.
    world["ir_send"].reset_mock()
    assert (await _call(reader, "homemanager/remotes/press", control_id="hm:template", button_id="power"))["result"]["via"] == "ir"
    assert world["ir_send"].call_args.args[0] == TX
    assert (await _call(reader, "homemanager/remotes/press", control_id="hm:template", button_id="input"))["error"]["code"] == "no_signal"
    # It learns no more through this command, and it is changed with today's IR commands.
    again = await _call(admin, "homemanager/remotes/control/learn", control_id="hm:template", button_id="input",
                        ir={"candidate_id": candidate, "emitter_id": TX, "carrier_hz": 38_000})
    assert again["error"]["code"] == "control_has_signals"
    assert (await _call(admin, "homemanager/remotes/control/save", control_id="hm:template", control={"name": "X"}))["error"]["code"] == "control_is_learned"
    # The old panel sees an infrared remote like any other.
    old = (await _call(admin, "homemanager/remotes/library"))["result"]["remotes"]
    assert ("ir", "template") in [(item["source"], item["id"]) for item in old]
    assert (await _call(admin, "homemanager/remotes/control/delete", control_id="hm:template"))["error"]["code"] == "control_is_learned"
    # Deleted there, it leaves the list; then its id can be let go.
    assert (await _call(admin, "homemanager/remotes/ir/remote/edit", remote_id="template", changes=None))["success"]
    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    assert [item["id"] for item in listed] == ["rf:demo-fan", "ir:demo-fan"]
    assert (await _call(reader, "homemanager/remotes/press", control_id="hm:template", button_id="power"))["error"]["code"] == "remote_not_found"
    assert (await _call(admin, "homemanager/remotes/control/delete", control_id="hm:template"))["success"]
    assert (await _call(reader, "homemanager/remotes/press", control_id="hm:template", button_id="power"))["error"]["code"] == "control_not_found"


async def test_a_learned_button_keeps_its_own_name_in_the_list(hass, world) -> None:
    """The list gives each button the name it was given («Temp +», «Fan only»), with or without a function: the
    interface shows it as the button's label (stage 3's adapter maps `name` → `label`). A learned button with no
    function keeps its name and `fn: ''` and still sends its own signal."""
    admin, reader = world["admin"], world["reader"]
    created = (await _call(admin, "homemanager/remotes/control/save", control={"name": "Study AC", "how": "none", "buttons": [
        {"id": "temp-up", "name": "Temp +"}, {"id": "fan-only", "name": "Fan only"}]}))["result"]
    capture = await _call(admin, "homemanager/remotes/ir/capture", receiver_id=RX)
    candidate = (await admin.receive_json())["event"]["candidate_id"]
    await _call(admin, "unsubscribe_events", subscription=capture["id"])
    learned = await _call(admin, "homemanager/remotes/control/learn", control_id=created["id"], button_id="temp-up",
                          ir={"candidate_id": candidate, "emitter_id": TX, "carrier_hz": 38_000, "carrier_source": "known"})
    assert learned["success"]
    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    control = next(item for item in listed if item["id"] == "hm:study-ac")
    assert control["buttons"] == [_row("temp-up", "Temp +"), _row("fan-only", "Fan only", has_signal=False)]
    world["ir_send"].reset_mock()
    pressed = await _call(reader, "homemanager/remotes/press", control_id="hm:study-ac", button_id="temp-up")
    assert pressed["result"]["via"] == "ir" and world["ir_send"].call_args.args[0] == TX


async def test_learning_a_button_of_a_control_without_signals_makes_it_rf(hass, world, monkeypatch) -> None:
    admin = world["admin"]

    async def capture(call: ServiceCall) -> None:
        return None

    hass.services.async_register("esphome", "demo_tx_homemanager_rf_capture", capture)
    created = (await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL))["result"]
    clock = {"now": 100.0}
    monkeypatch.setattr("custom_components.homemanager.rf._now", lambda: clock["now"])
    assert (await _call(admin, "homemanager/rf/capture", transmitter="demo_tx", seconds=10))["success"]
    hass.bus.async_fire(RAW_EVENT, {"timings": ",".join(map(str, encode_timings(1, RF_CODE, 400, repeats=4)))})
    await hass.async_block_till_done()
    candidate = (await admin.receive_json())["event"]["candidate"]
    stale = await _call(admin, "homemanager/remotes/control/learn", control_id=created["id"], button_id="power",
                        rf={"candidate_id": candidate["candidate_id"]}, expected_updated_at=None)
    assert stale["error"]["code"] == "revision_conflict"
    # When the control's own record cannot be saved, no RF copy of it is left behind.
    controls = hass.data[DATA_CONTROLS]
    with monkeypatch.context() as patch:
        patch.setattr(controls._store, "async_save", AsyncMock(side_effect=ModelError("ir_save_failed", "disk full")))
        failed = await _call(admin, "homemanager/remotes/control/learn", control_id=created["id"], button_id="power",
                             rf={"candidate_id": candidate["candidate_id"]})
    assert failed["error"]["code"] == "ir_save_failed"
    assert "template" not in hass.data[DATA_RF].library.remotes and controls.records()["template"]["how"] == "none"
    learned = await _call(admin, "homemanager/remotes/control/learn", control_id=created["id"], button_id="power",
                          rf={"candidate_id": candidate["candidate_id"], "repeats": 6})
    control = learned["result"]
    assert (control["id"], control["how"], control["signal"], control["emitter"]) == ("hm:template", "learn", "rf", "Demo transmitter")
    assert [(button["id"], button["has_signal"]) for button in control["buttons"]] == [("power", True), ("input", False)]
    assert [(button["id"], button["fn"]) for button in control["buttons"]] == [("power", "power"), ("input", "source.hdmi1")]
    assert hass.data[DATA_RF].library.remotes["template"].buttons["power"].fn == "power"
    assert RF_CODE not in str(control)
    pressed = await _call(world["reader"], "homemanager/remotes/press", control_id="hm:template", button_id="power")
    assert pressed["result"] == {"result": "sent", "via": "rf", "emitter": "Demo transmitter"}
    assert world["rf_sent"][-1] == {"code": RF_CODE, "protocol": 1, "pulse_length": 400, "repeats": 6, "wait_us": 0}


async def test_rf_buttons_take_their_function_from_their_role_unless_they_have_their_own(hass, world, hass_storage) -> None:
    """An RF remote with a fan part and a light part: a button with a role is listed once per role, with the
    role's function and its part's entity; a function stored with the button wins over the role; a loose
    button has only its own."""
    admin, reader = world["admin"], world["reader"]
    codes = {"Light": "010110010011101001010001", "All off": "010110010011101001010010", "Speed 3": "010110010011101001010011"}
    for name, code in codes.items():
        assert (await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button={"name": name}, code=code))["success"]
    timer = await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button={"name": "Timer", "fn": "timer.2"},
                        code="010110010011101001010100")
    assert timer["result"]["id"] == "timer" and "fn" not in timer["result"]
    parts = [{"name": "Demo fan", "kind": "fan", "roles": {"toggle": "power", "off": "all-off", "speed_3": "speed-3"}},
             {"name": "Lamp", "kind": "light", "roles": {"toggle": "light", "off": "all-off"}}]
    assert (await _call(admin, "homemanager/rf/parts/save", remote_id="demo-fan", parts=parts))["success"]
    await hass.async_block_till_done()
    registry = er.async_get(hass)
    fan = registry.async_get_entity_id("fan", DOMAIN, "rf_demo-fan_demo-fan")
    light = registry.async_get_entity_id("light", DOMAIN, "rf_demo-fan_lamp")
    assert fan and light
    in_fan, in_light = ("demo-fan", "fan", fan), ("lamp", "light", light)

    async def rows(client=reader) -> list[dict]:
        listed = (await _call(client, "homemanager/remotes/controls"))["result"]["controls"]
        return next(item for item in listed if item["id"] == "rf:demo-fan")["buttons"]

    assert await rows() == [
        _row("power", "Power", "mdi:power", "power", part=in_fan),
        _row("light", "Light", fn="power", part=in_light),
        # «All off» is the off of both parts: one row per role, with the same id.
        _row("all-off", "All off", fn="power.off", part=in_fan),
        _row("all-off", "All off", fn="power.off", part=in_light),
        _row("speed-3", "Speed 3", fn="speed.3", part=in_fan),
        _row("timer", "Timer", fn="timer.2"),
    ]
    # A function the owner chose wins over the role; taking it away gives the role's back.
    renamed = await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button_id="speed-3",
                          button={"name": "Speed 3", "fn": "fanSpeed6.3"})
    assert renamed["success"]
    assert [row for row in await rows() if row["id"] == "speed-3"] == [_row("speed-3", "Speed 3", fn="fanSpeed6.3", part=in_fan)]
    # Saving the button without `fn` keeps it.
    assert (await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button_id="speed-3", button={"name": "Third"}))["success"]
    assert [row["fn"] for row in await rows() if row["id"] == "speed-3"] == ["fanSpeed6.3"]
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.rf"]["data"]["remotes"]["demo-fan"]["buttons"]
    assert (stored["speed-3"]["fn"], stored["timer"]["fn"]) == ("fanSpeed6.3", "timer.2") and "fn" not in stored["power"]
    assert (await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button_id="speed-3",
                        button={"name": "Speed 3", "fn": None}))["success"]
    assert [row["fn"] for row in await rows() if row["id"] == "speed-3"] == ["speed.3"]
    # A function the schema does not have is refused, and nothing changes.
    before = await rows(admin)
    for fn in ("light.on", "speed.x", "Power", "power.on\n"):
        refused = await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button_id="timer", button={"name": "Timer", "fn": fn})
        assert refused["error"]["code"] == "invalid_function", fn
    refused = await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button={"name": "Other", "fn": "coverPad"},
                          code="010110010011101001010101")
    assert refused["error"]["code"] == "invalid_function"
    assert await rows(admin) == before
    # Readers see the same rows and still no code or transmitter.
    assert await rows() == before
    text = str((await _call(reader, "homemanager/remotes/controls"))["result"])
    assert all(code not in text for code in (RF_CODE, *codes.values())) and "demo_tx" not in text


async def test_home_assistant_and_infrared_buttons_keep_their_function(hass, world, hass_storage) -> None:
    admin, reader = world["admin"], world["reader"]
    functions = {"on": "power.on", "level": "bright.up", "later": "power.off"}
    control = {**HA_CONTROL, "buttons": [{**button, "fn": functions[button["id"]]} for button in HA_CONTROL["buttons"]]}
    saved = (await _call(admin, "homemanager/remotes/control/save", control=control))["result"]
    assert [(button["id"], button["fn"], button["has_signal"]) for button in saved["buttons"]] == [
        ("on", "power.on", True), ("level", "bright.up", True), ("later", "power.off", False)]
    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    own = next(item for item in listed if item["id"] == "hm:demo-ha")
    assert own["buttons"] == [_row("on", "On", "mdi:power", "power.on"), _row("level", "Level", fn="bright.up"),
                              _row("later", "Not yet", fn="power.off", has_signal=False)]
    await hass.async_block_till_done()
    assert hass_storage["homemanager.controls"]["data"]["controls"]["demo-ha"]["buttons"]["on"]["fn"] == "power.on"
    # The buttons are a whole list: a button sent without `fn` has none; an unknown one is refused.
    plain = await _call(admin, "homemanager/remotes/control/save", control_id="hm:demo-ha",
                        control={"buttons": [{"id": "later", "name": "Not yet", "fn": ""}]})
    assert plain["result"]["buttons"] == [_row("later", "Not yet", has_signal=False)]
    refused = await _call(admin, "homemanager/remotes/control/save", control_id="hm:demo-ha",
                          control={"buttons": [{"id": "later", "name": "Not yet", "fn": "light"}]})
    assert refused["error"]["code"] == "invalid_function"
    refused = await _call(admin, "homemanager/remotes/control/save", control={**NONE_CONTROL, "buttons": [{"name": "X", "fn": "acMode.cool.x"}]})
    assert refused["error"]["code"] == "invalid_function" and "template" not in hass.data[DATA_CONTROLS].records()

    async def ir_rows() -> list[dict]:
        listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
        return next(item for item in listed if item["id"] == "ir:demo-fan")["buttons"]

    # Infrared: «Editar control» sets it; null takes it away; an unknown one is refused.
    assert (await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="demo-fan", button_id="power", changes={"fn": "power"}))["success"]
    assert (await ir_rows())[0] == _row("power", "Power", fn="power")
    refused = await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="demo-fan", button_id="power", changes={"fn": "toggle"})
    assert refused["error"]["code"] == "invalid_function" and (await ir_rows())[0]["fn"] == "power"
    assert (await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="demo-fan", button_id="power", changes={"name": "On/off"}))["success"]
    assert (await ir_rows())[0] == _row("power", "On/off", fn="power")
    assert (await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="demo-fan", button_id="power", changes={"fn": None}))["success"]
    assert (await ir_rows())[0] == _row("power", "On/off")

    async def candidate() -> str:
        capture = await _call(admin, "homemanager/remotes/ir/capture", receiver_id=RX)
        found = (await admin.receive_json())["event"]["candidate_id"]
        await _call(admin, "unsubscribe_events", subscription=capture["id"])
        return found

    signal = {"emitter_id": TX, "carrier_hz": 38_000, "carrier_source": "known"}
    # Learning the button the design waits for gives it the function it waited with.
    learned = await _call(admin, "homemanager/remotes/ir/save", candidate_id=await candidate(), remote_id="demo-fan", button_name="Mute", **signal)
    assert learned["result"] == {"id": "demo-fan"}
    # Learning a button again may set its function; its carrier is known now, so it can be sent.
    again = await _call(admin, "homemanager/remotes/ir/save", candidate_id=await candidate(), remote_id="demo-fan", button_name="Input",
                        button_id="input", fn="source.hdmi1", **signal)
    assert again["success"]
    assert await ir_rows() == [_row("power", "On/off"), _row("input", "Input", fn="source.hdmi1"), _row("mute", "Mute", fn="mute")]
    refused = await _call(admin, "homemanager/remotes/ir/save", candidate_id=await candidate(), remote_id="demo-fan", button_name="Other",
                          fn="volume", **signal)
    assert refused["error"]["code"] == "invalid_function" and len(await ir_rows()) == 3
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.ir"]["data"]["remotes"]["demo-fan"]["buttons"]
    assert (stored["mute"]["fn"], stored["input"]["fn"]) == ("mute", "source.hdmi1") and "fn" not in stored["power"]
    assert world["ir_send"].call_count == 0


async def test_a_robots_button_cleans_a_room_of_the_home(hass, world, hass_storage) -> None:
    """`rooms.<a space's id>`: any room, the mockup's four included, through every command that takes a function,
    with the longest id a space may have."""
    admin, longest = world["admin"], f"rooms.{'r' * 31}-{'s' * 32}"
    rooms = ["rooms.dining-room", "rooms.kitchen", "rooms.16", longest]
    robot = await _call(admin, "homemanager/remotes/control/save", control={"name": "Robot", "how": "none", "buttons": [
        {"id": f"room-{number}", "name": f"Room {number}", "fn": fn} for number, fn in enumerate(rooms)]})
    assert [button["fn"] for button in robot["result"]["buttons"]] == rooms
    for fn in rooms:
        saved = await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button_id="power", button={"name": "Room", "fn": fn})
        assert saved["success"], saved
        saved = await _call(admin, "homemanager/remotes/ir/button/edit", remote_id="demo-fan", button_id="power", changes={"fn": fn})
        assert saved["success"], saved
    # A design that waits for the button of a room.
    layout = [{**CANVAS, "wanted": [{"id": "dining", "name": "Dining room", "fn": longest}]}]
    assert (await _call(admin, "homemanager/rf/layout/save", remote_id="demo-fan", layout=layout))["success"]
    # What is no room's id is refused, and nothing changes.
    for fn in ("rooms.dining_room", "rooms.Dining", "rooms.", "rooms.dining-room\n"):
        refused = await _call(admin, "homemanager/rf/button/save", remote_id="demo-fan", button_id="power", button={"name": "Room", "fn": fn})
        assert refused["error"]["code"] == "invalid_function", fn
    # They are stored, and a restart keeps them.
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    listed = {row["id"]: row["buttons"] for row in (await _call(admin, "homemanager/remotes/controls"))["result"]["controls"]}
    assert [button["fn"] for button in listed["hm:robot"]] == rooms
    for control_id in ("rf:demo-fan", "ir:demo-fan"):
        assert next(button for button in listed[control_id] if button["id"] == "power")["fn"] == longest
    assert next(button for button in listed["rf:demo-fan"] if button["id"] == "dining")["fn"] == longest


async def test_an_id_that_ends_in_a_newline_is_no_id(hass, world, hass_storage) -> None:
    """`$` also matches before a last newline: ids are matched whole (rf_model.py `ID`), so none is stored with one
    and none reaches the thing it looks like."""
    admin = world["admin"]
    before = deepcopy({key: hass_storage[key]["data"] for key in ("homemanager.rf", "homemanager.ir")})
    assert ID.fullmatch("demo-fan") and not ID.fullmatch("demo-fan\n")
    with pytest.raises(ModelError):
        split_key("rf:demo-fan\n")
    code = "010110010011101001010101"
    for command, fields in (
        ("homemanager/rf/remote/save", {"remote_id": "new\n", "remote": {"name": "New", "transmitter": "demo_tx"}}),
        ("homemanager/rf/remote/save", {"remote_id": "demo-fan\n", "remote": {"name": "Other"}}),
        ("homemanager/rf/remote/delete", {"remote_id": "demo-fan\n"}),
        ("homemanager/rf/button/save", {"remote_id": "demo-fan", "button_id": "new\n", "button": {"name": "New"}, "code": code}),
        ("homemanager/rf/button/save", {"remote_id": "demo-fan", "button_id": "power\n", "button": {"name": "Other"}}),
        ("homemanager/rf/button/delete", {"remote_id": "demo-fan", "button_id": "power\n"}),
        ("homemanager/rf/parts/save", {"remote_id": "demo-fan", "parts": [{"id": "fan\n", "name": "Fan", "kind": "fan", "roles": {"toggle": "power"}}]}),
        ("homemanager/rf/press", {"remote_id": "demo-fan", "button_id": "power\n"}),
        ("homemanager/remotes/ir/remote/edit", {"remote_id": "demo-fan\n", "changes": None}),
        ("homemanager/remotes/ir/button/edit", {"remote_id": "demo-fan", "button_id": "power\n", "changes": None}),
        ("homemanager/remotes/control/get", {"control_id": "rf:demo-fan\n"}),
        ("homemanager/remotes/press", {"control_id": "rf:demo-fan\n", "button_id": "power"}),
        ("homemanager/remotes/press", {"control_id": "ir:demo-fan", "button_id": "power\n"}),
        ("homemanager/remotes/control/save", {"control": {"name": "New", "how": "none", "buttons": [{"id": "on\n", "name": "On"}]}}),
        ("homemanager/remotes/control/parts/save",
         {"control_id": "ir:demo-fan", "parts": [{"id": "fan\n", "name": "Fan", "kind": "fan", "roles": {"toggle": "power"}}]}),
        ("homemanager/remotes/send_settings/save", {"control_id": "rf:demo-fan\n", "travel_s": 10}),
    ):
        answer = await _call(admin, command, **fields)
        assert not answer["success"], (command, fields)
    await hass.async_block_till_done()
    assert {key: hass_storage[key]["data"] for key in before} == before
    assert world["ir_send"].call_count == 0 and not world["rf_sent"]


def test_a_stored_function_the_catalogue_does_not_have_is_dropped_and_the_control_still_loads() -> None:
    raw = {"name": "Demo", "transmitter": "demo_tx", "protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0,
           "buttons": {"a": {"name": "A", "code": RF_CODE, "fn": "light.on"}, "b": {"name": "B", "code": RF_CODE, "fn": "power"}},
           "parts": {}, "layout": None}
    remote = Remote.from_dict("demo", raw)
    assert (remote.buttons["a"].fn, remote.buttons["b"].fn) == (None, "power")
    assert remote.as_dict()["buttons"]["b"]["fn"] == "power" and "fn" not in remote.as_dict()["buttons"]["a"]
    with pytest.raises(ModelError, match="function"):
        remote.put_button("a", {"name": "A", "fn": "light.on"}, None)
    assert IrButton.from_dict("a", {"name": "A", "signal": SIGNAL, "fn": "light.on"}).fn is None
    assert IrButton.from_dict("a", {"name": "A", "signal": SIGNAL, "fn": "power"}).as_dict()["fn"] == "power"
    record = _record("demo", {"name": "Demo", "how": "none", "buttons": {"a": {"name": "A", "fn": "light.on"}, "b": {"name": "B", "fn": "power"}}})
    assert record["buttons"] == {"a": {"name": "A", "icon": None}, "b": {"name": "B", "icon": None, "fn": "power"}}


async def test_the_list_follows_the_entity_of_an_rf_part(hass, world) -> None:
    """A part's entity is added after its part is saved, and its id may change in Home Assistant: an open
    subscription hears both, and nothing about other entities."""
    admin, reader = world["admin"], world["reader"]
    subscription = await _call(reader, "homemanager/remotes/controls/subscribe")
    assert subscription["success"]

    async def events() -> int:
        await hass.async_block_till_done()
        heard = 0
        while True:
            try:
                async with asyncio.timeout(0.2):
                    assert (await reader.receive_json())["event"] == {}
            except TimeoutError:
                return heard
            heard += 1

    async def entity() -> str:
        listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
        return next(item for item in listed if item["id"] == "rf:demo-fan")["buttons"][0]["part_entity"]

    parts = [{"name": "Demo fan", "kind": "fan", "roles": {"toggle": "power"}}]
    assert (await _call(admin, "homemanager/rf/parts/save", remote_id="demo-fan", parts=parts))["success"]
    assert await events() >= 2
    registry = er.async_get(hass)
    fan = registry.async_get_entity_id("fan", DOMAIN, "rf_demo-fan_demo-fan")
    assert fan and await entity() == fan
    registry.async_update_entity(fan, new_entity_id="fan.renamed_demo")
    assert await events() == 1 and await entity() == "fan.renamed_demo"
    registry.async_update_entity("input_boolean.demo", new_entity_id="input_boolean.other")
    assert await events() == 0
