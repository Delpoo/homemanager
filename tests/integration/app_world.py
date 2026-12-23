"""Builders of invented homes of the new program for the server's tests (state_source.py, alerts.py, timers.py).

Symbols start from the first symbol of their type in tests/fixtures/world-demo.json, so they keep every field the
schema asks for, and drop what points elsewhere (side pieces, data items, own panels, gestures).
"""

from __future__ import annotations

from copy import deepcopy
import json
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant

from custom_components.homemanager.const import DOMAIN

FIXTURES = Path(__file__).parents[1] / "fixtures"
DEMO = json.loads((FIXTURES / "world-demo.json").read_text(encoding="utf-8"))
MINIMAL = json.loads((FIXTURES / "app-schema" / "valid" / "minimal.json").read_text(encoding="utf-8"))
PLAIN_GESTURE = {"do": "", "path": "", "url": "", "mobile": "", "fallback": "more-info", "control": "", "piece": "", "options": []}


def source(reading_type: str = "reported", entity: str = "", attribute: str = "", sensor: str = "", threshold: float = 10) -> dict[str, Any]:
    return {"entity": entity, "attribute": attribute, "readingType": reading_type, "sensor": sensor, "threshold": threshold}


def symbol(symbol_id: str, kind: str = "custom", *, entities: list[str] | None = None, controls: list[str] | None = None,
           state: dict[str, Any] | None = None, readings: list[dict[str, str]] | None = None, infra: bool = False,
           name: str | None = None) -> dict[str, Any]:
    """A symbol of a type, with its entities, controls, readings and state source. Readings default to `state`
    on the main entity."""
    base = deepcopy(next(item for item in DEMO["symbols"] if item["type"] == kind))
    entities = list(entities or [])
    controls = list(controls or [])
    if readings is None:
        readings = [{"id": "state", "entity": entities[0], "attribute": ""}] if entities else []
    return {
        **base, "id": symbol_id, "name": name or symbol_id.replace("-", " ").title(), "space": "", "infra": infra,
        "panel": "", "entities": entities, "haDevices": [], "controls": controls,
        "standalone": not entities and not controls, "readings": readings,
        "stateSource": state or (source("reported", entities[0]) if entities else source("sendOnly")),
        "data": [], "pieces": [], "gestures": {"tap": dict(PLAIN_GESTURE), "hold": dict(PLAIN_GESTURE)},
    }


def rule(rule_id: str, symbol_id: str, reading: str, op: str, value: Any, *, minutes: int = 0, severity: str = "warn",
         notify: bool = False, on: bool = True, name: str | None = None) -> dict[str, Any]:
    return {"id": rule_id, "symbol": symbol_id, "name": name or rule_id.replace("-", " ").capitalize(), "source": {"reading": reading},
            "op": op, "value": value, "minutes": minutes, "severity": severity, "notify": notify, "on": on}


def home(home_id: str = "flat", symbols: list[dict[str, Any]] | None = None, *, rules: list[dict[str, Any]] | None = None,
         phones: list[str] | None = None, offline: tuple[bool, int] = (False, 10), battery: tuple[bool, int] = (False, 15),
         name: str = "Test flat") -> dict[str, Any]:
    doc = deepcopy(MINIMAL)
    doc.update(id=home_id, name=name, symbols=list(symbols or []))
    doc["alerts"] = {
        "general": {"offline": {"on": offline[0], "minutes": offline[1]}, "battery": {"on": battery[0], "below": battery[1]}},
        "phones": list(phones or []), "rules": list(rules or []),
    }
    return doc


async def save(hass: HomeAssistant, doc: dict[str, Any]) -> None:
    """Creates or replaces a home through the store, with every check a save from the app gets."""
    homes = hass.data[DOMAIN].app
    current = homes.homes.get(doc["id"])
    await homes.async_save(doc["id"], current.revision if current else None, doc, None)
    await hass.async_block_till_done()


async def delete(hass: HomeAssistant, home_id: str) -> None:
    homes = hass.data[DOMAIN].app
    await homes.async_delete(home_id, homes.homes[home_id].revision)
    await hass.async_block_till_done()
