"""Websocket API of the new program's controls (stage 3).

One rule, the one HomeManager already has (websocket.py `_read_allowed`): reading and sending are for an
active user who is an administrator or a viewer chosen in the integration options; configuring and
saving are for administrators. The old commands (`rf/*`, `remotes/ir/*`, `remotes/library`,
`remotes/absolute`, `remotes/resources`) keep working as they were.

- `remotes/absolute/send`: what a reader does with a full-state air (send, apply a program, resend,
  save the favourite, POWERFUL); `remotes/absolute` stays the administrator's command;
- `remotes/absolute/state` (+ `/subscribe`): the state and programs of every full-state control.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .absolute_remotes import DATA_ABSOLUTE, SEND_COMMANDS, AbsoluteRemotes
from .const import DOMAIN, MAX_SUBSCRIPTIONS_TOTAL
from .errors import ModelError
from .websocket import _read_allowed

ITEM_ID = vol.All(str, vol.Length(min=1, max=64))


def _absolute(hass: HomeAssistant) -> AbsoluteRemotes:
    if (manager := hass.data.get(DATA_ABSOLUTE)) is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")
    return manager


def _still_reader(hass: HomeAssistant, connection: websocket_api.ActiveConnection) -> bool:
    """Revocations apply to open subscriptions as well as new requests (as `home/subscribe`)."""
    user = connection.user
    store = hass.data.get(DOMAIN)
    return bool(store and user and user.is_active and (user.is_admin or user.id in store.viewer_user_ids))


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_absolute_send, ws_absolute_state, ws_absolute_state_subscribe):
        websocket_api.async_register_command(hass, command)


async def _send(connection: websocket_api.ActiveConnection, msg_id: int, work: Any) -> None:
    try:
        result = await work
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return
    connection.send_result(msg_id, result)


def _subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg_id: int,
               sources: list[Callable[[Callable[[], None]], Callable[[], None]]], push: Callable[[], None]) -> None:
    if len(connection.subscriptions) >= MAX_SUBSCRIPTIONS_TOTAL:
        connection.send_error(msg_id, "too_many_subscriptions", "too many open subscriptions")
        return

    @callback
    def changed() -> None:
        if _still_reader(hass, connection):
            push()

    stops = [subscribe(changed) for subscribe in sources]

    @callback
    def stop() -> None:
        for unsubscribe in stops:
            unsubscribe()

    connection.subscriptions[msg_id] = stop
    connection.send_result(msg_id)


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/absolute/send",
    vol.Required("control_id"): ITEM_ID,
    vol.Required("command"): vol.In(SEND_COMMANDS),
    vol.Optional("fields", default=dict): {
        vol.Optional("state"): {str: vol.Any(bool, str, int, float)},
        vol.Optional("program_id"): ITEM_ID,
    },
})
@websocket_api.async_response
async def ws_absolute_send(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Readers send a full-state air: `send` (a state), `run-program`, `resend` (the current state again),
    `preset` (save the favourite, SMART SET) and `powerful`. Answers the control as `remotes/absolute/state`."""
    if not _read_allowed(hass, connection, msg["id"]):
        return

    async def work() -> dict[str, Any]:
        manager = _absolute(hass)
        task = hass.async_create_task(manager.async_command(msg["command"], msg["control_id"], msg["fields"]),
                                      "HomeManager absolute control send")
        await asyncio.shield(task)
        return next((item for item in manager.reader_state()["controls"] if item["id"] == msg["control_id"]), {})

    await _send(connection, msg["id"], work())


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/absolute/state"})
@callback
def ws_absolute_state(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The state, programs and design of every full-state control, with no signal or configuration."""
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        connection.send_result(msg["id"], _absolute(hass).reader_state())
    except ModelError as error:
        connection.send_error(msg["id"], error.code, str(error))


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/absolute/state/subscribe"})
@callback
def ws_absolute_state_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Sends {controls: [...]} as `remotes/absolute/state` now and again after every change."""
    msg_id = msg["id"]
    if not _read_allowed(hass, connection, msg_id):
        return
    try:
        manager = _absolute(hass)
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return

    @callback
    def push() -> None:
        connection.send_message(websocket_api.event_message(msg_id, manager.reader_state()))

    _subscribe(hass, connection, msg_id, [manager.subscribe], push)
    if msg_id in connection.subscriptions:
        push()
