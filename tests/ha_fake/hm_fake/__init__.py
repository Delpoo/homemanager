"""hm_fake: fake devices for HomeManager's tests. Never install it in a real Home Assistant.

Configured in YAML (`hm_fake:`). It creates the config entries of the
`esphome` and `roborock` stand-ins next to this folder, its own entry for the
power and sound sensors, and ESPHome discoveries waiting for confirmation.
Every IR and RF transmission, and every service call of a device domain, is
recorded; tests read the records with `hm_fake.sent`. See tests/ha_fake/README.md.
"""

from __future__ import annotations

import asyncio
from copy import deepcopy
from ipaddress import ip_address
import time
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import SOURCE_IMPORT, SOURCE_ZEROCONF, ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.device_registry import format_mac
from homeassistant.helpers.service_info.zeroconf import ZeroconfServiceInfo
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import slugify

from .const import DOMAIN, ESPHOME, RF_PROTOCOLS, ROBOROCK, SENSOR_KINDS, STANDARD
from .esphome_fake import node_host, node_mac, rf_timings
from .hub import Hub, get_hub
from .roborock_fake import entry_data as robot_entry_data

NODE_NAME = vol.All(cv.string, vol.Match(r"^[a-z0-9][a-z0-9_-]{0,30}$"))
ROLES = vol.All(cv.ensure_list, [vol.In(("transmitter", "receiver"))])
NODE = vol.Schema({
    vol.Required("name"): NODE_NAME,
    vol.Optional("friendly_name"): cv.string,
    vol.Optional("mac"): cv.string,
    vol.Optional("ir", default=[]): ROLES,
    vol.Optional("rf", default=[]): ROLES,
    vol.Optional("echo", default=False): cv.boolean,
})
SENSOR = vol.Schema({
    vol.Required("name"): cv.string,
    vol.Required("kind"): vol.In(SENSOR_KINDS),
    vol.Optional("value"): vol.Any(None, vol.Coerce(float)),
    vol.Optional("device"): cv.string,
    vol.Optional("node"): NODE_NAME,
})
MAP = vol.Schema({
    vol.Optional("flag", default=0): vol.Coerce(int),
    vol.Required("name"): cv.string,
    vol.Required("rooms"): {vol.Coerce(int): cv.string},
})
ROBOT = vol.Schema({
    vol.Required("name"): cv.string,
    vol.Optional("maps"): [MAP],
    vol.Optional("routines", default=[]): [cv.string],
})
DISCOVERED = vol.Schema({vol.Required("name"): NODE_NAME, vol.Optional("friendly_name"): cv.string, vol.Optional("mac"): cv.string})
WORLD_KEYS = ("nodes", "sensors", "robots", "discovered")
CONFIG_SCHEMA = vol.Schema(
    {DOMAIN: vol.Any(None, vol.Schema({
        vol.Optional("nodes"): [NODE],
        vol.Optional("sensors"): [SENSOR],
        vol.Optional("robots"): [ROBOT],
        vol.Optional("discovered"): [DISCOVERED],
        vol.Optional("record_services"): vol.All(cv.ensure_list, [cv.string]),
    }))},
    extra=vol.ALLOW_EXTRA,
)
PLATFORMS = [Platform.SENSOR]


def world(raw: dict[str, Any] | None) -> dict[str, Any]:
    """The configured world; the standard one when no part of it is given."""
    raw = dict(raw or {})
    base = STANDARD if not any(key in raw for key in WORLD_KEYS) else {}
    conf = CONFIG_SCHEMA({DOMAIN: {**deepcopy(base), **raw}})[DOMAIN]
    return {key: conf.get(key, []) for key in WORLD_KEYS} | {"record_services": conf.get("record_services")}


def _node_entry(node: dict[str, Any], sensors: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "hm_fake": True,
        "host": node_host(node["name"]),
        "port": 6053,
        "device_name": node["name"],
        "friendly_name": node.get("friendly_name") or node["name"],
        "mac": format_mac(node.get("mac") or node_mac(node["name"])),
        "ir": list(node["ir"]),
        "rf": list(node["rf"]),
        "echo": node["echo"],
        "sensors": [dict(sensor) for sensor in sensors],
    }


