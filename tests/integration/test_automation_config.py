"""What the interface's automation editor relies on: Home Assistant's own API for `automations.yaml`. Synthetic only."""
import asyncio
import json
from pathlib import Path

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util.yaml import load_yaml

URL = "/api/config/automation/config/homemanager_1767261600000"
IDENT = "homemanager_1767261600000"
# What the editor writes for each kind of trigger, condition and action it has (src/hm-ui/model/automation-draft.ts).
WRITTEN = json.loads((Path(__file__).parents[1] / "fixtures/automation-drafts.json").read_text(encoding="utf-8"))
del WRITTEN["about"]
CONFIG = {
    "id": IDENT,
    "alias": "Synthetic: noche",
    "mode": "single",
    "triggers": [
        {"trigger": "time", "at": "07:00:00", "id": "hora_1"},
        {"trigger": "sun", "event": "sunset", "offset": "-00:30:00"},
        {"trigger": "state", "entity_id": "binary_sensor.synthetic_door", "to": "on", "for": {"minutes": 5}},
        {"trigger": "numeric_state", "entity_id": "sensor.synthetic_temperature", "above": 28.5, "for": {"minutes": 10}},
    ],
    "conditions": [
        {"condition": "or", "conditions": [
            {"condition": "not", "conditions": [{"condition": "trigger", "id": "hora_1"}]},
            {"condition": "time", "weekday": ["mon", "tue"]},
        ]},
        {"condition": "state", "entity_id": "binary_sensor.synthetic_door", "state": "off", "for": {"minutes": 1}},
        {"condition": "numeric_state", "entity_id": "sensor.synthetic_temperature", "below": 30},
        {"condition": "time", "after": "08:00:00", "before": "23:00:00", "weekday": ["sun", "sat"]},
        {"condition": "state", "entity_id": "sun.sun", "state": "below_horizon"},
        {"condition": "or", "conditions": []},
    ],
    "actions": [
        {"action": "light.turn_on", "target": {"entity_id": "light.synthetic"}, "data": {"brightness_pct": 80}},
        {"action": "media_player.volume_set", "target": {"entity_id": "media_player.synthetic"},
         "data": {"volume_level": 0.2}},
        {"action": "button.press", "target": {"entity_id": "button.synthetic_power"}},
        {"action": "persistent_notification.create",
         "data": {"notification_id": f"homemanager:alert:{IDENT}", "message": "on"}},
        {"delay": {"minutes": 5}},
        {"if": [{"condition": "and", "conditions": []}],
         "then": [{"action": "light.turn_off", "target": {"entity_id": "light.synthetic"}}],
         "else": [{"delay": {"minutes": 1}}]},
    ],
}


@pytest.fixture
async def home(hass: HomeAssistant, tmp_path: Path, setup_integration) -> Path:
    """An invented configuration folder, whose automations are where Home Assistant's own editor keeps them."""
    (tmp_path / "configuration.yaml").write_text("automation: !include automations.yaml\n", encoding="utf-8")
    file = tmp_path / "automations.yaml"
    file.write_text("- id: other\n  alias: Other\n  triggers: []\n  actions: []\n", encoding="utf-8")
    hass.config.config_dir = str(tmp_path)
    assert await async_setup_component(hass, "automation", {"automation": load_yaml(str(file))})
    assert await async_setup_component(hass, "config", {})
    await hass.async_block_till_done()
    return file


async def _until(ready) -> None:
    async with asyncio.timeout(5):
        while not ready():
            await asyncio.sleep(0)


async def test_an_automation_is_created_read_changed_and_deleted_in_its_file(hass, home, hass_client):
    client = await hass_client()
    assert (await client.get(URL)).status == 404, "there is none: a new one goes over nobody's"

    answer = await client.post(URL, json=CONFIG)
    assert (answer.status, await answer.json()) == (200, {"result": "ok"})
    # what is read back is the file, and it is the same that was sent: the editor compares them
    assert await (await client.get(URL)).json() == CONFIG
    assert load_yaml(str(home))[1] == CONFIG
    await _until(lambda: hass.states.get("automation.synthetic_noche"))
    state = hass.states.get("automation.synthetic_noche")
    assert (state.state, state.attributes["id"]) == ("on", IDENT), "a new one is active as soon as it is saved"

    # a new name keeps its entity, and with it its button in Now
    renamed = {**CONFIG, "alias": "Synthetic: other name", "description": "kept"}
    assert (await client.post(URL, json=renamed)).status == 200
    await _until(lambda: hass.states.get("automation.synthetic_noche").attributes["friendly_name"] == renamed["alias"])
    assert await (await client.get(URL)).json() == renamed

    # one that is paused stays paused when it is changed
    await hass.services.async_call("automation", "turn_off", {"entity_id": "automation.synthetic_noche"}, blocking=True)
    assert (await client.post(URL, json=CONFIG)).status == 200
    await _until(lambda: hass.states.get("automation.synthetic_noche").attributes["friendly_name"] == CONFIG["alias"])
    await hass.async_block_till_done()
    assert hass.states.get("automation.synthetic_noche").state == "off"

    assert (await client.delete(URL)).status == 200
    await _until(lambda: hass.states.get("automation.synthetic_noche") is None)
    assert er.async_get(hass).async_get("automation.synthetic_noche") is None
    assert (await client.get(URL)).status == 404
    assert [item["id"] for item in load_yaml(str(home))] == ["other"], "nobody else's is touched"
    assert hass.states.get("automation.other")


@pytest.mark.parametrize("name", WRITTEN)
async def test_what_the_editor_writes_is_taken_as_it_is(hass, home, hass_client, name):
    client = await hass_client()
    config = {"id": IDENT, "alias": f"Synthetic: {name}", "mode": "single", **WRITTEN[name]["config"]}
    answer = await client.post(URL, json=config)
    assert answer.status == 200, await answer.json()
    assert await (await client.get(URL)).json() == config
    ours = lambda: [s for s in hass.states.async_all("automation") if s.attributes.get("id") == IDENT]
    await _until(ours)
    assert ours()[0].state == "on", "it is active: Home Assistant found nothing wrong in it"
    # an active one keeps the timers of its hours running after the test
    assert (await client.delete(URL)).status == 200
    await _until(lambda: not ours())


async def test_one_that_home_assistant_does_not_take_is_not_stored(hass, home, hass_client):
    client = await hass_client()
    before = home.read_text(encoding="utf-8")
    for wrong in (
        {"triggers": [{"trigger": "state", "entity_id": "", "to": "on"}]},
        {"triggers": [{"trigger": "time", "at": ":00"}]},
        {"actions": [{"action": "", "data": {"message": ""}}]},
        {"actions": [{"action": "button.press", "target": {"entity_id": ""}}]},
    ):
        answer = await client.post(URL, json={**CONFIG, **wrong})
        assert answer.status == 400 and "Message malformed" in (await answer.json())["message"], wrong
    assert home.read_text(encoding="utf-8") == before


async def test_only_an_administrator_reads_and_writes_them(hass, home, hass_client, hass_read_only_access_token):
    client = await hass_client(hass_read_only_access_token)
    before = home.read_text(encoding="utf-8")
    assert (await client.get(URL)).status == 401
    assert (await client.post(URL, json=CONFIG)).status == 401
    assert (await client.delete("/api/config/automation/config/other")).status == 401
    assert home.read_text(encoding="utf-8") == before
