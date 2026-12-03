from pathlib import Path

import pytest

from aegis.agents.fixture_collector import load_json_fixture

FIXTURE_DIRECTORY = Path(__file__).parents[1] / "fixtures" / "events"


def test_load_json_fixture_returns_a_normalized_event() -> None:
    events = load_json_fixture(FIXTURE_DIRECTORY / "process_started.json")

    assert len(events) == 1
    assert events[0].event_id == "evt-001"
    assert events[0].category == "process"
    assert events[0].payload == {"process": "example.exe"}


def test_load_json_fixture_reports_a_missing_required_field() -> None:
    with pytest.raises(ValueError, match="missing required field: source"):
        load_json_fixture(FIXTURE_DIRECTORY / "invalid_missing_source.json")
