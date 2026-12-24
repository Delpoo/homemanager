"""Config flow of the ESPHome stand-in: nodes imported from `hm_fake:` and
nodes "discovered" over zeroconf, which wait in `config_entries/flow/progress`
for confirmation as a real ESPHome discovery does."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers.device_registry import format_mac
from homeassistant.helpers.service_info.zeroconf import ZeroconfServiceInfo

DOMAIN = "esphome"


class EsphomeFakeFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    def __init__(self) -> None:
        self._data: dict[str, Any] = {}

    async def async_step_import(self, import_data: dict[str, Any]) -> ConfigFlowResult:
        await self.async_set_unique_id(format_mac(import_data["mac"]))
        self._abort_if_unique_id_configured(updates=import_data)
        return self.async_create_entry(title=import_data.get("friendly_name") or import_data["device_name"], data=import_data)

    async def async_step_zeroconf(self, discovery_info: ZeroconfServiceInfo) -> ConfigFlowResult:
        mac = discovery_info.properties.get("mac")
        if not mac:
            return self.async_abort(reason="mdns_missing_mac")
        device_name = discovery_info.hostname.removesuffix(".local.")
        name = discovery_info.properties.get("friendly_name") or device_name
        await self.async_set_unique_id(format_mac(mac))
        self._abort_if_unique_id_configured(updates={"host": discovery_info.host, "port": discovery_info.port})
        self._data = {
            "host": discovery_info.host,
            "port": discovery_info.port,
            "device_name": device_name,
            "friendly_name": name,
            "mac": format_mac(mac),
            "ir": [],
            "rf": [],
        }
        self.context["title_placeholders"] = {"name": name}
        return await self.async_step_discovery_confirm()

    async def async_step_discovery_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title=self._data["friendly_name"], data=self._data)
        self._set_confirm_only()
        return self.async_show_form(step_id="discovery_confirm", description_placeholders={"name": self._data["friendly_name"]})

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_abort(reason="hm_fake_only")
