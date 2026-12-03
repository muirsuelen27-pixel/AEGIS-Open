import json
from datetime import UTC, datetime, timedelta

import paramiko
import pytest

from aegis.agents import linux_ssh
from aegis.agents.linux_ssh import LinuxServer, LinuxSSHError, collect_auth_events


def journal_line(message, timestamp=1_794_240_000_000_000):
    return json.dumps({
        "__REALTIME_TIMESTAMP": str(timestamp),
        "_HOSTNAME": "ubuntu-lab",
        "MESSAGE": message,
    }).encode()


class FakeChannel:
    def recv_exit_status(self):
        return 0


class FakeStdout:
    channel = FakeChannel()

    def __init__(self, content):
        self.content = content

    def read(self, _limit):
        return self.content


class FakeClient:
    def __init__(self, content):
        self.content = content
        self.command = None
        self.host_key_policy = None

    def load_system_host_keys(self):
        pass

    def load_host_keys(self, path):
        self.known_hosts = path

    def set_missing_host_key_policy(self, policy):
        self.host_key_policy = policy

    def connect(self, **kwargs):
        self.connection = kwargs

    def exec_command(self, command, **kwargs):
        self.command = command
        return None, FakeStdout(self.content), FakeStdout(b"")

    def close(self):
        pass


def test_collect_normalizes_authentication_and_uses_trusted_fixed_query(
    tmp_path, monkeypatch
):
    output = b"\n".join([
        journal_line("Failed password for invalid user guest from 192.0.2.3 port 22 ssh2"),
        journal_line("Accepted publickey for alice from 2001:db8::1 port 22 ssh2"),
        journal_line("Connection closed by authenticating user alice 192.0.2.1 port 22"),
    ])
    fake = FakeClient(output)
    monkeypatch.setattr(linux_ssh.paramiko, "SSHClient", lambda: fake)
    known_hosts = tmp_path / "known_hosts"
    known_hosts.write_text("test host key fixture", encoding="utf-8")
    server = LinuxServer("lab-1", "192.0.2.10", 22, "reader")
    until = datetime.now(UTC)

    events = collect_auth_events(
        server,
        since=until - timedelta(hours=1),
        until=until,
        known_hosts=known_hosts,
    )

    assert [event["payload"]["action"] for event in events] == [
        "login_failed",
        "login_success",
    ]
    assert events[0]["payload"]["invalid_user"]
    assert events[1]["payload"]["username"] == "alice"
    assert fake.host_key_policy.__class__ is paramiko.RejectPolicy
    assert fake.connection["look_for_keys"]
    assert fake.connection["allow_agent"]
    assert fake.command.startswith("journalctl --no-pager --output=json")
    assert fake.command.endswith("_COMM=sshd")
    assert "sudo" not in fake.command


def test_probe_authenticates_without_running_commands(tmp_path, monkeypatch):
    fake = FakeClient(b"")
    monkeypatch.setattr(linux_ssh.paramiko, "SSHClient", lambda: fake)
    hosts = tmp_path / "known_hosts"
    hosts.touch()
    result = linux_ssh.probe_connection(
        LinuxServer("lab", "localhost", 22, "reader"), known_hosts=hosts,
    )
    assert result["connected"]
    assert fake.command is None


def test_dns_failure_has_actionable_message(tmp_path, monkeypatch):
    class DNSFailure(FakeClient):
        def connect(self, **kwargs):
            raise linux_ssh.socket.gaierror("test DNS failure")
    monkeypatch.setattr(linux_ssh.paramiko, "SSHClient", lambda: DNSFailure(b""))
    hosts = tmp_path / "known_hosts"
    hosts.touch()
    with pytest.raises(LinuxSSHError, match="resolver el host"):
        linux_ssh.probe_connection(
            LinuxServer("lab", "missing.invalid", 22, "reader"), known_hosts=hosts,
        )


def test_collection_requires_known_hosts_entry(tmp_path):
    server = LinuxServer("lab-1", "192.0.2.10", 22, "reader")
    now = datetime.now(UTC)

    with pytest.raises(LinuxSSHError, match="No existe"):
        collect_auth_events(
            server,
            since=now - timedelta(hours=1),
            until=now,
            known_hosts=tmp_path / "missing-known-hosts",
        )


def test_collection_limits_requested_time_window(tmp_path):
    known_hosts = tmp_path / "known_hosts"
    known_hosts.touch()
    server = LinuxServer("lab-1", "192.0.2.10", 22, "reader")
    now = datetime.now(UTC)

    with pytest.raises(ValueError, match="24 horas"):
        collect_auth_events(
            server,
            since=now - timedelta(days=2),
            until=now,
            known_hosts=known_hosts,
        )


def test_ssh_failures_do_not_fall_back_to_unknown_host_acceptance(
    tmp_path, monkeypatch
):
    class FailingClient(FakeClient):
        def connect(self, **kwargs):
            raise paramiko.SSHException("host key rejected")

    fake = FailingClient(b"")
    monkeypatch.setattr(linux_ssh.paramiko, "SSHClient", lambda: fake)
    known_hosts = tmp_path / "known_hosts"
    known_hosts.touch()
    now = datetime.now(UTC)

    with pytest.raises(LinuxSSHError, match="huella"):
        collect_auth_events(
            LinuxServer("lab-1", "192.0.2.10", 22, "reader"),
            since=now - timedelta(hours=1),
            until=now,
            known_hosts=known_hosts,
        )
