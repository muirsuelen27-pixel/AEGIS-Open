"""Read-only, bounded collection of Linux SSH authentication events over SSH."""

from __future__ import annotations

import hashlib
import json
import re
import shlex
import socket
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import paramiko

MAX_OUTPUT_BYTES = 4 * 1024 * 1024
MAX_EVENTS = 5000
MAX_WINDOW = timedelta(hours=24)

FAILED_LOGIN = re.compile(
    r"Failed (?P<method>password|publickey|keyboard-interactive/pam) "
    r"for (?:(?P<invalid>invalid user) )?(?P<user>\S+) "
    r"from (?P<address>[0-9a-fA-F:.]+) port \d+"
)
ACCEPTED_LOGIN = re.compile(
    r"Accepted (?P<method>password|publickey) for (?P<user>\S+) "
    r"from (?P<address>[0-9a-fA-F:.]+) port \d+"
)


class LinuxSSHError(RuntimeError):
    """Raised when an authorized Linux log query cannot be completed safely."""


@dataclass(frozen=True, slots=True)
class LinuxServer:
    server_id: str
    hostname: str
    port: int
    username: str
    key_file: str | None = None


def connect_server(server, *, known_hosts=None, passphrase=None):
    """Authenticate against a previously trusted host; caller closes the client."""
    host_keys = known_hosts or (Path.home() / ".ssh" / "known_hosts")
    if not host_keys.is_file():
        raise LinuxSSHError(
            f"No existe {host_keys}; verifica la huella y agrega la clave del servidor."
        )
    if server.key_file and not Path(server.key_file).expanduser().is_file():
        raise LinuxSSHError("No existe el archivo de clave privada en el equipo de AEGIS.")
    client = paramiko.SSHClient()
    try:
        client.load_system_host_keys()
        client.load_host_keys(str(host_keys))
        client.set_missing_host_key_policy(paramiko.RejectPolicy())
        client.connect(
            hostname=server.hostname, port=server.port, username=server.username,
            key_filename=str(Path(server.key_file).expanduser()) if server.key_file else None,
            passphrase=passphrase, look_for_keys=not bool(server.key_file),
            allow_agent=True, timeout=10, banner_timeout=10, auth_timeout=10,
        )
        return client
    except Exception as error:
        client.close()
        if isinstance(error, paramiko.BadHostKeyException):
            message = "La huella SSH cambió. Verifícala en el servidor antes de actualizar known_hosts."
        elif isinstance(error, paramiko.PasswordRequiredException):
            message = "La clave privada está cifrada: introduce su frase de desbloqueo."
        elif isinstance(error, paramiko.AuthenticationException):
            message = "Autenticación SSH rechazada. Revisa el usuario y su clave autorizada."
        elif isinstance(error, socket.gaierror):
            message = "No se pudo resolver el host. Revisa su nombre o dirección IP."
        elif isinstance(error, (TimeoutError, paramiko.ssh_exception.NoValidConnectionsError)):
            message = "No se pudo alcanzar SSH. Revisa IP, puerto, red y servicio ssh del servidor."
        elif isinstance(error, (OSError, paramiko.SSHException)):
            message = "Falló SSH. Revisa la clave privada y la huella del host en known_hosts."
        else:
            raise
        raise LinuxSSHError(message) from error


def probe_connection(server, *, passphrase=None, known_hosts=None):
    """Verify SSH authentication without executing a remote command."""
    client = connect_server(server, passphrase=passphrase, known_hosts=known_hosts)
    try:
        return {"connected": True, "message": "Conexión SSH y autenticación verificadas."}
    finally:
        client.close()


def _normalize_record(record: dict[str, Any], server: LinuxServer) -> dict[str, Any] | None:
    message = record.get("MESSAGE")
    if not isinstance(message, str):
        return None

    match = FAILED_LOGIN.search(message)
    if match:
        action = "login_failed"
        invalid_user = bool(match.group("invalid"))
    else:
        match = ACCEPTED_LOGIN.search(message)
        if not match:
            return None
        action = "login_success"
        invalid_user = False

    try:
        timestamp = datetime.fromtimestamp(
            int(record["__REALTIME_TIMESTAMP"]) / 1_000_000, tz=UTC
        )
    except (KeyError, TypeError, ValueError, OSError) as error:
        raise LinuxSSHError("El journal remoto contiene una fecha inválida.") from error

    digest = hashlib.sha256(
        f"{server.server_id}\0{record['__REALTIME_TIMESTAMP']}\0{message}".encode()
    ).hexdigest()[:32]
    return {
        "event_id": f"linux-{digest}",
        "timestamp": timestamp.isoformat(),
        "source": f"linux-ssh:{server.server_id}",
        "category": "authentication",
        "host": str(record.get("_HOSTNAME") or server.hostname),
        "payload": {
            "action": action,
            "username": match.group("user"),
            "remote_address": match.group("address"),
            "authentication_method": match.group("method"),
            "invalid_user": invalid_user,
        },
        "schema_version": 1,
    }


def collect_auth_events(
    server: LinuxServer,
    *,
    since: datetime,
    until: datetime,
    known_hosts: Path | None = None,
    passphrase: str | None = None,
) -> list[dict[str, Any]]:
    """Collect SSH login outcomes with a fixed, read-only journalctl query."""
    if since.tzinfo is None or until.tzinfo is None or since >= until:
        raise ValueError("El intervalo debe incluir zona horaria y ser válido.")
    if until - since > MAX_WINDOW:
        raise ValueError("La consulta remota está limitada a 24 horas.")

    host_keys = known_hosts or (Path.home() / ".ssh" / "known_hosts")
    if not host_keys.is_file():
        raise LinuxSSHError(
            f"No existe {host_keys}; verifica la huella y agrega la clave del servidor."
        )

    start = since.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S UTC")
    end = until.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S UTC")
    command = (
        "journalctl --no-pager --output=json --since "
        f"{shlex.quote(start)} --until {shlex.quote(end)} _COMM=sshd"
    )
    client = connect_server(server, known_hosts=host_keys, passphrase=passphrase)
    try:
        _, stdout, stderr = client.exec_command(command, timeout=30, get_pty=False)
        output = stdout.read(MAX_OUTPUT_BYTES + 1)
        if len(output) > MAX_OUTPUT_BYTES:
            raise LinuxSSHError("La respuesta superó el límite de 4 MB; reduce el intervalo.")
        error_output = stderr.read(4096)
        exit_code = stdout.channel.recv_exit_status()
    except (OSError, paramiko.SSHException) as error:
        raise LinuxSSHError(
            "Falló la conexión SSH. Revisa la red, la clave y la huella en known_hosts."
        ) from error
    finally:
        client.close()

    if len(output) > MAX_OUTPUT_BYTES:
        raise LinuxSSHError("La respuesta superó el límite de 4 MB; reduce el intervalo.")
    if exit_code != 0:
        detail = error_output.decode("utf-8", errors="replace").strip()
        raise LinuxSSHError(
            f"journalctl terminó con código {exit_code}: {detail[:300]}"
        )

    events = []
    for line_number, line in enumerate(output.splitlines(), start=1):
        if not line:
            continue
        try:
            record = json.loads(line)
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise LinuxSSHError(
                f"El journal remoto devolvió JSON inválido en la línea {line_number}."
            ) from error
        if not isinstance(record, dict):
            continue
        event = _normalize_record(record, server)
        if event is not None:
            events.append(event)
            if len(events) > MAX_EVENTS:
                raise LinuxSSHError(
                    f"La consulta superó {MAX_EVENTS} eventos; reduce el intervalo."
                )
    return events
