"""Normalized events exchanged by the AEGIS pipeline."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4


@dataclass(frozen=True, slots=True)
class Event:
    """A language-neutral, normalized security-observability event."""

    event_id: str
    timestamp: datetime
    source: str
    category: str
    host: str
    payload: Mapping[str, Any]
    schema_version: int = 1

    @classmethod
    def create(
        cls,
        *,
        source: str,
        category: str,
        host: str,
        payload: Mapping[str, Any],
    ) -> Event:
        """Create a timestamped event for an approved local source."""
        return cls(
            event_id=str(uuid4()),
            timestamp=datetime.now(UTC),
            source=source,
            category=category,
            host=host,
            payload=payload,
        )

    @classmethod
    def from_mapping(cls, raw_event: Mapping[str, Any]) -> Event:
        """Build an event from the shared JSON fixture shape."""
        try:
            timestamp_text = str(raw_event["timestamp"]).replace("Z", "+00:00")
            payload = raw_event["payload"]
            if not isinstance(payload, Mapping):
                raise TypeError("payload must be a JSON object.")

            return cls(
                event_id=str(raw_event["event_id"]),
                timestamp=datetime.fromisoformat(timestamp_text),
                source=str(raw_event["source"]),
                category=str(raw_event["category"]),
                host=str(raw_event["host"]),
                payload=payload,
                schema_version=int(raw_event["schema_version"]),
            )
        except KeyError as error:
            raise ValueError(f"missing required field: {error.args[0]}.") from error
        except (TypeError, ValueError) as error:
            raise ValueError(f"invalid event fixture: {error}") from error

    def validate(self) -> tuple[str, ...]:
        """Return validation messages without altering this event."""
        errors: list[str] = []

        for field_name, value in (
            ("event_id", self.event_id),
            ("source", self.source),
            ("category", self.category),
            ("host", self.host),
        ):
            if not value or value.isspace():
                errors.append(f"{field_name} is required.")

        if isinstance(self.source, str) and len(self.source) > 50:
            errors.append("source must be 50 characters or fewer.")

        if self.timestamp.tzinfo is None:
            errors.append("timestamp must include a timezone.")

        if self.schema_version < 1:
            errors.append("schema_version must be at least 1.")

        if not isinstance(self.payload, Mapping) or not self.payload:
            errors.append("payload must be a non-empty object.")

        return tuple(errors)
