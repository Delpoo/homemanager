"""Home Assistant entities built from learned remotes, RF and IR (stage 5).

Each remote becomes a device. Its parts decide its entities:

- each fan part becomes a fan, each light part a light, made of the buttons
  that have a role in that part (rf_model.py `ROLES`; an IR remote's parts are
  the same, ir_model.py);
- every RF button without a role becomes a button entity (timers, brightness
  steps, modes...); every IR button already is one (button.py), with or without
  a role, because it was one before IR remotes had parts.

A source says where the remotes of one kind live and how their buttons are
sent: `RfSource` (rf.py) and `IrSource` (remotes.py, ir.py). A control of Home
Assistant (`ha`, controls.py) is made of Home Assistant entities already, so it
has no source and no part entities.

IR and RF are one-way, so every state here is assumed: it is what was last
sent, restored across restarts, and it can be corrected without sending
anything (`rf/assume`, for the part entities of both sources).
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass
import re
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .ir import DATA_IR, IrManager
from .ir_model import IrRemote
from .model import ModelError
from .remotes import DATA_REMOTES, RemotesLibrary
from .rf import RfManager
from .rf_model import Part, Remote
from .rf_websocket import DATA_RF

SPEED = re.compile(r"speed_(\d+)")
# Pause between presses when a speed is reached by repeated "faster/slower".
STEP_DELAY_SECONDS = 0.4


@dataclass(frozen=True)
class FanShape:
    """How a fan part sets its speed; derived only from its roles."""

    speed_count: int
    direct_speeds: bool


def fan_shape(part: Part) -> FanShape:
    levels = sorted(int(match.group(1)) for role in part.roles if (match := SPEED.fullmatch(role)))
    stepping = {"speed_up", "speed_down"} <= set(part.roles)
    speed_count = levels[-1] if levels else (part.speeds or 0) if stepping else 0
    return FanShape(speed_count, bool(levels))


def parts_of(remote: Remote | IrRemote, kind: str) -> list[str]:
    return [key for key, part in remote.parts.items() if part.kind == kind]


def loose_buttons(remote: Remote) -> list[str]:
    """Buttons without a role in any part: each one is a button entity."""
    used = {button for part in remote.parts.values() for button in part.roles.values()}
    return [key for key in remote.buttons if key not in used]


def role(part: Part, *roles: str) -> str | None:
    for name in roles:
        if name in part.roles:
            return part.roles[name]
    return None


def assumed(state: str | None) -> bool:
    """The assumed on/off of a part entity from its last state: on only if it was on. A new entity has sent
    nothing yet, so the device is taken as off."""
    return state == "on"


def toggle_needed(is_on: bool, wanted: bool) -> bool:
    """A toggle is pressed only when the assumed state is the opposite of what is asked: `turn_on` presses it
    only when the device is assumed off, `turn_off` only when it is assumed on. Pressing it anyway would switch
    the device the wrong way."""
    return is_on is not wanted


class RfSource:
    """RF remotes (rf.py): their parts, how a button is sent and the echo of each transmission."""

    kind = "rf"
    model = "RF remote"

    def __init__(self, manager: RfManager) -> None:
        self.manager = manager

    @property
    def entities(self) -> dict[str, Any]:
        """Part entities by unique id: `rf/assume` finds them here (rf.py `assume`)."""
        return self.manager.entities

    def remotes(self) -> list[Remote]:
        return list(self.manager.library.remotes.values())

    def remote(self, remote_id: str) -> Remote | None:
        return self.manager.library.remotes.get(remote_id)

    async def async_press(self, remote_id: str, button_id: str) -> None:
        await self.manager.async_press(remote_id, button_id)

    def subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        return self.manager.async_subscribe(listener)

    @staticmethod
    def unique_id(remote_id: str, key: str) -> str:
        return f"rf_{remote_id}_{key}"

    @staticmethod
    def device_id(remote_id: str) -> str:
        return f"rf_{remote_id}"

    def on_air(self, remote_id: str) -> dict[str, Any]:
        """Echo of the remote's last transmission: whether a receiver heard it on
        air. Evidence that it was emitted, never of the device's state."""
        echo = self.manager.echoes.get(remote_id)
        return {"homemanager_on_air": dict(echo)} if echo else {}


class IrSource:
    """IR remotes (remotes.py, sent by ir.py). Their part entities share the RF registry of part entities, so
    `rf/assume` corrects them too; they belong to the device of the remote's IR button entities (button.py)."""

    kind = "ir"
    model = "IR remote"

    def __init__(self, library: RemotesLibrary, ir: IrManager, entities: dict[str, Any]) -> None:
        self.library = library
        self.ir = ir
        self.entities = entities

    def remotes(self) -> list[IrRemote]:
        return list(self.library.ir_remotes())

    def remote(self, remote_id: str) -> IrRemote | None:
        try:
            return self.library.ir_remote(remote_id)
        except ModelError:
            return None

    async def async_press(self, remote_id: str, button_id: str) -> None:
        self.ir.press(remote_id, button_id)

    def subscribe(self, listener: Callable[[], None]) -> Callable[[], None]:
        return self.library.subscribe_ir(listener)

    @staticmethod
    def unique_id(remote_id: str, key: str) -> str:
        return f"ir_{remote_id}_{key}"

    @staticmethod
    def device_id(remote_id: str) -> str:
        return f"ir:{remote_id}"

    @staticmethod
    def on_air(remote_id: str) -> dict[str, Any]:
        return {}


