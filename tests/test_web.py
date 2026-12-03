import json
import threading
from http.cookiejar import CookieJar
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen

import pytest

from aegis.web import handler_for

PASSWORD = "correct horse battery"


@pytest.fixture
def api(tmp_path, request):
    (tmp_path / "index.html").write_text("AEGIS", encoding="utf-8")
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0),
        handler_for(
            tmp_path,
            tmp_path / "aegis.sqlite3",
            key_path=tmp_path / "storage.key",
            demo_user=getattr(request, "param", None),
        ),
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_port}"
    server.shutdown()
    server.server_close()
    thread.join()


def _client(api):
    return build_opener(HTTPCookieProcessor(CookieJar()))


def _call(api, path, *, opener=None, payload=None, csrf=None, origin=None):
    headers = {"Origin": origin or api, "Content-Type": "application/json"}
    if csrf:
        headers["X-CSRF-Token"] = csrf
    data = None if payload is None else json.dumps(payload).encode()
    request = Request(api + path, data=data, headers=headers)
    return opener.open(request) if opener else urlopen(request)


def _admin(api):
    opener = _client(api)
    with _call(
        api,
        "/api/auth/setup",
        opener=opener,
        payload={"username": "admin", "password": PASSWORD},
    ) as response:
        result = json.load(response)
    return opener, result["csrf_token"]


def test_health_static_and_initial_setup_status(api):
    with urlopen(api + "/api/health") as response:
        assert json.load(response)["status"] == "ok"
    with urlopen(api) as response:
        assert response.read() == b"AEGIS"
    with urlopen(api + "/register") as response:
        assert response.read() == b"AEGIS"
    with urlopen(api + "/api/auth/status") as response:
        assert json.load(response)["setup_required"]
    with pytest.raises(HTTPError) as error:
        urlopen(api + "/api/history")
    assert error.value.code == 401


def test_first_admin_can_log_in_and_setup_is_one_time(api):
    opener, _ = _admin(api)
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/auth/setup",
            opener=opener,
            payload={"username": "second", "password": PASSWORD},
        )
    assert error.value.code == 409

    login = _client(api)
    with _call(
        api,
        "/api/auth/login",
        opener=login,
        payload={"username": "admin", "password": PASSWORD},
    ) as response:
        assert json.load(response)["user"]["role"] == "admin"
    with _call(api, "/api/history", opener=login) as response:
        assert json.load(response)["batches"] == []


def test_registration_creates_shared_analyst_and_only_after_admin_setup(api):
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/auth/register",
            payload={"username": "new-user", "password": PASSWORD},
        )
    assert error.value.code == 409

    admin, _ = _admin(api)
    analyst = _client(api)
    with _call(
        api,
        "/api/auth/register",
        opener=analyst,
        payload={
            "username": "new-user",
            "password": PASSWORD,
            "role": "admin",
        },
    ) as response:
        registered = json.load(response)
        assert response.status == 201
    assert registered["user"]["role"] == "user"

    with _call(api, "/api/auth/status", opener=analyst) as response:
        assert json.load(response)["user"]["username"] == "new-user"
    with pytest.raises(HTTPError) as error:
        _call(api, "/api/users", opener=analyst)
    assert error.value.code == 403

    with _call(api, "/api/audit", opener=admin) as response:
        assert any(
            entry["action"] == "account.register"
            for entry in json.load(response)["entries"]
        )


def test_registration_requires_same_origin(api):
    _admin(api)
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/auth/register",
            payload={"username": "new-user", "password": PASSWORD},
            origin="https://external.example",
        )
    assert error.value.code == 403


def test_api_requires_same_origin_and_csrf(api):
    opener, csrf = _admin(api)
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/analyze",
            opener=opener,
            payload={"events": []},
            origin="https://external.example",
        )
    assert error.value.code == 403

    with pytest.raises(HTTPError) as error:
        _call(api, "/api/analyze", opener=opener, payload={"events": []})
    assert error.value.code == 403

    with _call(
        api,
        "/api/analyze",
        opener=opener,
        csrf=csrf,
        payload={"events": [], "source": "test"},
    ) as response:
        assert response.status == 200


