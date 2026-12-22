"""Power (W) and sound level (dB) sensors whose value a test sets.

Sensors without a node belong to the hm_fake entry (platform `hm_fake`), on
their own device when the configuration names one. Sensors with a node belong
to that ESPHome node (platform `esphome`, like a `sound_level` sensor) and are
unavailable while the node is offline.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfPower, UnitOfSoundPressure
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import slugify

from .const import DOMAIN
from .hub import Hub, get_hub

KINDS: dict[str, tuple[SensorDeviceClass, str]] = {
    "power": (SensorDeviceClass.POWER, UnitOfPower.WATT),
    "sound": (SensorDeviceClass.SOUND_PRESSURE, UnitOfSoundPressure.DECIBEL),
}


class FakeValueSensor(SensorEntity):
    _attr_should_poll = False
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, hub: Hub, spec: dict[str, Any], *, entity_id: str, unique_id: str,
                 device_info: DeviceInfo | None, node: Any = None) -> None:
        self._hub = hub
        self._node = node
        self.entity_id = entity_id
        self._attr_unique_id = unique_id
        self._attr_device_info = device_info
        self._attr_device_class, self._attr_native_unit_of_measurement = KINDS[spec["kind"]]
        self._attr_has_entity_name = node is not None
        self._attr_name = spec["name"]
        self._value: float | None = spec.get("value")
        self._enabled = True

    @property
    def native_value(self) -> float | None:
        return self._value

    @property
    def available(self) -> bool:
        return self._enabled and (self._node is None or self._node.online)

    async def async_added_to_hass(self) -> None:
        self._hub.sensors[self.entity_id] = self
        if self._node is not None:
            self._node.entities.append(self)

    async def async_will_remove_from_hass(self) -> None:
        if self._hub.sensors.get(self.entity_id) is self:
            del self._hub.sensors[self.entity_id]
        if self._node is not None and self in self._node.entities:
            self._node.entities.remove(self)

    @callback
    def set_value(self, value: float | None, available: bool | None) -> None:
        self._value = value
        if available is not None:
            self._enabled = available
        self.async_write_ha_state()

    @callback
    def set_available(self, available: bool) -> None:
        self._enabled = available
        self.async_write_ha_state()


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    """Sensors of the hm_fake entry."""
    hub = get_hub(hass)
    entities = []
    for spec in entry.data.get("sensors") or []:
        slug = slugify(spec["name"])
        device = spec.get("device")
        info = DeviceInfo(identifiers={(DOMAIN, slugify(device))}, name=device, manufacturer="hm_fake",
                          model="Test meter") if device else None
        entities.append(FakeValueSensor(hub, spec, entity_id=f"sensor.{slug}", unique_id=f"{DOMAIN}-{slug}", device_info=info))
    async_add_entities(entities)


async def async_setup_node_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    """Sensors of an ESPHome node (the `esphome` stand-in's sensor platform)."""
    hub = get_hub(hass)
    node = hub.node(entry.data["device_name"])
    entities = []
    for spec in entry.data.get("sensors") or []:
        slug = slugify(spec["name"])
        info = DeviceInfo(connections={(dr.CONNECTION_NETWORK_MAC, node.mac)})
        entities.append(FakeValueSensor(hub, spec, entity_id=f"sensor.{node.node_id}_{slug}",
                                        unique_id=f"{node.mac.replace(':', '')}-sensor-{slug}", device_info=info, node=node))
    async_add_entities(entities)
