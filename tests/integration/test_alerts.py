"""Alerts of the new program's homes, on the server (alerts.py). Invented homes, entities and phones only."""

from datetime import timedelta

import pytest
import voluptuous as vol

from homeassistant.core import Context
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import area_registry as ar, device_registry as dr
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_fire_time_changed_exact, async_mock_service

from custom_components.homemanager.alerts import DATA_ALERTS, EQUIPMENT_CHECK, Alerts, compare
from custom_components.homemanager.controls import DATA_CONTROLS

from .app_world import delete, home, rule, save, source, symbol
from .ha_fake_support import fake_call


@pytest.fixture
async def alerts(hass, setup_integration) -> Alerts:
    return hass.data[DATA_ALERTS]


async def _at(hass, freezer, delta: timedelta) -> None:
    freezer.tick(delta)
    async_fire_time_changed_exact(hass)
    await hass.async_block_till_done(wait_background_tasks=True)


async def _set(hass, entity_id: str, state: str, attributes: dict | None = None) -> None:
    hass.states.async_set(entity_id, state, attributes)
    await hass.async_block_till_done(wait_background_tasks=True)


def _ids(alerts: Alerts, home_id: str = "flat") -> list[str]:
    return [alert["id"] for alert in alerts.public(home_id)]


def _events(alerts: Alerts, home_id: str = "flat") -> list:
    seen: list = []
    alerts.async_subscribe(home_id, lambda _home, items, deleted: seen.append((items, deleted)))
    return seen


async def _restart(hass, entry) -> Alerts:
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    return hass.data[DATA_ALERTS]


def test_a_reading_is_compared_as_the_rule_says():
    assert compare("31.5", ">", 30) is True
    assert compare("30", ">", 30) is False
    assert compare(12, "<", 15) is True
    assert compare("open", ">", 30) is None
    assert compare("21", ">", "warm") is None
    assert compare("Finished", "=", "finished") is True
    assert compare("finished", "!=", "Finished ") is False
    assert compare(True, "=", "on") is True
    assert compare(False, "=", "true") is False
    assert compare("20.0", "=", 20) is True
    assert compare("twenty", "=", 20) is False
    assert compare("twenty", "!=", 20) is True


# —— rules ——

async def test_a_rule_raises_after_its_minutes_and_ends_with_its_reason(hass, alerts, freezer):
    hass.states.async_set("sensor.test_fridge_temp", "4")
    await save(hass, home("flat", [symbol("fridge", "fridge", entities=["sensor.test_fridge_temp"])],
                          rules=[rule("warm-fridge", "fridge", "state", ">", 8, minutes=5, severity="crit", name="Fridge is warm")]))
    seen = _events(alerts)
    start = dt_util.utcnow()
    await _set(hass, "sensor.test_fridge_temp", "9")
    await _at(hass, freezer, timedelta(minutes=4, seconds=59))
    assert alerts.public("flat") == []
    await _at(hass, freezer, timedelta(seconds=1))
    assert alerts.public("flat") == [{
        "id": "rule:warm-fridge", "kind": "rule", "name": "Fridge is warm", "severity": "crit", "symbol": "fridge",
        "rule": "warm-fridge", "node": "", "since": (start + timedelta(minutes=5)).isoformat(), "silenced_until": None,
    }]
    # A reading that cannot be read neither ends it nor starts it again.
    await _set(hass, "sensor.test_fridge_temp", "unavailable")
    assert _ids(alerts) == ["rule:warm-fridge"]
    await _set(hass, "sensor.test_fridge_temp", "7")
    assert alerts.public("flat") == []
    assert [len(items) for items, _ in seen] == [1, 0]


