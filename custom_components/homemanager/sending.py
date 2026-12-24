"""Stage 5 of the controls: how they send (send_settings.py), whether the device answered (responses.py) and
windows to a percentage (window.py). Set up and unloaded here, with their websocket commands.

Readers (administrators and the viewers chosen in the options) press, so they also read the answers, follow
them and move windows; administrators change the settings. A `control_id` is a learned control's (`rf:`, `ir:`,
`hm:`) or a full-state air's, `abs:<air id>`, whose «buttons» are `power_on`, `power_off` and `powerful`; an air
cannot be moved as a window (`window_buttons_unknown`).

- `remotes/send_settings/get` {control_id} → `{control_id, confirm, buttons, emitter_backup, travel_s, sensors}`;
  `sensors` says how often each sensor of the settings publishes: `{entity_id: {interval_ms, slow}}`.
- `remotes/send_settings/save` {control_id, confirm?, buttons?, emitter_backup?, travel_s?} → the same answer.
- `remotes/responses/list` {control_id, button_id?, limit?} → `{control_id, responses: [{button_id, at, method,
  result, attempts, power_w?, power_change_w?, level_db?, noise_db?, interval_ms?, value?}]}`, newest first.
- `remotes/responses/subscribe` {control_id?}: each `homemanager_response` event, as it happens.
- `remotes/window/move` {control_id, position, open?, close?, stop?} or {entity_id, position}.
- `remotes/window/assume` {control_id, position}; `remotes/window/state` {control_id?} → `{windows: [...]}`.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .absolute_remotes import DATA_ABSOLUTE
from .const import MAX_SUBSCRIPTIONS_TOTAL
from .controls import HmControls
from .errors import ModelError
from .ir import IrManager
from .remotes import RemotesLibrary
from .responses import DATA_RESPONSES, MAX_PER_BUTTON, Responses
from .rf import RfManager
from .send_settings import DATA_SEND_SETTINGS, SendSettings
from .websocket import _read_allowed
from .window import DATA_WINDOW, WindowMover

CONTROL_ID = vol.All(str, vol.Length(min=4, max=80))
ITEM_ID = vol.All(str, vol.Length(min=1, max=64))
POSITION = vol.All(int, vol.Range(min=0, max=100))


async def async_setup(hass: HomeAssistant, rf: RfManager, library: RemotesLibrary, ir: IrManager, controls: HmControls) -> None:
    settings = SendSettings(hass, rf, library, ir, controls, hass.data[DATA_ABSOLUTE])
    await settings.async_load()
    responses = Responses(hass, settings, rf, ir)
    await responses.async_load()
    hass.data[DATA_SEND_SETTINGS] = settings
    hass.data[DATA_RESPONSES] = responses
    hass.data[DATA_WINDOW] = WindowMover(hass, settings, rf, ir, responses)
    rf.backup_for = ir.backup_for = settings.backup_for
    for command in (ws_settings_get, ws_settings_save, ws_responses_list, ws_responses_subscribe, ws_window_move,
                    ws_window_assume, ws_window_state):
        websocket_api.async_register_command(hass, command)


async def async_unload(hass: HomeAssistant, rf: RfManager | None, ir: IrManager | None) -> None:
    for manager in (rf, ir):
        if manager is not None:
            manager.backup_for = None
    if (window := hass.data.pop(DATA_WINDOW, None)) is not None:
        await window.async_close()
    if (responses := hass.data.pop(DATA_RESPONSES, None)) is not None:
        await responses.async_close()
    if (settings := hass.data.pop(DATA_SEND_SETTINGS, None)) is not None:
        settings.close()


def _part(hass: HomeAssistant, key: str) -> Any:
    if (part := hass.data.get(key)) is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")
    return part


async def _answer(connection: websocket_api.ActiveConnection, msg_id: int, work: Any) -> None:
    try:
        result = await work
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return
    connection.send_result(msg_id, result)


def _settings_answer(hass: HomeAssistant, settings: SendSettings, source: str, remote_id: str) -> dict[str, Any]:
    answer = settings.public(source, remote_id)
    record = settings.record(source, remote_id)
    entities = {value for layer in (record.get("confirm"), *(record.get("buttons") or {}).values())
                for name, value in (layer or {}).items() if name in ("power_sensor", "sound_sensor", "state_entity") and value}
    return {**answer, "sensors": _part(hass, DATA_RESPONSES).sensor_info(entities)}


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/send_settings/get", vol.Required("control_id"): CONTROL_ID})
@websocket_api.async_response
async def ws_settings_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> dict[str, Any]:
        settings: SendSettings = _part(hass, DATA_SEND_SETTINGS)
        return _settings_answer(hass, settings, *settings.backing(msg["control_id"]))

    await _answer(connection, msg["id"], work())


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/send_settings/save",
    vol.Required("control_id"): CONTROL_ID,
    vol.Optional("confirm"): vol.Any(None, dict),
    vol.Optional("buttons"): vol.Any(None, vol.All(dict, vol.Length(max=64))),
    vol.Optional("emitter_backup"): vol.Any(None, vol.All(str, vol.Length(max=255))),
    vol.Optional("travel_s"): vol.Any(None, int, float),
})
@websocket_api.async_response
async def ws_settings_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> dict[str, Any]:
        settings: SendSettings = _part(hass, DATA_SEND_SETTINGS)
        changes = {key: msg[key] for key in ("confirm", "buttons", "emitter_backup", "travel_s") if key in msg}
        await settings.async_save(msg["control_id"], changes)
        return _settings_answer(hass, settings, *settings.backing(msg["control_id"]))

    await _answer(connection, msg["id"], work())


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/responses/list",
    vol.Required("control_id"): CONTROL_ID,
    vol.Optional("button_id"): ITEM_ID,
    vol.Optional("limit", default=MAX_PER_BUTTON): vol.All(int, vol.Range(min=1, max=MAX_PER_BUTTON * 64)),
})
@websocket_api.async_response
async def ws_responses_list(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    if not _read_allowed(hass, connection, msg["id"]):
        return

    async def work() -> dict[str, Any]:
        settings: SendSettings = _part(hass, DATA_SEND_SETTINGS)
        source, remote_id = settings.backing(msg["control_id"])
        rows = _part(hass, DATA_RESPONSES).list(source, remote_id, msg.get("button_id"), msg["limit"])
        return {"control_id": settings.public_id(source, remote_id), "responses": rows}

    await _answer(connection, msg["id"], work())


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/responses/subscribe", vol.Optional("control_id"): CONTROL_ID})
@callback
def ws_responses_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Pushes every step of «Did it respond?» (the `homemanager_response` event), of one control or of all."""
    msg_id = msg["id"]
    if not _read_allowed(hass, connection, msg_id):
        return
    try:
        responses: Responses = _part(hass, DATA_RESPONSES)
        wanted = None
        if "control_id" in msg:
            settings: SendSettings = _part(hass, DATA_SEND_SETTINGS)
            wanted = settings.public_id(*settings.backing(msg["control_id"]))
        if len(responses.listeners) >= MAX_SUBSCRIPTIONS_TOTAL:
            raise ModelError("too_many_subscriptions", "too many open subscriptions")
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return

    @callback
    def forward(payload: dict[str, Any]) -> None:
        if wanted is None or payload["control_id"] == wanted:
            connection.send_message(websocket_api.event_message(msg_id, payload))

    connection.subscriptions[msg_id] = responses.subscribe(forward)
    connection.send_result(msg_id)


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/window/move",
    vol.Exclusive("control_id", "window"): CONTROL_ID,
    vol.Exclusive("entity_id", "window"): vol.All(str, vol.Length(min=3, max=255)),
    vol.Required("position"): POSITION,
    vol.Optional("open"): ITEM_ID,
    vol.Optional("close"): ITEM_ID,
    vol.Optional("stop"): ITEM_ID,
})
@websocket_api.async_response
async def ws_window_move(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """A learned control: `{result: "sent", via, from, to, direction, seconds, stop, calibrating, backup?}` (or
    `{result: "unchanged"}`); a Home Assistant cover: `{result: "sent", via: "ha", to}`."""
    if not _read_allowed(hass, connection, msg["id"]):
        return

    async def work() -> dict[str, Any]:
        window: WindowMover = _part(hass, DATA_WINDOW)
        if "entity_id" in msg:
            return await window.async_move_cover(msg["entity_id"], msg["position"], connection.context(msg))
        if "control_id" not in msg:
            raise ModelError("invalid_window", "name a control or a cover")
        given = {role: msg[role] for role in ("open", "close", "stop") if role in msg}
        return await window.async_move(msg["control_id"], msg["position"], given)

    await _answer(connection, msg["id"], work())


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/window/assume", vol.Required("control_id"): CONTROL_ID,
                                  vol.Required("position"): POSITION})
@websocket_api.async_response
async def ws_window_assume(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Corrects the assumed position of a window, as `rf/assume` corrects an RF entity: nothing is sent."""
    if not _read_allowed(hass, connection, msg["id"]):
        return

    async def work() -> None:
        await _part(hass, DATA_WINDOW).async_assume(msg["control_id"], msg["position"])

    await _answer(connection, msg["id"], work())


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/window/state", vol.Optional("control_id"): CONTROL_ID})
@callback
def ws_window_state(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """`{windows: [{control_id, position, at, moving: {direction, to, position, seconds_left} | null, travel_s}]}`."""
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        rows = _part(hass, DATA_WINDOW).state(msg.get("control_id"))
    except ModelError as error:
        connection.send_error(msg["id"], error.code, str(error))
        return
    connection.send_result(msg["id"], {"windows": rows})
