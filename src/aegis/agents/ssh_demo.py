"""Explicit offline SSH simulation. Never opens a network connection."""

from datetime import UTC, datetime, timedelta

from aegis.agents.linux_ssh import LinuxServer, LinuxSSHError, _normalize_record


def probe(server):
    if server.server_id == "demo-offline":
        raise LinuxSSHError("DEMO: tiempo de espera simulado; este servidor ficticio está apagado.")
    return {"connected": True, "simulated": True,
            "message": "DEMO: conexión SSH simulada correctamente (sin conexión real)."}


def collect(server):
    probe(server)
    now = datetime.now(UTC)
    simulated = LinuxServer(server.server_id, "demo-ubuntu", 22, "demo-reader")
    events = []
    for index in range(4):
        message = (
            "Failed password for invalid user demo-guest from 192.0.2.10 port 53000 ssh2"
            if index < 3 else
            "Accepted publickey for demo-reader from 192.0.2.20 port 53001 ssh2"
        )
        event = _normalize_record({
            "MESSAGE": message, "_HOSTNAME": "demo-ubuntu",
            "__REALTIME_TIMESTAMP": str(int(
                (now - timedelta(minutes=4-index)).timestamp() * 1_000_000
            )),
        }, simulated)
        event["source"] = "demo:ssh-simulated"
        event["payload"]["simulated"] = True
        events.append(event)
    return events
