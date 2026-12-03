"""Read approved fictional event fixtures from local JSON files."""

from __future__ import annotations

import json
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from aegis.event import Event


def load_json_fixture(path: Path) -> tuple[Event, ...]:
    """Load one event object or a list of event objects from a local fixture."""
    raw_data: Any = json.loads(path.read_text(encoding="utf-8"))
    raw_events = raw_data if isinstance(raw_data, list) else [raw_data]

    if not all(isinstance(raw_event, Mapping) for raw_event in raw_events):
        raise ValueError("a fixture must contain an event object or a list of event objects.")

    return tuple(Event.from_mapping(raw_event) for raw_event in raw_events)
