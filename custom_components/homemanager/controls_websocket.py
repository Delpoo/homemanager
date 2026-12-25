"""Websocket API of the new program's controls (stage 3).

One rule, the one HomeManager already has (websocket.py `_read_allowed`): reading and sending are for an
active user who is an administrator or a viewer chosen in the integration options; configuring and
saving are for administrators. The old commands (`rf/*`, `remotes/ir/*`, `remotes/library`,
`remotes/absolute`, `remotes/resources`) keep working as they were.

- `remotes/controls` (+ `/subscribe`): every control, as readers see it, each button with its function and part;
- `remotes/press`: a button of any control; a Home Assistant button runs with the presser's context;
- `remotes/control/get|save|delete|learn`: HomeManager's own controls (`ha`, `none`), administrators;
- `remotes/control/parts/save` (stage 5): the fans and lights of any learned control, IR or RF, for Home Assistant
  (`rf/parts/save` generalized; that one keeps working for RF remotes as it was), administrators;
- `remotes/control/design/save`: the design the new interface's Editor draws for any control (control_design.py),
  administrators; `app_version` as the homes' writes send it (app_websocket.py);
- `remotes/absolute/send`: what a reader does with a full-state air (send, apply a program, resend,
  save the favourite, POWERFUL); `remotes/absolute` stays the administrator's command;
- `remotes/absolute/state` (+ `/subscribe`): the state and programs of every full-state control;
- `remotes/resend` (stage 5): «Resend state» of any control: a full-state air's state as one signal, a learned or
  Home Assistant control's buttons one by one, or a Home Assistant climate's state through `climate.*`; readers.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er

from .absolute_remotes import DATA_ABSOLUTE, SEND_COMMANDS, AbsoluteRemotes
from .app_validation import MAX_FUNCTION
from .app_websocket import APP_VERSION, _homes, _same_program
from .const import DOMAIN, MAX_SUBSCRIPTIONS_TOTAL
from .control_revision import NOT_SENT
from .controls import DATA_CONTROLS, HmControls
from .errors import ModelError
from .ir_model import MAX_CARRIER_HZ
from .remotes import DATA_REMOTES
from .rf_model import MAX_DESCRIPTION, MAX_NAME, MAX_PARTS, MAX_WIDGETS
from .rf_websocket import DATA_RF
from .websocket import _read_allowed

CONTROL_ID = vol.All(str, vol.Length(min=4, max=80))
ITEM_ID = vol.All(str, vol.Length(min=1, max=64))
TARGET_ID = vol.All(str, vol.Length(min=1, max=255))
REVISION = vol.Any(None, vol.All(str, vol.Length(max=40)))
BUTTON = {
    vol.Optional("id"): ITEM_ID,
    vol.Required("name"): vol.All(str, vol.Length(max=MAX_NAME)),
    vol.Optional("icon"): vol.Any(None, vol.All(str, vol.Length(max=72))),
    vol.Optional("service"): vol.Any(None, vol.All(str, vol.Length(max=160))),
    vol.Optional("target"): vol.Any(None, dict),
    vol.Optional("data"): vol.Any(None, dict),
    # What the button does (docs/app-schema.md), from the schema's catalogue; null or "" for none.
    vol.Optional("fn"): vol.Any(None, vol.All(str, vol.Length(max=MAX_FUNCTION))),
}
CONTROL = {
    vol.Optional("name"): vol.All(str, vol.Length(max=MAX_NAME)),
    vol.Optional("how"): vol.In(("ha", "none")),
    vol.Optional("icon"): vol.Any(None, vol.All(str, vol.Length(max=72))),
    vol.Optional("description"): vol.Any(None, vol.All(str, vol.Length(max=MAX_DESCRIPTION))),
    vol.Optional("buttons"): vol.All([BUTTON], vol.Length(max=64)),
    vol.Optional("layout"): vol.Any(None, vol.All(list, vol.Length(max=MAX_WIDGETS))),
}
IR_LEARNED = {
    vol.Required("candidate_id"): ITEM_ID,
    vol.Required("emitter_id"): TARGET_ID,
    vol.Required("carrier_hz"): vol.All(int, vol.Range(min=0, max=MAX_CARRIER_HZ)),
    vol.Optional("carrier_source", default="estimated"): vol.In(("estimated", "known")),
}
RF_LEARNED = {
    vol.Required("candidate_id"): vol.All(str, vol.Length(max=32)),
    vol.Optional("transmitter"): vol.All(str, vol.Length(max=64)),
    vol.Optional("pulse_us"): int,
    vol.Optional("repeats"): int,
    vol.Optional("wait_us"): int,
}


def _controls(hass: HomeAssistant) -> HmControls:
    if (controls := hass.data.get(DATA_CONTROLS)) is None:
        raise ModelError("not_loaded", "the HomeManager integration is not loaded")
    return controls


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
    for command in (ws_controls, ws_controls_subscribe, ws_press, ws_control_get, ws_control_save, ws_control_delete,
                    ws_control_learn, ws_absolute_send, ws_absolute_state, ws_absolute_state_subscribe, ws_control_parts_save,
                    ws_control_design_save, ws_resend):
        websocket_api.async_register_command(hass, command)


async def _send(connection: websocket_api.ActiveConnection, msg_id: int, work: Any) -> None:
    try:
        result = await work
    except ModelError as error:
        connection.send_error(msg_id, error.code, str(error))
        return
    connection.send_result(msg_id, result)


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/controls"})
@callback
def ws_controls(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    if not _read_allowed(hass, connection, msg["id"]):
        return
    try:
        connection.send_result(msg["id"], {"controls": _controls(hass).controls()})
    except ModelError as error:
        connection.send_error(msg["id"], error.code, str(error))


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


def _part_entities(hass: HomeAssistant) -> Callable[[Callable[[], None]], Callable[[], None]]:
    """The list names the Home Assistant entity of each RF part (`part_entity`): it changes when such an
    entity is added (after its part is saved) or gets another id."""

    def subscribe(listener: Callable[[], None]) -> Callable[[], None]:
        @callback
        def changed(event: Event[er.EventEntityRegistryUpdatedData]) -> None:
            entry = er.async_get(hass).async_get(event.data["entity_id"])
            if entry is not None and entry.platform == DOMAIN and entry.domain in ("fan", "light"):
                listener()

        return hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, changed)

    return subscribe


@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/controls/subscribe"})
@callback
def ws_controls_subscribe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Pushes an empty event whenever a control changes (RF, IR or HomeManager's own) or the entity of an RF
    part does; clients read the list again."""
    msg_id = msg["id"]
    if not _read_allowed(hass, connection, msg_id):
        return
    try:
        controls, rf, library = _controls(hass), hass.data[DATA_RF], hass.data[DATA_REMOTES]
    except (ModelError, KeyError):
        connection.send_error(msg_id, "not_loaded", "the HomeManager integration is not loaded")
        return
    _subscribe(hass, connection, msg_id, [controls.subscribe, rf.async_subscribe, library.subscribe_ir, _part_entities(hass)],
               lambda: connection.send_message(websocket_api.event_message(msg_id, {})))


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/press",
    vol.Required("control_id"): CONTROL_ID,
    vol.Required("button_id"): ITEM_ID,
})
@websocket_api.async_response
async def ws_press(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Answers {result: "sent", via: rf|ir|ha, emitter: name or null}; a button with no signal is `no_signal`."""
    if not _read_allowed(hass, connection, msg["id"]):
        return

    async def work() -> dict[str, Any]:
        return await _controls(hass).async_press(msg["control_id"], msg["button_id"], connection.context(msg))

    await _send(connection, msg["id"], work())


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "homemanager/remotes/control/get", vol.Required("control_id"): CONTROL_ID})
@callback
def ws_control_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """A control as the list shows it, plus the action, target and data of each Home Assistant button."""
    try:
        connection.send_result(msg["id"], _controls(hass).control(msg["control_id"], commands=True))
    except ModelError as error:
        connection.send_error(msg["id"], error.code, str(error))


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/control/save",
    # Omitted: a new control (name and how required); its id comes from its name.
    vol.Optional("control_id"): CONTROL_ID,
    vol.Required("control"): CONTROL,
    vol.Optional("expected_updated_at"): REVISION,
})
@websocket_api.async_response
async def ws_control_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> dict[str, Any]:
        controls = _controls(hass)
        task = hass.async_create_task(controls.async_save(msg.get("control_id"), msg["control"],
                                                          msg.get("expected_updated_at", NOT_SENT)), "HomeManager control save")
        return await asyncio.shield(task)

    await _send(connection, msg["id"], work())


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/control/delete",
    vol.Required("control_id"): CONTROL_ID,
    vol.Optional("expected_updated_at"): REVISION,
})
@websocket_api.async_response
async def ws_control_delete(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> dict[str, Any]:
        controls = _controls(hass)
        task = hass.async_create_task(controls.async_delete(msg["control_id"], msg.get("expected_updated_at", NOT_SENT)),
                                      "HomeManager control delete")
        await asyncio.shield(task)
        return {}

    await _send(connection, msg["id"], work())


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/control/learn",
    vol.Required("control_id"): CONTROL_ID,
    vol.Required("button_id"): ITEM_ID,
    # The capture: infrared from `remotes/ir/capture` on this connection, RF from `rf/capture`.
    vol.Exclusive("ir", "signal"): IR_LEARNED,
    vol.Exclusive("rf", "signal"): RF_LEARNED,
    vol.Optional("expected_updated_at"): REVISION,
})
@websocket_api.async_response
async def ws_control_learn(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The first learned button of a control without signals: it becomes IR or RF and keeps its id."""
    async def work() -> dict[str, Any]:
        controls = _controls(hass)
        task = hass.async_create_task(controls.async_learn(connection, msg["control_id"], msg["button_id"], msg.get("ir"),
                                                           msg.get("rf"), msg.get("expected_updated_at", NOT_SENT)),
                                      "HomeManager control learn")
        return await asyncio.shield(task)

    await _send(connection, msg["id"], work())


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/absolute/send",
    vol.Required("control_id"): ITEM_ID,
    vol.Required("command"): vol.In(SEND_COMMANDS),
    vol.Optional("fields", default=dict): {
        vol.Optional("state"): {str: vol.Any(bool, str, int, float)},
        vol.Optional("program_id"): ITEM_ID,
        # Stage 5 · `resend`: 1 to 3 times, with a pause of 200 to 2000 ms after each signal.
        vol.Optional("times"): int,
        vol.Optional("gap_ms"): int,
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


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/control/parts/save",
    vol.Required("control_id"): CONTROL_ID,
    # The whole list, as `rf/parts/save` takes it: [{id?, name, kind: fan|light, speeds?, roles: {role: button_id}}].
    vol.Required("parts"): vol.All([dict], vol.Length(max=MAX_PARTS)),
    vol.Optional("expected_updated_at"): REVISION,
})
@websocket_api.async_response
async def ws_control_parts_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Stage 5 · the parts of a learned control (`rf:`, `ir:`, or an `hm:` control that learned its signals), IR
    or RF: each fan or light becomes a Home Assistant entity. Answers the control as `remotes/control/get`."""
    async def work() -> dict[str, Any]:
        controls = _controls(hass)
        task = hass.async_create_task(controls.async_put_parts(msg["control_id"], msg["parts"],
                                                               msg.get("expected_updated_at", NOT_SENT)),
                                      "HomeManager control parts")
        return await asyncio.shield(task)

    await _send(connection, msg["id"], work())


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/control/design/save",
    vol.Required("control_id"): CONTROL_ID,
    # null takes the design away: the control shows its type's template again.
    vol.Required("design"): vol.Any(None, dict),
    # Required, unlike in the older commands: a design is never saved over one its author did not see.
    vol.Required("expected_updated_at"): REVISION,
    vol.Required("app_version"): APP_VERSION,
})
@websocket_api.async_response
async def ws_control_design_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Answers {updated_at}, the control's revision after this same save."""
    async def work() -> dict[str, Any]:
        _same_program(_homes(hass), msg["app_version"])
        controls = _controls(hass)
        task = hass.async_create_task(controls.async_put_design(msg["control_id"], msg["design"], msg["expected_updated_at"]),
                                      "HomeManager control design")
        return await asyncio.shield(task)

    await _send(connection, msg["id"], work())