async def test_the_wait_starts_again_when_the_reason_goes_away(hass, alerts, freezer):
    hass.states.async_set("sensor.test_fridge_temp", "9")
    await save(hass, home("flat", [symbol("fridge", "fridge", entities=["sensor.test_fridge_temp"])],
                          rules=[rule("warm-fridge", "fridge", "state", ">", 8, minutes=5)]))
    await _at(hass, freezer, timedelta(minutes=3))
    await _set(hass, "sensor.test_fridge_temp", "6")
    await _set(hass, "sensor.test_fridge_temp", "10")
    await _at(hass, freezer, timedelta(minutes=4))
    assert alerts.public("flat") == []
    await _at(hass, freezer, timedelta(minutes=1))
    assert _ids(alerts) == ["rule:warm-fridge"]

    # Unreadable for a while: the wait goes on from where it was.
    await _set(hass, "sensor.test_fridge_temp", "5")
    await _set(hass, "sensor.test_fridge_temp", "12")
    await _at(hass, freezer, timedelta(minutes=2))
    await _set(hass, "sensor.test_fridge_temp", "unknown")
    await _at(hass, freezer, timedelta(minutes=1))
    await _set(hass, "sensor.test_fridge_temp", "11")
    await _at(hass, freezer, timedelta(minutes=2))
    assert _ids(alerts) == ["rule:warm-fridge"]


async def test_rules_on_attributes_and_text(hass, alerts):
    hass.states.async_set("climate.test_air", "cool", {"current_temperature": 24})
    hass.states.async_set("sensor.test_washer", "Running")
    await save(hass, home("flat", [
        symbol("air", "ac", entities=["climate.test_air"],
               readings=[{"id": "state", "entity": "climate.test_air", "attribute": ""},
                         {"id": "temperature", "entity": "climate.test_air", "attribute": "current_temperature"}]),
        symbol("washer", "custom", entities=["sensor.test_washer"]),
    ], rules=[rule("hot", "air", "temperature", ">", 28), rule("washed", "washer", "state", "=", "finished", severity="info"),
              rule("off-rule", "washer", "state", "=", "running", on=False)]))
    assert alerts.public("flat") == []
    await _set(hass, "climate.test_air", "cool", {"current_temperature": 29})
    await _set(hass, "sensor.test_washer", "Finished")
    assert _ids(alerts) == ["rule:hot", "rule:washed"]
    # Listed by severity: warn before info.
    assert [alert["severity"] for alert in alerts.public("flat")] == ["warn", "info"]


async def test_on_and_off_are_read_from_the_state_source(hass, alerts, freezer):
    """A measured heater is on after 10 s above 10 W; an air conditioner in `cool` is on."""
    hass.states.async_set("sensor.test_heater_power", "0")
    hass.states.async_set("climate.test_air", "cool")
    await save(hass, home("flat", [
        symbol("heater", "custom", entities=["switch.test_heater"], state=source("measured", sensor="sensor.test_heater_power")),
        symbol("air", "ac", entities=["climate.test_air"]),
    ], rules=[rule("heater-on", "heater", "state", "=", "on", minutes=1, name="Left on"),
              rule("air-on", "air", "state", "=", "ON"), rule("air-off", "air", "state", "!=", "on")]))
    assert _ids(alerts) == ["rule:air-on"]
    start = dt_util.utcnow()
    await _set(hass, "sensor.test_heater_power", "450")
    # On from 10 s later; the minute counts from when the power went up.
    await _at(hass, freezer, timedelta(seconds=59))
    assert _ids(alerts) == ["rule:air-on"]
    await _at(hass, freezer, timedelta(seconds=1))
    assert _ids(alerts) == ["rule:air-on", "rule:heater-on"]
    assert alerts.public("flat")[1]["since"] == (start + timedelta(minutes=1)).isoformat()
    await _set(hass, "sensor.test_heater_power", "3")
    await _set(hass, "climate.test_air", "off")
    assert _ids(alerts) == ["rule:air-off"]


