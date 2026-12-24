"""Stage 5 · «In Home Assistant» for IR and RF controls: the fan and light parts of any learned control become
Home Assistant entities, saved with `remotes/control/parts/save`. Invented signals and names only."""

from copy import deepcopy

from homeassistant.core import HomeAssistant, ServiceCall, State
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant_custom_component.common import MockConfigEntry, mock_restore_cache

from custom_components.homemanager.const import DOMAIN
from custom_components.homemanager.controls import DATA_CONTROLS
from custom_components.homemanager.ir_proxy import IrProxy
from custom_components.homemanager.remotes import DATA_REMOTES

TX = "esphome:33333333333333333333333333333333"
DEVICES = {"receivers": [], "emitters": [{"id": TX, "name": "Invented emitter"}]}
# One invented raw signal per button: its first mark says which button was sent.
IR_BUTTONS = ["power", "off", "v1", "v2", "v3", "up", "down", "lamp", "dir", "timer"]
RF_CODES = {name: format(index, "024b") for index, name in enumerate(IR_BUTTONS, start=11)}


def _signal(index: int) -> dict:
    return {"carrier_hz": 38_000, "carrier_source": "known", "timings_us": [1000 + index * 10, -500, 600, -600, 600]}


def _ir_storage(remote_id: str = "fan-ir", name: str = "Ceiling IR", parts: dict | None = None) -> dict:
    remote = {"name": name, "emitter": TX, "icon": None, "description": None, "layout": None,
              "buttons": {key: {"name": key.title(), "icon": None, "signal": _signal(index)} for index, key in enumerate(IR_BUTTONS)}}
    if parts is not None:
        remote["parts"] = parts
    return {"version": 1, "minor_version": 1, "key": "homemanager.ir", "data": {"remotes": {remote_id: remote}}}


