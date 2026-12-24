"""Config flow of the Roborock stand-in: robots are imported from `hm_fake:`."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

DOMAIN = "roborock"


class RoborockFakeFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_import(self, import_data: dict[str, Any]) -> ConfigFlowResult:
        await self.async_set_unique_id(import_data["duid"])
        self._abort_if_unique_id_configured(updates=import_data)
        return self.async_create_entry(title=import_data["name"], data=import_data)

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        return self.async_abort(reason="hm_fake_only")
