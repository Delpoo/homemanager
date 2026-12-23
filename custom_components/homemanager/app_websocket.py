"""Websocket API of the homes of the new program (app_homes.py, docs/app-home.md).

One rule, the one HomeManager already has (websocket.py `_read_allowed`): reading is for an active user who is an
administrator or a viewer chosen in the integration options; saving and deleting are for administrators. Moving a
portable symbol is the one write a reader makes.

- `app/homes`, `app/home/get`, `app/home/subscribe`: readers;
- `app/home/save`, `app/home/delete`: administrators;
- `app/home/move`: readers, only the positions of portable symbols.

Every write sends `app_version`, the release the panel was built with. A tab opened before an update runs the old
program: its write is refused with `version_mismatch` (message `server:<version>`), and the panel asks to reload.
"""

from __future__ import annotations

import asyncio
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .app_homes import AppHomes
from .app_validation import LIMITS, SYMBOL_ID
from .const import DOMAIN
from .errors import ModelError
from .websocket import HOME_ID, _error, _read_allowed, _store

REVISION = vol.All(int, vol.Range(min=1))
APP_VERSION = vol.All(str, vol.Length(min=1, max=40))
SHARE = vol.All(vol.Any(int, float), vol.Range(min=0, max=1))
MOVE = {
    vol.Required("symbol"): vol.All(str, vol.Match(rf"^{SYMBOL_ID.pattern}\Z")),
    vol.Required("x"): SHARE,
    vol.Required("y"): SHARE,
}


def _homes(hass: HomeAssistant) -> AppHomes:
    return _store(hass).app


def _still_reader(hass: HomeAssistant, connection: websocket_api.ActiveConnection) -> bool:
    """Revocations apply to open subscriptions as well as new requests (as `home/subscribe`)."""
    user = connection.user
    store = hass.data.get(DOMAIN)
    return bool(store and user and user.is_active and (user.is_admin or user.id in store.viewer_user_ids))


def _same_program(homes: AppHomes, app_version: str) -> None:
    if homes.program_version is None or app_version != homes.program_version:
        raise ModelError("version_mismatch", f"server:{homes.program_version}")


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in (ws_app_homes, ws_app_home_get, ws_app_home_save, ws_app_home_delete, ws_app_home_subscribe, ws_app_home_move):
        websocket_api.async_register_command(hass, command)


async def _shielded(hass: HomeAssistant, work: Any, name: str) -> Any:
    """A write runs to its end even if the connection closes meanwhile (its files and list stay consistent)."""
    return await asyncio.shield(hass.async_create_task(work, name))


@websocket_api.websocket_command({vol.Required("type"): "homemanager/app/homes"})
@callback
def ws_app_homes(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Every readable home (`summary`), and the release the server runs, so a panel can offer to reload."""
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        homes = _homes(hass)
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"], {"homes": homes.summaries(), "app_version": homes.program_version})


@websocket_api.websocket_command({vol.Required("type"): "homemanager/app/home/get", vol.Required("home_id"): HOME_ID})
@callback
def ws_app_home_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        home = _homes(hass).get(msg["home_id"])
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"], {**home.summary(), "document": home.document})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "homemanager/app/home/save",
        vol.Required("home_id"): HOME_ID,
        # null creates the home; otherwise it must equal the stored revision.
        vol.Required("expected_revision"): vol.Any(None, REVISION),
        vol.Required("document"): dict,
        vol.Required("app_version"): APP_VERSION,
    }
)
@websocket_api.async_response
async def ws_app_home_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        homes = _homes(hass)
        _same_program(homes, msg["app_version"])
        home = await _shielded(hass, homes.async_save(msg["home_id"], msg["expected_revision"], msg["document"], connection.user.id),
                               "HomeManager home save")
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"], home.summary())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "homemanager/app/home/delete",
        vol.Required("home_id"): HOME_ID,
        vol.Required("expected_revision"): REVISION,
        vol.Required("app_version"): APP_VERSION,
    }
)
@websocket_api.async_response
async def ws_app_home_delete(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        homes = _homes(hass)
        _same_program(homes, msg["app_version"])
        await _shielded(hass, homes.async_delete(msg["home_id"], msg["expected_revision"]), "HomeManager home delete")
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "homemanager/app/home/subscribe", vol.Required("home_id"): HOME_ID})
@callback
def ws_app_home_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Pushes {home_id, revision, deleted: false} on every save or move and {revision: null, deleted: true} on delete.
    Only revision numbers are pushed; clients read the document themselves."""
    msg_id = msg["id"]
    if not _read_allowed(hass, connection, msg_id):
        return

    @callback
    def forward(home_id: str, revision: int | None) -> None:
        if _still_reader(hass, connection):
            connection.send_message(websocket_api.event_message(msg_id, {"home_id": home_id, "revision": revision, "deleted": revision is None}))

    try:
        unsubscribe = _homes(hass).async_subscribe(msg["home_id"], forward, id(connection))
    except ModelError as error:
        _error(connection, msg_id, error)
        return
    connection.subscriptions[msg_id] = unsubscribe
    connection.send_result(msg_id)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "homemanager/app/home/move",
        vol.Required("home_id"): HOME_ID,
        vol.Required("expected_revision"): REVISION,
        vol.Required("moves"): vol.All([MOVE], vol.Length(min=1, max=LIMITS["symbols"])),
        vol.Required("app_version"): APP_VERSION,
    }
)
@websocket_api.async_response
async def ws_app_home_move(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """A reader moves portable symbols in Uso. Answers the summary and each symbol that changed ({id, position,
    space}: the server sets a portable symbol's space from the zones). Any other symbol refuses the whole move."""
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        homes = _homes(hass)
        _same_program(homes, msg["app_version"])
        home, changed = await _shielded(hass, homes.async_move(msg["home_id"], msg["expected_revision"], msg["moves"], connection.user.id),
                                        "HomeManager home move")
    except ModelError as error:
        _error(connection, msg["id"], error)
        return
    connection.send_result(msg["id"], {**home.summary(), "symbols": changed})
