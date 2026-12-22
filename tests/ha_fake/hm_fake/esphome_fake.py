"""Fake ESPHome nodes with IR and RF emitters and receivers.

Each node is a config entry of domain `esphome`, owned by the `esphome`
stand-in integration next to this folder. What HomeManager looks at is there:

- RF (HomeManager RF package): the device actions
  `esphome.<node>_homemanager_rf_send(code, protocol, pulse_length, repeats,
  wait_us)` and `esphome.<node>_homemanager_rf_capture(seconds)`; while a
  capture window is open, receptions arrive as `esphome.homemanager_rf_raw`
  events with the node's device id and the raw timings.
- IR (native IR proxy): `entry.runtime_data` with `available`, `device_info`,
  `info[InfraredInfo]`, `client` (`subscribe_infrared_rf_receive`,
  `infrared_rf_transmit_raw_timings`) and `disconnect_callbacks`, plus the
  `infrared` entities in the entity registry.
- The device in the device registry (name, MAC connection, configuration URL).

A node that goes offline behaves like a disconnected ESPHome device: its entry
stays loaded and its actions stay registered, but calling them fails, the
native client refuses, `runtime_data.available` is False, the disconnect
callbacks run and its entities become unavailable.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
import hashlib
import sys
import time
from typing import Any
import zlib

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv, device_registry as dr, entity_registry as er
from homeassistant.helpers.service import async_set_service_schema
from homeassistant.util import dt as dt_util

from . import native_api
from .const import (
    ESPHOME,
    RF_CAPTURE_ACTION,
    RF_MAX_TIMINGS,
    RF_MAX_WINDOW_SECONDS,
    RF_MIN_TIMINGS,
    RF_PROTOCOLS,
    RF_RAW_EVENT,
    RF_SEND_ACTION,
)
from .hub import Hub, get_hub

RF_SEND_SCHEMA = vol.Schema(
    {
        vol.Required("code"): cv.string,
        vol.Required("protocol"): vol.Coerce(int),
        vol.Required("pulse_length"): vol.Coerce(int),
        vol.Required("repeats"): vol.Coerce(int),
        vol.Required("wait_us"): vol.Coerce(int),
    }
)
RF_CAPTURE_SCHEMA = vol.Schema({vol.Required("seconds"): vol.Coerce(int)})
# Field descriptions as ESPHome publishes them for a device action.
_STRING = {"example": "Example text", "selector": {"text": None}}
_INT = {"example": "42", "selector": {"number": {"mode": "box"}}}
RF_FIELDS = {
    RF_SEND_ACTION: {"code": _STRING, "protocol": _INT, "pulse_length": _INT, "repeats": _INT, "wait_us": _INT},
    RF_CAPTURE_ACTION: {"seconds": _INT},
}


def node_mac(name: str) -> str:
    """A locally administered MAC derived from the node name."""
    digest = hashlib.sha1(name.encode()).digest()
    return ":".join(f"{byte:02x}" for byte in (0x02, 0x00, 0x00, *digest[:3]))


def node_host(name: str) -> str:
    """An address of the documentation range (TEST-NET-1) derived from the name."""
    return f"192.0.2.{10 + hashlib.sha1(name.encode()).digest()[3] % 200}"


def rf_timings(code: str, protocol: int, pulse_length: int, repeats: int, wait_us: int = 0) -> list[int]:
    """What a receiver hears from the package's transmission: per frame the
    sync (one pulse high, `sync` pulses low), then each bit; a zero is (1, one)
    and a one is (one, 1). Frames are separated by `wait_us` more of silence.
    The reception ends with the next mark, as receivers end at idle."""
    one, sync = RF_PROTOCOLS[protocol]
    frame = [pulse_length, -sync * pulse_length]
    for bit in code:
        frame += [one * pulse_length, -pulse_length] if bit == "1" else [pulse_length, -one * pulse_length]
    timings: list[int] = []
    for index in range(max(1, repeats)):
        timings += frame
        if index + 1 < repeats:
            timings[-1] -= wait_us
    return [*timings, pulse_length]


def rf_reject_reason(data: dict[str, Any]) -> str | None:
    """The package's own checks: a rejected send is logged and dropped."""
    code, pulse = str(data["code"]), int(data["pulse_length"])
    if not code or len(code) > 64 or pulse < 50 or pulse > 2000:
        return "invalid code or pulse length"
    if int(data["protocol"]) not in RF_PROTOCOLS:
        return "unsupported protocol"
    if set(code) - {"0", "1"}:
        return "code must be binary"
    return None