async def test_a_send_only_symbol_is_read_from_what_was_sent(hass, alerts):
    async_mock_service(hass, "test", "record")
    controls = hass.data[DATA_CONTROLS]
    await controls.async_save(None, {"name": "Test fan remote", "how": "ha", "buttons": [
        {"id": "on", "name": "On", "fn": "power.on", "service": "test.record", "data": {}},
        {"id": "off", "name": "Off", "fn": "power.off", "service": "test.record", "data": {}},
    ]})
    # Its entity's state is not read: what was last sent is.
    hass.states.async_set("fan.test_fan", "off")
    await save(hass, home("flat", [symbol("fan", "fan", entities=["fan.test_fan"], controls=["hm:test-fan-remote"], state=source("sendOnly"))],
                          rules=[rule("fan-on", "fan", "state", "=", "on")]))
    await controls.async_press("hm:test-fan-remote", "on", Context())
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _ids(alerts) == ["rule:fan-on"]
    await controls.async_press("hm:test-fan-remote", "off", Context())
    await hass.async_block_till_done(wait_background_tasks=True)
    assert _ids(alerts) == []


async def test_editing_rules_and_deleting_the_home(hass, alerts, hass_storage, freezer):
    hass.states.async_set("sensor.test_fridge_temp", "9")
    fridge = symbol("fridge", "fridge", entities=["sensor.test_fridge_temp"])
    await save(hass, home("flat", [fridge], rules=[rule("warm", "fridge", "state", ">", 8), rule("slow", "fridge", "state", ">", 8, minutes=10)]))
    assert _ids(alerts) == ["rule:warm"]
    await _at(hass, freezer, timedelta(minutes=6))
    seen = _events(alerts)
    # Renamed: the alert follows. A rule whose minutes changed counts them from when its reading changed.
    await save(hass, home("flat", [fridge], rules=[rule("warm", "fridge", "state", ">", 8, name="Too warm"),
                                                   rule("slow", "fridge", "state", ">", 8, minutes=11)]))
    assert [alert["name"] for alert in alerts.public("flat")] == ["Too warm"]
    await _at(hass, freezer, timedelta(minutes=4, seconds=59))
    assert _ids(alerts) == ["rule:warm"]
    await _at(hass, freezer, timedelta(seconds=1))
    assert _ids(alerts) == ["rule:warm", "rule:slow"]
    # Turned off: it ends.
    await save(hass, home("flat", [fridge], rules=[rule("warm", "fridge", "state", ">", 8, on=False)]))
    assert _ids(alerts) == []
    await save(hass, home("flat", [fridge], rules=[rule("warm", "fridge", "state", ">", 8)]))
    assert _ids(alerts) == ["rule:warm"]
    await delete(hass, "flat")
    await hass.async_block_till_done(wait_background_tasks=True)
    assert seen[-1] == ([], True)
    assert hass_storage["homemanager.alerts"]["data"] == {"homes": {}}


# —— telling the phones ——

async def test_a_rule_with_notify_tells_the_phones_once(hass, alerts, caplog):
    phone = async_mock_service(hass, "notify", "mobile_app_test_phone")
    tablet = async_mock_service(hass, "notify", "send_message")
    hass.states.async_set("notify.test_tablet", "unknown")
    hass.states.async_set("binary_sensor.test_door", "off")
    hass.states.async_set("sensor.test_fridge_temp", "4")
    await save(hass, home("flat", [symbol("door", "door", entities=["binary_sensor.test_door"], name="Back door"),
                                   symbol("fridge", "fridge", entities=["sensor.test_fridge_temp"])],
                          rules=[rule("open", "door", "state", "=", "on", notify=True, name="Open"),
                                 rule("warm", "fridge", "state", ">", 8)],
                          phones=["notify.mobile_app_test_phone", "notify.test_tablet", "notify.test_nowhere"], name="Test flat"))
    await _set(hass, "binary_sensor.test_door", "on")
    await _set(hass, "sensor.test_fridge_temp", "9")
    assert [call.data for call in phone] == [{"title": "Test flat", "message": "Back door: Open"}]
    assert [call.data for call in tablet] == [{"entity_id": "notify.test_tablet", "title": "Test flat", "message": "Back door: Open"}]
    assert "could not notify notify.test_nowhere" in caplog.text
    # Still on: nothing more. Off and on again: told again.
    await _set(hass, "binary_sensor.test_door", "on", {"changed": 1})
    assert len(phone) == 1
    await _set(hass, "binary_sensor.test_door", "off")
    await _set(hass, "binary_sensor.test_door", "on")
    assert len(phone) == 2


