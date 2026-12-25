"""HomeManager: spatial floor-plan interface for Home Assistant.

The integration stores homes (spaces, devices, bindings and the SVG plan) in
.storage, and the homes of the new program in stores of their own (app_homes.py),
exposes them over the authenticated websocket, serves the frontend
bundle and registers the HomeManager sidebar panel. Entity commands run in the
user's HA session. Three parts call services themselves: the RF remote manager
(rf.py) sends stored codes through ESPHome transmitters, timers (timers.py)
run one action at a set moment with the context of the person who started it,
and a button of a Home Assistant control (controls.py) runs its action with the
context of the person who pressed it. An automation's run is stopped the same way
(automations.py).
"""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant

from .const import CONF_GLOBAL_FRONTEND, CONF_VIEWER_USER_IDS, DOMAIN, LINKED_PLAN_FOLDER, FRONTEND_FILENAME, FRONTEND_URL_BASE, PANEL_ELEMENT, PANEL_FILENAME, PANEL_ICON, PANEL_TITLE, PANEL_URL_PATH
from .absolute_remotes import DATA_ABSOLUTE, AbsoluteRemotes
from .alerts import DATA_ALERTS, Alerts, async_register as async_register_alerts, async_remove_services as async_remove_alert_services, async_setup_services as async_setup_alert_services
from .app_websocket import async_register as async_register_app
from .automations import async_register as async_register_automations
from .controls import DATA_CONTROLS, HmControls
from .controls_websocket import async_register as async_register_controls
from .ir_libraries import DATA_IR_LIBRARIES, IrLibraries
from .diagnostic_websocket import async_register as async_register_diagnostics
from .diagnostics import DATA_DIAGNOSTICS, Diagnostics
from .ir import DATA_IR, IrManager
from .ir_websocket import async_register as async_register_ir
from .plan_link import ensure_folder
from .remotes import DATA_REMOTES, RemotesLibrary
from .remote_resources_websocket import async_register as async_register_resources
from .rf import RfManager
from .rf_websocket import DATA_RF, async_register as async_register_rf
from .state_source import DATA_STATE_SOURCE, StateSources, async_register as async_register_state
from . import sending
from .store import HomeManagerStore
from .timers import DATA_TIMERS, Timers, async_register as async_register_timers
from .websocket import async_register

