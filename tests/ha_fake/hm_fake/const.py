"""Constants of hm_fake and the standard test world."""

from __future__ import annotations

from typing import Any

DOMAIN = "hm_fake"
ESPHOME = "esphome"
ROBOROCK = "roborock"

EVENT_SENT = "hm_fake_sent"
MAX_RECORDS = 1000

# What the HomeManager RF package (esphome/homemanager-rf.yaml) adds to a node.
RF_SEND_ACTION = "homemanager_rf_send"
RF_CAPTURE_ACTION = "homemanager_rf_capture"
RF_RAW_EVENT = "esphome.homemanager_rf_raw"
RF_MIN_TIMINGS = 32
RF_MAX_TIMINGS = 1500
RF_MAX_WINDOW_SECONDS = 60
# (one bit high length, sync low length) in pulses, as in the package.
RF_PROTOCOLS: dict[int, tuple[int, int]] = {1: (3, 31), 2: (2, 10), 4: (3, 6), 7: (6, 62)}

# Service calls of these domains are recorded with kind "service": they are
# what moves a device. `esphome` is left out: RF sends are recorded by the node.
DEFAULT_RECORDED_DOMAINS: tuple[str, ...] = (
    "automation", "button", "climate", "cover", "fan", "humidifier", "input_boolean", "input_button",
    "input_number", "input_select", "light", "lock", "media_player", "number", "remote", "scene",
    "script", "select", "siren", "switch", "vacuum", "valve", "water_heater",
)

SENSOR_KINDS = ("power", "sound")

# `hm_fake:` with no nodes, sensors, robots or discovered nodes sets up this world.
STANDARD: dict[str, Any] = {
    "nodes": [
        {"name": "test-ir-node", "friendly_name": "Test IR node", "ir": ["transmitter", "receiver"]},
        {"name": "test-rf-node", "friendly_name": "Test RF node", "rf": ["transmitter", "receiver"]},
        {
            "name": "test-combo-node",
            "friendly_name": "Test combo node",
            "ir": ["transmitter", "receiver"],
            "rf": ["transmitter", "receiver"],
        },
    ],
    "sensors": [
        {"name": "Lamp power", "kind": "power", "device": "Lamp plug", "value": 0},
        {"name": "TV power", "kind": "power", "device": "TV plug", "value": 0},
        {"name": "Living sound", "kind": "sound", "value": 35},
        # Like an ESPHome `sound_level` sensor: dB, with dBFS values.
        {"name": "Sound level", "kind": "sound", "node": "test-combo-node", "value": -60},
    ],
    "robots": [
        {
            "name": "Robot",
            "maps": [{"flag": 0, "name": "Floor 1", "rooms": {16: "Kitchen", 17: "Living", 18: "Bedroom", 19: "Hall"}}],
            "routines": ["Morning clean", "After dinner"],
        }
    ],
    "discovered": [{"name": "test-new-node", "friendly_name": "Test new node"}],
}