@dataclass(frozen=True)
class IrSpec:
    object_id: str
    name: str
    key: int
    capability: int  # native_api.InfraredCapability value


@dataclass(frozen=True)
class FakeDeviceInfo:
    """The attributes of aioesphomeapi's DeviceInfo that are read."""

    name: str
    friendly_name: str
    mac_address: str
    manufacturer: str = "Espressif"
    model: str = "hm_fake node"
    esphome_version: str = "2026.10.0"
    webserver_port: int = 80


class FakeApiClient:
    """The two native API calls the IR proxy makes."""

    def __init__(self, node: FakeNode) -> None:
        self._node = node

    def subscribe_infrared_rf_receive(self, on_receive: Callable[[Any], None]) -> Callable[[], None]:
        self._node.require_api()
        self._node.ir_listeners.add(on_receive)
        return lambda: self._node.ir_listeners.discard(on_receive)

    def infrared_rf_transmit_raw_timings(self, key: int, carrier_frequency: int, timings: list[int],
                                         repeat_count: int = 1, device_id: int = 0) -> None:
        self._node.require_api()
        self._node.transmit_ir(key, carrier_frequency, list(timings), repeat_count, device_id)


class FakeRuntime:
    """What an ESPHome entry keeps in `runtime_data`, as far as HomeManager reads it."""

    def __init__(self, node: FakeNode) -> None:
        self._node = node
        self.client = FakeApiClient(node)
        self.disconnect_callbacks: set[Callable[[], None]] = set()
        self.device_info = FakeDeviceInfo(node.name, node.friendly_name, node.mac.upper())

    @property
    def available(self) -> bool:
        return self._node.online

    @property
    def info(self) -> dict[type, dict[tuple[int, int], Any]]:
        # Built on each read with the classes HomeManager imports right now.
        api = native_api.ensure()
        return {api.InfraredInfo: {(0, spec.key): self._node.ir_info(api, spec) for spec in self._node.ir_specs}}