def zeroconf_info(spec: dict[str, Any], index: int = 0) -> ZeroconfServiceInfo:
    """An mDNS announcement like an ESPHome node's (documentation address)."""
    mac = (spec.get("mac") or node_mac(spec["name"])).replace(":", "").lower()
    address = ip_address(f"192.0.2.{50 + index % 200}")
    return ZeroconfServiceInfo(
        ip_address=address, ip_addresses=[address], port=6053, hostname=f"{spec['name']}.local.",
        type="_esphomelib._tcp.local.", name=f"{spec['name']}._esphomelib._tcp.local.",
        properties={"mac": mac, "friendly_name": spec.get("friendly_name") or spec["name"], "version": "2026.10.0"},
    )


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    if DOMAIN not in config:
        return True
    conf = world(config.get(DOMAIN))
    hub = get_hub(hass)
    if conf["record_services"] is not None:
        hub.recorded_domains = set(conf["record_services"])
    _register_services(hass, hub)
    hass.async_create_task(_async_apply(hass, conf), "hm_fake apply configuration")
    return True


async def _async_apply(hass: HomeAssistant, conf: dict[str, Any]) -> None:
    by_node: dict[str, list[dict[str, Any]]] = {}
    for sensor in conf["sensors"]:
        if sensor.get("node"):
            by_node.setdefault(sensor["node"].replace("_", "-"), []).append({k: v for k, v in sensor.items() if k != "node"})
    names = {node["name"].replace("_", "-") for node in conf["nodes"]}
    if missing := set(by_node) - names:
        raise ServiceValidationError(f"hm_fake sensors name unknown nodes: {sorted(missing)}")
    nodes = [_node_entry(node, by_node.get(node["name"].replace("_", "-"), [])) for node in conf["nodes"]]
    robots = [robot_entry_data(robot) for robot in conf["robots"]]
    # The configuration is the truth: imported entries it no longer names go.
    wanted = {ESPHOME: {node["mac"] for node in nodes}, ROBOROCK: {robot["duid"] for robot in robots}}
    for domain, keep in wanted.items():
        for entry in hass.config_entries.async_entries(domain):
            if entry.source == SOURCE_IMPORT and entry.data.get("hm_fake") and entry.unique_id not in keep:
                await hass.config_entries.async_remove(entry.entry_id)
    own = {"sensors": [sensor for sensor in conf["sensors"] if not sensor.get("node")]}
    await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_IMPORT}, data=own)
    for node in nodes:
        await hass.config_entries.flow.async_init(ESPHOME, context={"source": SOURCE_IMPORT}, data=node)
    for robot in robots:
        await hass.config_entries.flow.async_init(ROBOROCK, context={"source": SOURCE_IMPORT}, data=robot)
    for index, spec in enumerate(conf["discovered"]):
        await hass.config_entries.flow.async_init(ESPHOME, context={"source": SOURCE_ZEROCONF}, data=zeroconf_info(spec, index))


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


# Services -------------------------------------------------------------------

