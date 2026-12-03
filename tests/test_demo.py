import pytest

from aegis.demo import process, render


def example():
    return {"event_id": "demo", "timestamp": "2026-11-10T13:30:00-06:00",
            "source": "fixture", "category": "authentication", "host": "fictional",
            "payload": {"action": "login_failed"}, "schema_version": 1}


def test_rule_requires_three_failures_for_same_host_within_five_minutes():
    failures = [
        example() | {
            "event_id": f"demo-{index}",
            "timestamp": f"2026-11-10T13:3{index}:00-06:00",
        }
        for index in range(3)
    ]
    benign = example() | {"payload": {"action": "login_success"}}
    report = process([*failures, benign, {}], "fixture")
    assert len(report["events"]) == 4
    assert len(report["alerts"]) == 1
    assert len(report["rejected"]) == 1
    alert = report["alerts"][0]
    assert alert["rule_id"] == "AEGIS-AUTH-001"
    assert alert["event_ids"] == ["demo-0", "demo-1", "demo-2"]
    assert alert["count"] == 3
    assert alert["threshold"] == 3
    assert alert["window_minutes"] == 5


@pytest.mark.parametrize("change", [
    {"schema_version": True}, {"schema_version": "1"}, {"source": None},
    {"timestamp": "2026-11-10T13:30:00"}, {"payload": []},
])
def test_invalid_records_never_trigger_detection(change):
    report = process([example() | change], "fixture")
    assert len(report["rejected"]) == 1
    assert not report["alerts"]


def test_rule_does_not_alert_below_threshold_or_outside_window():
    two_failures = [
        example() | {"event_id": f"two-{index}", "timestamp": f"2026-11-10T13:3{index}:00Z"}
        for index in range(2)
    ]
    outside_window = [
        example() | {"event_id": "old", "timestamp": "2026-11-10T13:00:00Z"},
        example() | {"event_id": "new-1", "timestamp": "2026-11-10T13:30:00Z"},
        example() | {"event_id": "new-2", "timestamp": "2026-11-10T13:31:00Z"},
    ]
    assert not process(two_failures, "fixture")["alerts"]
    assert not process(outside_window, "fixture")["alerts"]


def test_failures_from_different_hosts_do_not_combine():
    events = [
        example() | {
            "event_id": f"host-{index}",
            "host": "host-a" if index < 2 else "host-b",
            "timestamp": f"2026-11-10T13:3{index}:00Z",
        }
        for index in range(3)
    ]

    assert not process(events, "fixture")["alerts"]


def test_separated_failure_windows_create_separate_alerts():
    events = [
        example() | {
            "event_id": f"cluster-{cluster}-{minute}",
            "timestamp": f"2026-11-10T13:{minute:02d}:00Z",
        }
        for cluster, minutes in enumerate(((0, 1, 2), (20, 21, 22)))
        for minute in minutes
    ]

    alerts = process(events, "fixture")["alerts"]

    assert len(alerts) == 2
    assert alerts[0]["event_ids"] == ["cluster-0-0", "cluster-0-1", "cluster-0-2"]
    assert alerts[1]["event_ids"] == ["cluster-1-20", "cluster-1-21", "cluster-1-22"]


def test_report_escapes_html():
    report = process([example()], "<script>alert(1)</script>")
    assert "<script>" not in render(report)
    assert "&lt;script&gt;" in render(report)
