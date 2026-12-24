"""Constants for the HomeManager companion integration."""

from __future__ import annotations

DOMAIN = "homemanager"

STORAGE_VERSION = 1
STORAGE_MINOR_VERSION = 3
STORAGE_KEY = "homemanager.homes"
PLAN_STORAGE_KEY_PREFIX = "homemanager.plans."
IMAGE_STORAGE_KEY_PREFIX = "homemanager.images."
# Homes of the new program (app_homes.py, docs/app-home.md): the list of their ids, and one store per home.
APP_STORAGE_KEY = "homemanager.app_homes"
APP_HOME_STORAGE_KEY_PREFIX = "homemanager.app_home."

# Same limits as the frontend contract (docs/contract.md). The configuration is
# sent to every viewer over the websocket, whose frames are limited to 4 MiB.
# Also the cap of each home of the new program (app_validation.LIMITS["homeBytes"]).
MAX_CONFIGURATION_BYTES = 3 * 1024 * 1024
MAX_PLAN_BYTES = 1024 * 1024
# A drawing as it comes from a program, before sanitizing, must still fit a websocket frame.
MAX_LINKED_PLAN_BYTES = 3 * 1024 * 1024
LINKED_PLAN_FOLDER = "homemanager"
MAX_HOMES = 20
MAX_PLAN_HISTORY = 10
MAX_TITLE_LENGTH = 240
MAX_PLAN_STORES = 40
MAX_TOTAL_STORAGE_BYTES = 64 * 1024 * 1024
MAX_SUBSCRIPTIONS_PER_CONNECTION = 40
MAX_SUBSCRIPTIONS_TOTAL = 400
CONF_VIEWER_USER_IDS = "viewer_user_ids"
CONF_GLOBAL_FRONTEND = "load_on_all_pages"
SCHEMA_VERSION = 2

FRONTEND_URL_BASE = "/homemanager_files"
FRONTEND_FILENAME = "homemanager.js"
PANEL_FILENAME = "homemanager-app.js"
PANEL_URL_PATH = "homemanager"
PANEL_ELEMENT = "homemanager-app"
PANEL_TITLE = "HomeManager"
PANEL_ICON = "mdi:floor-plan"

SIGNAL_HOME_UPDATED = f"{DOMAIN}_home_updated"