async def test_silenced_alerts_say_nothing_for_an_hour_even_after_a_restart(hass, setup_integration, hass_storage, freezer):
    phone = async_mock_service(hass, "notify", "mobile_app_test_phone")
    hass.states.async_set("binary_sensor.test_door", "on")
    await save(hass, home("flat", [symbol("door", "door", entities=["binary_sensor.test_door"])],
                          rules=[rule("open", "door", "state", "=", "on", notify=True)], phones=["notify.mobile_app_test_phone"]))
    await hass.async_block_till_done(wait_background_tasks=True)
    assert len(phone) == 1
    alerts = hass.data[DATA_ALERTS]
    until = await alerts.async_silence("flat", "rule:open")
    assert until == (dt_util.utcnow() + timedelta(hours=1)).isoformat()
    await hass.async_block_till_done(wait_background_tasks=True)
    assert hass_storage["homemanager.alerts"]["data"]["homes"]["flat"]["silenced"] == {"rule:open": until}

    alerts = await _restart(hass, setup_integration)
    assert alerts.public("flat")[0]["silenced_until"] == until
    # It ends and comes back while silenced: listed again, nobody told.
    await _set(hass, "binary_sensor.test_door", "off")
    await _set(hass, "binary_sensor.test_door", "on")
    assert [alert["silenced_until"] for alert in alerts.public("flat")] == [until]
    assert len(phone) == 1

    await _at(hass, freezer, timedelta(minutes=59, seconds=59))
    assert alerts.public("flat")[0]["silenced_until"] == until
    await _at(hass, freezer, timedelta(seconds=1))
    assert alerts.public("flat")[0]["silenced_until"] is None
    assert hass_storage["homemanager.alerts"]["data"]["homes"]["flat"]["silenced"] == {}
    await _set(hass, "binary_sensor.test_door", "off")
    await _set(hass, "binary_sensor.test_door", "on")
    assert len(phone) == 2

    # Silenced, then restarted after the hour: the silence is over.
    until = await alerts.async_silence("flat", "rule:open")
    await hass.async_block_till_done(wait_background_tasks=True)
    await hass.config_entries.async_unload(setup_integration.entry_id)
    freezer.tick(timedelta(hours=2))
    alerts = await _restart(hass, setup_integration)
    assert alerts.public("flat")[0]["silenced_until"] is None
    await alerts.async_silence("flat", "rule:open")
    await alerts.async_unsilence("flat", "rule:open")
    assert alerts.public("flat")[0]["silenced_until"] is None


async def test_active_alerts_survive_a_restart_and_end_once_their_reason_is_gone(hass, setup_integration, hass_storage):
    hass.states.async_set("sensor.test_fridge_temp", "9")
    hass.states.async_set("sensor.test_freezer_temp", "-2")
    await save(hass, home("flat", [symbol("fridge", "fridge", entities=["sensor.test_fridge_temp"]),
                                   symbol("freezer", "fridge", entities=["sensor.test_freezer_temp"])],
                          rules=[rule("warm", "fridge", "state", ">", 8), rule("thawing", "freezer", "state", ">", -5)]))
    await hass.services.async_call("homemanager", "raise_alert", {"name": "Garage open", "home": "flat"}, blocking=True)
    await hass.async_block_till_done(wait_background_tasks=True)
    alerts = hass.data[DATA_ALERTS]
    before = {alert["id"]: alert for alert in alerts.public("flat")}
    assert set(before) == {"rule:warm", "rule:thawing", "raised:garage-open"}

    await hass.config_entries.async_unload(setup_integration.entry_id)
    hass.states.async_set("sensor.test_fridge_temp", "5")
    hass.states.async_set("sensor.test_freezer_temp", "unavailable")
    alerts = await _restart(hass, setup_integration)
    # The fridge is cold again; the freezer cannot be read, so its alert stays as it was; the raised one stays.
    after = {alert["id"]: alert for alert in alerts.public("flat")}
    assert after == {key: before[key] for key in ("rule:thawing", "raised:garage-open")}
    assert set(hass_storage["homemanager.alerts"]["data"]["homes"]["flat"]["active"]) == {"rule:thawing", "raised:garage-open"}


