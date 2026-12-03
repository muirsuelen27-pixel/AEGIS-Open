import json
import ssl
import threading
from http.server import ThreadingHTTPServer
from urllib.request import Request, urlopen

import pytest

from aegis.tls import generate_certificate
from aegis.web import handler_for


def test_https_verifies_certificate_and_sets_secure_session_cookies(tmp_path):
    cert, key = generate_certificate(tmp_path / "tls")
    with pytest.raises(ValueError, match="existe"):
        generate_certificate(tmp_path / "tls")
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_for(
        tmp_path, tmp_path / "test.db", key_path=tmp_path / "storage.key",
        secure_cookies=True,
    ))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_cert_chain(cert, key)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"https://127.0.0.1:{server.server_port}"
        client = ssl.create_default_context(cafile=str(cert))
        request = Request(base + "/api/auth/setup", data=json.dumps({
            "username": "testadmin", "password": "test-only-password",
        }).encode(), headers={"Origin": base, "Content-Type": "application/json"})
        with urlopen(request, context=client) as response:
            assert response.status == 201
            cookies = response.headers.get_all("Set-Cookie")
            assert len(cookies) == 2
            assert all("; Secure" in cookie for cookie in cookies)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