Source = RfSource | IrSource


def part_sources(hass: HomeAssistant) -> list[Source]:
    """Where part entities come from: every learned remote, RF and IR."""
    rf: RfManager = hass.data[DATA_RF]
    return [RfSource(rf), IrSource(hass.data[DATA_REMOTES], hass.data[DATA_IR], rf.entities)]


def part_unique_id(kind: str, remote_id: str, part_id: str) -> str:
    """The unique id of a part's fan or light entity (controls.py names it in `part_entity`)."""
    return (IrSource if kind == "ir" else RfSource).unique_id(remote_id, part_id)


class RemoteEntity(Entity):
    """Base: reads its remote live from its source on every access."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_assumed_state = True

    def __init__(self, manager: RfManager | Source, remote_id: str, key: str) -> None:
        self.source: Source = manager if isinstance(manager, (RfSource, IrSource)) else RfSource(manager)
        self.remote_id = remote_id
        self._attr_unique_id = self.source.unique_id(remote_id, key)

    @property
    def remote(self) -> Remote | IrRemote | None:
        return self.source.remote(self.remote_id)

    @property
    def available(self) -> bool:
        return self.remote is not None

    @property
    def device_info(self) -> DeviceInfo:
        remote = self.remote
        return DeviceInfo(
            identifiers={(DOMAIN, self.source.device_id(self.remote_id))},
            name=remote.name if remote else self.remote_id,
            manufacturer="HomeManager",
            model=self.source.model,
        )

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        # Lets HomeManager panels offer "correct state" for this entity. Panels read `homemanager_remote` as an
        # RF remote's id, so an IR part names its remote as the IR buttons do (button.py).
        if self.source.kind == "ir":
            return {"homemanager_ir_remote": self.remote_id}
        return {"homemanager_remote": self.remote_id, **self.on_air()}

    def on_air(self) -> dict[str, Any]:
        """Echo of the remote's last transmission (RF only)."""
        return self.source.on_air(self.remote_id)

    async def press(self, button_id: str | None) -> None:
        if button_id is None:
            raise HomeAssistantError("This remote has no button for that")
        try:
            await self.source.async_press(self.remote_id, button_id)
        except ModelError as error:
            raise HomeAssistantError(str(error)) from error

    async def step(self, button_id: str | None, times: int) -> None:
        for index in range(times):
            if index:
                await asyncio.sleep(STEP_DELAY_SECONDS)
            await self.press(button_id)

    def assume(self, is_on: bool) -> None:
        """Corrects the assumed state without sending anything."""
        raise ModelError("not_assumable", "this entity has no state to correct")

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.source.entities[self.unique_id] = self  # type: ignore[index]

    async def async_will_remove_from_hass(self) -> None:
        self.source.entities.pop(self.unique_id, None)  # type: ignore[arg-type]
        await super().async_will_remove_from_hass()


class PartEntity(RemoteEntity):
    """A fan or light made of the buttons that have a role in one part."""

    def __init__(self, manager: RfManager | Source, remote_id: str, key: str) -> None:
        super().__init__(manager, remote_id, key)
        self.part_id = key

    @property
    def part(self) -> Part | None:
        remote = self.remote
        return remote.parts.get(self.part_id) if remote else None

    @property
    def available(self) -> bool:
        return self.part is not None

    @property
    def name(self) -> str | None:
        # A part named like its remote is the remote itself (the device name).
        part, remote = self.part, self.remote
        if not part or not remote or part.name.casefold() == remote.name.casefold():
            return None
        return part.name


def async_setup_platform_entities(
    hass: HomeAssistant,
    manager: RfManager | Source,
    platform: str,
    wanted: Callable[[Any], list[str]],
    build: Callable[[str, str], Entity],
    add: AddEntitiesCallback,
) -> Callable[[], None]:
    """Keeps a platform's entities in step with a source's remotes: adds new ones,
    removes those whose remote or button disappeared, refreshes the rest."""
    source: Source = manager if isinstance(manager, (RfSource, IrSource)) else RfSource(manager)
    current: dict[str, Entity] = {}

    @callback
    def sync() -> None:
        desired: dict[str, tuple[str, str]] = {}
        for remote in source.remotes():
            for key in wanted(remote):
                desired[source.unique_id(remote.remote_id, key)] = (remote.remote_id, key)
        new = [build(remote_id, key) for unique_id, (remote_id, key) in desired.items() if unique_id not in current]
        for entity in new:
            current[entity.unique_id] = entity  # type: ignore[index]
        if new:
            add(new)
        registry = er.async_get(hass)
        for unique_id in [unique_id for unique_id in current if unique_id not in desired]:
            entity = current.pop(unique_id)
            if entity_id := registry.async_get_entity_id(platform, DOMAIN, unique_id):
                registry.async_remove(entity_id)
        for entity in current.values():
            if entity.hass and entity not in new:
                entity.async_write_ha_state()

    sync()
    return source.subscribe(sync)


def async_setup_part_entities(
    hass: HomeAssistant,
    platform: str,
    build: Callable[[Source, str, str], Entity],
    add: AddEntitiesCallback,
) -> list[Callable[[], None]]:
    """The fans or the lights (`platform`) of every learned remote's parts, RF and IR."""
    return [
        async_setup_platform_entities(
            hass, source, platform, lambda remote: parts_of(remote, platform),
            lambda remote_id, key, source=source: build(source, remote_id, key), add,
        )
        for source in part_sources(hass)
    ]