def _ir_sent(monkeypatch) -> list[str]:
    sent: list[str] = []

    def send(self, emitter, signal, **kwargs):
        assert emitter == TX
        sent.append(IR_BUTTONS[(signal.timings_us[0] - 1000) // 10])

    monkeypatch.setattr(IrProxy, "devices", lambda self: deepcopy(DEVICES))
    monkeypatch.setattr(IrProxy, "send", send)
    return sent


def _rf_sent(hass: HomeAssistant) -> list[str]:
    sent: list[str] = []

    async def send(call: ServiceCall) -> None:
        sent.append(next(name for name, code in RF_CODES.items() if code == call.data["code"]))

    hass.services.async_register("esphome", "parts_tx_homemanager_rf_send", send)
    return sent


async def _call(client, message_type: str, **fields) -> dict:
    await client.send_json_auto_id({"type": message_type, **fields})
    return await client.receive_json()


async def _parts(client, control_id: str, parts: list[dict], **extra) -> dict:
    return await _call(client, "homemanager/remotes/control/parts/save", control_id=control_id, parts=parts, **extra)


async def _setup(hass: HomeAssistant) -> MockConfigEntry:
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _call_service(hass: HomeAssistant, domain: str, service: str, entity_id: str, **data) -> None:
    await hass.services.async_call(domain, service, {"entity_id": entity_id, **data}, blocking=True)


FAN = {"id": "fan", "name": "Ceiling IR", "kind": "fan",
       "roles": {"toggle": "power", "off": "off", "speed_1": "v1", "speed_2": "v2", "speed_3": "v3", "direction": "dir"}}
LAMP = {"name": "Lamp", "kind": "light", "roles": {"toggle": "lamp"}}


async def test_ir_parts_become_a_fan_and_a_light(hass: HomeAssistant, bundle_dir, hass_storage, hass_ws_client, monkeypatch) -> None:
    hass_storage["homemanager.ir"] = _ir_storage()
    sent = _ir_sent(monkeypatch)
    await _setup(hass)
    client = await hass_ws_client(hass)

    saved = await _parts(client, "ir:fan-ir", [FAN, LAMP])
    assert saved["success"], saved
    await hass.async_block_till_done()
    registry = er.async_get(hass)
    fan_id = registry.async_get_entity_id("fan", DOMAIN, "ir_fan-ir_fan")
    light_id = registry.async_get_entity_id("light", DOMAIN, "ir_fan-ir_lamp")
    assert (fan_id, light_id) == ("fan.ceiling_ir", "light.ceiling_ir_lamp")
    fan = hass.states.get(fan_id)
    # A part named like its control takes the device name; IR parts name their remote as IR buttons do.
    assert fan.attributes["friendly_name"] == "Ceiling IR"
    assert fan.attributes["assumed_state"] is True and fan.attributes["percentage_step"] == 100 / 3
    assert fan.attributes["homemanager_ir_remote"] == "fan-ir" and "homemanager_remote" not in fan.attributes
    # Nothing was sent yet: the fan is assumed off.
    assert fan.state == "off"
    # Same device as the remote's IR buttons, which stay button entities.
    assert registry.async_get(fan_id).device_id == registry.async_get(registry.async_get_entity_id("button", DOMAIN, "ir:fan-ir:power")).device_id

    # The list names the part and its entity for each button with a role, as for RF.
    control = saved["result"]
    rows = {(row["id"], row["part"]): row for row in control["buttons"]}
    assert rows[("v2", "fan")]["fn"] == "speed.2" and rows[("v2", "fan")]["part_entity"] == fan_id
    assert rows[("lamp", "lamp")]["fn"] == "power"
    assert rows[("lamp", "lamp")]["part_kind"] == "light" and rows[("lamp", "lamp")]["part_entity"] == light_id
    assert rows[("timer", "")]["part"] == "" and rows[("timer", "")]["fn"] == ""

    await _call_service(hass, "fan", "set_percentage", fan_id, percentage=66)
    await _call_service(hass, "fan", "set_direction", fan_id, direction="reverse")
    await _call_service(hass, "fan", "turn_off", fan_id)
    assert sent == ["v2", "dir", "off"]
    assert hass.states.get(fan_id).state == "off"

    # The light's toggle goes only when its assumed state is the opposite of what is asked.
    await _call_service(hass, "light", "turn_on", light_id)
    await _call_service(hass, "light", "turn_on", light_id)
    assert sent[3:] == ["lamp"]
    await _call_service(hass, "light", "turn_off", light_id)
    await _call_service(hass, "light", "turn_off", light_id)
    assert sent[3:] == ["lamp", "lamp"]
    # Someone used the physical remote: `rf/assume` corrects an IR part too, and sends nothing.
    assert (await _call(client, "homemanager/rf/assume", entity_id=light_id, is_on=True))["success"]
    assert hass.states.get(light_id).state == "on"
    await _call_service(hass, "light", "turn_on", light_id)
    assert sent[3:] == ["lamp", "lamp"]

    # The parts are kept with the remote and come back after a restart.
    stored = hass_storage["homemanager.ir"]["data"]["remotes"]["fan-ir"]["parts"]
    assert stored["lamp"] == {"name": "Lamp", "kind": "light", "speeds": None, "roles": {"toggle": "lamp"}}
    library = (await _call(client, "homemanager/remotes/library"))["result"]["remotes"]
    assert [part["id"] for part in next(item for item in library if item["id"] == "fan-ir")["parts"]] == ["fan", "lamp"]


async def test_an_ir_toggle_fan_restored_on_is_not_toggled_on_again(
    hass: HomeAssistant, bundle_dir, hass_storage, monkeypatch,
) -> None:
    """`turn_on` presses the toggle only when the assumed state says the device is off."""
    parts = {"fan": {"name": "Ceiling IR", "kind": "fan", "speeds": 4,
                     "roles": {"toggle": "power", "speed_up": "up", "speed_down": "down"}},
             "lamp": {"name": "Lamp", "kind": "light", "speeds": None, "roles": {"toggle": "lamp"}}}
    hass_storage["homemanager.ir"] = _ir_storage(parts=parts)
    mock_restore_cache(hass, [State("fan.ceiling_ir", "on", {"percentage": 50}), State("light.ceiling_ir_lamp", "off")])
    sent = _ir_sent(monkeypatch)
    monkeypatch.setattr("custom_components.homemanager.rf_entity.STEP_DELAY_SECONDS", 0)
    await _setup(hass)

    assert hass.states.get("fan.ceiling_ir").state == "on"
    assert hass.states.get("fan.ceiling_ir").attributes["percentage"] == 50
    await _call_service(hass, "fan", "turn_on", "fan.ceiling_ir")
    assert sent == []
    await _call_service(hass, "fan", "set_percentage", "fan.ceiling_ir", percentage=100)
    assert sent == ["up", "up"]
    await _call_service(hass, "fan", "turn_off", "fan.ceiling_ir")
    await _call_service(hass, "fan", "turn_on", "fan.ceiling_ir")
    assert sent[2:] == ["power", "power"]
    await _call_service(hass, "light", "turn_off", "light.ceiling_ir_lamp")
    assert sent[4:] == []
    await _call_service(hass, "light", "turn_on", "light.ceiling_ir_lamp")
    assert sent[4:] == ["lamp"]


async def test_rf_parts_through_the_new_command_and_the_old_one(
    hass: HomeAssistant, setup_integration, hass_ws_client, hass_storage,
) -> None:
    sent = _rf_sent(hass)
    client = await hass_ws_client(hass)
    assert (await _call(client, "homemanager/rf/remote/save", remote_id="rf-fan",
                        remote={"name": "Porch fan", "transmitter": "parts_tx"}))["success"]
    for name in ("power", "up", "down", "lamp"):
        response = await _call(client, "homemanager/rf/button/save", remote_id="rf-fan", button={"name": name}, code=RF_CODES[name])
        assert response["success"], response
    fan = {"id": "fan", "name": "Porch fan", "kind": "fan", "speeds": 12,
           "roles": {"toggle": "power", "speed_up": "up", "speed_down": "down"}}
    saved = await _parts(client, "rf:rf-fan", [fan, {"name": "Lamp", "kind": "light", "roles": {"toggle": "lamp"}}])
    assert saved["success"], saved
    await hass.async_block_till_done()
    assert hass.states.get("fan.porch_fan").attributes["percentage_step"] == 100 / 12
    assert hass.states.get("fan.porch_fan").attributes["homemanager_remote"] == "rf-fan"
    await _call_service(hass, "fan", "turn_on", "fan.porch_fan")
    await _call_service(hass, "fan", "turn_on", "fan.porch_fan")
    await _call_service(hass, "light", "turn_on", "light.porch_fan_lamp")
    assert sent == ["power", "lamp"]
    rows = {(row["id"], row["part"]): row for row in saved["result"]["buttons"]}
    assert rows[("lamp", "lamp")]["part_entity"] == "light.porch_fan_lamp"

    # A stepping fan has 2 to 12 speeds through the new command; the old `rf/parts/save` answers as before.
    for speeds in (1, 13):
        refused = await _parts(client, "rf:rf-fan", [{**fan, "speeds": speeds}])
        assert refused["error"]["code"] == "invalid_rf", refused
    old = await _call(client, "homemanager/rf/parts/save", remote_id="rf-fan", parts=[{**fan, "speeds": 1}])
    assert old["success"] and old["result"]["parts"][0]["speeds"] == 1
    assert "updated_at" not in old["result"]
    # The revision guard works as for the other saves of a control.
    stale = await _parts(client, "rf:rf-fan", [fan], expected_updated_at="2000-01-01T00:00:00.000000+00:00")
    assert stale["error"]["code"] == "revision_conflict"


async def test_parts_limits_and_controls_without_parts(
    hass: HomeAssistant, bundle_dir, hass_storage, hass_ws_client, monkeypatch,
) -> None:
    hass_storage["homemanager.ir"] = _ir_storage()
    _ir_sent(monkeypatch)
    await _setup(hass)
    client = await hass_ws_client(hass)

    # Up to eight parts.
    lights = [{"name": f"Light {index}", "kind": "light", "roles": {"toggle": IR_BUTTONS[index]}} for index in range(8)]
    eight = await _parts(client, "ir:fan-ir", lights)
    assert eight["success"], eight
    await hass.async_block_till_done()
    assert len([state for state in hass.states.async_all("light") if state.attributes.get("homemanager_ir_remote") == "fan-ir"]) == 8
    nine = await _parts(client, "ir:fan-ir", [*lights, {"name": "Light 9", "kind": "light", "roles": {}}])
    assert not nine["success"]
    for speeds in (1, 13):
        refused = await _parts(client, "ir:fan-ir", [{"name": "Fan", "kind": "fan", "speeds": speeds, "roles": {}}])
        assert refused["error"]["code"] == "invalid_ir", refused
    # A role names a button of this control.
    missing = await _parts(client, "ir:fan-ir", [{"name": "Fan", "kind": "fan", "roles": {"toggle": "nope"}}])
    assert missing["error"]["code"] == "invalid_ir"
    unknown_role = await _parts(client, "ir:fan-ir", [{"name": "Fan", "kind": "fan", "roles": {"brightness": "power"}}])
    assert unknown_role["error"]["code"] == "invalid_ir"

    # Fewer parts take their entities away.
    assert (await _parts(client, "ir:fan-ir", [FAN]))["success"]
    await hass.async_block_till_done()
    assert er.async_get(hass).async_get_entity_id("light", DOMAIN, "ir_fan-ir_light-0") is None
    assert hass.states.get("fan.ceiling_ir") is not None

    # Deleting a button takes it out of the parts it had a role in.
    deleted = await _call(client, "homemanager/remotes/ir/button/edit", remote_id="fan-ir", button_id="dir", changes=None)
    assert deleted["success"], deleted
    stored = hass_storage["homemanager.ir"]["data"]["remotes"]["fan-ir"]["parts"]["fan"]["roles"]
    assert "direction" not in stored and stored["toggle"] == "power"
    await hass.async_block_till_done()
    assert hass.states.get("fan.ceiling_ir").attributes["supported_features"] & 4 == 0  # no DIRECTION

    # No parts at all: the remote stores none and the fan goes away.
    assert (await _parts(client, "ir:fan-ir", []))["success"]
    await hass.async_block_till_done()
    assert "parts" not in hass_storage["homemanager.ir"]["data"]["remotes"]["fan-ir"]
    assert hass.states.get("fan.ceiling_ir") is None

    # A Home Assistant control is made of Home Assistant entities already: no parts, nothing published again.
    hass.states.async_set("switch.invented_plug", "off")
    hass.services.async_register("switch", "turn_on", lambda call: None)
    made = await _call(client, "homemanager/remotes/control/save", control={
        "name": "Invented plug", "how": "ha",
        "buttons": [{"name": "On", "service": "switch.turn_on", "target": {"entity_id": "switch.invented_plug"}}]})
    assert made["success"], made
    refused = await _parts(client, made["result"]["id"], [{"name": "Fan", "kind": "fan", "roles": {"toggle": "on"}}])
    assert refused["error"]["code"] == "control_has_no_parts"
    assert (await _parts(client, "hm:nope", []))["error"]["code"] == "control_not_found"
    assert (await _parts(client, "ir:nope", []))["error"]["code"] == "remote_not_found"


async def test_a_control_without_signals_that_learned_ir_has_parts_under_its_own_id(
    hass: HomeAssistant, bundle_dir, hass_storage, hass_ws_client, monkeypatch,
) -> None:
    """A `hm:` control that learned its first IR button keeps its id; its parts are saved through that id."""
    hass_storage["homemanager.ir"] = _ir_storage(remote_id="porch", name="Porch")
    hass_storage["homemanager.controls"] = {"version": 1, "minor_version": 1, "key": "homemanager.controls",
                                            "data": {"controls": {"porch": {"how": "learn", "source": "ir", "remote_id": "porch"}}}}
    sent = _ir_sent(monkeypatch)
    await _setup(hass)
    client = await hass_ws_client(hass)
    saved = await _parts(client, "hm:porch", [{"name": "Porch", "kind": "light", "roles": {"on": "power", "off": "off"}}])
    assert saved["success"], saved
    assert saved["result"]["id"] == "hm:porch"
    await hass.async_block_till_done()
    assert hass.states.get("light.porch") is not None
    await _call_service(hass, "light", "turn_on", "light.porch")
    await _call_service(hass, "light", "turn_on", "light.porch")
    # A direct «on» is sent every time: it cannot switch the light the wrong way.
    assert sent == ["power", "power"]
    assert hass.data[DATA_CONTROLS].control("hm:porch")["buttons"][0]["part_entity"] == "light.porch"
    assert hass.data[DATA_REMOTES].ir_remote("porch").parts["porch"].roles == {"on": "power", "off": "off"}
