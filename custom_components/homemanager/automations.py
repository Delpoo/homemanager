"""Automations: stopping what one is doing without leaving it paused.

An automation is Home Assistant's: the interface runs it, pauses it and reads its history with Home Assistant's own
actions. Only stopping a run is here. Home Assistant stops it by turning the automation off, which also keeps it from
running again; from a browser that would take two messages, and a connection lost between them would leave it paused with
nobody knowing.

Websocket (readers, as the homes): `homemanager/automations/cancel {entity_id}` answers `{stopped, on}` once none of
the runs it had is going: how many they were, and whether the automation is active, as it was before. It runs with the
context of the person who asks, so Home Assistant checks their rights. Refusals: `unknown_automation`, `not_running`,
`left_paused` (it was stopped, and Home Assistant did not turn it on again) or the error's code.
"""
from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.const import ATTR_ENTITY_ID, SERVICE_TURN_OFF, SERVICE_TURN_ON, STATE_ON
from homeassistant.core import Context, HomeAssistant, callback

from .errors import ModelError
from .timers import error_code, reader

_LOGGER = logging.getLogger(__name__)
AUTOMATION = "automation"


async def async_cancel(hass: HomeAssistant, entity_id: str, context: Context) -> dict[str, Any]:
    """Stops every run of an automation and leaves it as active as it was."""
    state = hass.states.get(entity_id)
    if state is None or state.domain != AUTOMATION:
        raise ModelError("unknown_automation", "Home Assistant has no such automation")
    runs = state.attributes.get("current") or 0
    if not runs:
        raise ModelError("not_running", "the automation is not running")
    active = state.state == STATE_ON
    try:
        await hass.services.async_call(
            AUTOMATION, SERVICE_TURN_OFF, {ATTR_ENTITY_ID: entity_id, "stop_actions": True}, blocking=True, context=context)
    finally:
        # Whatever came of stopping it: turning on one that is on changes nothing.
        if active:
            try:
                await hass.services.async_call(
                    AUTOMATION, SERVICE_TURN_ON, {ATTR_ENTITY_ID: entity_id}, blocking=True, context=context)
            except Exception as error:
                if (now := hass.states.get(entity_id)) is None or now.state != STATE_ON:
                    _LOGGER.warning("%s was stopped and could not be turned on again: %s", entity_id, error)
                    raise ModelError("left_paused", "it was stopped, and could not be turned on again") from error
    return {"stopped": runs, "on": active}


@callback
def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_cancel)


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/automations/cancel",
    vol.Required("entity_id"): vol.All(str, vol.Length(min=1, max=255)),
})
@websocket_api.async_response
async def ws_cancel(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        reader(hass, connection)
        answer = await async_cancel(hass, msg["entity_id"], connection.context(msg))
    except Exception as error:  # noqa: BLE001 - whatever it ran into, who asked is told that it was not done
        connection.send_error(msg["id"], error_code(error), str(error))
        return
    connection.send_result(msg["id"], answer)