_LOGGER = logging.getLogger(__name__)
FRONTEND_DIR = Path(__file__).parent / "frontend"
DATA_STATIC = f"{DOMAIN}_static_registered"
# Entities built from RF remotes (rf_entity.py).
PLATFORMS = [Platform.BUTTON, Platform.FAN, Platform.LIGHT]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    store = HomeManagerStore(hass)
    await store.async_load()
    store.viewer_user_ids = set(entry.options.get(CONF_VIEWER_USER_IDS, []))
    hass.data[DOMAIN] = store
    await hass.async_add_executor_job(ensure_folder, Path(hass.config.path(LINKED_PLAN_FOLDER)))
    rf = RfManager(hass)
    await rf.async_load()
    hass.data[DATA_RF] = rf
    remotes = RemotesLibrary(hass, rf)
    await remotes.async_load()
    hass.data[DATA_REMOTES] = remotes
    ir = IrManager(hass, remotes)
    hass.data[DATA_IR] = ir
    absolute = AbsoluteRemotes(hass, remotes, ir)
    await absolute.async_load()
    hass.data[DATA_ABSOLUTE] = absolute
    controls = HmControls(hass, rf, remotes, ir)
    await controls.async_load()
    hass.data[DATA_CONTROLS] = controls
    libraries = IrLibraries(hass)
    await libraries.async_load()
    hass.data[DATA_IR_LIBRARIES] = libraries
    diagnostics = Diagnostics(hass, rf, ir, remotes)
    await diagnostics.async_load()
    hass.data[DATA_DIAGNOSTICS] = diagnostics
    rf.on_learned = diagnostics.on_rf_learned
    timers = Timers(hass)
    await timers.async_load()
    hass.data[DATA_TIMERS] = timers
    # The on/off state of each symbol of the new program's homes (state_source.py).
    sources = StateSources(hass, store.app, controls)
    await sources.async_load()
    hass.data[DATA_STATE_SOURCE] = sources
    # Alerts of those homes, with the app closed, and the services that let automations raise one (alerts.py).
    alerts = Alerts(hass, store.app, sources, controls, rf, remotes)
    await alerts.async_load()
    hass.data[DATA_ALERTS] = alerts
    async_setup_alert_services(hass)
    # Stage 5: «Did it respond?», the backup emitter and windows to a percentage (sending.py).
    await sending.async_setup(hass, rf, remotes, ir, controls)
    async_register(hass)
    async_register_rf(hass)
    async_register_ir(hass)
    async_register_diagnostics(hass)
    async_register_resources(hass)
    async_register_timers(hass)
    async_register_automations(hass)
    async_register_controls(hass)
    async_register_app(hass)
    async_register_state(hass)
    async_register_alerts(hass)
    await _async_register_frontend(hass)
    await _async_update_options(hass, entry)
    entry.async_on_unload(entry.add_update_listener(_async_update_options))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    await sending.async_unload(hass, hass.data.get(DATA_RF), hass.data.get(DATA_IR))
    frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
    if url := hass.data.pop(f"{DOMAIN}_module_url", None):
        frontend.remove_extra_js_url(hass, url)
    if store := hass.data.pop(DOMAIN, None):
        store.async_close()
    if rf := hass.data.pop(DATA_RF, None):
        rf.on_learned = None
    hass.data.pop(DATA_IR_LIBRARIES, None)
    if absolute := hass.data.pop(DATA_ABSOLUTE, None):
        await absolute.async_close()
    hass.data.pop(DATA_REMOTES, None)
    if controls := hass.data.pop(DATA_CONTROLS, None):
        controls.listeners.clear()
    if diagnostics := hass.data.pop(DATA_DIAGNOSTICS, None):
        await diagnostics.async_close()
    if ir := hass.data.pop(DATA_IR, None):
        await ir.async_close()
    if timers := hass.data.pop(DATA_TIMERS, None):
        await timers.async_close()
    async_remove_alert_services(hass)
    if alerts := hass.data.pop(DATA_ALERTS, None):
        await alerts.async_close()
    if sources := hass.data.pop(DATA_STATE_SOURCE, None):
        await sources.async_close()
    # Websocket commands and the static route cannot be unregistered in HA; they
    # answer "not loaded" errors through the missing store until the next setup.
    return True


def _bundle_version(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:12]


async def _async_update_options(hass: HomeAssistant, entry: ConfigEntry) -> None:
    store = hass.data.get(DOMAIN)
    if store:
        store.viewer_user_ids = set(entry.options.get(CONF_VIEWER_USER_IDS, []))
    if url := hass.data.get(f"{DOMAIN}_module_url"):
        if entry.options.get(CONF_GLOBAL_FRONTEND, False):
            frontend.add_extra_js_url(hass, url)
        else:
            frontend.remove_extra_js_url(hass, url)


async def _async_register_frontend(hass: HomeAssistant) -> None:
    bundle = FRONTEND_DIR / FRONTEND_FILENAME
    if not await hass.async_add_executor_job(bundle.is_file):
        _LOGGER.error("Frontend bundle %s is missing; build it with `npm run build` or install a release package", bundle)
        return
    if not hass.data.get(DATA_STATIC):
        # The bundle is public MIT software and contains no household data, so a
        # cacheable static route is fine. Plans never use static routes.
        await hass.http.async_register_static_paths([StaticPathConfig(FRONTEND_URL_BASE, str(FRONTEND_DIR), True)])
        hass.data[DATA_STATIC] = True
    version = await hass.async_add_executor_job(_bundle_version, bundle)
    url = f"{FRONTEND_URL_BASE}/{FRONTEND_FILENAME}?v={version}"
    # Dashboards load the card bundle only when the integration option asks for it.
    hass.data[f"{DOMAIN}_module_url"] = url
    # The sidebar panel has a bundle of its own (the app). The card bundle does not define the panel's element, so an
    # install without the app bundle keeps the card for dashboards and creates no panel instead of a blank one.
    panel_bundle = FRONTEND_DIR / PANEL_FILENAME
    if not await hass.async_add_executor_job(panel_bundle.is_file):
        _LOGGER.error("Panel bundle %s is missing; build it with `npm run build` or install a release package", panel_bundle)
        return
    panel_url = f"{FRONTEND_URL_BASE}/{PANEL_FILENAME}?v={await hass.async_add_executor_job(_bundle_version, panel_bundle)}"
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_ELEMENT,
        frontend_url_path=PANEL_URL_PATH,
        module_url=panel_url,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        require_admin=False,
        config={},
    )
