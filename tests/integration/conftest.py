"""Fixtures. All data is synthetic; no household plan or entity appears here."""

import asyncio
from pathlib import Path

import pytest

from homeassistant.helpers.storage import Store
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.homemanager.const import DOMAIN

# The test integrations of tests/ha_fake (hm_fake, fake ESPHome and Roborock).
from .ha_fake_support import ha_fake, ha_fake_config, ha_fake_path  # noqa: F401

PLAN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect id="room-studio" width="50" height="80"/></svg>'


def configuration(plan: str = PLAN, label: str = "Studio") -> dict:
    return {
        "schemaVersion": 2,
        "rooms": [{"id": "studio", "label": label}],
        "catalog": {"schemaVersion": 2, "devices": []},
        "architecture": {"format": "svg", "content": plan},
        "actions": {},
        "panels": {},
        "stateSources": {},
        "commandTtlSeconds": 30,
    }


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture
def bundle_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A synthetic frontend bundle; the real one is produced by `npm run build`."""
    directory = tmp_path / "frontend"
    directory.mkdir()
    (directory / "homemanager.js").write_text("customElements.define('homemanager-test', class extends HTMLElement {});", encoding="utf-8")
    (directory / "homemanager-app.js").write_text("customElements.define('homemanager-app', class extends HTMLElement {});", encoding="utf-8")
    monkeypatch.setattr("custom_components.homemanager.FRONTEND_DIR", directory)
    return directory


@pytest.fixture
async def setup_integration(hass, bundle_dir):
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


class SlowDisk:
    """Every storage write takes a moment, as on a real disk. `together` sends two requests at the same time, the
    second one while the first is still being written: what a lock is for."""

    def __init__(self) -> None:
        self.writing = asyncio.Event()
        self.fail_next: set[str] = set()

    async def together(self, first, second):
        """The answers to two `(client, message)` requests; the first one reaches the server first."""
        self.writing.clear()

        async def ask(client, message, wait: bool):
            if wait:
                await asyncio.wait_for(self.writing.wait(), 5)
            await client.send_json_auto_id(message)
            return await client.receive_json()

        return await asyncio.gather(ask(*first, False), ask(*second, True))


@pytest.fixture
def slow_disk(monkeypatch: pytest.MonkeyPatch) -> SlowDisk:
    disk = SlowDisk()
    original = Store.async_save

    async def async_save(self, data):
        disk.writing.set()
        await asyncio.sleep(0.02)
        if self.key in disk.fail_next:
            disk.fail_next.discard(self.key)
            raise OSError("synthetic disk failure")
        await original(self, data)

    monkeypatch.setattr(Store, "async_save", async_save)
    return disk
