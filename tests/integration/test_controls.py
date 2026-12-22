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
from custom_components.homemanager.controls import DATA_CONTROLS, learned_layout
from custom_components.homemanager.errors import ModelError
from custom_components.homemanager.ir_model import IrSignal
from custom_components.homemanager.ir_proxy import IrProxy
from custom_components.homemanager.rf import RAW_EVENT
from custom_components.homemanager.rf_websocket import DATA_RF
from custom_components.homemanager.rf_codec import encode_timings

RF_CODE = "010110010011101001010110"
TX = "esphome:22222222222222222222222222222222"
RX = "esphome:11111111111111111111111111111111"
TIMINGS = (1350, -479, 610, -32_100, 505, -8_040)
SIGNAL = {"carrier_hz": 38_000, "carrier_source": "known", "timings_us": list(TIMINGS)}
CANVAS = {"id": "canvas", "type": "canvas", "x": 0, "y": 0, "w": 4, "h": 4, "buttons": [], "label": None, "icon": None,
          "wanted": [{"id": "mute", "name": "Mute"}]}
LIST_KEYS = {"id", "how", "signal", "remote_id", "name", "icon", "description", "buttons", "layout", "emitter", "updated_at"}
DEVICES = {"receivers": [{"id": RX, "name": "Demo receiver"}], "emitters": [{"id": TX, "name": "Demo emitter"}]}


def _storage() -> tuple[dict, dict]:
    rf = {"version": 2, "minor_version": 1, "key": "homemanager.rf", "data": {"default_receiver": None, "remotes": {"demo-fan": {
        "name": "Demo fan", "transmitter": "demo_tx", "protocol": 1, "nbits": 24, "pulse_us": 350, "repeats": 5, "wait_us": 0,
        "buttons": {"power": {"name": "Power", "code": RF_CODE, "icon": "mdi:power"}}, "parts": {}, "layout": None}}}}
    ir = {"version": 1, "minor_version": 1, "key": "homemanager.ir", "data": {"remotes": {"demo-fan": {
        "name": "Demo TV", "emitter": TX, "icon": None, "description": None, "layout": [deepcopy(CANVAS)],
        "buttons": {"power": {"name": "Power", "icon": None, "signal": deepcopy(SIGNAL)}}}}}}
    return rf, ir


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
NONE_CONTROL = {"name": "Template", "how": "none", "buttons": [{"id": "power", "name": "Power"}, {"id": "input", "name": "Input"}]}


async def test_one_list_of_every_kind_with_the_emitter_name_and_no_configuration(hass, world) -> None:
    admin, reader = world["admin"], world["reader"]
    ha = (await _call(admin, "homemanager/remotes/control/save", control=HA_CONTROL))["result"]
    template = (await _call(admin, "homemanager/remotes/control/save", control=NONE_CONTROL))["result"]
    assert (ha["id"], template["id"]) == ("hm:demo-ha", "hm:template")
    assert STAMP.fullmatch(ha["updated_at"])
    # The administrator's answer carries what each Home Assistant button does.
    assert ha["buttons"][0] == {"id": "on", "name": "On", "icon": "mdi:power", "has_signal": True, "service": "input_boolean.turn_on",
                                "target": {"entity_id": "input_boolean.demo"}, "data": {}}

    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    assert [item["id"] for item in listed] == ["rf:demo-fan", "ir:demo-fan", "hm:demo-ha", "hm:template"]
    assert all(set(item) == LIST_KEYS for item in listed)
    rf, ir, own, empty = listed
    assert (rf["how"], rf["signal"], rf["remote_id"], rf["emitter"], rf["updated_at"]) == ("learn", "rf", "demo-fan", "Demo transmitter", None)
    assert rf["buttons"] == [{"id": "power", "name": "Power", "icon": "mdi:power", "has_signal": True}]
    assert (ir["how"], ir["signal"], ir["emitter"]) == ("learn", "ir", "Demo emitter")
    # A button the design waits for is listed without a signal.
    assert ir["buttons"] == [{"id": "power", "name": "Power", "icon": None, "has_signal": True},
                             {"id": "mute", "name": "Mute", "icon": None, "has_signal": False}]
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
              ("homemanager/remotes/control/learn", {"control_id": "hm:template", "button_id": "power", "rf": {"candidate_id": "x"}})]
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
    buttons = {"power": {"name": "Power", "icon": "mdi:power"}, "input": {"name": "Input", "icon": None}}
    pieces = [{"id": "p", "type": "button", "x": 0, "y": 0, "w": 1, "h": 1, "buttons": ["power"], "label": None, "icon": None}]
    layout = learned_layout(pieces, buttons, "power")
    assert layout[0]["type"] == "canvas" and layout[0]["wanted"] == [{"id": "input", "name": "Input"}]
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
    listed = (await _call(reader, "homemanager/remotes/controls"))["result"]["controls"]
    assert [item["id"] for item in listed] == ["rf:demo-fan", "ir:demo-fan", "hm:template"]
    await hass.async_block_till_done()
    stored = hass_storage["homemanager.ir"]["data"]["remotes"]["template"]
    assert stored["buttons"]["power"]["signal"]["timings_us"] == list(TIMINGS)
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
    assert RF_CODE not in str(control)
    pressed = await _call(world["reader"], "homemanager/remotes/press", control_id="hm:template", button_id="power")
    assert pressed["result"] == {"result": "sent", "via": "rf", "emitter": "Demo transmitter"}
    assert world["rf_sent"][-1] == {"code": RF_CODE, "protocol": 1, "pulse_length": 400, "repeats": 6, "wait_us": 0}
