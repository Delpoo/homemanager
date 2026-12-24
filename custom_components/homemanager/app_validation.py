"""Home document of the new program (schemaVersion 1), checked the same way as the browser.

docs/app-schema.md explains every field. src/hm-ui/model/schema.ts holds the same rules; both run
over tests/fixtures/app-schema/ and must return the same problems (path and code). ``app/home/save``
uses it (app_homes.py, docs/app-home.md).
"""

from __future__ import annotations

import json
import math
import re
from typing import Any

SCHEMA_VERSION = 1

LIMITS = {
    "homeBytes": 3 * 1024 * 1024,
    "images": 48,
    "imagePixels": 16384,
    "imageArea": 40000000,
    "planSizeMin": 100,
    "planSizeMax": 20000,
    "backgrounds": 24,
    "fitScaleMin": 50,
    "fitScaleMax": 200,
    "spaces": 100,
    "zoneRings": 8,
    "zoneRingPointsMin": 3,
    "zoneRingPoints": 64,
    "symbols": 200,
    "symbolEntities": 32,
    "symbolHaDevices": 8,
    "symbolControls": 8,
    "symbolReadings": 32,
    "symbolScaleMin": 50,
    "symbolScaleMax": 250,
    "dataItems": 12,
    "dataRanges": 8,
    "dataStates": 32,
    "dataLabel": 16,
    "sidePieces": 4,
    "pieceOffset": 2000,
    "pieceWidthMin": 24,
    "pieceWidthMax": 260,
    "pieceHeightMin": 24,
    "pieceHeightMax": 240,
    "pieceOpacityMin": 30,
    "zoomAtMin": 110,
    "zoomAtMax": 300,
    "chooseOptionsMin": 2,
    "chooseOptionsMax": 4,
    "thresholdMax": 100000,
    "ownPanels": 60,
    "blocks": 30,
    "blockItems": 12,
    "tileItems": 48,
    "blockKeys": 24,
    "alertsMax": 10,
    "rules": 300,
    "phones": 10,
    "minutesMax": 1440,
    "automationsInNow": 100,
    "timerShortcuts": 12,
    "actionData": 2,
    "actionText": 40,
    "service": 64,
    "palette": 24,
    "zoomMin": 0.6,
    "zoomMax": 3,
    "name": 80,
    "shortName": 60,
    "itemName": 40,
    "path": 512,
    "url": 2048,
    "entity": 255,
    "stateKey": 64,
    "ruleText": 64,
    # No number of the home is larger than this either way (the same in JavaScript and Python).
    "numberMax": 1000000000,
}
L = LIMITS

SYMBOL_TYPE_IDS = ("ac", "tv", "light", "fan", "robot", "cover", "purifier", "plant", "energy", "fridge", "door", "climate", "custom")
STYLE_IDS = ("normal", "digital", "retro", "color", "glass")
POS9 = ("nw", "n", "ne", "w", "c", "e", "sw", "s", "se")
POS8 = ("nw", "n", "ne", "w", "e", "sw", "s", "se")
MOBILITY = ("fixed", "editable", "portable")
READING_TYPES = ("reported", "measured", "sendOnly")
MODULES = ("device", "indicators", "rules", "gestures", "anim", "controls")
SHAPES = ("", "circle", "pill", "dot", "icon")
SHOW_TYPES = ("text", "badge", "ring", "fill", "border", "led", "iconColor")
SINGLE_SHOW = ("ring", "border", "fill", "iconColor")
COLOR_MODES = ("fixed", "state", "ranges")
SIZES3 = ("s", "m", "l")
FILL_FROM = ("b", "t", "l")
ANIM_ON = ("none", "flash", "ripple", "soft", "pop")
ANIM_WHILE = ("none", "glow", "breathe", "spin", "waves", "blink")
ANIM_CHANGE = ("pulse", "none")
ANIM_SPEED = ("s", "n", "f")
ALERT_ANIM = ("halo", "shake", "blink", "none")
ALERT_MARK = ("none", "number", "icon")
SEVERITIES = ("info", "warn", "crit")
GESTURE_DO = ("", "@screen", "@more-info", "@navigate", "@url", "@choose", "@none", "@piece")
CHOICE_DO = ("", "@screen", "@more-info", "@navigate", "@url")
FALLBACKS = ("", "more-info", "screen", "panel")
PIECE_SIZES = ("s", "m", "l", "xl")
PIECE_SHOW = ("iconValue", "value", "icon", "name")
PIECE_VIS = ("always", "zoom", "select")
CORNERS = ("", "square", "round", "pill")
RELIEF = ("raised", "flat", "outline")
ORIENT = ("h", "v")
ROTATIONS = (0, 90, 180, 270)
IMAGE_FORMATS = ("svg", "png", "jpg")
BLOCK_TYPES = ("hero", "tiles", "chart", "energy", "controls", "switches", "alerts", "on", "shortcuts", "autos", "timers", "readings", "log")
BLOCK_SIZES = ("full", "half")
SCENES = ("window", "fan", "light", "ac", "purifier", "plant", "tv", "robot")
WINDOWS = ("roller", "venetian", "vertical", "curtains", "curtain")
WINDOW_SIDES = ("l", "r")
LANDS = ("garden", "sky", "city")
SKIES = ("auto", "day", "sunset", "night")
PERIODS = ("24h", "7d", "30d")
CHART_STYLES = ("line", "bars")
CONTROL_MODES = ("full", "keys", "one")
ALERT_SCOPES = ("all", "warn", "crit")
# What a shortcut does; a device action is a key of a symbol or a HA service on an entity (as timers.py takes it).
SHORTCUT_DO = ("scene", "automation", "open", "key", "service")
DEVICE_DO = ("key", "service")
ACTION_DATA_KEYS = ("brightness_pct", "percentage", "position", "volume_level", "temperature", "hvac_mode")
RULE_OPS = (">", "<", "=", "!=")
# Link schemes that never open from a gesture (only https and app links do, maqueta.html:6096): the browser's
# own and its extensions', plain http, the ones that run code or read files, and Windows' launchers attacks used.
WEB_SCHEMES = ("http", "javascript", "data", "vbscript", "file", "blob", "about", "filesystem", "ftp", "ws", "wss", "view-source",
               "chrome", "chrome-extension", "edge", "opera", "brave", "vivaldi", "moz-extension", "devtools",
               "chrome-untrusted", "chrome-search", "edge-extension", "resource", "jar", "safari-extension",
               "safari-web-extension", "ms-msdt", "search-ms", "search", "ms-officecmd", "ms-appinstaller", "ms-its")

ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
# A symbol's id: internal, never shown; made from the main entity's object id (``lounge_ac``) or the name.
SYMBOL_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
# What a reading of a symbol measures (its id), and an action of a symbol (a block's key or a timer's).
READING_ID = re.compile(r"[a-z][a-z0-9_]{0,39}")
KEY = re.compile(r"[a-z][a-z0-9_]{0,31}")
SERVICE = re.compile(r"[a-z0-9_]+")
SERVER_ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
# A control of the program's one list: `rf:`, `ir:` (today's remotes) or `hm:` (HomeManager's own), as controls.py.
CONTROL_ID = re.compile(r"(rf|ir|hm):[a-z0-9][a-z0-9_-]{0,63}")
ENTITY = re.compile(r"[a-z][a-z0-9_]*\.[a-z0-9_]+")
AREA = re.compile(r"[a-z0-9_]{1,64}")
HA_DEVICE = re.compile(r"[A-Za-z0-9_-]{1,64}")
ICON = re.compile(r"[a-zA-Z][a-zA-Z0-9]{0,39}")
COLOUR = re.compile(r"#[0-9A-Fa-f]{6}")
SHA256 = re.compile(r"[a-f0-9]{64}")
FORM = re.compile(r"[a-z][a-zA-Z0-9]{0,23}")
NOTIFY = re.compile(r"notify\.[a-z0-9_]+")
AUTOMATION = re.compile(r"automation\.[a-z0-9_]+")
SCENE = re.compile(r"scene\.[a-z0-9_]+")
# Links and page paths hold no space of any width, no character a text may not hold (FORBIDDEN_CHARS) and no
# soft hyphen, zero-width space, word joiner, invisible operator, direction mark, byte-order mark or tag
# character: nothing that hides or reorders what the link says (the joiner inside an emoji is fine).
LINK_REFUSED = (
    r"\x00-\x20\x7f-\xa0\xad\u061c\u1680\u180e\u2000-\u200b\u200e\u200f\u2028-\u202f\u205f-\u2064"
    r"\u2066-\u206f\u3000\ufeff\ufff9-\ufffb\ud800-\udfff\U000e0000-\U000e007f"
)
PATH = re.compile(rf"/[^{LINK_REFUSED}]*")
URL = re.compile(rf"([A-Za-z][A-Za-z0-9+.-]*):[^{LINK_REFUSED}]+")
HTTPS = re.compile(r"[^:]+://(?:[A-Za-z0-9]|\[[0-9A-Fa-f:])")
# Characters no text may hold: controls (C0, DEL, C1 with U+0085), the line and paragraph separators, the
# bidirectional and other format controls that change how text around them reads (U+202E…), and half of a
# UTF-16 pair on its own (HA's JSON refuses it; json.loads joins a whole pair, an emoji, into one character).
FORBIDDEN_CHARS = re.compile(r"[\x00-\x1f\x7f-\x9f\u061c\u2028-\u202e\u2066-\u206f\ufff9-\ufffb\ud800-\udfff]")
# A text made only of these shows nothing: spaces of every width, zero-width, filler, shorthand format, tag
# and language-tag characters (all of U+E0000-U+E0FFF), variation selectors (U+FE0F after ❤ is fine, alone it
# shows nothing) and the left-to-right and right-to-left marks (allowed inside a text, never alone).
INVISIBLE = re.compile(
    r"[\t\n\x0b\x0c\r \xa0\xad\u034f\u115f\u1160\u1680\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u202f\u205f-\u2065"
    r"\u2800\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\U0001bca0-\U0001bca3\U0001d173-\U0001d17a\U000e0000-\U000e0fff]*"
)
UNSAFE_KEYS = ("__proto__", "prototype", "constructor")

