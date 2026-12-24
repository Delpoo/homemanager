"""Homes of the new program: one document per home (docs/app-schema.md), in a namespace of its own.

The old homes (store.py, `homemanager/home/*`: `rooms`, `catalog`, `architecture`…) are not read, touched or
converted here («sin migraciones»); plan_link.py and the Lovelace card keep reading them. docs/app-home.md
describes the commands (app_websocket.py).

- `.storage/homemanager.app_homes` lists the ids of the homes; `.storage/homemanager.app_home.<id>` keeps one
  home: its revision beside its document, so a save writes one file.
- Every document is checked with app_validation.py (`with_defaults`, `normalize_home`, `validate_home`), and its
  id is the home's. Each home fits `MAX_CONFIGURATION_BYTES` (3 MiB), as the old homes do.
- A save, a move and a delete send the revision they read (`expected_revision`); another one is refused with
  `revision_conflict` and nothing is stored.
- A home's revision numbers never come back after it is deleted: the list keeps the highest revision any deleted
  home had (`revision_floor`, one number for all of them), and a new home starts above it.
- Writes share the old store's lock and storage accounting (`HomeManagerStore._lock`, `_sizes`), because plan
  images (images.py) belong to both: an image a home of the new program shows is never pruned.
- A stored home this version cannot read is kept as it is: it is not listed, saving over it is refused, and its
  backgrounds still count as used. When even its images are unknown, no image is pruned at all (`blind`).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
import logging
from typing import TYPE_CHECKING, Any

from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store
from homeassistant.loader import LoaderError, async_get_integration
from homeassistant.util import dt as dt_util
from homeassistant.util.file import WriteError
from homeassistant.util.json import SerializationError

from .app_validation import home_bytes, normalize_home, validate_home, with_defaults
from .const import APP_HOME_STORAGE_KEY_PREFIX, APP_STORAGE_KEY, DOMAIN, MAX_CONFIGURATION_BYTES, MAX_HOMES, MAX_SUBSCRIPTIONS_PER_CONNECTION, MAX_SUBSCRIPTIONS_TOTAL
from .errors import ModelError
from .model import RevisionConflict, validate_home_id
from .storage_policy import check_quota, encoded_size

if TYPE_CHECKING:
    from .store import HomeManagerStore

_LOGGER = logging.getLogger(__name__)

APP_STORAGE_VERSION = 1
APP_STORAGE_MINOR_VERSION = 1
# Problems named in an `invalid_home` message; the browser runs the same checks and words its own.
SHOWN_PROBLEMS = 10

Listener = Callable[[str, int | None], None]


class _AppStore(Store[dict[str, Any]]):
    """A newer major version is refused (the file is kept), and a failed write is an error, not a log line."""

    async def _async_migrate_func(self, old_major_version: int, old_minor_version: int, old_data: dict[str, Any]) -> dict[str, Any]:
        if old_major_version > APP_STORAGE_VERSION:
            raise NotImplementedError(f"HomeManager storage version {old_major_version} is newer than this release; update HomeManager")
        return old_data

    async def _async_write_data(self, data: dict[str, Any]) -> None:
        try:
            await super()._async_write_data(data)
        except (OSError, SerializationError, WriteError):
            raise ModelError("storage_error", "HomeManager could not save; reload before retrying") from None


class InvalidHome(ModelError):
    """The document breaks the schema: `invalid_home`, with the first problems as `path: code`."""

    def __init__(self, problems: list[dict[str, str]]) -> None:
        shown = "; ".join(f"{problem['path'] or '(home)'}: {problem['code']}" for problem in problems[:SHOWN_PROBLEMS])
        more = f" (+{len(problems) - SHOWN_PROBLEMS} more)" if len(problems) > SHOWN_PROBLEMS else ""
        super().__init__("invalid_home", shown + more)
        self.problems = problems


def checked_document(home_id: str, document: Any) -> dict[str, Any]:
    """The document as it is stored: missing fields filled, shares rounded, checked, and fitting 3 MiB."""
    clean = normalize_home(with_defaults(document))
    if isinstance(clean, dict):
        try:
            size = home_bytes(clean)
        except (TypeError, ValueError):
            size = 0
        if size > MAX_CONFIGURATION_BYTES:
            raise ModelError("configuration_too_large", "the home exceeds 3 MiB")
    problems = validate_home(clean)
    if not problems and clean["id"] != home_id:
        problems = [{"path": "id", "code": "reference", "message": "must be the home's id"}]
    if problems:
        raise InvalidHome(problems)
    return clean


# —— where a portable symbol lands (docs/app-schema.md «A portable symbol's space», src/model/polygon.ts) ——

def _in_ring(ring: list, x: float, y: float) -> bool:
    inside = False
    j = len(ring) - 1
    for i, (xi, yi) in enumerate(ring):
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _ring_area(ring: list) -> float:
    total = 0.0
    for i, (x, y) in enumerate(ring):
        u, v = ring[(i + 1) % len(ring)]
        total += x * v - u * y
    return abs(total) / 2


def space_at(spaces: list[dict[str, Any]], x: float, y: float) -> str | None:
    """The space whose zone holds the point (inside the outline, outside its holes); the smallest zone wins, and
    with equal areas the later space. None when no zone holds it."""
    found, found_area = None, 0.0
    for space in spaces:
        zone = space.get("zone")
        if not zone or not sum(_in_ring(ring, x, y) for ring in zone) % 2:
            continue
        area = sum(_ring_area(ring) if index == 0 else -_ring_area(ring) for index, ring in enumerate(zone))
        if found is None or area <= found_area:
            found, found_area = space["id"], area
    return found


def _share(value: Any) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 1:
        raise ModelError("invalid_move", "a position is a share of the plan, 0 to 1")
    return value


def moved_document(document: dict[str, Any], moves: list[dict[str, Any]]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """The document with new positions for portable symbols, each one's space from the zones, and the symbols that
    changed (`{id, position, space}`). Refuses the whole move if one symbol is unknown, not portable or moved twice."""
    index = {symbol["id"]: number for number, symbol in enumerate(document["symbols"])}
    symbols = list(document["symbols"])
    wanted: set[str] = set()
    for move in moves:
        symbol_id = move.get("symbol")
        if symbol_id in wanted:
            raise ModelError("invalid_move", "each symbol moves once")
        wanted.add(symbol_id)
        if symbol_id not in index:
            raise ModelError("symbol_not_found", "unknown symbol")
        number = index[symbol_id]
        if symbols[number].get("mobility") != "portable":
            raise ModelError("not_portable", "only a portable symbol moves without editing the home")
        symbols[number] = {**symbols[number], "position": {"x": _share(move.get("x")), "y": _share(move.get("y"))}}
    # Rounded as every save rounds them, before the zones are looked at.
    rounded = normalize_home({**document, "symbols": symbols})
    symbols = list(rounded["symbols"])
    changed = []
    for symbol_id in wanted:
        number = index[symbol_id]
        before, symbol = document["symbols"][number], symbols[number]
        position = symbol["position"]
        space = space_at(rounded["spaces"], position["x"], position["y"]) or before["space"]
        if position == before["position"] and space == before["space"]:
            symbols[number] = before
            continue
        symbols[number] = {**symbol, "space": space}
        changed.append({"id": symbol_id, "position": position, "space": space})
    changed.sort(key=lambda item: index[item["id"]])
    return {**rounded, "symbols": symbols}, changed


@dataclass
class AppHome:
    """One home of the new program: its document and the revision kept beside it."""

    home_id: str
    revision: int
    updated_at: str
    updated_by: str | None
    document: dict[str, Any]
    size: int

    def summary(self) -> dict[str, Any]:
        document = self.document
        return {
            "home_id": self.home_id,
            "name": document["name"],
            "revision": self.revision,
            "updated_at": self.updated_at,
            "spaces": len(document["spaces"]),
            "symbols": len(document["symbols"]),
            "bytes": self.size,
        }

    def as_dict(self) -> dict[str, Any]:
        return {"revision": self.revision, "updated_at": self.updated_at, "updated_by": self.updated_by, "document": self.document}

    @classmethod
    def from_dict(cls, home_id: str, data: Any) -> AppHome:
        if (not isinstance(data, dict) or set(data) != {"revision", "updated_at", "updated_by", "document"} or type(data["revision"]) is not int
                or data["revision"] < 1 or not isinstance(data["updated_at"], str) or not (data["updated_by"] is None or isinstance(data["updated_by"], str))):
            raise ModelError("storage_error", "invalid stored home metadata")
        datetime.fromisoformat(data["updated_at"])
        document = with_defaults(data["document"])
        if validate_home(document) or document["id"] != home_id:
            raise ModelError("storage_error", "invalid stored home")
        return cls(home_id, data["revision"], data["updated_at"], data["updated_by"], document, home_bytes(document))


class AppHomes:
    """The homes of the new program. Reads are synchronous; writes run under the old store's lock."""

    def __init__(self, parent: HomeManagerStore) -> None:
        self._parent = parent
        self.hass = parent.hass
        self._index = _AppStore(self.hass, APP_STORAGE_VERSION, APP_STORAGE_KEY, minor_version=APP_STORAGE_MINOR_VERSION, atomic_writes=True)
        self._stores: dict[str, _AppStore] = {}
        self.homes: dict[str, AppHome] = {}
        # Stored homes this version cannot read: their document when it is at hand (for its images), else None.
        self._unreadable: dict[str, dict[str, Any] | None] = {}
        self._listed = True
        # The highest revision any deleted home had: a new home starts above it, so none comes back for its id.
        self._revision_floor = 0
        self._listeners: dict[str, set[Listener]] = {}
        self._connection_counts: dict[int, int] = {}
        # The server's own readers of every home (state_source.py, alerts.py): not subscriptions, never counted.
        self._watchers: dict[Listener, None] = {}
        # The release this server runs (manifest.json); a save from a panel built for another one is refused.
        self.program_version: str | None = None

    # —— loading and reading ——

    def _store(self, home_id: str) -> _AppStore:
        if home_id not in self._stores:
            self._stores[home_id] = _AppStore(self.hass, APP_STORAGE_VERSION, f"{APP_HOME_STORAGE_KEY_PREFIX}{validate_home_id(home_id)}",
                                              minor_version=APP_STORAGE_MINOR_VERSION, atomic_writes=True)
        return self._stores[home_id]

    async def async_load(self) -> None:
        """Unreadable data never stops HomeManager: it is kept untouched and reported."""
        try:
            integration = await async_get_integration(self.hass, DOMAIN)
            self.program_version = str(integration.version) if integration.version else None
        except (HomeAssistantError, LoaderError):
            self.program_version = None
        try:
            data = await self._index.async_load()
        except (HomeAssistantError, NotImplementedError, OSError, KeyError, TypeError, ValueError):
            data = False
        ids = [] if data is None else data.get("home_ids") if isinstance(data, dict) else None
        # Left out until a home is deleted.
        floor = data.get("revision_floor", 0) if isinstance(data, dict) else 0
        if (not isinstance(ids, list) or len(ids) > MAX_HOMES or len(set(map(str, ids))) != len(ids)
                or not all(isinstance(home_id, str) and _valid_id(home_id) for home_id in ids) or type(floor) is not int or floor < 0):
            # Which homes exist is unknown: nothing is listed, written or pruned until a backup is restored.
            self._listed = False
            _LOGGER.error("The list of HomeManager homes is unreadable; it is preserved, restore a backup")
            return
        self._revision_floor = floor
        for home_id in ids:
            try:
                raw = await self._store(home_id).async_load()
            except (HomeAssistantError, NotImplementedError, OSError, KeyError, TypeError, ValueError):
                self._unreadable[home_id] = None
                _LOGGER.error("An unreadable HomeManager home was kept untouched; restore it from a backup")
                continue
            if raw is None:
                _LOGGER.warning("A listed HomeManager home has no stored data; it is left out")
                continue
            try:
                self.homes[home_id] = AppHome.from_dict(home_id, raw)
            except (ModelError, KeyError, TypeError, ValueError):
                document = raw.get("document") if isinstance(raw, dict) else None
                self._unreadable[home_id] = document if isinstance(document, dict) else None
                _LOGGER.error("An unreadable HomeManager home was kept untouched; restore it from a backup")

    def get(self, home_id: str) -> AppHome:
        home = self.homes.get(validate_home_id(home_id))
        if home is None:
            raise ModelError("home_not_found", "unknown home")
        return home

    def summaries(self) -> list[dict[str, Any]]:
        return [self.homes[home_id].summary() for home_id in sorted(self.homes)]

    @property
    def blind(self) -> bool:
        """Some stored home's images are unknown: removing any image could remove one of its backgrounds."""
        return not self._listed or any(document is None for document in self._unreadable.values())

    def documents(self) -> list[dict[str, Any]]:
        """Every stored document, readable or not, for the images they show (images.referenced_images)."""
        return [home.document for home in self.homes.values()] + [document for document in self._unreadable.values() if document is not None]

    def _ids(self, without: str | None = None, adding: str | None = None) -> list[str]:
        return sorted({*self.homes, *self._unreadable, *([adding] if adding else [])} - {without})

    @staticmethod
    def _list(ids: list[str], floor: int) -> dict[str, Any]:
        """The list of homes as it is stored."""
        return {"home_ids": ids, **({"revision_floor": floor} if floor else {})}

    def _writable(self, home_id: str) -> None:
        if not self._listed:
            raise ModelError("storage_error", "the list of homes is unreadable; restore a backup before saving")
        if home_id in self._unreadable:
            raise ModelError("storage_error", "restore this home from a backup before editing it")

    # —— writing ——

    async def _write(self, home: AppHome, created: bool) -> None:
        """The home's own file, then the list when the home is new; the quota counts both before anything is written."""
        parent = self._parent
        data = home.as_dict()
        key = f"{APP_HOME_STORAGE_KEY_PREFIX}{home.home_id}"
        sizes = await parent._usage()
        sizes[key] = encoded_size(data)
        index = self._list(self._ids(adding=home.home_id), self._revision_floor) if created else None
        if index is not None:
            sizes[APP_STORAGE_KEY] = encoded_size(index)
        check_quota(sizes)
        store = self._store(home.home_id)
        try:
            await store.async_save(data)
        except Exception as error:
            raise ModelError("storage_error", "HomeManager could not save; reload before retrying") from error
        if index is not None:
            try:
                await self._index.async_save(index)
            except Exception as error:
                try:
                    await store.async_remove()
                except Exception:
                    _LOGGER.error("HomeManager could not undo a home it failed to list; restore a backup before continuing")
                raise ModelError("storage_error", "HomeManager could not save; reload before retrying") from error
        self.homes[home.home_id] = home
        parent._sizes = sizes

    async def async_save(self, home_id: str, expected_revision: int | None, document: Any, user_id: str | None) -> AppHome:
        """Create (`expected_revision` None) or replace a home."""
        validate_home_id(home_id)
        if expected_revision is not None and (type(expected_revision) is not int or expected_revision < 1):
            raise ModelError("invalid_revision", "revision must be a positive integer or null")
        # Checked outside the lock: it only reads the request.
        clean = checked_document(home_id, document)
        async with self._parent._lock:
            self._writable(home_id)
            current = self.homes.get(home_id)
            if (current.revision if current else None) != expected_revision:
                raise RevisionConflict(current.revision if current else None)
            if current is None and len(self._ids()) >= MAX_HOMES:
                raise ModelError("too_many_homes", f"at most {MAX_HOMES} homes")
            home = AppHome(home_id, (current.revision if current else self._revision_floor) + 1, dt_util.utcnow().isoformat(), user_id, clean, home_bytes(clean))
            await self._write(home, current is None)
            await self._parent._prune_images()
            self._notify(home_id, home.revision)
            return home

    async def async_move(self, home_id: str, expected_revision: int, moves: list[dict[str, Any]], user_id: str | None) -> tuple[AppHome, list[dict[str, Any]]]:
        """New positions for portable symbols only (a reader in Uso). Nothing else of the home changes."""
        if type(expected_revision) is not int or expected_revision < 1:
            raise ModelError("invalid_revision", "revision must be a positive integer")
        async with self._parent._lock:
            current = self.get(home_id)
            self._writable(home_id)
            if current.revision != expected_revision:
                raise RevisionConflict(current.revision)
            document, changed = moved_document(current.document, moves)
            if not changed:
                return current, []
            problems = validate_home(document)
            if problems:
                raise InvalidHome(problems)
            home = AppHome(home_id, current.revision + 1, dt_util.utcnow().isoformat(), user_id, document, home_bytes(document))
            await self._write(home, False)
            self._notify(home_id, home.revision)
            return home, changed

    async def async_delete(self, home_id: str, expected_revision: int) -> None:
        if type(expected_revision) is not int or expected_revision < 1:
            raise ModelError("invalid_revision", "revision must be a positive integer")
        async with self._parent._lock:
            home = self.get(home_id)
            self._writable(home_id)
            if home.revision != expected_revision:
                raise RevisionConflict(home.revision)
            # In the same write as the list, so a home is never gone without its revisions being kept.
            floor = max(self._revision_floor, home.revision)
            index = self._list(self._ids(without=home_id), floor)
            try:
                await self._index.async_save(index)
            except Exception as error:
                raise ModelError("storage_error", "HomeManager could not delete; reload before retrying") from error
            del self.homes[home_id]
            self._revision_floor = floor
            sizes = self._parent._sizes
            sizes[APP_STORAGE_KEY] = encoded_size(index)
            try:
                await self._store(home_id).async_remove()
                sizes.pop(f"{APP_HOME_STORAGE_KEY_PREFIX}{home_id}", None)
            except Exception:
                # No longer listed, so never read again; the next home with this id writes over it.
                _LOGGER.warning("HomeManager could not remove a deleted home's file; it is no longer used")
            self._stores.pop(home_id, None)
            # Its backgrounds are no longer shown by a saved home.
            await self._parent._prune_images()
            self._notify(home_id, None)

    # —— subscriptions ——

    @callback
    def async_subscribe(self, home_id: str, listener: Listener, connection_id: int | None = None) -> Callable[[], None]:
        self.get(home_id)
        owner = connection_id if connection_id is not None else id(listener)
        if self._connection_counts.get(owner, 0) >= MAX_SUBSCRIPTIONS_PER_CONNECTION or sum(map(len, self._listeners.values())) >= MAX_SUBSCRIPTIONS_TOTAL:
            raise ModelError("subscription_limit", "too many HomeManager subscriptions")
        self._listeners.setdefault(home_id, set()).add(listener)
        self._connection_counts[owner] = self._connection_counts.get(owner, 0) + 1
        closed = False

        @callback
        def unsubscribe() -> None:
            nonlocal closed
            if closed:
                return
            closed = True
            self._listeners.get(home_id, set()).discard(listener)
            if not self._listeners.get(home_id):
                self._listeners.pop(home_id, None)
            count = self._connection_counts.get(owner, 0) - 1
            if count > 0:
                self._connection_counts[owner] = count
            else:
                self._connection_counts.pop(owner, None)

        return unsubscribe

    @callback
    def async_watch(self, listener: Listener) -> Callable[[], None]:
        """Every save, move and delete of any home, as `_notify` gives them, for the server's own pieces."""
        self._watchers[listener] = None
        return lambda: self._watchers.pop(listener, None)

    @callback
    def async_close(self) -> None:
        self._listeners.clear()
        self._connection_counts.clear()

    @callback
    def _notify(self, home_id: str, revision: int | None) -> None:
        for listener in [*self._watchers, *self._listeners.get(home_id, ())]:
            try:
                listener(home_id, revision)
            except Exception:
                _LOGGER.debug("A HomeManager observer could not receive an update")


def _valid_id(home_id: str) -> bool:
    try:
        validate_home_id(home_id)
    except ModelError:
        return False
    return True
