"""Stand-ins for the native ESPHome API pieces that HomeManager imports.

HomeManager's IR proxy (`custom_components/homemanager/ir_proxy.py`) imports
`InfraredCapability`, `InfraredInfo` and `APIConnectionError` from
`aioesphomeapi`, and `build_device_unique_id` from
`homeassistant.components.esphome.entry_data`. A disposable Home Assistant
started with `--skip-pip`, and the test environment, have no `aioesphomeapi`,
and the real ESPHome integration cannot load without it. When the library is
missing, `ensure()` puts small modules with those names in `sys.modules`; when
it is present, the real classes are used and only the `entry_data` module is
provided (re-exporting the library's own function, as Home Assistant does).
The core ESPHome package is never imported.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import enum
import importlib
import sys
from types import ModuleType
from typing import Any

STUB_FLAG = "__hm_fake_stub__"
API_MODULE = "aioesphomeapi"
ENTRY_DATA_MODULE = "homeassistant.components.esphome.entry_data"


class InfraredCapability(enum.IntFlag):
    TRANSMITTER = 1 << 0
    RECEIVER = 1 << 1


@dataclass(frozen=True)
class InfraredInfo:
    object_id: str = ""
    key: int = 0
    name: str = ""
    device_id: int = 0
    capabilities: int = 0
    receiver_frequency: int = 0


@dataclass(frozen=True)
class InfraredRFReceiveEvent:
    device_id: int = 0
    key: int = 0
    timings: list[int] = field(default_factory=list)


class APIConnectionError(Exception):
    """Raised by the native client while the node is not connected."""


_TYPE_NAMES: dict[type, str] = {InfraredInfo: "infrared"}


def build_unique_id(formatted_mac: str, entity_info: Any, *, version: int = 1) -> str:
    """Same formats as aioesphomeapi (versions 1 to 3)."""
    entity_type = _TYPE_NAMES.get(type(entity_info), "infrared")
    if version == 1:
        return f"{formatted_mac}-{entity_type}-{entity_info.object_id}"
    if version == 2:
        return f"{formatted_mac}-{entity_type}-{entity_info.name}"
    if version == 3:
        return f"{formatted_mac}/{entity_info.device_id}/{entity_type}/{entity_info.name}"
    raise ValueError(f"Unsupported unique id version: {version}")


def build_device_unique_id(formatted_mac: str, entity_info: Any, *, version: int = 3) -> str:
    base = build_unique_id(formatted_mac, entity_info, version=version)
    if version != 3 and entity_info.device_id:
        return f"{base}@{entity_info.device_id}"
    return base


def _stub(name: str, **members: Any) -> ModuleType:
    module = ModuleType(name)
    module.__dict__.update(members)
    setattr(module, STUB_FLAG, True)
    return module


def ensure() -> ModuleType:
    """Returns the `aioesphomeapi` module HomeManager will import (real or
    stand-in) and makes sure `entry_data` resolves without the core ESPHome
    package."""
    api = sys.modules.get(API_MODULE)
    if api is None:
        try:
            api = importlib.import_module(API_MODULE)
        except ImportError:
            api = _stub(
                API_MODULE,
                InfraredCapability=InfraredCapability,
                InfraredInfo=InfraredInfo,
                InfraredRFReceiveEvent=InfraredRFReceiveEvent,
                APIConnectionError=APIConnectionError,
                build_unique_id=build_unique_id,
                build_device_unique_id=build_device_unique_id,
            )
            sys.modules[API_MODULE] = api
    if ENTRY_DATA_MODULE not in sys.modules:
        sys.modules[ENTRY_DATA_MODULE] = _stub(
            ENTRY_DATA_MODULE, build_device_unique_id=getattr(api, "build_device_unique_id", build_device_unique_id)
        )
    return api


def remove_stubs() -> None:
    """Takes the stand-ins out of `sys.modules` (tests call this on teardown)."""
    for name in (API_MODULE, ENTRY_DATA_MODULE):
        if getattr(sys.modules.get(name), STUB_FLAG, False):
            del sys.modules[name]