async def test_an_unreadable_store_starts_empty(hass, bundle_dir, hass_storage):
    hass_storage["homemanager.alerts"] = {"version": 1, "minor_version": 1, "key": "homemanager.alerts", "data": {"homes": []}}
    from pytest_homeassistant_custom_component.common import MockConfigEntry  # noqa: PLC0415

    entry = MockConfigEntry(domain="homemanager", unique_id="homemanager")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    alerts = hass.data[DATA_ALERTS]
    assert alerts.active == {} and not alerts.writable


# —— alerts of automations ——

async def test_raise_alert_shows_an_alert_of_an_automation(hass, alerts):
    phone = async_mock_service(hass, "notify", "mobile_app_test_phone")
    await save(hass, home("flat", [symbol("gate", "door", entities=["binary_sensor.test_gate"])], phones=["notify.mobile_app_test_phone"]))
    await save(hass, home("cabin", [], name="Test cabin"))

    async def call(service, **data):
        await hass.services.async_call("homemanager", service, data, blocking=True)
        await hass.async_block_till_done(wait_background_tasks=True)

    await call("raise_alert", name="Gate left open", severity="crit", symbol="gate", notify=True)
    [alert] = alerts.public("flat")
    assert alert == {"id": "raised:gate-left-open", "kind": "raised", "name": "Gate left open", "severity": "crit", "symbol": "gate",
                     "rule": "", "node": "", "since": alert["since"], "silenced_until": None}
    assert alerts.public("cabin") == []
    assert [call.data["message"] for call in phone] == ["Gate left open"]
    # The same alert again: updated, not told twice, same since.
    await call("raise_alert", name="Gate left open", severity="warn", symbol="gate", notify=True)
    assert alerts.public("flat")[0] | {"severity": "crit"} == alert
    assert len(phone) == 1

    await call("raise_alert", name="Storm tonight", alert_id="storm", severity="info")
    assert _ids(alerts, "cabin") == ["raised:storm"]
    assert "raised:storm" in _ids(alerts, "flat")
    await call("clear_alert", alert_id="storm", home="cabin")
    assert _ids(alerts, "cabin") == []
    assert "raised:storm" in _ids(alerts, "flat")
    await call("clear_alert", alert_id="raised:storm")
    await call("clear_alert", alert_id="never-raised")
    assert _ids(alerts, "flat") == ["raised:gate-left-open"]

    for data, code in (({"name": "Ghost", "symbol": "ghost"}, "symbol_not_found"), ({"name": "Lost", "home": "nowhere"}, "home_not_found"),
                       ({"name": "Bad", "alert_id": "Not An Id"}, "invalid_alert")):
        with pytest.raises(ServiceValidationError, match=code):
            await hass.services.async_call("homemanager", "raise_alert", data, blocking=True)
    with pytest.raises(vol.Invalid):
        await hass.services.async_call("homemanager", "raise_alert", {"name": "Odd", "severity": "panic"}, blocking=True)
    with pytest.raises(vol.Invalid):
        await hass.services.async_call("homemanager", "raise_alert", {"severity": "warn"}, blocking=True)


async def test_raise_alert_with_no_home_yet(hass, alerts):
    with pytest.raises(ServiceValidationError, match="home_not_found"):
        await hass.services.async_call("homemanager", "raise_alert", {"name": "Anyone?"}, blocking=True)