TIMINGS = vol.Any(cv.string, [vol.Coerce(int)])
CAPTURE = vol.Schema({
    vol.Required("node"): cv.string,
    vol.Optional("medium"): vol.In(("rf", "ir")),
    vol.Exclusive("timings", "signal"): TIMINGS,
    vol.Exclusive("code", "signal"): vol.Match(r"^[01]{1,64}$"),
    vol.Optional("protocol", default=1): vol.All(vol.Coerce(int), vol.In(list(RF_PROTOCOLS))),
    vol.Optional("pulse_length", default=350): vol.All(vol.Coerce(int), vol.Range(min=50, max=2000)),
    vol.Optional("repeats", default=4): vol.All(vol.Coerce(int), vol.Range(min=1, max=20)),
    vol.Optional("wait_us", default=0): vol.All(vol.Coerce(int), vol.Range(min=0, max=100_000)),
    vol.Optional("force", default=False): cv.boolean,
})
SENT = vol.Schema({vol.Optional("kind"): vol.In(("rf", "ir", "service")), vol.Optional("node"): cv.string})
SET_ONLINE = vol.Schema({vol.Required("node"): cv.string, vol.Required("online"): cv.boolean})
SET_ECHO = vol.Schema({vol.Required("node"): cv.string, vol.Required("echo"): cv.boolean})
VALUE = vol.Any(None, vol.Coerce(float))
SET_VALUE = vol.Schema({vol.Required("entity_id"): cv.entity_id, vol.Optional("value"): VALUE, vol.Optional("available"): cv.boolean})
REACT = vol.Schema({
    vol.Required("entity_id"): cv.entity_id,
    vol.Required("value"): VALUE,
    vol.Optional("delay", default=1.0): vol.All(vol.Coerce(float), vol.Range(min=0, max=600)),
    vol.Optional("kind"): vol.In(("rf", "ir", "service")),
    vol.Optional("node"): cv.string,
    vol.Optional("once", default=True): cv.boolean,
})
CHURN = vol.Schema({
    vol.Required("changes"): vol.All(vol.Coerce(int), vol.Range(min=1, max=1_000_000)),
    vol.Optional("entities", default=1): vol.All(vol.Coerce(int), vol.Range(min=1, max=10_000)),
    vol.Optional("rate", default=0): vol.All(vol.Coerce(float), vol.Range(min=0)),
    vol.Optional("entity_ids"): cv.entity_ids,
})
DISCOVER = DISCOVERED
SET_ROBOT = vol.Schema({vol.Required("robot"): cv.string, vol.Optional("routines"): [cv.string], vol.Optional("maps"): [MAP]})


def _number(value: Any) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def _timings(value: Any) -> list[int]:
    if isinstance(value, str):
        try:
            return [int(item) for item in value.split(",") if item.strip()]
        except ValueError as error:
            raise ServiceValidationError("timings must be integers separated by commas") from error
    return [int(item) for item in value]