class FakeNode:
    def __init__(self, hass: HomeAssistant, hub: Hub, entry: ConfigEntry) -> None:
        data = entry.data
        self.hass = hass
        self.hub = hub
        self.entry = entry
        self.name: str = data["device_name"]
        self.node_id = self.name.replace("-", "_")
        self.friendly_name: str = data.get("friendly_name") or self.name
        self.mac: str = data.get("mac") or node_mac(self.name)
        self.host: str = data.get("host") or node_host(self.name)
        self.ir: set[str] = set(data.get("ir") or [])
        self.rf: set[str] = set(data.get("rf") or [])
        self.echo: bool = bool(data.get("echo", False))
        self.sensor_specs: list[dict[str, Any]] = list(data.get("sensors") or [])
        self.online = True
        self.device_id: str | None = None
        self.rf_window_until = 0.0
        self.ir_listeners: set[Callable[[Any], None]] = set()
        self.entities: list[Any] = []
        self._services: list[str] = []
        self.ir_specs = [
            IrSpec(f"ir_{role}", f"IR {role}", zlib.crc32(f"{self.name}:ir_{role}".encode()) & 0x7FFFFFFF,
                   int(native_api.InfraredCapability.TRANSMITTER if role == "transmitter" else native_api.InfraredCapability.RECEIVER))
            for role in ("transmitter", "receiver") if role in self.ir
        ]
        self.ir_entity_ids: dict[int, str] = {}
        self.runtime = FakeRuntime(self)

    # Setup ----------------------------------------------------------------

    def ir_info(self, api: Any, spec: IrSpec) -> Any:
        capability = api.InfraredCapability.TRANSMITTER if spec.capability == 1 else api.InfraredCapability.RECEIVER
        return api.InfraredInfo(object_id=spec.object_id, key=spec.key, name=spec.name, device_id=0, capabilities=int(capability))

    @callback
    def async_setup(self) -> None:
        device = dr.async_get(self.hass).async_get_or_create(
            config_entry_id=self.entry.entry_id,
            connections={(dr.CONNECTION_NETWORK_MAC, self.mac)},
            name=self.friendly_name,
            manufacturer=self.runtime.device_info.manufacturer,
            model=self.runtime.device_info.model,
            sw_version=self.runtime.device_info.esphome_version,
            configuration_url=f"http://{self.host}:{self.runtime.device_info.webserver_port}",
        )
        self.device_id = device.id
        if "transmitter" in self.rf:
            self._register(RF_SEND_ACTION, self._rf_send, RF_SEND_SCHEMA)
        if "receiver" in self.rf:
            self._register(RF_CAPTURE_ACTION, self._rf_capture, RF_CAPTURE_SCHEMA)
        api = native_api.ensure()
        # The same function HomeManager imports to find these entities.
        build = sys.modules[native_api.ENTRY_DATA_MODULE].build_device_unique_id
        registry = er.async_get(self.hass)
        for spec in self.ir_specs:
            entity = registry.async_get_or_create(
                "infrared", ESPHOME, build(self.runtime.device_info.mac_address, self.ir_info(api, spec)),
                config_entry=self.entry, device_id=self.device_id, suggested_object_id=f"{self.node_id}_{spec.object_id}",
                has_entity_name=True, original_name=spec.name,
            )
            self.ir_entity_ids[spec.key] = entity.entity_id
        self.write_states()

    def _register(self, action: str, handler: Callable[[ServiceCall], Any], schema: vol.Schema) -> None:
        service = f"{self.node_id}_{action}"
        self.hass.services.async_register(ESPHOME, service, handler, schema)
        async_set_service_schema(self.hass, ESPHOME, service, {
            "description": f"Performs the action {action} of the node {self.name}",
            "fields": {name: {"name": name, "required": True, "description": "", **meta} for name, meta in RF_FIELDS[action].items()},
        })
        self._services.append(service)

    @callback
    def async_unload(self) -> None:
        self.set_online(False, write=False)
        for service in self._services:
            self.hass.services.async_remove(ESPHOME, service)
        for entity_id in self.ir_entity_ids.values():
            self.hass.states.async_remove(entity_id)
        if self.hub.nodes.get(self.node_id) is self:
            del self.hub.nodes[self.node_id]

    # Availability ---------------------------------------------------------

    def require_api(self) -> None:
        if not self.online:
            raise native_api.ensure().APIConnectionError(f"{self.name} is not connected")

    def _require_action(self) -> None:
        if not self.online:
            raise HomeAssistantError(f"{self.name} is not connected; the action was not sent")

    @callback
    def set_online(self, online: bool, *, write: bool = True) -> None:
        if online == self.online:
            return
        self.online = online
        if not online:
            self.rf_window_until = 0.0
            self.ir_listeners.clear()
            callbacks = self.runtime.disconnect_callbacks
            self.runtime.disconnect_callbacks = set()
            for disconnected in list(callbacks):
                disconnected()
        if write:
            self.write_states()

    @callback
    def write_states(self, changed: int | None = None) -> None:
        for spec in self.ir_specs:
            entity_id = self.ir_entity_ids[spec.key]
            previous = self.hass.states.get(entity_id)
            state = "unavailable" if not self.online else (
                dt_util.utcnow().isoformat(timespec="milliseconds") if spec.key == changed
                else previous.state if previous is not None and previous.state != "unavailable" else "unknown"
            )
            role = "emitter" if spec.capability == 1 else "receiver"
            self.hass.states.async_set(entity_id, state, {"device_class": role, "friendly_name": f"{self.friendly_name} {spec.name}"})
        for entity in self.entities:
            if entity.hass is not None:
                entity.async_write_ha_state()

    # RF -------------------------------------------------------------------

    async def _rf_send(self, call: ServiceCall) -> None:
        self._require_action()
        data = dict(call.data)
        reason = rf_reject_reason(data)
        self.hub.record("rf", node=self.node_id, service=f"{ESPHOME}.{call.service}", data=data,
                        **({"rejected": reason} if reason else {}))
        if reason is None:
            heard = rf_timings(str(data["code"]), int(data["protocol"]), int(data["pulse_length"]),
                               max(1, min(int(data["repeats"]), 20)), max(0, min(int(data["wait_us"]), 100_000)))
            for node in list(self.hub.nodes.values()):
                if node.echo:
                    node.hear_rf(heard)

    async def _rf_capture(self, call: ServiceCall) -> None:
        self._require_action()
        window = max(0, min(int(call.data["seconds"]), RF_MAX_WINDOW_SECONDS))
        self.rf_window_until = time.monotonic() + window if window else 0.0

    def rf_window_seconds(self) -> float:
        return max(0.0, self.rf_window_until - time.monotonic())

    @callback
    def hear_rf(self, timings: list[int], *, force: bool = False) -> int:
        """A reception: fired like the package does, only while the capture
        window is open (unless forced) and with at least 32 timings."""
        if not self.online or "receiver" not in self.rf or len(timings) < RF_MIN_TIMINGS:
            return 0
        if not force and self.rf_window_seconds() <= 0:
            return 0
        self.hass.bus.async_fire(RF_RAW_EVENT, {"device_id": self.device_id, "timings": ",".join(str(int(value)) for value in timings[:RF_MAX_TIMINGS])})
        return 1

    # IR -------------------------------------------------------------------

    @callback
    def transmit_ir(self, key: int, carrier_frequency: int, timings: list[int], repeat_count: int, device_id: int) -> None:
        spec = next((item for item in self.ir_specs if item.key == key and item.capability == 1), None)
        data = {"key": key, "carrier_frequency": carrier_frequency, "timings": timings, "repeat_count": repeat_count, "device_id": device_id}
        self.hub.record("ir", node=self.node_id, service="infrared_rf_transmit_raw_timings",
                        entity_id=self.ir_entity_ids.get(key), data=data,
                        **({} if spec is not None and device_id == 0 else {"rejected": "no infrared transmitter with that key"}))
        if spec is None or device_id != 0:
            return
        self.write_states(changed=key)
        for node in list(self.hub.nodes.values()):
            if node.echo:
                node.hear_ir(timings)

    @callback
    def hear_ir(self, timings: list[int]) -> int:
        """A reception on the node's IR receiver, delivered to every native subscriber."""
        receiver = next((item for item in self.ir_specs if item.capability == 2), None)
        if not self.online or receiver is None:
            return 0
        listeners = list(self.ir_listeners)
        event = native_api.InfraredRFReceiveEvent(device_id=0, key=receiver.key, timings=list(timings))
        for listener in listeners:
            listener(event)
        if listeners:
            self.write_states(changed=receiver.key)
        return len(listeners)


# The `esphome` stand-in integration --------------------------------------


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    native_api.ensure()
    hub = get_hub(hass)
    node = FakeNode(hass, hub, entry)
    entry.runtime_data = node.runtime
    hub.nodes[node.node_id] = node
    node.async_setup()
    entry.async_on_unload(node.async_unload)
    if node.sensor_specs:
        await hass.config_entries.async_forward_entry_setups(entry, [Platform.SENSOR])
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if entry.data.get("sensors"):
        return await hass.config_entries.async_unload_platforms(entry, [Platform.SENSOR])
    return True