@websocket_api.websocket_command({
    vol.Required("type"): "homemanager/remotes/resend",
    # One of: a full-state air (its state as one signal), a control's buttons one by one, a climate of Home Assistant.
    vol.Exclusive("absolute_id", "what"): ITEM_ID,
    vol.Exclusive("control_id", "what"): CONTROL_ID,
    vol.Exclusive("entity_id", "what"): TARGET_ID,
    # With control_id: the buttons that make the state, in the order they are sent.
    vol.Optional("buttons"): vol.All([ITEM_ID], vol.Length(min=1, max=12)),
    # With entity_id: what of the climate's state is sent again (all when left out).
    vol.Optional("parts"): vol.All([vol.In(("mode", "temperature", "fan", "swing"))], vol.Length(min=1, max=4)),
    # 1 to 3 times (1 when left out), with a pause of 200 to 2000 ms (500) after each signal or action.
    vol.Optional("times"): int,
    vol.Optional("gap_ms"): int,
})
@websocket_api.async_response
async def ws_resend(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Stage 5 · «Resend state», for readers as `remotes/press`. Answers {result: "sent", via, how: full|each|climate,
    sent: how many signals or actions went}, plus `services` for a climate and `control` for a full-state air (as
    `remotes/absolute/state` gives it)."""
    if not _read_allowed(hass, connection, msg["id"]):
        return
    options = {key: msg[key] for key in ("times", "gap_ms") if key in msg}

    async def work() -> dict[str, Any]:
        if "absolute_id" in msg:
            manager = _absolute(hass)
            times = options.get("times", 1)
            task = hass.async_create_task(manager.async_command("resend", msg["absolute_id"], options),
                                          "HomeManager resend state")
            await asyncio.shield(task)
            control = next((item for item in manager.reader_state()["controls"] if item["id"] == msg["absolute_id"]), {})
            return {"result": "sent", "via": "ir", "how": "full", "sent": times, "control": control}
        controls = _controls(hass)
        if "control_id" in msg:
            if "buttons" not in msg:
                raise ModelError("invalid_resend", "name the buttons to send, in order")
            job = controls.async_resend_buttons(msg["control_id"], msg["buttons"], options, connection.context(msg))
        elif "entity_id" in msg:
            job = controls.async_resend_climate(msg["entity_id"], msg.get("parts"), options, connection.context(msg))
        else:
            raise ModelError("invalid_resend", "name a full-state air, a control or a climate")
        return await asyncio.shield(hass.async_create_task(job, "HomeManager resend state"))

    await _send(connection, msg["id"], work())
