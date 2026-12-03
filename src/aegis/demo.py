"""Local demo: normalize JSON, explain detections, and render an offline report."""

import argparse
import hashlib
import html
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

from aegis.crypto import encrypt_bytes, load_or_create_key
from aegis.event import Event

AUTH_FAILURE_THRESHOLD = 3
AUTH_FAILURE_WINDOW = timedelta(minutes=5)


def process(raw: object, source: str) -> dict:
    """Keep invalid records visible and never evaluate them as valid events."""
    records = raw if isinstance(raw, list) else [raw]
    accepted, rejected = [], []
    seen_ids = set()
    failures: dict[str, list[tuple[datetime, str]]] = {}
    for index, record in enumerate(records):
        try:
            if not isinstance(record, dict):
                raise TypeError("El evento debe ser un objeto JSON.")
            for key in ("event_id", "source", "category", "host", "timestamp"):
                if not isinstance(record.get(key), str) or not record[key].strip():
                    raise ValueError(f"{key}: se requiere texto no vacío.")
            if type(record.get("schema_version")) is not int or record["schema_version"] != 1:
                raise ValueError("schema_version: esta demo admite el entero 1.")
            if not isinstance(record.get("payload"), dict) or not record["payload"]:
                raise ValueError("payload: se requiere un objeto no vacío.")
            event = Event.from_mapping(record)
            problems = event.validate()
            if problems:
                raise ValueError("; ".join(problems))
            if event.event_id in seen_ids:
                raise ValueError("event_id duplicado en el lote; no se cuenta dos veces.")
            seen_ids.add(event.event_id)
            accepted.append(record)
            if (event.category == "authentication"
                    and event.payload.get("action") == "login_failed"):
                failures.setdefault(event.host, []).append((event.timestamp, event.event_id))
        except (ValueError, TypeError) as error:
            rejected.append({"index": index, "reason": str(error)})
    alerts = []
    for host, host_failures in failures.items():
        host_failures.sort()
        qualifying_ranges: list[tuple[int, int]] = []
        start = 0
        for end, (timestamp, _) in enumerate(host_failures):
            while timestamp - host_failures[start][0] > AUTH_FAILURE_WINDOW:
                start += 1
            if end - start + 1 >= AUTH_FAILURE_THRESHOLD:
                if qualifying_ranges and start <= qualifying_ranges[-1][1]:
                    qualifying_ranges[-1] = (qualifying_ranges[-1][0], end)
                else:
                    qualifying_ranges.append((start, end))
        for range_start, range_end in qualifying_ranges:
            event_ids = [
                event_id for _, event_id in host_failures[range_start:range_end + 1]
            ]
            alert_id = hashlib.sha256(
                "\0".join([host, *event_ids]).encode("utf-8")
            ).hexdigest()[:16]
            alerts.append({
                "alert_id": f"AEGIS-AUTH-001:{alert_id}",
                "event_id": event_ids[-1],
                "event_ids": event_ids,
                "host": host,
                "count": len(event_ids),
                "threshold": AUTH_FAILURE_THRESHOLD,
                "window_minutes": int(AUTH_FAILURE_WINDOW.total_seconds() // 60),
                "rule_id": "AEGIS-AUTH-001",
                "severity": "info",
                "reason": (
                    f"{len(event_ids)} intentos login_failed en el host {host} "
                    "dentro de ventanas de 5 minutos. Revisar; no demuestra un ataque."
                ),
            })
    # Correlate a successful login with the preceding burst on the same host.
    # This is a host-level signal, not proof that the same person authenticated.
    for record in accepted:
        if record["category"] != "authentication" or record["payload"].get("action") != "login_success":
            continue
        success = Event.from_mapping(record)
        preceding = [(ts, eid) for ts, eid in failures.get(success.host, [])
                     if timedelta(0) <= success.timestamp - ts <= AUTH_FAILURE_WINDOW]
        if len(preceding) < AUTH_FAILURE_THRESHOLD:
            continue
        ids = [eid for _, eid in sorted(preceding)] + [success.event_id]
        digest = hashlib.sha256("\0".join([success.host, *ids]).encode()).hexdigest()[:16]
        alerts.append({
            "alert_id": f"AEGIS-AUTH-002:{digest}", "event_id": success.event_id,
            "event_ids": ids, "host": success.host, "count": len(preceding),
            "threshold": AUTH_FAILURE_THRESHOLD, "window_minutes": 5,
            "rule_id": "AEGIS-AUTH-002", "severity": "warning",
            "reason": "Acceso exitoso después de al menos tres fallos en cinco minutos "
                      "en el mismo host. Verifica el usuario y el origen; puede ser legítimo.",
        })
    return {
        "source": source, "processed_at": datetime.now(UTC).isoformat(),
        "received": len(records), "events": accepted, "rejected": rejected, "alerts": alerts,
    }


def render(report: dict) -> str:
    """Render a summary without exposing event details in plaintext HTML."""
    return (
        '<!doctype html><html lang="es"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        "<title>AEGIS · Informe local</title><style>"
        "body{background:#101827;color:#e2e8f0;font:17px system-ui;"
        "max-width:1000px;margin:40px auto;padding:24px}"
        "h1{color:#67e8f9}pre{background:#1e293b;padding:20px;"
        "border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}"
        "</style><h1>AEGIS · Informe local</h1>"
        "<p>Procesamiento local · Revisión humana · Sin acciones automáticas</p>"
        f"<p>Fuente: {html.escape(report['source'])}</p>"
        f"<p>Recibidos: {report['received']} · Aceptados: {len(report['events'])}"
        f" · Rechazados: {len(report['rejected'])} · Alertas: {len(report['alerts'])}</p>"
        "<p>Los detalles del informe están en el archivo cifrado .aegis.</p></html>"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, default=Path("work/demo"))
    parser.add_argument(
        "--encryption-key",
        type=Path,
        default=Path.home() / ".aegis" / "storage.key",
    )
    args = parser.parse_args()
    try:
        raw = json.loads(args.input.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as error:
        parser.exit(2, f"No se pudo leer el JSON: {error}\n")
    report = process(raw, args.input.name)
    args.output.mkdir(parents=True, exist_ok=True)
    key = load_or_create_key(args.encryption_key)
    (args.output / "report.aegis").write_bytes(
        encrypt_bytes(
            json.dumps(report, indent=2, ensure_ascii=False).encode("utf-8"),
            key,
        )
    )
    (args.output / "index.html").write_text(render(report), encoding="utf-8")
    print(f"Demo: {args.output.resolve() / 'index.html'}")
    print(f"Eventos: {len(report['events'])}; alertas: {len(report['alerts'])}; "
          f"rechazados: {len(report['rejected'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