async def test_a_home_shows_a_bounded_number_of_raised_alerts(hass, alerts):
    await save(hass, home("flat", []))
    for index in range(50):
        alerts.raise_alert("flat", f"Alert {index}", "info", "", None, False)
    alerts.raise_alert("flat", "Alert 7", "warn", "", None, False)
    with pytest.raises(Exception, match="at most 50"):
        alerts.raise_alert("flat", "One too many", "info", "", None, False)


# —— general alerts ——

async def test_an_infrastructure_symbol_offline_for_its_minutes(hass, alerts, freezer):
    hass.states.async_set("sensor.test_hub_signal", "-60")
    hass.states.async_set("binary_sensor.test_hub_link", "on")
    hub = symbol("hub", "custom", entities=["sensor.test_hub_signal", "binary_sensor.test_hub_link"], infra=True, name="Test hub")
    plain = symbol("lamp", "light", entities=["light.test_lamp"])
    await save(hass, home("flat", [hub, plain], offline=(True, 10)))
    await _set(hass, "sensor.test_hub_signal", "unavailable")
    await _at(hass, freezer, timedelta(minutes=20))
    assert alerts.public("flat") == []
    await _set(hass, "binary_sensor.test_hub_link", "unavailable")
    await _set(hass, "light.test_lamp", "unavailable")
    await _at(hass, freezer, timedelta(minutes=9, seconds=59))
    assert alerts.public("flat") == []
    await _at(hass, freezer, timedelta(seconds=1))
    [alert] = alerts.public("flat")
    assert alert | {"since": ""} == {"id": "offline:hub", "kind": "offline", "name": "Test hub", "severity": "warn", "symbol": "hub",
                                     "rule": "", "node": "", "since": "", "silenced_until": None}
    await _set(hass, "sensor.test_hub_signal", "-58")
    assert alerts.public("flat") == []
    # Turned off in the home: nothing is watched.
    await _set(hass, "sensor.test_hub_signal", "unavailable")
    await save(hass, home("flat", [hub, plain], offline=(False, 10)))
    await _at(hass, freezer, timedelta(minutes=30))
    assert alerts.public("flat") == []


async def test_an_esphome_node_offline_for_its_minutes(hass, ha_fake, setup_integration, freezer):
    alerts = hass.data[DATA_ALERTS]
    area = ar.async_get(hass).async_get_or_create("Test lab")
    devices = dr.async_get(hass)
    ir_entry = next(entry for entry in hass.config_entries.async_entries("esphome") if entry.data["device_name"] == "test-ir-node")
    device = next(iter(dr.async_entries_for_config_entry(devices, ir_entry.entry_id)))
    devices.async_update_device(device.id, area_id=area.id)
    lab = home("lab", [], offline=(True, 2), name="Test lab home")
    lab["spaces"] = [{"id": "bench", "name": "Bench", "icon": "sofa", "zone": [[[0, 0], [1, 0], [1, 1], [0, 1]]], "area": area.id}]
    await save(hass, lab)
    await save(hass, home("flat", [], offline=(True, 2)))
    await _at(hass, freezer, EQUIPMENT_CHECK)
    # The IR node's area is the lab's; the others are claimed by no home, so they are every home's.
    assert {node: sorted(homes) for node, homes in alerts.node_homes.items()} == {
        "test_ir_node": ["lab"], "test_rf_node": ["flat", "lab"], "test_combo_node": ["flat", "lab"]}

    await fake_call(hass, "set_online", node="test_ir_node", online=False)
    await fake_call(hass, "set_online", node="test_rf_node", online=False)
    await _at(hass, freezer, EQUIPMENT_CHECK)
    await _at(hass, freezer, timedelta(minutes=1, seconds=30))
    assert alerts.public("lab") == []
    await _at(hass, freezer, EQUIPMENT_CHECK)
    assert _ids(alerts, "lab") == ["offline-node:test_ir_node", "offline-node:test_rf_node"]
    assert _ids(alerts, "flat") == ["offline-node:test_rf_node"]
    alert = alerts.public("flat")[0]
    assert (alert["kind"], alert["node"], alert["symbol"]) == ("offline", "test_rf_node", "")
    assert alert["name"] == next(iter(dr.async_entries_for_config_entry(devices, next(
        entry.entry_id for entry in hass.config_entries.async_entries("esphome") if entry.data["device_name"] == "test-rf-node")))).name

    await fake_call(hass, "set_online", node="test_rf_node", online=True)
    await _at(hass, freezer, EQUIPMENT_CHECK)
    assert _ids(alerts, "flat") == []
    assert _ids(alerts, "lab") == ["offline-node:test_ir_node"]


