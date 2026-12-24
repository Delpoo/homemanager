"""Revision of a control: `updated_at` changes whenever its stored record changes.

A save of a control's design or settings may send the `updated_at` it read
(`expected_updated_at`). If the control changed in between, the save is
refused with `revision_conflict` and nothing is stored, so the app can show
its conflict window instead of the last writer silently winning. A save that
does not send it keeps the behaviour it had before revisions existed.

Controls saved before revisions existed have none (`None`) until they change:
nothing is converted when they load.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import re
from typing import Any

from .errors import ModelError

# Sentinel: the request did not send `expected_updated_at` (null is a valid value).
NOT_SENT: Any = object()
STAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}\+00:00\Z")


class ControlConflict(ModelError):
    """The control changed after the client read it."""

    def __init__(self, current: str | None) -> None:
        super().__init__("revision_conflict", f"updated_at:{current if current is not None else 'null'}")
        self.current = current


def stamp(previous: str | None = None) -> str:
    """A new `updated_at`, always later than the previous one of the same control."""
    now = datetime.now(UTC)
    if isinstance(previous, str) and STAMP.fullmatch(previous):
        last = datetime.fromisoformat(previous)
        if now <= last:
            now = last + timedelta(microseconds=1)
    return now.isoformat(timespec="microseconds")


def stored(value: Any) -> str | None:
    """`updated_at` as read from storage; anything unexpected counts as none."""
    return value if isinstance(value, str) and STAMP.fullmatch(value) else None


def check(expected: Any, current: str | None) -> None:
    if expected is not NOT_SENT and expected != current:
        raise ControlConflict(current)
