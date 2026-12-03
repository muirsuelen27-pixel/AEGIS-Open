"""Native sessions use verified TLS and retain existing roles and revocation."""

import json
import ssl
import threading
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest

from aegis.storage import SQLiteStore
from aegis.tls import generate_certificate
from aegis.web import handler_for

PASSWORD = "mobile-test-password-only"


@pytest.fixture
def mobile_server(tmp_path):
    running = []

    def create(*, enabled=True, tls=True):
        directory = tmp_path / str(len(running))
        directory.mkdir()
        database, key_path = directory / "test.db", directory / "storage.key"
        store = SQLiteStore(database, key_path=key_path)
        store.create_first_admin("administrator", PASSWORD)
        store.create_user("analyst", PASSWORD, created_by="administrator")
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler_for(
            directory, database, key_path=key_path, secure_cookies=tls,
            enable_mobile_api=enabled,
        ))
        client = None
        if tls:
            cert, key = generate_certificate(directory / "tls")
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(cert, key)
            server.socket = context.wrap_socket(server.socket, server_side=True)
            client = ssl.create_default_context(cafile=str(cert))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        running.append((server, thread))
        base = f"{'https' if tls else 'http'}://127.0.0.1:{server.server_port}"

        def call(path, payload=None, session=None, headers=None):
            request_headers = {"X-Aegis-Client": "mobile", "Content-Type": "application/json"}
            if session:
                request_headers.update({"Authorization": f"Bearer {session['access_token']}",
                                        "X-CSRF-Token": session["csrf_token"]})
            request_headers.update(headers or {})
            request = Request(base + path, headers=request_headers,
                              data=None if payload is None else json.dumps(payload).encode())
            return urlopen(request, context=client, timeout=5)

        return call, base

    yield create
    for server, thread in running:
        server.shutdown()
        server.server_close()
        thread.join()


def login(call, username="administrator"):
    with call("/api/mobile/login", {"username": username, "password": PASSWORD}) as response:
        assert response.headers.get("Set-Cookie") is None
        result = json.load(response)
    assert result["expires_in"] == 28800
    assert result["access_token"] and result["csrf_token"]
    return result


@pytest.mark.parametrize(("enabled", "tls", "status"), [(False, True, 404), (True, False, 403)])
def test_mobile_requires_explicit_enable_and_tls(mobile_server, enabled, tls, status):
    call, _ = mobile_server(enabled=enabled, tls=tls)
    with pytest.raises(HTTPError) as error:
        login(call)
    assert error.value.code == status


def test_mobile_authentication_rejects_browser_origin_and_invalid_marker(mobile_server):
    call, base = mobile_server()
    credentials = {"username": "administrator", "password": PASSWORD}
    for headers in ({"Origin": base}, {"X-Aegis-Client": "browser"}):
        with pytest.raises(HTTPError) as error:
            call("/api/mobile/login", credentials, headers=headers)
        assert error.value.code == 403
    with pytest.raises(HTTPError) as error:
        call("/api/auth/setup", credentials)
    assert error.value.code == 403


def test_mobile_reads_existing_api_and_requires_both_session_secrets(mobile_server):
    call, _ = mobile_server()
    session = login(call)
    with call("/api/auth/status", session=session) as response:
        assert json.load(response)["user"]["username"] == "administrator"
    with call("/api/servers", session=session) as response:
        assert json.load(response)["servers"] == []
    with call("/api/security", session=session) as response:
        assert json.load(response)["sessions"][0]["current"]
    for headers in ({"X-CSRF-Token": ""}, {"X-CSRF-Token": "incorrect"},
                    {"Authorization": "Bearer invalid"}):
        with pytest.raises(HTTPError) as error:
            call("/api/history", session=session, headers=headers)
        assert error.value.code == 401


def test_mobile_roles_and_logout_are_enforced(mobile_server):
    call, _ = mobile_server()
    session = login(call, "analyst")
    for path, payload in (("/api/audit", None), ("/api/users", None),
                          ("/api/servers", {"id": "unauthorized"})):
        with pytest.raises(HTTPError) as error:
            call(path, payload, session=session)
        assert error.value.code == 403
    with call("/api/auth/logout", {}, session=session) as response:
        assert response.status == 200
    with pytest.raises(HTTPError) as error:
        call("/api/history", session=session)
    assert error.value.code == 401


def test_mobile_password_change_rotates_and_revokes_sessions(mobile_server):
    call, _ = mobile_server()
    first, second = login(call), login(call)
    with call("/api/auth/password", {"current_password": PASSWORD,
                                   "new_password": "new-mobile-test-password-only"},
              session=first) as response:
        rotated = json.load(response)
    assert rotated["access_token"] != first["access_token"]
    for old in (first, second):
        with pytest.raises(HTTPError) as error:
            call("/api/history", session=old)
        assert error.value.code == 401
    with call("/api/history", session=rotated) as response:
        assert response.status == 200


def test_mobile_admin_creates_account_and_analyzes_events(mobile_server):
    call, _ = mobile_server()
    admin = login(call)
    with call("/api/users", {"username": "mobile-user", "password": PASSWORD,
                             "role": "user"}, session=admin) as response:
        assert json.load(response)["user"]["username"] == "mobile-user"
    with call("/api/users", session=admin) as response:
        assert any(user["username"] == "mobile-user" for user in json.load(response)["users"])
    event = {"event_id": "mobile-event-1", "timestamp": "2026-11-21T06:00:00Z",
             "source": "mobile-import", "category": "authentication", "host": "lab-host",
             "payload": {"action": "login_failed"}, "schema_version": 1}
    with call("/api/analyze", {"events": [event], "source": "mobile.json"},
              session=admin) as response:
        batch = json.load(response)
    assert batch["report"]["events"][0]["event_id"] == event["event_id"]
    with call(f"/api/history/{batch['batch_id']}", session=admin) as response:
        assert json.load(response)["batch_id"] == batch["batch_id"]
