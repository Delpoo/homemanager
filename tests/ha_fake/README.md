# hm_fake: fake devices for HomeManager's tests

Test-only Home Assistant integrations. **Install them only in a disposable
Home Assistant used by tests, never in a real one**: two of them replace
Home Assistant's own ESPHome and Roborock integrations.

| Folder | Domain | What it is |
|---|---|---|
| `hm_fake/` | `hm_fake` | Configuration, the control services, the records of what was sent, power and sound sensors. |
| `esphome/` | `esphome` | Stand-in for ESPHome: one config entry per fake node, with the HomeManager RF package actions and the native IR proxy that HomeManager uses. |
| `roborock/` | `roborock` | Stand-in for Roborock: a robot with `vacuum`, `select` and `button` entities and `roborock.get_maps`. |

The stand-ins are needed because HomeManager reads ESPHome config entries
(`config_entries.async_entries("esphome")`, their devices, and for IR their
`runtime_data`), which only an integration with the domain `esphome` can
provide; the real one cannot load without `aioesphomeapi` and real devices.
When `aioesphomeapi` is not installed, the fake puts small stand-ins for
`aioesphomeapi` and `homeassistant.components.esphome.entry_data` in
`sys.modules` (see `hm_fake/native_api.py`).

## Install in a disposable Home Assistant

```sh
cp -r tests/ha_fake/hm_fake tests/ha_fake/esphome tests/ha_fake/roborock <config>/custom_components/
```

and add to `<config>/configuration.yaml`:

```yaml
hm_fake:
```

`hm_fake:` alone sets up the standard world below. Giving any of `nodes`,
`sensors`, `robots` or `discovered` replaces it with exactly what is given.
Entries created from this configuration are updated on restart, and removed
when the configuration no longer names them.

```yaml
hm_fake:
  nodes:                      # fake ESPHome nodes
    - name: test-rf-node      # ESPHome device name; HomeManager's node id is test_rf_node
      friendly_name: Test RF node
      rf: [transmitter, receiver]   # transmitter: send action; receiver: capture action
      ir: [transmitter, receiver]   # native IR proxy entities
      echo: false             # its receivers hear every fake transmission
      mac: "02:00:00:00:00:01"      # optional; derived from the name
  sensors:
    - name: Lamp power        # sensor.lamp_power
      kind: power             # power: W, device_class power; sound: dB, sound_pressure
      value: 0
      device: Lamp plug       # optional device for the sensor
    - name: Sound level       # on a node: sensor.test_combo_node_sound_level, platform esphome
      kind: sound
      node: test-combo-node
  robots:
    - name: Robot             # vacuum.robot
      maps:
        - {flag: 0, name: Floor 1, rooms: {16: Kitchen, 17: Living}}
      routines: [Morning clean]
  discovered:                 # ESPHome discoveries waiting in config_entries/flow/progress
    - {name: test-new-node, friendly_name: Test new node}
  record_services: [light, switch]  # domains whose service calls are recorded (default: device domains)
```

### Standard world

- Nodes `test-ir-node` (IR transmitter and receiver), `test-rf-node` (RF
  package) and `test-combo-node` (both).