ROOT = ("schemaVersion", "id", "name", "plan", "spaces", "symbols", "panels", "alerts", "automationsInNow", "settings")
SYMBOL = (
    "id", "type", "name", "icon", "space", "position", "mobility", "infra", "panel", "entities", "haDevices", "controls",
    "standalone", "readings", "stateSource", "modules", "look", "data", "anim", "alertLook", "gestures", "pieces",
)
DATA = (
    "id", "show", "source", "visible", "pos", "icon", "label", "decimals", "unit", "size", "colorMode", "color", "empty",
    "min", "max", "width", "ranges", "states", "from", "invert",
)
PIECE = (
    "id", "control", "piece", "at", "dx", "dy", "form", "o", "size", "fine", "w", "h", "show", "vis", "zoomAt", "corners",
    "relief", "bg", "fg", "opacity", "grow", "locked", "style",
)
RULE = ("id", "symbol", "name", "source", "op", "value", "minutes", "severity", "notify", "on")
BLOCK_COMMON = ("id", "type", "title", "size", "show")
BLOCK_FIELDS = {
    "hero": (("scene", "source", "read", "win", "winSide", "land", "time", "fabric"), ()),
    "tiles": (("items",), ()),
    "chart": (("source", "period", "style", "color"), ()),
    "energy": (("source",), ()),
    "controls": (("symbol", "control", "mode", "keys", "names", "icons", "icon"), ()),
    "switches": (("items",), ()),
    "alerts": (("scope", "space", "max"), ()),
    "on": (("space", "allOff"), ()),
    "shortcuts": (("items",), ()),
    "autos": (("switches",), ()),
    "timers": (("shortcuts", "other"), ()),
    "readings": (("symbol", "open"), ()),
    "log": (("symbol",), ()),
}
ACTION_FIELDS = {
    "scene": ("entity",),
    "automation": ("entity",),
    "open": ("symbol",),
    "key": ("symbol", "key"),
    "service": ("entity", "service", "data"),
}
TYPE_NAMES_NONE = "a type's panel serves every symbol of its type and names none"
# The keys of each product type and the button functions that serve each one, best first: TYPE_KEYS in
# schema.ts (resolveKey) and "typeKeys" in the shared limits.json. Here only the keys are checked.
TYPE_KEYS = {
    "ac": {
        "off": ["power.off"], "power": ["power", "power.on"], "cool": ["acMode.cool", "oneMode"],
        "heat": ["acMode.heat"], "dry": ["acMode.dry"], "fan_only": ["acMode.fan"],
        "temp_up": ["temp.up", "acTemp.up", "acStep.up"], "temp_down": ["temp.down", "acTemp.down", "acStep.down"],
        "turbo": ["turbo"], "eco": ["eco"], "swing": ["swing", "vane.swing"], "resend": ["sendState"],
    },
    "light": {
        "off": ["power.off"], "power": ["power", "power.on"], "read": ["scene.read"], "relax": ["scene.relax"],
        "night": ["scene.night"],
    },
    "fan": {
        "off": ["power.off"], "power": ["power", "power.on"], "speed_1": ["speed.1", "fanSpeed6.1", "fanSpeed5.1"],
        "speed_3": ["speed.3", "fanSpeed6.3", "fanSpeed5.3"], "speed_6": ["speed.6", "fanSpeed6.6"],
        "light": ["lightOn", "lightOn.on"], "direction": ["direction"],
    },
    "cover": {
        "off": ["coverPad.close", "position.down"], "open": ["coverPad.open", "position.up"],
        "stop": ["coverPad.stop"], "close": ["coverPad.close", "position.down"], "favorite": ["favorite"],
    },
    "purifier": {
        "off": ["power.off"], "power": ["power", "power.on"], "auto": ["purMode.auto"],
        "night": ["purMode.sleep", "fanMode.night"], "favorite": ["purMode.manual"],
    },
    "tv": {
        "off": ["power.off"], "power": ["power", "power.on"], "volume_up": ["volume.up"], "mute": ["mute"],
        "youtube": ["cBrand.youtube"], "home": ["home"],
    },
    "robot": {
        "off": ["dock"], "clean": ["clean", "clean.start"], "pause": ["clean.pause"], "dock": ["dock"],
        "locate": ["locate"],
    },
}


def _levels(count: int) -> list[str]:
    return [str(level) for level in range(1, count + 1)]


_ACT = ["action", []]
_ONOFF = ["toggle", ["on", "off"]]
_UPDOWN = ["value", ["up", "down"]]
# What each button of a control does: the mockup's FN catalogue for the seven types with keys, each function's
# kind and the parts a button of it may be (docs/app-schema.md, «A function and its parts»). The same object as
# BUTTON_FUNCTIONS in schema.ts and "functions.catalogue" in the shared limits.json; the controls (controls.py,
# rf_model.py, ir_model.py) store only functions it allows.
BUTTON_FUNCTIONS = {
    "power": _ONOFF, "temp": _UPDOWN, "acTemp": _UPDOWN, "acStep": ["rel", ["up", "down"]],
    "acMode": ["options", ["cool", "heat", "dry", "fan", "auto"]], "acFan": ["options", ["auto", "low", "mid", "high"]],
    "vane": ["options", ["auto", *_levels(5), "swing"]], "swing": _ONOFF, "eco": _ONOFF, "turbo": _ACT, "sleep": _ONOFF,
    "timer": ["options", ["0", "1", "2", "4", "8"]], "acPresets": ["pad", []], "sendState": _ACT, "smartSet": _ACT,
    "tmStop": _ACT, "tmStart": _ACT, "tmTime": ["rel", ["up", "down"]], "oneMode": _ACT, "ambilight": _ACT,
    "sources": _ACT, "guide": _ACT, "tvInfo": _ACT, "volume": ["rel", ["up", "down"]],
    "channel": ["rel", ["up", "down"]], "mute": _ONOFF, "exit": _ACT,
    "dpad": ["pad", ["up", "down", "left", "right", "ok"]], "media": ["pad", ["prev", "rew", "play_pause", "ff", "next"]],
    "numpad": ["pad", ["0_9"]], "back": _ACT, "home": _ACT, "menu": _ACT,
    "colors": ["pad", ["red", "green", "yellow", "blue"]], "source": ["options", ["tv", "hdmi1", "hdmi2", "apps"]],
    "cBrand": ["brand", ["films", "music", "videos", "news", "netflix", "youtube", "prime", "apps"]],
    "bright": _UPDOWN, "ct": _UPDOWN, "color": ["options", []], "scene": ["options", ["read", "relax", "night", "party"]],
    "speed": ["value", ["up", "down", *_levels(5)]], "fanSpeed6": ["value", ["up", "down", *_levels(6)]],
    "fanSpeed5": ["value", ["up", "down", *_levels(5)]], "fanMode": ["options", ["normal", "natural", "night"]],
    "oscillate": _ONOFF, "direction": _ONOFF, "lightOn": _ONOFF, "purMode": ["options", ["auto", "sleep", "manual", "level"]],
    "clean": ["toggle", ["start", "pause"]], "dock": _ACT, "programs": ["pad", []],
    "rooms": ["options", ["kitchen", "living", "bed", "bath"]], "cleanRooms": _ACT,
    "suction": ["options", ["quiet", "std", "turbo", "max"]], "mopLevel": ["options", ["0", "low", "mid", "high"]],
    "spot": _ACT, "locate": _ACT, "coverPad": ["pad", ["open", "stop", "close"]], "position": _UPDOWN, "tilt": _UPDOWN,
    "favorite": _ACT,
}
# What the roles of an RF part become (rf_model.py ROLES): RF_ROLE_FUNCTIONS in schema.ts and
# "functions.rfRoles" in limits.json. A light part's buttons keep these names; the browser reads them as
# lightOn… on a symbol that is not a light.
RF_ROLE_FUNCTIONS = {
    "fan": {"on": "power.on", "off": "power.off", "toggle": "power", "speed_up": "speed.up", "speed_down": "speed.down",
            "direction": "direction", **{f"speed_{level}": f"speed.{level}" for level in range(1, 13)}},
    "light": {"on": "power.on", "off": "power.off", "toggle": "power"},
}
_ROLE_NAMES = frozenset(name for roles in RF_ROLE_FUNCTIONS.values() for name in roles.values())
# A level of a value sent by level: a number, a decimal one keeping its dot (temp.24.5).
FUNCTION_LEVEL = re.compile(r"[0-9]{1,5}(?:\.[0-9]{1,2})?")
# The function whose part may be a room of the home besides the catalogue's four: ROOMS_FUNCTION in schema.ts.
ROOMS_FUNCTION = "rooms"
# The longest name of a function: a room with the longest id (`rooms.` and 64).
MAX_FUNCTION = len(ROOMS_FUNCTION) + 1 + 64


def is_button_function(name: Any) -> bool:
    """Whether a button may have this function (isButtonFunction in schema.ts): the function's id is before
    the first dot and its part after it. A bare id is a toggle, an action, or a value or options sent by one
    button that advances; a part is one of the function's, a level of a value, or a room (a space's id, as `rooms.dining-room`); an RF role's
    name always is. '' is no function."""
    if not isinstance(name, str) or len(name) > MAX_FUNCTION:
        return False
    if name in _ROLE_NAMES:
        return True
    ident, dot, part = name.partition(".")
    if ident not in BUTTON_FUNCTIONS:
        return False
    kind, parts = BUTTON_FUNCTIONS[ident]
    if not dot:
        return kind in ("toggle", "action", "value", "options")
    if ident == ROOMS_FUNCTION and len(part) <= 64 and ID.fullmatch(part):
        return True
    return part in parts or (kind == "value" and FUNCTION_LEVEL.fullmatch(part) is not None)


