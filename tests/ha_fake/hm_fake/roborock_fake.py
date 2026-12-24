"""A fake Roborock robot, as the `roborock` stand-in integration.

Shaped like Home Assistant's Roborock integration: a `vacuum` entity whose
suction is the fan speed, `select` entities for the mop mode and intensity,
one `button` per routine (and a consumable reset button, in the config
category) on the robot's device, and the entity service `roborock.get_maps`
(response only) that answers `{"maps": [{"flag", "name", "rooms": {id: name}}]}`.
Service calls on these entities (`vacuum.send_command` with
`app_segment_clean`, `select.select_option`, `button.press`, ...) are recorded
by the hub with kind "service".
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any
import zlib

from homeassistant.components.button import ButtonEntity
from homeassistant.components.select import SelectEntity
from homeassistant.components.vacuum import StateVacuumEntity, VacuumActivity, VacuumEntityFeature
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant, ServiceResponse, SupportsResponse, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import service
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import slugify

from .const import ROBOROCK
from .hub import get_hub

PLATFORMS = [Platform.VACUUM, Platform.SELECT, Platform.BUTTON]
FAN_SPEEDS = ["off", "quiet", "balanced", "turbo", "max", "max_plus"]
MOP_MODES = ["standard", "deep", "deep_plus", "fast"]
MOP_INTENSITIES = ["off", "mild", "moderate", "intense"]
CLEANING_COMMANDS = {"app_start", "app_segment_clean", "app_zoned_clean", "app_spot"}


def routine_id(name: str) -> int:
    return zlib.crc32(name.encode()) & 0xFFFFFF


@dataclass
class Robot:
    name: str
    duid: str
    maps: list[dict[str, Any]]
    routines: list[dict[str, Any]]
    vacuum: FakeRobotVacuum | None = field(default=None, repr=False)

    @classmethod
    def from_entry(cls, entry: ConfigEntry) -> Robot:
        data = entry.data
        return cls(data["name"], data["duid"], list(data.get("maps") or []), list(data.get("routines") or []))

    @property
    def device_info(self) -> DeviceInfo:
        return DeviceInfo(identifiers={(ROBOROCK, self.duid)}, name=self.name, manufacturer="Roborock", model="roborock.vacuum.hm_fake")


def entry_data(spec: dict[str, Any]) -> dict[str, Any]:
    """The roborock entry's data from an `hm_fake:` robot: JSON-safe (rooms as pairs)."""
    maps = spec.get("maps") or [{"flag": 0, "name": "Floor 1", "rooms": {}}]
    return {
        "hm_fake": True,
        "name": spec["name"],
        "duid": slugify(spec["name"]),
        "maps": [{"flag": int(item.get("flag", 0)), "name": item["name"],
                  "rooms": [[int(room), str(name)] for room, name in dict(item.get("rooms") or {}).items()]} for item in maps],
        "routines": [{"id": routine_id(name), "name": name} for name in spec.get("routines") or []],
    }


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    service.async_register_platform_entity_service(
        hass, ROBOROCK, "get_maps", entity_domain="vacuum", schema=None, func="get_maps",
        supports_response=SupportsResponse.ONLY,
    )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    entry.runtime_data = Robot.from_entry(entry)
    hub = get_hub(hass)
    duid = entry.data["duid"]
    hub.robots[duid] = entry.entry_id

    @callback
    def forget() -> None:
        if hub.robots.get(duid) == entry.entry_id:
            del hub.robots[duid]

    entry.async_on_unload(forget)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