@callback
def _register_services(hass: HomeAssistant, hub: Hub) -> None:
    if hass.services.has_service(DOMAIN, "sent"):
        return

    @callback
    def capture(call: ServiceCall) -> ServiceResponse:
        node = hub.node(call.data["node"])
        medium = call.data.get("medium") or ("rf" if "code" in call.data else "ir" if not node.rf else "rf" if not node.ir else None)
        if medium is None:
            raise ServiceValidationError(f"{node.name} has IR and RF: say which medium")
        if "code" in call.data:
            if medium != "rf":
                raise ServiceValidationError("a code is an RF signal; give IR as timings")
            timings = rf_timings(call.data["code"], call.data["protocol"], call.data["pulse_length"], call.data["repeats"], call.data["wait_us"])
        elif "timings" in call.data:
            timings = _timings(call.data["timings"])
        else:
            raise ServiceValidationError("give timings, or an RF code")
        delivered = node.hear_rf(timings, force=call.data["force"]) if medium == "rf" else node.hear_ir(timings)
        return {"delivered": delivered}

    @callback
    def sent(call: ServiceCall) -> ServiceResponse:
        return {"sent": hub.sent(call.data.get("kind"), call.data.get("node"))}

    @callback
    def clear_sent(call: ServiceCall) -> None:
        hub.records.clear()

    @callback
    def set_online(call: ServiceCall) -> None:
        hub.node(call.data["node"]).set_online(call.data["online"])

    @callback
    def set_echo(call: ServiceCall) -> None:
        hub.node(call.data["node"]).echo = call.data["echo"]

    @callback
    def set_value(call: ServiceCall) -> None:
        sensor = hub.sensor(call.data["entity_id"])
        sensor.set_value(call.data.get("value", sensor.native_value), call.data.get("available"))

    @callback
    def react(call: ServiceCall) -> None:
        hub.sensor(call.data["entity_id"])
        hub.add_reaction(dict(call.data))

    async def churn(call: ServiceCall) -> ServiceResponse:
        return await _async_churn(hass, hub, call.data)

    async def discover(call: ServiceCall) -> ServiceResponse:
        result = await hass.config_entries.flow.async_init(ESPHOME, context={"source": SOURCE_ZEROCONF}, data=zeroconf_info(dict(call.data)))
        return {"flow_id": result.get("flow_id"), "type": str(result["type"]), "reason": result.get("reason")}

    async def set_robot(call: ServiceCall) -> None:
        slug = slugify(call.data["robot"].removeprefix("vacuum."))
        entry_id = hub.robots.get(slug)
        entry = hass.config_entries.async_get_entry(entry_id) if entry_id else None
        if entry is None:
            raise ServiceValidationError(f"hm_fake has no robot {call.data['robot']!r}")
        spec = {"name": entry.data["name"],
                "maps": call.data.get("maps") or [{"flag": item["flag"], "name": item["name"], "rooms": dict(item["rooms"])} for item in entry.data["maps"]],
                "routines": call.data.get("routines", [item["name"] for item in entry.data["routines"]])}
        hass.config_entries.async_update_entry(entry, data=robot_entry_data(spec))
        await hass.config_entries.async_reload(entry.entry_id)

    @callback
    def status(call: ServiceCall) -> ServiceResponse:
        return {
            "nodes": {node_id: {"name": node.name, "online": node.online, "echo": node.echo, "device_id": node.device_id,
                                "ir": sorted(node.ir), "rf": sorted(node.rf), "rf_window_seconds": round(node.rf_window_seconds(), 3),
                                "ir_listeners": len(node.ir_listeners), "ir_entities": sorted(node.ir_entity_ids.values())}
                      for node_id, node in hub.nodes.items()},
            "robots": sorted(hub.robots),
            "sensors": sorted(hub.sensors),
            "records": len(hub.records),
            "reactions": len(hub.reactions),
        }

    register = hass.services.async_register
    register(DOMAIN, "capture", capture, CAPTURE, supports_response=SupportsResponse.OPTIONAL)
    register(DOMAIN, "sent", sent, SENT, supports_response=SupportsResponse.ONLY)
    register(DOMAIN, "clear_sent", clear_sent, vol.Schema({}))
    register(DOMAIN, "set_online", set_online, SET_ONLINE)
    register(DOMAIN, "set_echo", set_echo, SET_ECHO)
    register(DOMAIN, "set_value", set_value, SET_VALUE)
    register(DOMAIN, "react", react, REACT)
    register(DOMAIN, "churn", churn, CHURN, supports_response=SupportsResponse.OPTIONAL)
    register(DOMAIN, "discover", discover, DISCOVER, supports_response=SupportsResponse.OPTIONAL)
    register(DOMAIN, "set_robot", set_robot, SET_ROBOT)
    register(DOMAIN, "status", status, vol.Schema({}), supports_response=SupportsResponse.ONLY)


async def _async_churn(hass: HomeAssistant, hub: Hub, data: dict[str, Any]) -> dict[str, Any]:
    """N state changes spread round-robin over M entities, at `rate` changes
    per second (0: as fast as possible, yielding to the loop every 100)."""
    entity_ids = list(data.get("entity_ids") or [f"sensor.hm_fake_churn_{index}" for index in range(data["entities"])])
    for entity_id in entity_ids:
        if entity_id not in hub.sensors and hass.states.get(entity_id) is None:
            hass.states.async_set(entity_id, 0, {"friendly_name": f"Churn {entity_id.split('_')[-1]}", "state_class": "measurement"})
    total, rate = data["changes"], data["rate"]
    loop = asyncio.get_running_loop()
    start = loop.time()
    began = time.perf_counter()
    for index in range(total):
        if rate:
            if (delay := start + index / rate - loop.time()) > 0:
                await asyncio.sleep(delay)
        elif index and index % 100 == 0:
            await asyncio.sleep(0)
        entity_id = entity_ids[index % len(entity_ids)]
        # Each change adds one to the current value, so every one is a change.
        if sensor := hub.sensors.get(entity_id):
            sensor.set_value(_number(sensor.native_value) + 1, None)
        else:
            previous = hass.states.get(entity_id)
            hass.states.async_set(entity_id, _number(previous.state if previous else None) + 1, previous.attributes if previous else None)
    return {"changes": total, "entity_ids": entity_ids, "seconds": round(time.perf_counter() - began, 3)}