- Sensors `sensor.lamp_power` and `sensor.tv_power` (W, on devices "Lamp
  plug" and "TV plug"), `sensor.living_sound` (dB) and
  `sensor.test_combo_node_sound_level` (dB, -60, on the combo node).
- Robot `vacuum.robot` with rooms 16 Kitchen, 17 Living, 18 Bedroom, 19 Hall
  and routines "Morning clean" and "After dinner".
- A discovered node `test-new-node`.

## The pieces

**ESPHome nodes.** Each node is an `esphome` config entry with a device
(MAC connection, manufacturer Espressif, `configuration_url`).
- RF: `esphome.<node>_homemanager_rf_send` (`code`, `protocol`,
  `pulse_length`, `repeats`, `wait_us`) and
  `esphome.<node>_homemanager_rf_capture` (`seconds`), as the package in
  `esphome/homemanager-rf.yaml`. A capture opens a window; receptions are
  fired as `esphome.homemanager_rf_raw` events (`device_id`, `timings`) only
  while it is open and with at least 32 timings, as the package does. A send
  the firmware would reject is recorded with `rejected`.
- IR: `entry.runtime_data` has `available`, `device_info`,
  `info[InfraredInfo]`, `client.subscribe_infrared_rf_receive`,
  `client.infrared_rf_transmit_raw_timings` and `disconnect_callbacks`, and
  the entities `infrared.<node>_ir_transmitter` / `_ir_receiver` are in the
  entity registry (state: time of the last signal).
- Offline (`hm_fake.set_online`): like a disconnected ESPHome device. The
  entry stays loaded and the actions stay registered, but calling them raises
  `HomeAssistantError`, the native client raises `APIConnectionError`,
  `runtime_data.available` is false, the disconnect callbacks run, and its
  entities are `unavailable`.
- Echo (`echo: true` or `hm_fake.set_echo`): the node's receivers hear every
  fake transmission (RF while its window is open, IR while subscribed).

**Records.** Every RF send (`kind: rf`), IR transmission (`kind: ir`) and
service call of a recorded domain (`kind: service`, with `user_id`) is kept in
memory (last 1000) and fired as the event `hm_fake_sent`. A record:
`{seq, at, kind, node?, service, entity_id?, data, rejected?, user_id?}`.

**Robot.** As Home Assistant's Roborock: suction is the vacuum's fan speed;
`select.robot_mop_mode` and `select.robot_mop_intensity`; one `button` per
routine on the robot's device, plus `button.robot_reset_main_brush_consumable`
(config category). `roborock.get_maps` (target a vacuum, response only)
answers `{"maps": [{"flag", "name", "rooms": {id: name}}]}`.
`vacuum.send_command` with `app_segment_clean` and the other calls are
recorded as service calls.

**Discovery.** A zeroconf discovery of the `esphome` stand-in, waiting at
`discovery_confirm`; confirming it adds a node without IR or RF.

## Services

| Service | Fields | Response |
|---|---|---|
| `hm_fake.capture` | `node`; `timings` (list or `"1,-2,…"`) or RF `code` with `protocol` (1), `pulse_length` (350), `repeats` (4), `wait_us` (0); `medium` (`rf`/`ir`, needed when the node has both and no code is given); `force` (RF: ignore the window) | `{delivered}`: receivers reached |
| `hm_fake.sent` | `kind`, `node` (filters) | `{sent: [records]}` |
| `hm_fake.clear_sent` | — | — |
| `hm_fake.set_online` | `node`, `online` | — |
| `hm_fake.set_echo` | `node`, `echo` | — |
| `hm_fake.set_value` | `entity_id` (an hm_fake sensor), `value` (number or null), `available` | — |
| `hm_fake.react` | `entity_id`, `value`, `delay` (1 s), `kind`, `node`, `once` (true): after the next matching record, set the sensor | — |
| `hm_fake.churn` | `changes` (N), `entities` (M, default 1) or `entity_ids`, `rate` (changes per second; 0 = as fast as possible) | `{changes, entity_ids, seconds}` |
| `hm_fake.discover` | `name`, `friendly_name`, `mac` | `{flow_id, type, reason}` |
| `hm_fake.set_robot` | `robot`, `routines`, `maps`: changes the robot and reloads it (new routine buttons appear) | — |
| `hm_fake.status` | — | nodes (online, echo, RF window, IR listeners), robots, sensors |

`churn` changes `sensor.hm_fake_churn_<i>` (created on first use) round-robin,
adding one to each value, so every change is a `state_changed` event.

## Python tests

`tests/integration/ha_fake_support.py` loads the three integrations from this
folder in the in-process `hass` (it adds this folder to
`custom_components.__path__`). Fixtures, registered in `conftest.py`:
`ha_fake` (sets up `hm_fake` and yields its hub), `ha_fake_config` (override
or parametrize it; `None` is the standard world) and `ha_fake_path`.
See `tests/integration/test_ha_fake.py`.
