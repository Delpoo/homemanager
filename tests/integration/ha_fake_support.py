"""Loads the test integrations of tests/ha_fake (hm_fake and its `esphome`
and `roborock` stand-ins) in the in-process `hass`, from where they live.

`custom_components` is a namespace package; for the test it also searches
tests/ha_fake, so Home Assistant finds those integrations as custom ones,
next to HomeManager, without copying them anywhere.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator, Callable, Generator
from pathlib import Path
from typing import Any

import pytest

from homeassistant import loader
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

FAKE_DIR = Path(__file__).resolve().parents[1] / "ha_fake"
FAKE_DOMAINS = ("hm_fake", "esphome", "roborock")


@pytest.fixture
def ha_fake_path(hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch) -> Generator[Path]:
    import custom_components  # noqa: PLC0415 - the namespace package of the repository

    monkeypatch.setattr(custom_components, "__path__", [*custom_components.__path__, str(FAKE_DIR)])
    hass.data.pop(loader.DATA_CUSTOM_COMPONENTS, None)
    for domain in FAKE_DOMAINS:
        hass.data.get(loader.DATA_INTEGRATIONS, {}).pop(domain, None)
    yield FAKE_DIR
    from custom_components.hm_fake import native_api  # noqa: PLC0415

    native_api.remove_stubs()


@pytest.fixture
def ha_fake_config() -> dict[str, Any] | None:
    """`hm_fake:` configuration; None is the standard world. Override per test."""
    return None


@pytest.fixture
async def ha_fake(hass: HomeAssistant, ha_fake_path: Path, ha_fake_config: dict[str, Any] | None) -> AsyncGenerator[Any]:
    """hm_fake set up; yields its hub (records, nodes, sensors)."""
    assert await async_setup_component(hass, "hm_fake", {"hm_fake": ha_fake_config})
    await hass.async_block_till_done()
    yield hass.data["hm_fake"]


async def fake_call(hass: HomeAssistant, service: str, **data: Any) -> Any:
    """Calls an hm_fake service; returns its response when it has one."""
    wants_response = service in ("sent", "status", "capture", "churn", "discover")
    return await hass.services.async_call("hm_fake", service, data, blocking=True, return_response=wants_response)


async def until(check: Callable[[], Any], hass: HomeAssistant, tries: int = 50) -> Any:
    """Yields to the loop until `check()` is truthy."""
    for _ in range(tries):
        if result := check():
            return result
        await asyncio.sleep(0)
        await hass.async_block_till_done()
    raise AssertionError("condition not met")