async def test_a_low_battery(hass, alerts):
    hass.states.async_set("sensor.test_door_battery", "40")
    hass.states.async_set("sensor.test_door_battery_2", "40")
    hass.states.async_set("sensor.test_door_voltage", "1")
    entities = ["binary_sensor.test_door", "sensor.test_door_battery", "sensor.test_door_battery_2", "sensor.test_door_voltage"]
    door = symbol("door", "door", entities=entities,
                  readings=[{"id": "state", "entity": entities[0], "attribute": ""},
                            {"id": "battery", "entity": entities[1], "attribute": ""},
                            {"id": "battery_2", "entity": entities[2], "attribute": ""},
                            {"id": "battery_voltage", "entity": entities[3], "attribute": ""}])
    await save(hass, home("flat", [door], battery=(True, 15)))
    await _set(hass, "sensor.test_door_battery", "14")
    assert _ids(alerts) == ["battery:door:battery"]
    await _set(hass, "sensor.test_door_battery", "15")
    assert _ids(alerts) == []
    await _set(hass, "sensor.test_door_battery_2", "3")
    assert _ids(alerts) == ["battery:door:battery_2"]


# —— websocket ——

async def test_websocket_lists_each_change_and_takes_silence_and_dismiss(hass, alerts, hass_ws_client, freezer):
    hass.states.async_set("binary_sensor.test_door", "off")
    await save(hass, home("flat", [symbol("door", "door", entities=["binary_sensor.test_door"])],
                          rules=[rule("open", "door", "state", "=", "on")]))
    client = await hass_ws_client(hass)

    async def ask(message_type, **fields):
        await client.send_json_auto_id({"type": message_type, **fields})
        return await client.receive_json()

    subscribed = await ask("homemanager/alerts/subscribe", home_id="flat")
    assert subscribed["success"]
    assert (await client.receive_json())["event"] == {"home_id": "flat", "deleted": False, "alerts": []}
    await _set(hass, "binary_sensor.test_door", "on")
    [alert] = (await client.receive_json())["event"]["alerts"]
    assert alert["id"] == "rule:open"

    async def change(message_type, **fields):
        """The answer and the new list, which comes first."""
        await client.send_json_auto_id({"type": message_type, **fields})
        first, second = await client.receive_json(), await client.receive_json()
        return (second, first) if first["type"] == "event" else (first, second)

    silenced, event = await change("homemanager/alerts/silence", home_id="flat", alert_id="rule:open")
    assert silenced["result"] == {"silenced_until": (dt_util.utcnow() + timedelta(hours=1)).isoformat()}
    assert event["event"]["alerts"][0]["silenced_until"] == silenced["result"]["silenced_until"]
    unsilenced, event = await change("homemanager/alerts/unsilence", home_id="flat", alert_id="rule:open")
    assert unsilenced["success"] and event["event"]["alerts"][0]["silenced_until"] is None
    for message_type, code in (("unsilence", "unknown_alert"), ("dismiss", "not_dismissable")):
        answer = await ask(f"homemanager/alerts/{message_type}", home_id="flat", alert_id="rule:open")
        assert answer["error"]["code"] == code
    assert (await ask("homemanager/alerts/silence", home_id="flat", alert_id="rule:nothing"))["error"]["code"] == "unknown_alert"
    assert (await ask("homemanager/alerts/silence", home_id="nowhere", alert_id="rule:open"))["error"]["code"] == "home_not_found"
    assert (await ask("homemanager/alerts/subscribe", home_id="nowhere"))["error"]["code"] == "home_not_found"

    alerts.raise_alert("flat", "Gate left open", "info", "", None, False)
    assert len((await client.receive_json())["event"]["alerts"]) == 2
    dismissed, event = await change("homemanager/alerts/dismiss", home_id="flat", alert_id="raised:gate-left-open")
    assert dismissed["success"] and [item["id"] for item in event["event"]["alerts"]] == ["rule:open"]

    await delete(hass, "flat")
    assert (await client.receive_json())["event"] == {"home_id": "flat", "deleted": True, "alerts": []}