class FakeRobotVacuum(StateVacuumEntity):
    _attr_has_entity_name = True
    _attr_name = None
    _attr_should_poll = False
    _attr_supported_features = (
        VacuumEntityFeature.PAUSE | VacuumEntityFeature.STOP | VacuumEntityFeature.RETURN_HOME
        | VacuumEntityFeature.FAN_SPEED | VacuumEntityFeature.SEND_COMMAND | VacuumEntityFeature.LOCATE
        | VacuumEntityFeature.CLEAN_SPOT | VacuumEntityFeature.STATE | VacuumEntityFeature.START
    )
    _attr_fan_speed_list = FAN_SPEEDS

    def __init__(self, robot: Robot) -> None:
        self._robot = robot
        self._attr_unique_id = robot.duid
        self._attr_device_info = robot.device_info
        self._attr_fan_speed = "balanced"
        self._attr_activity = VacuumActivity.DOCKED
        robot.vacuum = self

    def set_activity(self, activity: VacuumActivity) -> None:
        self._attr_activity = activity
        self.async_write_ha_state()

    async def async_start(self) -> None:
        self.set_activity(VacuumActivity.CLEANING)

    async def async_pause(self) -> None:
        self.set_activity(VacuumActivity.PAUSED)

    async def async_stop(self, **kwargs: Any) -> None:
        self.set_activity(VacuumActivity.IDLE)

    async def async_return_to_base(self, **kwargs: Any) -> None:
        self.set_activity(VacuumActivity.RETURNING)

    async def async_clean_spot(self, **kwargs: Any) -> None:
        self.set_activity(VacuumActivity.CLEANING)

    async def async_locate(self, **kwargs: Any) -> None:
        return None

    async def async_set_fan_speed(self, fan_speed: str, **kwargs: Any) -> None:
        if fan_speed not in FAN_SPEEDS:
            raise ServiceValidationError(f"unknown fan speed {fan_speed!r}")
        self._attr_fan_speed = fan_speed
        self.async_write_ha_state()

    async def async_send_command(self, command: str, params: dict[str, Any] | list[Any] | None = None, **kwargs: Any) -> None:
        if command in CLEANING_COMMANDS:
            self.set_activity(VacuumActivity.CLEANING)
        elif command == "app_charge":
            self.set_activity(VacuumActivity.RETURNING)
        elif command == "app_pause":
            self.set_activity(VacuumActivity.PAUSED)
        elif command == "app_stop":
            self.set_activity(VacuumActivity.IDLE)

    async def get_maps(self) -> ServiceResponse:
        return {"maps": [{"flag": item["flag"], "name": item["name"], "rooms": {int(room): name for room, name in item["rooms"]}}
                         for item in self._robot.maps]}


class FakeRobotSelect(SelectEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, robot: Robot, key: str, name: str, options: list[str]) -> None:
        self._attr_unique_id = f"{key}_{robot.duid}"
        self._attr_device_info = robot.device_info
        self._attr_name = name
        self._attr_options = options
        self._attr_current_option = options[0]

    async def async_select_option(self, option: str) -> None:
        self._attr_current_option = option
        self.async_write_ha_state()


class FakeRoutineButton(ButtonEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, robot: Robot, routine: dict[str, Any]) -> None:
        self._robot = robot
        self._attr_unique_id = f"{routine['id']}_{robot.duid}"
        self._attr_device_info = robot.device_info
        self._attr_name = routine["name"]

    async def async_press(self) -> None:
        if self._robot.vacuum is not None:
            self._robot.vacuum.set_activity(VacuumActivity.CLEANING)


class FakeConsumableButton(ButtonEntity):
    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, robot: Robot) -> None:
        self._attr_unique_id = f"reset_main_brush_consumable_{robot.duid}"
        self._attr_device_info = robot.device_info
        self._attr_name = "Reset main brush consumable"

    async def async_press(self) -> None:
        return None


async def async_setup_vacuum(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([FakeRobotVacuum(entry.runtime_data)])


async def async_setup_select(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    robot = entry.runtime_data
    async_add_entities([
        FakeRobotSelect(robot, "mop_mode", "Mop mode", MOP_MODES),
        FakeRobotSelect(robot, "water_box_mode", "Mop intensity", MOP_INTENSITIES),
    ])


async def async_setup_button(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    robot = entry.runtime_data
    async_add_entities([FakeConsumableButton(robot), *(FakeRoutineButton(robot, routine) for routine in robot.routines)])
