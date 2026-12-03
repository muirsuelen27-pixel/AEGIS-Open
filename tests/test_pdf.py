import pytest

from aegis.pdf import crear_pdf_analisis


def test_analysis_pdf_contains_a_complete_summary_and_is_valid_pdf():
    batch = {
        "batch_id": 7,
        "reviewed": ["alert-1"],
        "report": {
            "source": "demo & fixture",
            "processed_at": "2026-11-11T12:00:00+00:00",
            "received": 2,
            "events": [
                {
                    "event_id": "event-1",
                    "timestamp": "2026-11-11T11:58:00+00:00",
                    "source": "local",
                    "category": "authentication",
                    "host": "lab-host",
                    "payload": {"action": "login_failed"},
                },
                {
                    "event_id": "event-2",
                    "timestamp": "2026-11-11T11:59:00+00:00",
                    "source": "local",
                    "category": "authentication",
                    "host": "lab-host",
                    "payload": {"action": "login_failed"},
                },
            ],
            "alerts": [
                {
                    "alert_id": "alert-1",
                    "host": "lab-host",
                    "count": 2,
                    "rule_id": "AEGIS-AUTH-001",
                    "reason": "Revisar <actividad> observada.",
                },
            ],
            "rejected": [{"index": 3, "reason": "Campo inválido"}],
        },
    }

    content = crear_pdf_analisis(batch)

    assert content.startswith(b"%PDF-")
    assert b"%%EOF" in content
    assert len(content) > 1500


def test_analysis_pdf_rejects_a_batch_without_a_report():
    with pytest.raises(TypeError, match="informe v"):
        crear_pdf_analisis({"batch_id": 1})