def test_api_reports_invalid_records(api):
    opener, csrf = _admin(api)
    with _call(
        api,
        "/api/analyze",
        opener=opener,
        csrf=csrf,
        payload={"events": [{}], "source": "test"},
    ) as response:
        result = json.load(response)
    report = result["report"]
    assert result["batch_id"] == 1
    assert report["received"] == 1
    assert len(report["rejected"]) == 1
    assert not report["alerts"]


def test_history_review_state_and_audit_survive_loading(api):
    opener, csrf = _admin(api)
    events = [
        {
            "event_id": f"evt-{index}",
            "timestamp": f"2026-11-10T13:3{index}:00Z",
            "source": "fixture",
            "category": "authentication",
            "host": "lab-host",
            "payload": {"action": "login_failed"},
            "schema_version": 1,
        }
        for index in range(3)
    ]
    with _call(
        api,
        "/api/analyze",
        opener=opener,
        csrf=csrf,
        payload={"events": events, "source": "test"},
    ) as response:
        result = json.load(response)
    batch_id = result["batch_id"]
    alert_id = result["report"]["alerts"][0]["alert_id"]

    with _call(
        api,
        "/api/review",
        opener=opener,
        csrf=csrf,
        payload={
            "batch_id": batch_id,
            "alert_id": alert_id,
            "reviewed": True,
        },
    ) as response:
        assert json.load(response)["reviewed"]

    with _call(api, f"/api/history/{batch_id}", opener=opener) as response:
        restored = json.load(response)
    assert restored["reviewed"] == [alert_id]
    assert restored["report"]["events"][0]["host"] == "lab-host"
    with _call(api, "/api/audit", opener=opener) as response:
        actions = [entry["action"] for entry in json.load(response)["entries"]]
    assert "analysis.create" in actions
    assert "alert.review" in actions


def test_api_rejects_review_for_unknown_alert(api):
    opener, csrf = _admin(api)
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/review",
            opener=opener,
            csrf=csrf,
            payload={"batch_id": 1, "alert_id": "unknown", "reviewed": True},
        )
    assert error.value.code == 404


def test_shared_accounts_have_role_restrictions(api):
    opener, csrf = _admin(api)
    with _call(
        api,
        "/api/users",
        opener=opener,
        csrf=csrf,
        payload={
            "username": "analyst",
            "password": PASSWORD,
            "role": "user",
        },
    ) as response:
        assert json.load(response)["user"]["role"] == "user"

    analyst = _client(api)
    with _call(
        api,
        "/api/auth/login",
        opener=analyst,
        payload={"username": "analyst", "password": PASSWORD},
    ) as response:
        analyst_csrf = json.load(response)["csrf_token"]
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/servers",
            opener=analyst,
            csrf=analyst_csrf,
            payload={
                "id": "ubuntu-lab",
                "hostname": "192.0.2.10",
                "username": "reader",
            },
        )
    assert error.value.code == 403
    with pytest.raises(HTTPError) as error:
        _call(api, "/api/users", opener=analyst)
    assert error.value.code == 403


def test_server_can_be_added_without_exposing_key_path(api):
    opener, csrf = _admin(api)
    with _call(
        api,
        "/api/servers",
        opener=opener,
        csrf=csrf,
        payload={
            "id": "ubuntu-lab",
            "hostname": "192.0.2.10",
            "port": 22,
            "username": "aegis-reader",
            "key_file": "C:\\keys\\lab",
        },
    ) as response:
        assert response.status == 201
    with _call(api, "/api/servers", opener=opener) as response:
        servers = json.load(response)["servers"]
    assert servers == [{
        "id": "ubuntu-lab",
        "hostname": "192.0.2.10",
        "port": 22,
        "username": "aegis-reader",
    }]


def test_server_configuration_rejects_command_like_hostnames(api):
    opener, csrf = _admin(api)
    with pytest.raises(HTTPError) as error:
        _call(
            api,
            "/api/servers",
            opener=opener,
            csrf=csrf,
            payload={"id": "unsafe", "hostname": "server;id", "username": "reader"},
        )
    assert error.value.code == 400