async def test_a_silence_asked_from_the_app_outlives_a_reload_and_ends_by_itself(hass, setup_integration, hass_ws_client, freezer):
    hass.states.async_set("binary_sensor.test_door", "on")
    await save(hass, home("flat", [symbol("door", "door", entities=["binary_sensor.test_door"])],
                          rules=[rule("open", "door", "state", "=", "on")]))
    await hass.async_block_till_done(wait_background_tasks=True)
    client = await hass_ws_client(hass)

    async def ask(message_type, **fields):
        await client.send_json_auto_id({"type": f"homemanager/alerts/{message_type}", "home_id": "flat", **fields})
        return await client.receive_json()

    async def silences():
        """What the next event says of each alert."""
        return {alert["id"]: alert["silenced_until"] for alert in (await client.receive_json())["event"]["alerts"]}

    assert (await ask("subscribe"))["success"]
    assert await silences() == {"rule:open": None}
    until = (dt_util.utcnow() + timedelta(hours=1)).isoformat()
    listed = await ask("silence", alert_id="rule:open")
    assert listed["event"]["alerts"][0]["silenced_until"] == until, "the list comes before the answer"
    assert (await client.receive_json())["result"] == {"silenced_until": until}

    # HomeManager is reloaded with the app open: it says so, and nothing is known until it is asked again.
    assert await hass.config_entries.async_unload(setup_integration.entry_id)
    assert (await ask("subscribe")).get("event") == {"home_id": "flat", "closed": True}, "said before anything else"
    assert (await client.receive_json())["error"]["code"] == "not_loaded"
    assert (await ask("silence", alert_id="rule:open"))["error"]["code"] == "not_loaded"
    assert await hass.config_entries.async_setup(setup_integration.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert (await ask("subscribe"))["success"]
    assert await silences() == {"rule:open": until}

    await _at(hass, freezer, timedelta(minutes=59, seconds=59))
    assert hass.data[DATA_ALERTS].public("flat")[0]["silenced_until"] == until
    await _at(hass, freezer, timedelta(seconds=1))
    assert await silences() == {"rule:open": None}


async def test_websocket_readers_only(hass, setup_integration, hass_ws_client, hass_read_only_access_token):
    await save(hass, home("flat", []))
    client = await hass_ws_client(hass, hass_read_only_access_token)
    for message_type, fields in (("subscribe", {}), ("silence", {"alert_id": "rule:x"}), ("unsilence", {"alert_id": "rule:x"}),
                                 ("dismiss", {"alert_id": "raised:x"})):
        await client.send_json_auto_id({"type": f"homemanager/alerts/{message_type}", "home_id": "flat", **fields})
        assert (await client.receive_json())["error"]["code"] == "unauthorized"


async def test_alerts_keep_going_with_no_one_subscribed(hass, alerts):
    """The app is closed: nobody subscribes, and the rules are still watched."""
    hass.states.async_set("binary_sensor.test_door", "off")
    await save(hass, home("flat", [symbol("door", "door", entities=["binary_sensor.test_door"])], rules=[rule("open", "door", "state", "=", "on")]))
    assert not alerts._listeners  # noqa: SLF001
    await _set(hass, "binary_sensor.test_door", "on")
    assert _ids(alerts) == ["rule:open"]