# Fields that may be missing from a stored home, with the value they take then: a field added after
# schemaVersion 1 arrives here, so homes saved before it still load (docs/app-schema.md, «How the document
# grows»). The same object as FIELD_DEFAULTS in schema.ts and "defaults" in the shared limits.json.
FIELD_DEFAULTS = {
    "ownPanel": {"name": ""},
    "blocks": {
        "hero": {"win": "roller", "winSide": "l", "land": "garden", "time": "auto", "fabric": ""},
    },
}


def with_defaults(doc: Any) -> Any:
    """The home with every missing FIELD_DEFAULTS field filled, to run on each home read or received before
    validate_home. Leaves ``doc`` as it was, copies only what it fills (treat both as unchanging: never edit
    either) and never raises: whatever is not the shape it expects is left for validate_home."""
    if not _is_obj(doc) or not _is_obj(doc.get("panels")):
        return doc

    def fill(item: dict, defaults: dict) -> dict:
        out = dict(item)
        for key, value in defaults.items():
            out.setdefault(key, value)
        return out

    def blocks(items: Any) -> Any:
        if not isinstance(items, list):
            return items
        return [
            fill(block, FIELD_DEFAULTS["blocks"][block["type"]])
            if _is_obj(block) and isinstance(block.get("type"), str) and block["type"] in FIELD_DEFAULTS["blocks"]
            else block
            for block in items
        ]

    def with_blocks(item: dict) -> dict:
        return {**item, "blocks": blocks(item["blocks"])} if "blocks" in item else item

    panels = dict(doc["panels"])
    if _is_obj(panels.get("now")):
        panels["now"] = with_blocks(panels["now"])
    if _is_obj(panels.get("types")):
        panels["types"] = {key: with_blocks(value) if _is_obj(value) else value for key, value in panels["types"].items()}
    if isinstance(panels.get("own"), list):
        panels["own"] = [with_blocks(fill(own, FIELD_DEFAULTS["ownPanel"])) if _is_obj(own) else own for own in panels["own"]]
    return {**doc, "panels": panels}


def _round5(value: Any) -> Any:
    """A share (0–1) rounded to 5 decimals, half up, as JavaScript's Math.round(value * 1e5) / 1e5; anything
    else is left for validate_home (whole numbers stay as they are)."""
    if type(value) is not float or not 0 <= value <= 1:
        return value
    scaled = value * 100000
    whole = math.floor(scaled)
    return (whole + (1 if scaled - whole >= 0.5 else 0)) / 100000


def normalize_home(doc: Any) -> Any:
    """The home with its shares rounded to 5 decimals (symbol positions and zone points: one pixel of a
    20000 px plan is 0.00005), to run on each home saved, as normalizeHome in schema.ts does before sending.
    Copies only what it rounds (treat both as unchanging: never edit either), leaves ``doc`` as it was and
    never raises: whatever is not the shape it expects is left for validate_home."""
    if not _is_obj(doc):
        return doc
    out = dict(doc)
    if isinstance(doc.get("symbols"), list):
        def symbol(item: Any) -> Any:
            if not _is_obj(item) or not _is_obj(item.get("position")):
                return item
            position = {key: _round5(value) if key in ("x", "y") else value for key, value in item["position"].items()}
            return {**item, "position": position}
        out["symbols"] = [symbol(item) for item in doc["symbols"]]
    if isinstance(doc.get("spaces"), list):
        def ring(points: Any) -> Any:
            if not isinstance(points, list):
                return points
            return [[_round5(n) for n in point] if isinstance(point, list) else point for point in points]
        out["spaces"] = [
            {**space, "zone": [ring(item) for item in space["zone"]]}
            if _is_obj(space) and isinstance(space.get("zone"), list) else space
            for space in doc["spaces"]
        ]
    return out