def test_server_accepts_ipv6_and_test_does_not_create_history(api, monkeypatch):
    from aegis import web

    monkeypatch.setattr(web, "probe_connection", lambda *a, **k: {"connected": True})
    opener, csrf = _admin(api)
    with _call(api, "/api/servers", opener=opener, csrf=csrf, payload={
        "id": " lab-ipv6 ", "hostname": " ::1 ", "username": " reader ",
    }) as response:
        assert json.load(response)["server"]["hostname"] == "::1"
    with pytest.raises(HTTPError) as error:
        _call(api, "/api/servers/lab-ipv6/test", opener=opener, payload={})
    assert error.value.code == 403
    with _call(api, "/api/servers/lab-ipv6/test", opener=opener, csrf=csrf,
               payload={}) as response:
        assert json.load(response)["connected"]
    with _call(api, "/api/history", opener=opener) as response:
        assert json.load(response)["batches"] == []


def test_server_rejects_invalid_numeric_ip_and_can_be_corrected(api):
    opener, csrf = _admin(api)
    data = {"id": "lab", "hostname": "192.168.86.0.13", "username": "reader"}
    with pytest.raises(HTTPError) as error:
        _call(api, "/api/servers", opener=opener, csrf=csrf, payload=data)
    assert error.value.code == 400
    data["hostname"] = "192.0.2.1"
    with _call(api, "/api/servers", opener=opener, csrf=csrf, payload=data):
        pass
    data["hostname"] = "192.0.2.2"
    with _call(api, "/api/servers/lab/update", opener=opener, csrf=csrf,
               payload=data) as response:
        assert json.load(response)["server"]["hostname"] == "192.0.2.2"
    with _call(api, "/api/servers", opener=opener) as response:
        assert len(json.load(response)["servers"]) == 1


def test_encrypted_report_export_does_not_send_plaintext(api):
    opener, csrf = _admin(api)
    events = [
        {
            "event_id": f"evt-{index}",
            "timestamp": f"2026-11-10T13:3{index}:00Z",
            "source": "fixture",
            "category": "authentication",
            "host": "lab-host",
            "payload": {"action": "login_failed"},
            "schema_version": 1,
        }
        for index in range(3)
    ]
    with _call(
        api,
        "/api/analyze",
        opener=opener,
        csrf=csrf,
        payload={"events": events, "source": "test"},
    ) as response:
        batch_id = json.load(response)["batch_id"]
    with _call(api, f"/api/export/{batch_id}", opener=opener) as response:
        encrypted = response.read()
    assert encrypted.startswith(b"AEGISENC1")
    assert b"login_failed" not in encrypted
    with _call(api, "/api/audit", opener=opener) as response:
        actions = [entry["action"] for entry in json.load(response)["entries"]]
    assert "report.export" in actions


def test_pdf_export_returns_a_printable_report_and_is_audited(api):
    opener, csrf = _admin(api)
    with _call(
        api,
        "/api/analyze",
        opener=opener,
        csrf=csrf,
        payload={
            "events": [
                {
                    "event_id": f"pdf-event-{index}",
                    "timestamp": f"2026-11-10T13:3{index}:00Z",
                    "source": "fixture",
                    "category": "authentication",
                    "host": "lab-host",
                    "payload": {"action": "login_failed"},
                    "schema_version": 1,
                }
                for index in range(3)
            ],
            "source": "pdf-test",
        },
    ) as response:
        batch_id = json.load(response)["batch_id"]

    with _call(api, f"/api/pdf/{batch_id}", opener=opener) as response:
        pdf = response.read()
        assert response.headers["Content-Type"] == "application/pdf"
        assert response.headers["Content-Disposition"] == (
            f'attachment; filename="aegis-report-{batch_id}.pdf"'
        )
    assert pdf.startswith(b"%PDF-")
    assert b"%%EOF" in pdf

    with _call(api, "/api/audit", opener=opener) as response:
        actions = [entry["action"] for entry in json.load(response)["entries"]]
    assert "report.export.pdf" in actions


def test_pdf_export_requires_authentication(api):
    with pytest.raises(HTTPError) as error:
        _call(api, "/api/pdf/1")
    assert error.value.code == 401


