from datetime import UTC, datetime

from aegis.event import Event


def test_event_validation_accepts_a_complete_event() -> None:
    event = Event(
        event_id="evt-001",
        timestamp=datetime(2026, 11, 9, 12, 0, tzinfo=UTC),
        source="fixture",
        category="process",
        host="example-host",
        payload={"process": "example.exe"},
        schema_version=1,
    )

    assert event.validate() == ()


def test_event_validation_reports_missing_values() -> None:
    event = Event(
        event_id="",
        timestamp=datetime(2026, 11, 9, 12, 0),
        source="",
        category="",
        host="",
        payload={},
        schema_version=0,
    )

    assert event.validate() == (
        "event_id is required.",
        "source is required.",
        "category is required.",
        "host is required.",
        "timestamp must include a timezone.",
        "schema_version must be at least 1.",
        "payload must be a non-empty object.",
    )


def test_event_create_builds_a_valid_timestamped_event() -> None:
    event = Event.create(
        source="firewall",
        category="security",
        host="server-01",
        payload={"action": "login"},
    )

    assert event.event_id
    assert event.timestamp.tzinfo is UTC
    assert event.source == "firewall"
    assert event.category == "security"
    assert event.host == "server-01"
    assert event.payload == {"action": "login"}
    assert event.schema_version == 1
    assert event.validate() == ()


def test_event_rejects_source_longer_than_shared_contract_limit() -> None:
    event = Event.create(
        source="s" * 51,
        category="process",
        host="example-host",
        payload={"process": "example.exe"},
    )

    assert event.validate() == ("source must be 50 characters or fewer.",)
