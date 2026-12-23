"""Stage 5 of the controls: how they send (send_settings.py). Set up and unloaded here, with their websocket
commands; administrators change the settings.

- `remotes/send_settings/get` {control_id} → `{control_id, confirm, buttons, emitter_backup, travel_s}`.
- `remotes/send_settings/save` {control_id, confirm?, buttons?, emitter_backup?, travel_s?} → the same answer.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .controls import HmControls
from .errors import ModelError
from .ir import IrManager
from .remotes import RemotesLibrary
from .rf import RfManager
from .send_settings import DATA_SEND_SETTINGS, SendSettings

CONTROL_ID = vol.All(str, vol.Length(min=4, max=80))


async def async_setup(hass: HomeAssistant, rf: RfManager, library: RemotesLibrary, ir: IrManager, controls: HmControls) -> None:
    settings = SendSettings(hass, rf, library, ir, controls)
    await settings.async_load()
    hass.data[DATA_SEND_SETTINGS] = settings
    rf.backup_for = ir.backup_for = settings.backup_for
    for command in (ws_settings_get, ws_settings_save):
        websocket_api.async_register_command(hass, command)


async def async_unload(hass: HomeAssistant, rf: RfManager | None, ir: IrManager | None) -> None:
    for manager in (rf, ir):
        if manager is not None:
            manager.backup_for = None
            manager.on_pressed = None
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
    return settings.public(source, remote_id)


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