def test_server_collection_is_saved_as_an_analysis(api, monkeypatch):
    from aegis import web

    event = {
        "event_id": "linux-event-1",
        "timestamp": "2026-11-10T13:30:00Z",
        "source": "linux-ssh:ubuntu-lab",
        "category": "authentication",
        "host": "ubuntu-lab",
        "payload": {"action": "login_success"},
        "schema_version": 1,
    }
    monkeypatch.setattr(web, "collect_auth_events", lambda *_args, **_kwargs: [event])
    opener, csrf = _admin(api)
    with _call(
        api,
        "/api/servers",
        opener=opener,
        csrf=csrf,
        payload={
            "id": "ubuntu-lab",
            "hostname": "192.0.2.10",
            "username": "reader",
        },
    ):
        pass

    with _call(
        api,
        "/api/servers/ubuntu-lab/collect",
        opener=opener,
        csrf=csrf,
        payload={"since_hours": 1},
    ) as response:
        result = json.load(response)

    assert result["report"]["events"] == [event]
    assert result["report"]["source"] == "linux-ssh:ubuntu-lab"


@pytest.mark.parametrize("api", ["admin"], indirect=True)
def test_private_demo_simulates_ssh_and_isolates_other_accounts(api, monkeypatch):
    from aegis import web

    def forbid_network(*args, **kwargs):
        pytest.fail("La demo no debe intentar SSH real")
    monkeypatch.setattr(web, "collect_auth_events", forbid_network)
    monkeypatch.setattr(web, "probe_connection", forbid_network)
    owner, csrf = _admin(api)
    with _call(api, "/api/auth/status", opener=owner) as response:
        assert json.load(response)["demo_mode"] is True
    with _call(api, "/api/servers/demo-ubuntu/test", opener=owner, csrf=csrf,
               payload={}) as response:
        assert json.load(response)["simulated"] is True
    with _call(api, "/api/servers/demo-ubuntu/collect", opener=owner, csrf=csrf,
               payload={}) as response:
        report = json.load(response)["report"]
    assert len(report["events"]) == 4
    assert report["alerts"]
    assert all(event["payload"]["simulated"] for event in report["events"])
    with pytest.raises(HTTPError) as failure:
        _call(api, "/api/servers/demo-offline/test", opener=owner, csrf=csrf, payload={})
    assert failure.value.code == 502
    other = _client(api)
    with _call(api, "/api/auth/register", opener=other,
               payload={"username": "another", "password": PASSWORD}) as response:
        assert json.load(response)["demo_mode"] is False
    for endpoint, key in (("/api/history", "batches"), ("/api/servers", "servers")):
        with _call(api, endpoint, opener=other) as response:
            assert json.load(response)[key] == []
    with pytest.raises(HTTPError) as failure:
        _call(api, "/api/history/1", opener=other)
    assert failure.value.code == 404
    with pytest.raises(HTTPError) as failure:
        _call(api, "/api/export/1", opener=other)
    assert failure.value.code == 404


@pytest.mark.parametrize("api", ["admin"], indirect=True)
def test_archive_restore_preserves_history_and_blocks_collection(api):
    owner, csrf = _admin(api)
    with _call(api, "/api/servers/demo-ubuntu/collect", opener=owner, csrf=csrf,
               payload={}) as response:
        batch_id = json.load(response)["batch_id"]
    with _call(api, "/api/servers/demo-ubuntu/archive", opener=owner, csrf=csrf,
               payload={}) as response:
        assert json.load(response)["archived"]
    with _call(api, "/api/servers", opener=owner) as response:
        assert "demo-ubuntu" not in [s["id"] for s in json.load(response)["servers"]]
    with _call(api, "/api/servers?include_archived=1", opener=owner) as response:
        assert next(s for s in json.load(response)["servers"] if s["id"] == "demo-ubuntu")["archived"]
    with pytest.raises(HTTPError) as error:
        _call(api, "/api/servers/demo-ubuntu/collect", opener=owner, csrf=csrf, payload={})
    assert error.value.code == 409
    with _call(api, f"/api/history/{batch_id}", opener=owner) as response:
        assert json.load(response)["report"]["events"]
    with _call(api, "/api/servers/demo-ubuntu/restore", opener=owner, csrf=csrf,
               payload={}) as response:
        assert not json.load(response)["archived"]
    with _call(api, "/api/servers/demo-ubuntu/test", opener=owner, csrf=csrf,
               payload={}) as response:
        assert json.load(response)["connected"]
