"""Shared state of the fakes: what was sent, the nodes, robots and sensors."""

from __future__ import annotations

from collections.abc import Callable
from functools import partial
import json
from typing import TYPE_CHECKING, Any

from homeassistant.const import EVENT_CALL_SERVICE, EVENT_HOMEASSISTANT_STOP
from homeassistant.core import Event, HassJob, HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .const import DEFAULT_RECORDED_DOMAINS, DOMAIN, EVENT_SENT, MAX_RECORDS

if TYPE_CHECKING:
    from .esphome_fake import FakeNode
    from .sensor import FakeValueSensor


def _plain(value: Any) -> Any:
    """A JSON-safe copy: records go out in events and service responses."""
    return json.loads(json.dumps(value, default=str))


class Hub:
    """One per Home Assistant instance, in `hass.data["hm_fake"]`."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.records: list[dict[str, Any]] = []
        self._seq = 0
        self.nodes: dict[str, FakeNode] = {}
        # Robot name (slug) -> roborock config entry id.
        self.robots: dict[str, str] = {}
        self.sensors: dict[str, FakeValueSensor] = {}
        self.recorded_domains: set[str] = set(DEFAULT_RECORDED_DOMAINS)
        self.reactions: list[dict[str, Any]] = []
        self._timers: set[Callable[[], None]] = set()
        hass.bus.async_listen(EVENT_CALL_SERVICE, self._service_called)
        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, self._stop)

    # Records -------------------------------------------------------------

    @callback
    def record(self, kind: str, **fields: Any) -> dict[str, Any]:
        self._seq += 1
        entry = _plain({"seq": self._seq, "at": dt_util.utcnow().isoformat(timespec="milliseconds"), "kind": kind, **fields})
        self.records.append(entry)
        del self.records[:-MAX_RECORDS]
        self.hass.bus.async_fire(EVENT_SENT, entry)
        self._react(entry)
        return entry

    def sent(self, kind: str | None = None, node: str | None = None) -> list[dict[str, Any]]:
        node_id = self.node(node).node_id if node else None
        return [entry for entry in self.records if (kind is None or entry["kind"] == kind) and (node_id is None or entry.get("node") == node_id)]

    @callback
    def _service_called(self, event: Event) -> None:
        domain = event.data.get("domain")
        if domain not in self.recorded_domains:
            return
        self.record("service", service=f"{domain}.{event.data.get('service')}", data=dict(event.data.get("service_data") or {}),
                    user_id=event.context.user_id)

    # Lookups --------------------------------------------------------------

    def node(self, name: str) -> FakeNode:
        node = self.nodes.get(str(name).replace("-", "_"))
        if node is None:
            raise ServiceValidationError(f"hm_fake has no ESPHome node {name!r}")
        return node

    def sensor(self, entity_id: str) -> FakeValueSensor:
        sensor = self.sensors.get(entity_id)
        if sensor is None:
            raise ServiceValidationError(f"{entity_id} is not an hm_fake sensor")
        return sensor

    # Reactions: "when something is sent, a sensor answers" ---------------

    def add_reaction(self, reaction: dict[str, Any]) -> None:
        self.reactions.append(reaction)

    @callback
    def _react(self, entry: dict[str, Any]) -> None:
        for reaction in list(self.reactions):
            if reaction.get("kind") and entry["kind"] != reaction["kind"]:
                continue
            if reaction.get("node") and entry.get("node") != str(reaction["node"]).replace("-", "_"):
                continue
            if reaction.get("once", True):
                self.reactions.remove(reaction)
            self._later(reaction.get("delay", 0), partial(self._apply_reaction, reaction))

    @callback
    def _apply_reaction(self, reaction: dict[str, Any], *_: Any) -> None:
        if sensor := self.sensors.get(reaction["entity_id"]):
            sensor.set_value(reaction.get("value"), None)

    def _later(self, delay: float, action: Callable[..., None]) -> None:
        cancel: Callable[[], None] | None = None

        @callback
        def run(now: Any) -> None:
            self._timers.discard(cancel)
            action(now)

        cancel = async_call_later(self.hass, delay, HassJob(run, cancel_on_shutdown=True))
        self._timers.add(cancel)

    @callback
    def _stop(self, _: Event) -> None:
        for cancel in list(self._timers):
            cancel()
        self._timers.clear()


@callback
def get_hub(hass: HomeAssistant) -> Hub:
    hub = hass.data.get(DOMAIN)
    if hub is None:
        hub = hass.data[DOMAIN] = Hub(hass)
    return hub