def home_bytes(doc: Any) -> int:
    """The size the server measures: compact JSON in UTF-8, as validation.py does for the old homes."""
    return len(json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8", "surrogatepass"))


def validate_home(doc: Any) -> list[dict[str, str]]:
    """Checks a home document. Returns every problem found (empty when valid); never raises."""
    check = _Check()
    try:
        check.home(doc)
    except Exception:  # noqa: BLE001 - a document that cannot be read is one more problem
        check.add("", "type", "the document cannot be read")
    return check.problems


def _at(path: str, key: str | int) -> str:
    if isinstance(key, int):
        return f"{path}[{key}]"
    return f"{path}.{key}" if path else key


def _is_obj(value: Any) -> bool:
    return isinstance(value, dict)


def _is_num(value: Any) -> bool:
    """A finite number as JavaScript reads it: true and false are not numbers, and neither is an
    integer too long for a double (JSON.parse turns it into Infinity)."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    try:
        return math.isfinite(float(value))
    except OverflowError:
        return False


def _is_int(value: Any) -> bool:
    return _is_num(value) and (isinstance(value, int) or float(value).is_integer())


def _fmt(value: Any) -> str:
    return json.dumps(value)


class _Check:
    def __init__(self) -> None:
        self.problems: list[dict[str, str]] = []
        self.space_ids: set[str] = set()
        self.symbol_ids: set[str] = set()
        self.reading_ids_of: dict[str, set[str]] = {}
        self.symbol_types: dict[str, str] = {}
        # the type of the panel whose blocks are being checked (None in Now, or when the own panel's type is wrong)
        self.panel_type: str | None = None
        self.own_panels: dict[str, Any] = {}

    def add(self, path: str, code: str, message: str) -> None:
        self.problems.append({"path": path, "code": code, "message": message})

    # —— primitive checks: each reports at most one problem and says whether the value is good ——

    def fields(self, value: Any, path: str, required: tuple[str, ...] | list[str], optional: tuple[str, ...] = ()) -> bool:
        if not _is_obj(value):
            self.add(path, "type", "must be an object")
            return False
        for key in required:
            if key not in value:
                self.add(_at(path, key), "required", "is required")
        for key in value:
            if key not in required and key not in optional:
                self.add(_at(path, key), "unknown", "is not a field of this object")
        return True

    def bool(self, value: Any, path: str) -> None:
        if not isinstance(value, bool):
            self.add(path, "type", "must be true or false")

    def num(self, value: Any, path: str, low: float, high: float, integer: bool = False) -> bool:
        if not (_is_int(value) if integer else _is_num(value)):
            self.add(path, "type", "must be a whole number" if integer else "must be a number")
            return False
        if value < low or value > high:
            self.add(path, "range", f"must be between {_num_text(low)} and {_num_text(high)}")
            return False
        return True

    def any_num(self, value: Any, path: str) -> bool:
        """A number with no range of its own: finite and at most ``numberMax`` either way."""
        if not _is_num(value):
            self.add(path, "type", "must be a number")
            return False
        if abs(value) > L["numberMax"]:
            self.add(path, "range", f"must be between -{L['numberMax']} and {L['numberMax']}")
            return False
        return True

    def text(self, value: Any, path: str, low: int, high: int) -> bool:
        """Text: ``low`` to ``high`` characters, never only invisible ones, never a control or format character."""
        if not isinstance(value, str):
            self.add(path, "type", "must be text")
            return False
        if len(value) < low or len(value) > high or (value and INVISIBLE.fullmatch(value)):
            self.add(path, "length", f"must have {low} to {high} characters, at least one visible")
            return False
        if FORBIDDEN_CHARS.search(value):
            self.add(path, "pattern", "must not contain control or format characters")
            return False
        return True

    def pattern(self, value: Any, path: str, regex: re.Pattern[str], high: int, empty: bool = False) -> bool:
        """A formatted string: ``empty`` allows ''."""
        if not isinstance(value, str):
            self.add(path, "type", "must be text")
            return False
        if value == "" and empty:
            return True
        if len(value) > high:
            self.add(path, "length", f"must have at most {high} characters")
            return False
        if not regex.fullmatch(value):
            self.add(path, "pattern", "has the wrong format")
            return False
        return True

    def id(self, value: Any, path: str) -> bool:
        return self.pattern(value, path, ID, 64)

    def symbol_id(self, value: Any, path: str, empty: bool = False) -> bool:
        return self.pattern(value, path, SYMBOL_ID, 64, empty)

    def server_id(self, value: Any, path: str, empty: bool = False) -> bool:
        return self.pattern(value, path, SERVER_ID, 64, empty)

    def control_id(self, value: Any, path: str, empty: bool = False) -> bool:
        return self.pattern(value, path, CONTROL_ID, 67, empty)

    def attribute(self, value: Any, path: str) -> bool:
        """An attribute as HA stores it: any text of 1–80 characters, '' = the main state."""
        return self.text(value, path, 0, 80)

    def entity(self, value: Any, path: str, empty: bool = False) -> bool:
        return self.pattern(value, path, ENTITY, L["entity"], empty)

    def icon(self, value: Any, path: str, empty: bool = False) -> bool:
        return self.pattern(value, path, ICON, 40, empty)

    def colour(self, value: Any, path: str, empty: bool = False) -> bool:
        return self.pattern(value, path, COLOUR, 7, empty)

    def one_of(self, value: Any, path: str, options: tuple) -> bool:
        if isinstance(value, bool) or not any(_same_kind(value, option) and value == option for option in options):
            self.add(path, "enum", "must be one of: " + ", ".join(_fmt(option) for option in options))
            return False
        return True

    def list(self, value: Any, path: str, high: int, low: int = 0) -> bool:
        if not isinstance(value, list):
            self.add(path, "type", "must be a list")
            return False
        if len(value) > high:
            self.add(path, "length", f"must have at most {high} entries")
            return False
        if len(value) < low:
            self.add(path, "length", f"must have at least {low} entries")
        return True

    def unique(self, items: list, path: str, key: str = "id") -> None:
        """Reports the entries whose ``key`` repeats an earlier one."""
        seen: set[str] = set()
        for index, item in enumerate(items):
            if not _is_obj(item) or not isinstance(item.get(key), str):
                continue
            if item[key] in seen:
                self.add(_at(_at(path, index), key), "duplicate", "repeats an earlier one")
            seen.add(item[key])

    def unique_strings(self, items: list, path: str) -> None:
        seen: set[str] = set()
        for index, item in enumerate(items):
            if not isinstance(item, str):
                continue
            if item in seen:
                self.add(_at(path, index), "duplicate", "repeats an earlier one")
            seen.add(item)

    def ref(self, value: Any, path: str, known: set[str] | dict, what: str) -> None:
        if isinstance(value, str) and value != "" and value not in known:
            self.add(path, "reference", f"names no {what} of this home")

    def map(self, value: Any, path: str, high: int, key_ok, check_value) -> None:
        if not _is_obj(value):
            self.add(path, "type", "must be an object")
            return
        if len(value) > high:
            self.add(path, "length", f"must have at most {high} entries")
            return
        for key, item in value.items():
            item_path = _at(path, key)
            if key in UNSAFE_KEYS:
                self.add(item_path, "pattern", "is not an allowed name")
                continue
            if key_ok(key, item_path):
                check_value(item, item_path)

    def key_text(self, key: str, path: str, high: int) -> bool:
        if len(key) < 1 or len(key) > high or INVISIBLE.fullmatch(key) or FORBIDDEN_CHARS.search(key):
            self.add(path, "pattern", "is not an allowed name")
            return False
        return True

    def key_pattern(self, key: str, path: str, regex: re.Pattern[str]) -> bool:
        if not regex.fullmatch(key):
            self.add(path, "pattern", "is not an allowed name")
            return False
        return True

    def path(self, value: Any, path: str) -> bool:
        return self.pattern(value, path, PATH, L["path"], True)

    def url(self, value: Any, path: str) -> None:
        """A link that opens: ``https://…`` or an app's link; never the browser's own schemes (WEB_SCHEMES)."""
        if not self.pattern(value, path, URL, L["url"], True) or value == "":
            return
        scheme = value.split(":")[0].lower()
        if scheme in WEB_SCHEMES or (scheme == "https" and not HTTPS.match(value)):
            self.add(path, "pattern", "only https and app links open")

    def reading(self, value: Any, path: str) -> bool:
        if not self.fields(value, path, ("entity", "attribute")):
            return False
        if "entity" in value:
            self.entity(value["entity"], _at(path, "entity"))
        if "attribute" in value:
            self.attribute(value["attribute"], _at(path, "attribute"))
        return True

    def source_ref(self, value: Any, path: str) -> str:
        """A source: ``{reading}`` of the symbol or ``{entity, attribute}``. Says which form, '' when not an object."""
        if _is_obj(value) and "reading" in value:
            self.fields(value, path, ("reading",))
            self.pattern(value["reading"], _at(path, "reading"), READING_ID, 40)
            return "reading"
        return "entity" if self.reading(value, path) else ""

    def reading_ref(self, value: Any, path: str, ids: set[str] | None) -> None:
        """``{reading}`` must name a reading of the symbol; ``ids`` None = the symbol is not known."""
        if ids is not None and isinstance(value, str) and READING_ID.fullmatch(value) and value not in ids:
            self.add(path, "reference", "names no reading of this symbol")

    # —— the document ——

    def home(self, doc: Any) -> None:
        if not _is_obj(doc):
            self.add("", "type", "must be an object")
            return
        try:
            size = home_bytes(doc)
        except (TypeError, ValueError):
            self.add("", "type", "the document cannot be read")
            return
        if size > L["homeBytes"]:
            self.add("", "size", f"the home must fit {L['homeBytes']} bytes")
            return
        self.fields(doc, "", ROOT)
        if "schemaVersion" in doc and not _is_version(doc["schemaVersion"]):
            self.add("schemaVersion", "version", f"must be {SCHEMA_VERSION}")
            return
        if "schemaVersion" not in doc:
            return
        if "id" in doc:
            self.id(doc["id"], "id")
        if "name" in doc:
            self.text(doc["name"], "name", 1, L["name"])

        # what other parts point at, read before the detailed checks
        panels = doc.get("panels") if _is_obj(doc.get("panels")) else {}
        self.space_ids = {item["id"] for item in _entries(doc.get("spaces")) if isinstance(item.get("id"), str)}
        # the first of two panels with one id counts; the second is reported as a duplicate
        self.own_panels = {}
        for item in _entries(panels.get("own")):
            if isinstance(item.get("id"), str):
                self.own_panels.setdefault(item["id"], item.get("type"))
        self.symbol_ids = {item["id"] for item in _entries(doc.get("symbols")) if isinstance(item.get("id"), str)}
        # the reading ids of each symbol, for the alert rules (the first of two symbols with one id counts)
        self.reading_ids_of = {}
        for item in _entries(doc.get("symbols")):
            if isinstance(item.get("id"), str) and item["id"] not in self.reading_ids_of:
                self.reading_ids_of[item["id"]] = {
                    reading["id"] for reading in _entries(item.get("readings")) if isinstance(reading.get("id"), str)
                }
        # the type of each symbol, for its keys (the first of two symbols with one id counts)
        self.symbol_types = {}
        for item in _entries(doc.get("symbols")):
            if isinstance(item.get("id"), str) and item["id"] not in self.symbol_types:
                kind = item.get("type")
                self.symbol_types[item["id"]] = kind if isinstance(kind, str) and kind in SYMBOL_TYPE_IDS else ""

        if "plan" in doc:
            self.plan(doc["plan"])
        if "spaces" in doc:
            self.spaces(doc["spaces"])
        if "symbols" in doc and self.list(doc["symbols"], "symbols", L["symbols"]):
            self.unique(doc["symbols"], "symbols")
            for index, symbol in enumerate(doc["symbols"]):
                self.symbol(symbol, _at("symbols", index))
        if "panels" in doc:
            self.panels(doc["panels"])
        if "alerts" in doc:
            self.alerts(doc["alerts"])
        if "automationsInNow" in doc and self.list(doc["automationsInNow"], "automationsInNow", L["automationsInNow"]):
            for index, item in enumerate(doc["automationsInNow"]):
                self.pattern(item, _at("automationsInNow", index), AUTOMATION, L["entity"])
            self.unique_strings(doc["automationsInNow"], "automationsInNow")
        if "settings" in doc:
            self.settings(doc["settings"])

    def plan(self, plan: Any) -> None:
        if not self.fields(plan, "plan", ("size", "backgrounds", "active")):
            return
        if "size" in plan and self.fields(plan["size"], "plan.size", ("w", "h")):
            for key in ("w", "h"):
                if key in plan["size"]:
                    self.num(plan["size"][key], f"plan.size.{key}", L["planSizeMin"], L["planSizeMax"], True)
        bg_ids: set[str] = set()
        images: set[str] = set()
        if "backgrounds" in plan and self.list(plan["backgrounds"], "plan.backgrounds", L["backgrounds"]):
            self.unique(plan["backgrounds"], "plan.backgrounds")
            for index, background in enumerate(plan["backgrounds"]):
                path = _at("plan.backgrounds", index)
                if not self.fields(background, path, ("id", "name", "light", "dark", "fit", "color")):
                    continue
                if "id" in background and self.id(background["id"], _at(path, "id")):
                    bg_ids.add(background["id"])
                if "name" in background:
                    self.text(background["name"], _at(path, "name"), 1, L["shortName"])
                for mode in ("light", "dark"):
                    if mode not in background or background[mode] is None:
                        continue
                    image_path, image = _at(path, mode), background[mode]
                    if not self.fields(image, image_path, ("scope", "sha256", "format", "w", "h")):
                        continue
                    ok_scope = "scope" in image and self.pattern(image["scope"], _at(image_path, "scope"), ID, 64)
                    ok_sha = "sha256" in image and self.pattern(image["sha256"], _at(image_path, "sha256"), SHA256, 64)
                    if "format" in image:
                        self.one_of(image["format"], _at(image_path, "format"), IMAGE_FORMATS)
                    sides = 0
                    for key in ("w", "h"):
                        if key in image and self.num(image[key], _at(image_path, key), 1, L["imagePixels"], True):
                            sides += 1
                    if sides == 2 and image["w"] * image["h"] > L["imageArea"]:
                        self.add(image_path, "rule", f"an image may have {L['imageArea']} pixels at most")
                    if ok_scope and ok_sha:
                        images.add(f"{image['scope']}/{image['sha256']}")
                if "light" in background and "dark" in background and background["light"] is None and background["dark"] is None:
                    self.add(path, "rule", "a background needs a light or a dark image")
                if "fit" in background and self.fields(background["fit"], _at(path, "fit"), ("scale", "x", "y", "rotate")):
                    fit_path, fit = _at(path, "fit"), background["fit"]
                    if "scale" in fit:
                        self.num(fit["scale"], _at(fit_path, "scale"), L["fitScaleMin"], L["fitScaleMax"])
                    if "x" in fit:
                        self.num(fit["x"], _at(fit_path, "x"), -1, 1)
                    if "y" in fit:
                        self.num(fit["y"], _at(fit_path, "y"), -1, 1)
                    if "rotate" in fit:
                        self.one_of(fit["rotate"], _at(fit_path, "rotate"), ROTATIONS)
                if "color" in background:
                    self.colour(background["color"], _at(path, "color"))
            if len(images) > L["images"]:
                self.add("plan.backgrounds", "rule", f"a home holds at most {L['images']} images")
        if "active" in plan and isinstance(plan["active"], str):
            if plan["active"] == "":
                if bg_ids:
                    self.add("plan.active", "rule", "one background must be in use")
            elif self.pattern(plan["active"], "plan.active", ID, 64):
                self.ref(plan["active"], "plan.active", bg_ids, "background")
        elif "active" in plan:
            self.add("plan.active", "type", "must be text")

    def spaces(self, spaces: Any) -> None:
        if not self.list(spaces, "spaces", L["spaces"]):
            return
        self.unique(spaces, "spaces")
        for index, space in enumerate(spaces):
            path = _at("spaces", index)
            if not self.fields(space, path, ("id", "name", "icon", "zone", "area")):
                continue
            if "id" in space:
                self.id(space["id"], _at(path, "id"))
            if "name" in space:
                self.text(space["name"], _at(path, "name"), 1, L["shortName"])
            if "icon" in space:
                self.icon(space["icon"], _at(path, "icon"))
            if "zone" in space and space["zone"] is not None:
                zone_path = _at(path, "zone")
                if self.list(space["zone"], zone_path, L["zoneRings"], 1):
                    for ring_index, ring in enumerate(space["zone"]):
                        ring_path = _at(zone_path, ring_index)
                        if not self.list(ring, ring_path, L["zoneRingPoints"], L["zoneRingPointsMin"]):
                            continue
                        for point_index, point in enumerate(ring):
                            point_path = _at(ring_path, point_index)
                            if not isinstance(point, list) or len(point) != 2:
                                self.add(point_path, "type", "must be a point [x, y]")
                                continue
                            self.num(point[0], _at(point_path, 0), 0, 1)
                            self.num(point[1], _at(point_path, 1), 0, 1)
            if "area" in space:
                self.pattern(space["area"], _at(path, "area"), AREA, 64, True)

    def gesture(self, gesture: Any, path: str, controls: set[str]) -> None:
        if not self.fields(gesture, path, ("do", "path", "url", "mobile", "fallback", "control", "piece", "options")):
            return
        ok_do = "do" in gesture and self.one_of(gesture["do"], _at(path, "do"), GESTURE_DO)
        if "path" in gesture:
            self.path(gesture["path"], _at(path, "path"))
        if "url" in gesture:
            self.url(gesture["url"], _at(path, "url"))
        if "mobile" in gesture:
            self.url(gesture["mobile"], _at(path, "mobile"))
        if "fallback" in gesture:
            self.one_of(gesture["fallback"], _at(path, "fallback"), FALLBACKS)
        if "control" in gesture:
            self.control_id(gesture["control"], _at(path, "control"), True)
        if "piece" in gesture:
            self.server_id(gesture["piece"], _at(path, "piece"), True)
        options = -1
        if "options" in gesture and self.list(gesture["options"], _at(path, "options"), L["chooseOptionsMax"]):
            options = len(gesture["options"])
            for index, option in enumerate(gesture["options"]):
                option_path = _at(_at(path, "options"), index)
                if not self.fields(option, option_path, ("label", "do", "path", "url")):
                    continue
                if "label" in option:
                    self.text(option["label"], _at(option_path, "label"), 0, L["itemName"])
                ok_option = "do" in option and self.one_of(option["do"], _at(option_path, "do"), CHOICE_DO)
                if "path" in option:
                    self.path(option["path"], _at(option_path, "path"))
                if "url" in option:
                    self.url(option["url"], _at(option_path, "url"))
                if ok_option and option["do"] == "@navigate" and option.get("path") == "":
                    self.add(_at(option_path, "path"), "rule", "a page needs its path")
                if ok_option and option["do"] == "@url" and option.get("url") == "":
                    self.add(_at(option_path, "url"), "rule", "a link needs its address")
        if not ok_do:
            return
        if gesture["do"] == "@navigate" and gesture.get("path") == "":
            self.add(_at(path, "path"), "rule", "a page needs its path")
        if gesture["do"] == "@url" and gesture.get("url") == "":
            self.add(_at(path, "url"), "rule", "a link needs its address")
        if gesture["do"] == "@choose" and 0 <= options < L["chooseOptionsMin"]:
            self.add(_at(path, "options"), "rule", f"a menu needs at least {L['chooseOptionsMin']} options")
        if gesture["do"] == "@piece":
            if gesture.get("control") == "" or gesture.get("piece") == "":
                self.add(path, "rule", "using a control needs the control and its piece")
            else:
                self.ref(gesture.get("control"), _at(path, "control"), controls, "control of this symbol")

    def symbol(self, symbol: Any, path: str) -> None:
        if not self.fields(symbol, path, SYMBOL):
            return
        if "id" in symbol:
            self.symbol_id(symbol["id"], _at(path, "id"))
        ok_type = "type" in symbol and self.one_of(symbol["type"], _at(path, "type"), SYMBOL_TYPE_IDS)
        if "name" in symbol:
            self.text(symbol["name"], _at(path, "name"), 1, L["name"])
        if "icon" in symbol:
            self.icon(symbol["icon"], _at(path, "icon"))
        if "space" in symbol and self.pattern(symbol["space"], _at(path, "space"), ID, 64, True):
            self.ref(symbol["space"], _at(path, "space"), self.space_ids, "space")
        if "position" in symbol and self.fields(symbol["position"], _at(path, "position"), ("x", "y")):
            if "x" in symbol["position"]:
                self.num(symbol["position"]["x"], _at(path, "position.x"), 0, 1)
            if "y" in symbol["position"]:
                self.num(symbol["position"]["y"], _at(path, "position.y"), 0, 1)
        if "mobility" in symbol:
            self.one_of(symbol["mobility"], _at(path, "mobility"), MOBILITY)
        if "infra" in symbol:
            self.bool(symbol["infra"], _at(path, "infra"))
        if "panel" in symbol and self.pattern(symbol["panel"], _at(path, "panel"), ID, 64, True) and symbol["panel"] != "":
            panel_path = _at(path, "panel")
            if symbol["panel"] not in self.own_panels:
                self.add(panel_path, "reference", "names no own panel of this home")
            elif ok_type and self.own_panels[symbol["panel"]] != symbol["type"]:
                self.add(panel_path, "rule", "an own panel serves symbols of its own type")
        entities: set[str] = set()
        if "entities" in symbol and self.list(symbol["entities"], _at(path, "entities"), L["symbolEntities"]):
            for index, item in enumerate(symbol["entities"]):
                if self.entity(item, _at(_at(path, "entities"), index)):
                    entities.add(item)
            self.unique_strings(symbol["entities"], _at(path, "entities"))
        if "haDevices" in symbol and self.list(symbol["haDevices"], _at(path, "haDevices"), L["symbolHaDevices"]):
            for index, item in enumerate(symbol["haDevices"]):
                self.pattern(item, _at(_at(path, "haDevices"), index), HA_DEVICE, 64)
            self.unique_strings(symbol["haDevices"], _at(path, "haDevices"))
        controls: set[str] = set()
        if "controls" in symbol and self.list(symbol["controls"], _at(path, "controls"), L["symbolControls"]):
            for index, item in enumerate(symbol["controls"]):
                if self.control_id(item, _at(_at(path, "controls"), index)):
                    controls.add(item)
            self.unique_strings(symbol["controls"], _at(path, "controls"))
        if "standalone" in symbol and isinstance(symbol["standalone"], bool):
            if symbol["standalone"]:
                for key in ("entities", "haDevices", "controls"):
                    if isinstance(symbol.get(key), list) and symbol[key]:
                        self.add(_at(path, key), "rule", "a symbol that needs no link has none")
        elif "standalone" in symbol:
            self.bool(symbol["standalone"], _at(path, "standalone"))
        reading_ids: set[str] = set()
        if "readings" in symbol and self.list(symbol["readings"], _at(path, "readings"), L["symbolReadings"]):
            self.unique(symbol["readings"], _at(path, "readings"))
            seen: set[str] = set()
            for index, item in enumerate(symbol["readings"]):
                reading_path = _at(_at(path, "readings"), index)
                if not self.fields(item, reading_path, ("id", "entity", "attribute")):
                    continue
                if "id" in item:
                    self.pattern(item["id"], _at(reading_path, "id"), READING_ID, 40)
                if isinstance(item.get("id"), str):
                    reading_ids.add(item["id"])
                if "entity" in item:
                    self.entity(item["entity"], _at(reading_path, "entity"))
                if "attribute" in item:
                    self.attribute(item["attribute"], _at(reading_path, "attribute"))
                if isinstance(item.get("entity"), str) and isinstance(item.get("attribute"), str):
                    key = f"{item['entity']}|{item['attribute']}"
                    if key in seen:
                        self.add(reading_path, "duplicate", "repeats an earlier one")
                    seen.add(key)
                    if ENTITY.fullmatch(item["entity"]) and item["entity"] not in entities:
                        self.add(_at(reading_path, "entity"), "reference", "names no entity of this symbol")
        if "stateSource" in symbol:
            source_path, source = _at(path, "stateSource"), symbol["stateSource"]
            if self.fields(source, source_path, ("entity", "attribute", "readingType", "sensor", "threshold")):
                if "entity" in source:
                    self.entity(source["entity"], _at(source_path, "entity"), True)
                if "attribute" in source:
                    self.attribute(source["attribute"], _at(source_path, "attribute"))
                ok_reading = "readingType" in source and self.one_of(source["readingType"], _at(source_path, "readingType"), READING_TYPES)
                if "sensor" in source:
                    self.entity(source["sensor"], _at(source_path, "sensor"), True)
                if "threshold" in source:
                    self.num(source["threshold"], _at(source_path, "threshold"), 0, L["thresholdMax"])
                if ok_reading and source["readingType"] == "reported" and source.get("entity") == "":
                    self.add(_at(source_path, "entity"), "rule", "what Home Assistant reports needs an entity")
                if ok_reading and source["readingType"] == "measured" and source.get("sensor") == "":
                    self.add(_at(source_path, "sensor"), "rule", "a measured state needs its sensor")
        if "modules" in symbol and self.list(symbol["modules"], _at(path, "modules"), len(MODULES)):
            for index, item in enumerate(symbol["modules"]):
                self.one_of(item, _at(_at(path, "modules"), index), MODULES)
            self.unique_strings(symbol["modules"], _at(path, "modules"))
        if "look" in symbol and self.fields(symbol["look"], _at(path, "look"), ("scale", "roomScale", "opacity", "shape", "color", "style")):
            look_path, look = _at(path, "look"), symbol["look"]
            if "scale" in look:
                self.num(look["scale"], _at(look_path, "scale"), L["symbolScaleMin"], L["symbolScaleMax"])
            if "roomScale" in look:
                self.num(look["roomScale"], _at(look_path, "roomScale"), L["symbolScaleMin"], L["symbolScaleMax"])
            if "opacity" in look:
                self.num(look["opacity"], _at(look_path, "opacity"), 0, 100)
            if "shape" in look:
                self.one_of(look["shape"], _at(look_path, "shape"), SHAPES)
            if "color" in look:
                self.colour(look["color"], _at(look_path, "color"), True)
            if "style" in look:
                self.one_of(look["style"], _at(look_path, "style"), ("", *STYLE_IDS))
        if "data" in symbol and self.list(symbol["data"], _at(path, "data"), L["dataItems"]):
            self.data(symbol["data"], _at(path, "data"), reading_ids)
        if "anim" in symbol and self.fields(symbol["anim"], _at(path, "anim"), ("on", "while", "change", "speed", "color")):
            anim_path, anim = _at(path, "anim"), symbol["anim"]
            if "on" in anim:
                self.one_of(anim["on"], _at(anim_path, "on"), ANIM_ON)
            if "while" in anim:
                self.one_of(anim["while"], _at(anim_path, "while"), ANIM_WHILE)
            if "change" in anim:
                self.one_of(anim["change"], _at(anim_path, "change"), ANIM_CHANGE)
            if "speed" in anim:
                self.one_of(anim["speed"], _at(anim_path, "speed"), ANIM_SPEED)
            if "color" in anim:
                self.colour(anim["color"], _at(anim_path, "color"), True)
        if "alertLook" in symbol and self.fields(symbol["alertLook"], _at(path, "alertLook"), ("anim", "border", "mark", "pos", "colors")):
            look_path, look = _at(path, "alertLook"), symbol["alertLook"]
            if "anim" in look:
                self.one_of(look["anim"], _at(look_path, "anim"), ALERT_ANIM)
            if "border" in look:
                self.bool(look["border"], _at(look_path, "border"))
            if "mark" in look:
                self.one_of(look["mark"], _at(look_path, "mark"), ALERT_MARK)
            if "pos" in look:
                self.one_of(look["pos"], _at(look_path, "pos"), POS9)
            if "colors" in look and self.fields(look["colors"], _at(look_path, "colors"), SEVERITIES):
                for key in SEVERITIES:
                    if key in look["colors"]:
                        self.colour(look["colors"][key], _at(_at(look_path, "colors"), key))
        if "gestures" in symbol and self.fields(symbol["gestures"], _at(path, "gestures"), ("tap", "hold")):
            if "tap" in symbol["gestures"]:
                self.gesture(symbol["gestures"]["tap"], _at(path, "gestures.tap"), controls)
            if "hold" in symbol["gestures"]:
                self.gesture(symbol["gestures"]["hold"], _at(path, "gestures.hold"), controls)
        if "pieces" in symbol and self.list(symbol["pieces"], _at(path, "pieces"), L["sidePieces"]):
            self.pieces(symbol["pieces"], _at(path, "pieces"), controls)

    def data(self, items: list, path: str, reading_ids: set[str]) -> None:
        self.unique(items, path)
        single: set[str] = set()
        for index, item in enumerate(items):
            item_path = _at(path, index)
            if not self.fields(item, item_path, DATA):
                continue
            if "id" in item:
                self.id(item["id"], _at(item_path, "id"))
            ok_show = "show" in item and self.one_of(item["show"], _at(item_path, "show"), SHOW_TYPES)
            if ok_show and item["show"] in SINGLE_SHOW:
                if item["show"] in single:
                    self.add(_at(item_path, "show"), "rule", "this kind of data goes once per symbol")
                single.add(item["show"])
            if "source" in item and self.source_ref(item["source"], _at(item_path, "source")) == "reading":
                self.reading_ref(item["source"]["reading"], _at(item_path, "source.reading"), reading_ids)
            if "visible" in item:
                self.bool(item["visible"], _at(item_path, "visible"))
            ok_pos = "pos" in item and self.one_of(item["pos"], _at(item_path, "pos"), POS9)
            if ok_pos and ok_show and item["pos"] == "c" and item["show"] != "text":
                self.add(_at(item_path, "pos"), "rule", "only a text goes inside the symbol")
            if "icon" in item:
                self.icon(item["icon"], _at(item_path, "icon"), True)
            if "label" in item:
                self.text(item["label"], _at(item_path, "label"), 0, L["dataLabel"])
            if "decimals" in item:
                self.one_of(item["decimals"], _at(item_path, "decimals"), (None, 0, 1, 2))
            if "unit" in item:
                self.bool(item["unit"], _at(item_path, "unit"))
            if "size" in item:
                self.one_of(item["size"], _at(item_path, "size"), SIZES3)
            if "colorMode" in item:
                self.one_of(item["colorMode"], _at(item_path, "colorMode"), COLOR_MODES)
            if "color" in item:
                self.colour(item["color"], _at(item_path, "color"))
            if "empty" in item:
                self.colour(item["empty"], _at(item_path, "empty"))
            ok_min = "min" in item and self.any_num(item["min"], _at(item_path, "min"))
            ok_max = "max" in item and self.any_num(item["max"], _at(item_path, "max"))
            if ok_min and ok_max and item["min"] >= item["max"]:
                self.add(_at(item_path, "max"), "rule", "must be above the minimum")
            if "width" in item:
                self.one_of(item["width"], _at(item_path, "width"), SIZES3)
            if "ranges" in item and self.list(item["ranges"], _at(item_path, "ranges"), L["dataRanges"]):
                for range_index, band in enumerate(item["ranges"]):
                    band_path = _at(_at(item_path, "ranges"), range_index)
                    if not self.fields(band, band_path, ("from", "to", "color")):
                        continue
                    ok_from = "from" in band and self.any_num(band["from"], _at(band_path, "from"))
                    ok_to = "to" in band and self.any_num(band["to"], _at(band_path, "to"))
                    if ok_from and ok_to and band["from"] > band["to"]:
                        self.add(_at(band_path, "to"), "rule", "must not be below «from»")
                    if "color" in band:
                        self.colour(band["color"], _at(band_path, "color"))
            if "states" in item:
                self.map(item["states"], _at(item_path, "states"), L["dataStates"],
                         lambda key, key_path: self.key_text(key, key_path, L["stateKey"]),
                         lambda value, value_path: self.colour(value, value_path))
            if "from" in item:
                self.one_of(item["from"], _at(item_path, "from"), FILL_FROM)
            if "invert" in item:
                self.bool(item["invert"], _at(item_path, "invert"))

    def pieces(self, pieces: list, path: str, controls: set[str]) -> None:
        self.unique(pieces, path)
        for index, piece in enumerate(pieces):
            piece_path = _at(path, index)
            if not self.fields(piece, piece_path, PIECE):
                continue
            if "id" in piece:
                self.id(piece["id"], _at(piece_path, "id"))
            if "control" in piece and self.control_id(piece["control"], _at(piece_path, "control")):
                self.ref(piece["control"], _at(piece_path, "control"), controls, "control of this symbol")
            if "piece" in piece:
                self.server_id(piece["piece"], _at(piece_path, "piece"))
            if "at" in piece:
                self.one_of(piece["at"], _at(piece_path, "at"), ("", *POS8))
            for key in ("dx", "dy"):
                if key in piece:
                    self.num(piece[key], _at(piece_path, key), -L["pieceOffset"], L["pieceOffset"], True)
            if "form" in piece:
                self.pattern(piece["form"], _at(piece_path, "form"), FORM, 24)
            if "o" in piece:
                self.one_of(piece["o"], _at(piece_path, "o"), ORIENT)
            if "size" in piece:
                self.one_of(piece["size"], _at(piece_path, "size"), PIECE_SIZES)
            if "fine" in piece:
                self.bool(piece["fine"], _at(piece_path, "fine"))
            if "w" in piece:
                self.num(piece["w"], _at(piece_path, "w"), L["pieceWidthMin"], L["pieceWidthMax"], True)
            if "h" in piece:
                self.num(piece["h"], _at(piece_path, "h"), L["pieceHeightMin"], L["pieceHeightMax"], True)
            if "show" in piece:
                self.one_of(piece["show"], _at(piece_path, "show"), PIECE_SHOW)
            if "vis" in piece:
                self.one_of(piece["vis"], _at(piece_path, "vis"), PIECE_VIS)
            if "zoomAt" in piece:
                self.num(piece["zoomAt"], _at(piece_path, "zoomAt"), L["zoomAtMin"], L["zoomAtMax"], True)
            if "corners" in piece:
                self.one_of(piece["corners"], _at(piece_path, "corners"), CORNERS)
            if "relief" in piece:
                self.one_of(piece["relief"], _at(piece_path, "relief"), RELIEF)
            if "bg" in piece:
                self.colour(piece["bg"], _at(piece_path, "bg"), True)
            if "fg" in piece:
                self.colour(piece["fg"], _at(piece_path, "fg"), True)
            if "opacity" in piece:
                self.num(piece["opacity"], _at(piece_path, "opacity"), L["pieceOpacityMin"], 100, True)
            if "grow" in piece:
                self.bool(piece["grow"], _at(piece_path, "grow"))
            if "locked" in piece:
                self.bool(piece["locked"], _at(piece_path, "locked"))
            if "style" in piece:
                self.one_of(piece["style"], _at(piece_path, "style"), ("", *STYLE_IDS))
        seen: set[str] = set()
        for index, piece in enumerate(pieces):
            if not _is_obj(piece) or not isinstance(piece.get("control"), str) or not isinstance(piece.get("piece"), str):
                continue
            key = f"{piece['control']}|{piece['piece']}"
            if key in seen:
                self.add(_at(_at(path, index), "piece"), "duplicate", "this piece is already beside the symbol")
            seen.add(key)

    # Where a block is: Now has no symbol of its own; a type's panel serves every symbol of its type, so it
    # names no symbol, control or entity, only the symbol's readings and keys; an own panel may do both.

    def panel_source(self, value: Any, path: str, where: str) -> None:
        form = self.source_ref(value, path)
        if where == "type" and form == "entity":
            self.add(path, "rule", "a type's panel reads the readings of its symbol")
        if where == "now" and form == "reading":
            self.add(path, "rule", "Now has no symbol of its own: name an entity")

    def action_value(self, value: Any, path: str) -> None:
        if isinstance(value, str):
            self.text(value, path, 0, L["actionText"])
        elif isinstance(value, (int, float)) and not isinstance(value, bool):
            self.any_num(value, path)
        else:
            self.add(path, "type", "must be a number or text")

    def keys_for(self, symbol: Any) -> dict | None:
        """The keys a key may be: those of the type of the symbol it names, or of the panel's type when it names none."""
        kind = (self.symbol_types.get(symbol) or None) if isinstance(symbol, str) and symbol != "" else self.panel_type
        return None if kind is None else TYPE_KEYS.get(kind, {})

    def type_key(self, key: str, path: str, keys: dict | None) -> bool:
        """A key of a symbol (resolveKey): one of its type's keys when the type is known."""
        if keys is None or key in keys:
            return True
        self.add(path, "enum", "is not a key of this type")
        return False

    def action_key(self, key: str, path: str) -> bool:
        if key in ACTION_DATA_KEYS:
            return True
        self.add(path, "enum", "must be one of: " + ", ".join(ACTION_DATA_KEYS))
        return False

    def action(self, action: Any, path: str, where: str, allowed: tuple[str, ...]) -> None:
        """A shortcut's or a timer's action; ``allowed`` is SHORTCUT_DO or DEVICE_DO."""
        if not _is_obj(action):
            self.add(path, "type", "must be an object")
            return
        if "do" not in action:
            self.add(_at(path, "do"), "required", "is required")
            return
        if not self.one_of(action["do"], _at(path, "do"), allowed):
            return
        kind = action["do"]
        self.fields(action, path, ("do", *ACTION_FIELDS[kind]))
        if kind in ("scene", "automation"):
            if "entity" in action and self.entity(action["entity"], _at(path, "entity")) and not (SCENE if kind == "scene" else AUTOMATION).fullmatch(action["entity"]):
                self.add(_at(path, "entity"), "rule", "a scene shortcut needs a scene" if kind == "scene" else "an automation shortcut needs an automation")
        elif kind == "open":
            ok = "symbol" in action and self.symbol_id(action["symbol"], _at(path, "symbol"), True)
            if ok:
                self.ref(action["symbol"], _at(path, "symbol"), self.symbol_ids, "symbol")
            if where == "type":
                self.add(_at(path, "do"), "rule", TYPE_NAMES_NONE)
            elif ok and action["symbol"] == "":
                self.add(_at(path, "symbol"), "rule", "opening needs a symbol")
        elif kind == "key":
            ok = "symbol" in action and self.symbol_id(action["symbol"], _at(path, "symbol"), True)
            if ok:
                self.ref(action["symbol"], _at(path, "symbol"), self.symbol_ids, "symbol")
            if "key" in action and self.pattern(action["key"], _at(path, "key"), KEY, 32):
                self.type_key(action["key"], _at(path, "key"), self.keys_for(action.get("symbol")))
            if ok and where == "type" and action["symbol"] != "":
                self.add(_at(path, "symbol"), "rule", TYPE_NAMES_NONE)
            if ok and where == "now" and action["symbol"] == "":
                self.add(_at(path, "symbol"), "rule", "in Now a key names its symbol")
        else:
            ok_entity = "entity" in action and self.entity(action["entity"], _at(path, "entity"))
            ok_service = "service" in action and self.pattern(action["service"], _at(path, "service"), SERVICE, L["service"])
            if "data" in action:
                self.map(action["data"], _at(path, "data"), L["actionData"], self.action_key, self.action_value)
            if ok_entity and ok_service and action["entity"].startswith("button.") and action["service"] != "press":
                self.add(_at(path, "service"), "rule", "a button can only be pressed")
            if where == "type":
                self.add(_at(path, "do"), "rule", TYPE_NAMES_NONE)

    def timer_shortcut(self, item: Any, path: str, where: str) -> None:
        if not self.fields(item, path, ("minutes", "action")):
            return
        if "minutes" in item:
            self.num(item["minutes"], _at(path, "minutes"), 1, L["minutesMax"], True)
        if "action" in item:
            self.action(item["action"], _at(path, "action"), where, DEVICE_DO)

    def blocks(self, blocks: Any, path: str, where: str) -> None:
        if not self.list(blocks, path, L["blocks"]):
            return
        self.unique(blocks, path)
        for index, block in enumerate(blocks):
            self.block(block, _at(path, index), where)

    def items(self, block: dict, path: str, high: int, keys: tuple[str, ...], check) -> None:
        if "items" not in block or not self.list(block["items"], _at(path, "items"), high):
            return
        for index, item in enumerate(block["items"]):
            item_path = _at(_at(path, "items"), index)
            if self.fields(item, item_path, keys):
                check(item, item_path)

    def block(self, block: Any, path: str, where: str) -> None:
        if not _is_obj(block):
            self.add(path, "type", "must be an object")
            return
        type_ok = "type" in block and self.one_of(block["type"], _at(path, "type"), BLOCK_TYPES)
        if not type_ok:
            if "type" not in block:
                self.add(_at(path, "type"), "required", "is required")
            return
        kind = block["type"]
        required, optional = BLOCK_FIELDS[kind]
        self.fields(block, path, (*BLOCK_COMMON, *required), optional)
        if "id" in block:
            self.id(block["id"], _at(path, "id"))
        if "title" in block:
            self.text(block["title"], _at(path, "title"), 0, L["shortName"])
        if "size" in block:
            self.one_of(block["size"], _at(path, "size"), BLOCK_SIZES)
        if "show" in block:
            self.bool(block["show"], _at(path, "show"))
        if kind == "hero":
            if "scene" in block:
                self.one_of(block["scene"], _at(path, "scene"), SCENES)
            if "source" in block:
                if block["source"] is not None:
                    self.panel_source(block["source"], _at(path, "source"), where)
                elif where == "now":
                    self.add(_at(path, "source"), "rule", "in Now a scene names what it shows")
            if "read" in block and block["read"] is not None:
                self.panel_source(block["read"], _at(path, "read"), where)
            if "win" in block:
                self.one_of(block["win"], _at(path, "win"), WINDOWS)
            if "winSide" in block:
                self.one_of(block["winSide"], _at(path, "winSide"), WINDOW_SIDES)
            if "land" in block:
                self.one_of(block["land"], _at(path, "land"), LANDS)
            if "time" in block:
                self.one_of(block["time"], _at(path, "time"), SKIES)
            if "fabric" in block:
                self.colour(block["fabric"], _at(path, "fabric"), True)
        elif kind == "tiles":
            def tile(item: dict, item_path: str) -> None:
                if "name" in item:
                    self.text(item["name"], _at(item_path, "name"), 0, L["itemName"])
                if "source" in item:
                    self.panel_source(item["source"], _at(item_path, "source"), where)
                if "sub" in item and item["sub"] is not None:
                    self.panel_source(item["sub"], _at(item_path, "sub"), where)
            self.items(block, path, L["tileItems"], ("name", "source", "sub"), tile)
        elif kind == "chart":
            if "source" in block:
                self.panel_source(block["source"], _at(path, "source"), where)
            if "period" in block:
                self.one_of(block["period"], _at(path, "period"), PERIODS)
            if "style" in block:
                self.one_of(block["style"], _at(path, "style"), CHART_STYLES)
            if "color" in block:
                self.colour(block["color"], _at(path, "color"))
        elif kind == "energy":
            if "source" in block:
                self.panel_source(block["source"], _at(path, "source"), where)
        elif kind == "controls":
            ok_symbol = "symbol" in block and self.symbol_id(block["symbol"], _at(path, "symbol"), True)
            if ok_symbol:
                self.ref(block["symbol"], _at(path, "symbol"), self.symbol_ids, "symbol")
            ok_control = "control" in block and self.control_id(block["control"], _at(path, "control"), True)
            if where == "type":
                if ok_symbol and block["symbol"] != "":
                    self.add(_at(path, "symbol"), "rule", TYPE_NAMES_NONE)
                if ok_control and block["control"] != "":
                    self.add(_at(path, "control"), "rule", TYPE_NAMES_NONE)
            elif ok_symbol and ok_control:
                if block["symbol"] != "" and block["control"] != "":
                    self.add(path, "rule", "a control block shows a symbol or a control, not both")
                elif where == "now" and block["symbol"] == "" and block["control"] == "":
                    self.add(path, "rule", "in Now a control block names its symbol or control")
            # the keys are buttons of the control the block names, or else keys of the symbol (resolveKey)
            named = ok_control and block["control"] != ""
            key_regex = SERVER_ID if named else KEY
            keys = None if named else self.keys_for(block.get("symbol"))

            def key_ok(key: str, key_path: str) -> bool:
                return self.key_pattern(key, key_path, key_regex) and self.type_key(key, key_path, keys)
            if "mode" in block:
                self.one_of(block["mode"], _at(path, "mode"), CONTROL_MODES)
            if "keys" in block and block["keys"] is not None and self.list(block["keys"], _at(path, "keys"), L["blockKeys"]):
                for index, key in enumerate(block["keys"]):
                    key_path = _at(_at(path, "keys"), index)
                    if self.pattern(key, key_path, key_regex, 64 if named else 32):
                        self.type_key(key, key_path, keys)
                self.unique_strings(block["keys"], _at(path, "keys"))
            if "names" in block:
                self.map(block["names"], _at(path, "names"), L["blockKeys"], key_ok,
                         lambda value, value_path: self.text(value, value_path, 0, L["itemName"]))
            if "icons" in block:
                self.map(block["icons"], _at(path, "icons"), L["blockKeys"], key_ok,
                         lambda value, value_path: self.icon(value, value_path))
            if "icon" in block:
                self.icon(block["icon"], _at(path, "icon"), True)
        elif kind == "switches":
            def switch(item: dict, item_path: str) -> None:
                if "name" in item:
                    self.text(item["name"], _at(item_path, "name"), 0, L["itemName"])
                if "source" in item:
                    self.panel_source(item["source"], _at(item_path, "source"), where)
                if "icon" in item:
                    self.icon(item["icon"], _at(item_path, "icon"), True)
            self.items(block, path, L["blockItems"], ("name", "source", "icon"), switch)
        elif kind == "alerts":
            if "scope" in block:
                self.one_of(block["scope"], _at(path, "scope"), ALERT_SCOPES)
            if "space" in block and self.pattern(block["space"], _at(path, "space"), ID, 64, True):
                self.ref(block["space"], _at(path, "space"), self.space_ids, "space")
            if "max" in block:
                self.num(block["max"], _at(path, "max"), 1, L["alertsMax"], True)
        elif kind == "on":
            if "space" in block and self.pattern(block["space"], _at(path, "space"), ID, 64, True):
                self.ref(block["space"], _at(path, "space"), self.space_ids, "space")
            if "allOff" in block:
                self.bool(block["allOff"], _at(path, "allOff"))
        elif kind == "shortcuts":
            def shortcut(item: dict, item_path: str) -> None:
                if "name" in item:
                    self.text(item["name"], _at(item_path, "name"), 0, L["itemName"])
                if "icon" in item:
                    self.icon(item["icon"], _at(item_path, "icon"), True)
                if "action" in item:
                    self.action(item["action"], _at(item_path, "action"), where, SHORTCUT_DO)
            self.items(block, path, L["blockItems"], ("name", "icon", "action"), shortcut)
        elif kind == "autos":
            if "switches" in block:
                self.bool(block["switches"], _at(path, "switches"))
        elif kind == "timers":
            if "shortcuts" in block and self.list(block["shortcuts"], _at(path, "shortcuts"), L["timerShortcuts"]):
                for index, item in enumerate(block["shortcuts"]):
                    self.timer_shortcut(item, _at(_at(path, "shortcuts"), index), where)
            if "other" in block:
                self.bool(block["other"], _at(path, "other"))
        elif kind in ("readings", "log"):
            ok = "symbol" in block and self.symbol_id(block["symbol"], _at(path, "symbol"), True)
            if ok:
                self.ref(block["symbol"], _at(path, "symbol"), self.symbol_ids, "symbol")
            if ok and where == "type" and block["symbol"] != "":
                self.add(_at(path, "symbol"), "rule", TYPE_NAMES_NONE)
            if ok and where == "now" and block["symbol"] == "":
                self.add(_at(path, "symbol"), "rule", "in Now this block names its symbol")
            if kind == "readings" and "open" in block:
                self.bool(block["open"], _at(path, "open"))

    def panels(self, panels: Any) -> None:
        if not self.fields(panels, "panels", ("now", "types", "own")):
            return
        if "now" in panels and self.fields(panels["now"], "panels.now", ("followSpace", "blocks")):
            if "followSpace" in panels["now"]:
                self.bool(panels["now"]["followSpace"], "panels.now.followSpace")
            self.panel_type = None
            if "blocks" in panels["now"]:
                self.blocks(panels["now"]["blocks"], "panels.now.blocks", "now")
        if "types" in panels:
            def type_key(key: str, key_path: str) -> bool:
                if key not in SYMBOL_TYPE_IDS:
                    self.add(key_path, "enum", "is not a symbol type")
                    return False
                self.panel_type = key  # the panel checked next
                return True

            def type_panel(value: Any, value_path: str) -> None:
                if self.fields(value, value_path, ("blocks",)) and "blocks" in value:
                    self.blocks(value["blocks"], _at(value_path, "blocks"), "type")
            self.map(panels["types"], "panels.types", len(SYMBOL_TYPE_IDS), type_key, type_panel)
        if "own" in panels and self.list(panels["own"], "panels.own", L["ownPanels"]):
            self.unique(panels["own"], "panels.own")
            for index, own in enumerate(panels["own"]):
                path = _at("panels.own", index)
                if not self.fields(own, path, ("id", "name", "type", "blocks")):
                    continue
                if "id" in own:
                    self.id(own["id"], _at(path, "id"))
                if "name" in own:
                    self.text(own["name"], _at(path, "name"), 0, L["shortName"])
                ok_type = "type" in own and self.one_of(own["type"], _at(path, "type"), SYMBOL_TYPE_IDS)
                self.panel_type = own["type"] if ok_type else None
                if "blocks" in own:
                    self.blocks(own["blocks"], _at(path, "blocks"), "own")

    def alerts(self, alerts: Any) -> None:
        if not self.fields(alerts, "alerts", ("general", "phones", "rules")):
            return
        if "general" in alerts and self.fields(alerts["general"], "alerts.general", ("offline", "battery")):
            general = alerts["general"]
            if "offline" in general and self.fields(general["offline"], "alerts.general.offline", ("on", "minutes")):
                if "on" in general["offline"]:
                    self.bool(general["offline"]["on"], "alerts.general.offline.on")
                if "minutes" in general["offline"]:
                    self.num(general["offline"]["minutes"], "alerts.general.offline.minutes", 1, L["minutesMax"], True)
            if "battery" in general and self.fields(general["battery"], "alerts.general.battery", ("on", "below")):
                if "on" in general["battery"]:
                    self.bool(general["battery"]["on"], "alerts.general.battery.on")
                if "below" in general["battery"]:
                    self.num(general["battery"]["below"], "alerts.general.battery.below", 1, 100, True)
        if "phones" in alerts and self.list(alerts["phones"], "alerts.phones", L["phones"]):
            for index, phone in enumerate(alerts["phones"]):
                self.pattern(phone, _at("alerts.phones", index), NOTIFY, L["entity"])
            self.unique_strings(alerts["phones"], "alerts.phones")
        if "rules" in alerts and self.list(alerts["rules"], "alerts.rules", L["rules"]):
            self.unique(alerts["rules"], "alerts.rules")
            for index, rule in enumerate(alerts["rules"]):
                path = _at("alerts.rules", index)
                if not self.fields(rule, path, RULE):
                    continue
                if "id" in rule:
                    self.id(rule["id"], _at(path, "id"))
                if "symbol" in rule and self.symbol_id(rule["symbol"], _at(path, "symbol")):
                    self.ref(rule["symbol"], _at(path, "symbol"), self.symbol_ids, "symbol")
                if "name" in rule:
                    self.text(rule["name"], _at(path, "name"), 1, L["name"])
                if "source" in rule:
                    source_path = _at(path, "source")
                    form = self.source_ref(rule["source"], source_path)
                    if form == "entity":
                        self.add(source_path, "rule", "a rule watches one of the readings of its symbol")
                    elif form == "reading" and isinstance(rule.get("symbol"), str):
                        self.reading_ref(rule["source"]["reading"], _at(source_path, "reading"), self.reading_ids_of.get(rule["symbol"]))
                ok_op = "op" in rule and self.one_of(rule["op"], _at(path, "op"), RULE_OPS)
                if "value" in rule:
                    value_path = _at(path, "value")
                    if isinstance(rule["value"], str):
                        if self.text(rule["value"], value_path, 1, L["ruleText"]) and ok_op and rule["op"] in (">", "<"):
                            self.add(value_path, "rule", "above and below compare numbers")
                    else:
                        self.any_num(rule["value"], value_path)
                if "minutes" in rule:
                    self.num(rule["minutes"], _at(path, "minutes"), 0, L["minutesMax"], True)
                if "severity" in rule:
                    self.one_of(rule["severity"], _at(path, "severity"), SEVERITIES)
                if "notify" in rule:
                    self.bool(rule["notify"], _at(path, "notify"))
                if "on" in rule:
                    self.bool(rule["on"], _at(path, "on"))

    def settings(self, settings: Any) -> None:
        if not self.fields(settings, "settings", ("initialView", "size", "palette")):
            return
        view = settings.get("initialView")
        if "initialView" in settings and view is not None and self.fields(view, "settings.initialView", ("space", "zoom")):
            if "space" in view and self.pattern(view["space"], "settings.initialView.space", ID, 64, True):
                self.ref(view["space"], "settings.initialView.space", self.space_ids, "space")
            if "zoom" in view:
                self.num(view["zoom"], "settings.initialView.zoom", L["zoomMin"], L["zoomMax"])
        if "size" in settings and self.fields(settings["size"], "settings.size", ("grow", "whole", "space", "min", "max")):
            size = settings["size"]
            if "grow" in size:
                self.bool(size["grow"], "settings.size.grow")
            ok = {key: key in size and self.num(size[key], f"settings.size.{key}", L["symbolScaleMin"], L["symbolScaleMax"]) for key in ("whole", "space", "min", "max")}
            if ok["min"] and ok["max"] and size["min"] > size["max"]:
                self.add("settings.size.max", "rule", "must not be below the minimum")
        if "palette" in settings and self.list(settings["palette"], "settings.palette", L["palette"]):
            for index, colour in enumerate(settings["palette"]):
                self.colour(colour, _at("settings.palette", index))
            self.unique_strings([colour.upper() if isinstance(colour, str) else colour for colour in settings["palette"]], "settings.palette")


def _entries(value: Any) -> list[dict]:
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def _is_version(value: Any) -> bool:
    return _is_num(value) and value == SCHEMA_VERSION


def _same_kind(value: Any, option: Any) -> bool:
    if option is None:
        return value is None
    if isinstance(option, str):
        return isinstance(value, str)
    return _is_num(value)


def _num_text(value: float) -> str:
    """Numbers in messages as JavaScript writes them (3 not 3.0)."""
    return str(int(value)) if float(value).is_integer() else repr(value)
