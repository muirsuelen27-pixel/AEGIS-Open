"""Same-origin API with encrypted workspaces, local accounts and TLS."""

import argparse
import hashlib
import http.cookies
import ipaddress
import json
import re
import secrets
import sqlite3
import ssl
import threading
import time
from collections import deque
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from mimetypes import guess_type
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from aegis.agents import ssh_demo
from aegis.agents.linux_ssh import (
    LinuxServer,
    LinuxSSHError,
    collect_auth_events,
    probe_connection,
)
from aegis.crypto import EncryptionError, load_or_create_key
from aegis.demo import process
from aegis.pdf import crear_pdf_analisis
from aegis.storage import SQLiteStore, StorageError

MAX_BODY = 2 * 1024 * 1024
SERVER_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
HOSTNAME = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$")
USERNAME = re.compile(r"^[a-z_][a-z0-9_-]{0,31}[$]?$")
ACCOUNT_NAME = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,31}$")
SESSION_COOKIE = "aegis_session"
CSRF_COOKIE = "aegis_csrf"
PASSWORD_MIN_LENGTH = 12


class RequestError(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def handler_for(static: Path, database=Path("work/aegis.sqlite3"), retention_days=30,
                key_path=None, secure_cookies=False, demo_user=None, enable_mobile_api=False,
                allow_registration=True):
    primary = SQLiteStore(database, retention_days, key_path)
    auth_attempts = deque()
    auth_lock = threading.Lock()
    demo_store = None
    if demo_user:
        owner = hashlib.sha256(demo_user.encode()).hexdigest()[:20]
        demo_store = SQLiteStore(database.parent / f"demo-{owner}.sqlite3",
                                 retention_days, key_path)
        for server_id in ("demo-ubuntu", "demo-offline"):
            if demo_store.get_server(server_id) is None:
                demo_store.add_server(server_id, "simulation.invalid", 22, "demo-reader", None)

    class Handler(BaseHTTPRequestHandler):
        server_version = "AEGIS"
        sys_version = ""

        def setup(self):
            super().setup()
            self.connection.settimeout(15)

        def send(self, status, body, content_type="application/json", headers=()):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
            self.send_header("Content-Security-Policy", "default-src 'self'; "
                             "script-src 'self'; style-src 'self' 'unsafe-inline'; "
                             "img-src 'self' data:; connect-src 'self'; "
                             "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
                             "form-action 'self'")
            for name, value in headers:
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(body)

        def send_json(self, status, data, headers=()):
            self.send(status, json.dumps(data).encode("utf-8"), headers=headers)

        def current_session(self):
            if self.headers.get("Authorization") or self.headers.get("X-Aegis-Client"):
                self.require_mobile_transport()
                authorization = self.headers.get("Authorization", "")
                if not authorization.startswith("Bearer "):
                    return None, None, None
                token = authorization[7:]
                csrf = self.headers.get("X-CSRF-Token", "")
                if not token or len(token) > 128 or not csrf or len(csrf) > 128:
                    return None, None, None
                return primary.get_session(token, csrf), token, csrf
            cookies = http.cookies.SimpleCookie()
            try:
                cookies.load(self.headers.get("Cookie", ""))
            except http.cookies.CookieError:
                return None, None, None
            token, csrf = cookies.get(SESSION_COOKIE), cookies.get(CSRF_COOKIE)
            if not token or not csrf:
                return None, None, None
            return primary.get_session(token.value, csrf.value), token.value, csrf.value

        def require_mobile_transport(self):
            if not enable_mobile_api:
                raise RequestError(404, "La API móvil no está habilitada.")
            if not secure_cookies:
                raise RequestError(403, "La API móvil requiere HTTPS.")
            if self.headers.get("X-Aegis-Client") != "mobile":
                raise RequestError(403, "Cliente móvil inválido.")
            if self.headers.get("Origin") is not None:
                raise RequestError(403, "La autenticación móvil es exclusiva de clientes nativos.")

        def session_headers(self, token, csrf, age=28800):
            suffix = f"; SameSite=Strict; Path=/; Max-Age={age}"
            if secure_cookies:
                suffix += "; Secure"
            return [("Set-Cookie", f"{SESSION_COOKIE}={token}; HttpOnly{suffix}"),
                    ("Set-Cookie", f"{CSRF_COOKIE}={csrf}{suffix}")]

        def send_auth_session(self, user, status=200):
            token, csrf = primary.create_session(user["id"])
            if self.headers.get("X-Aegis-Client") == "mobile":
                self.send_json(status, {"user": user, "access_token": token,
                                        "csrf_token": csrf, "expires_in": 28800,
                                        "demo_mode": user["username"] == demo_user})
                return
            self.send_json(status, {"user": user, "csrf_token": csrf,
                                    "demo_mode": user["username"] == demo_user},
                           self.session_headers(token, csrf))

        def require_user(self):
            user, token, csrf = self.current_session()
            if not user:
                raise RequestError(401, "Inicia sesión para continuar.")
            return user, token, csrf

        def require_admin(self, user):
            if user["role"] != "admin":
                raise RequestError(403, "Se requiere una cuenta administradora.")

        def workspace(self, user):
            return demo_store if user["username"] == demo_user else primary

        def dispatch(self, action):
            try:
                action()
            except RequestError as error:
                self.send_json(error.status, {"error": str(error)})
            except (ValueError, TypeError, UnicodeError) as error:
                self.send_json(400, {"error": str(error)})
            except LinuxSSHError as error:
                self.send_json(502, {"error": str(error)})
            except (sqlite3.Error, StorageError, OSError) as error:
                self.log_error("Storage or file failure: %s", error)
                self.send_json(500, {"error": "No se pudo acceder al almacenamiento local."})

        def do_GET(self):
            self.dispatch(self.get_request)

        def get_request(self):
            path = urlsplit(self.path).path
            if path == "/api/health":
                self.send_json(200, {"status": "ok", "version": "1.0.0-rc.1"})
                return
            if path == "/api/auth/status":
                user, _, csrf = self.current_session()
                self.send_json(200, {"setup_required": primary.account_status()["setup_required"],
                                    "allow_registration": allow_registration,
                                    "user": user, "csrf_token": csrf,
                                    "demo_mode": bool(user and user["username"] == demo_user)})
                return
            if path.startswith("/api/"):
                user, token, _ = self.require_user()
                store = self.workspace(user)
                if path == "/api/security":
                    self.send_json(200, {
                        "https": secure_cookies, "retention_days": retention_days,
                        "session_hours": 8, "demo_mode": user["username"] == demo_user,
                        "sessions": primary.list_sessions(user["id"], token),
                    })
                elif path == "/api/users":
                    self.require_admin(user)
                    self.send_json(200, {"users": primary.list_users()})
                elif path == "/api/audit":
                    self.require_admin(user)
                    self.send_json(200, {"entries": store.list_audit()})
                elif path == "/api/history":
                    self.send_json(200, {"batches": store.list_batches()})
                elif path == "/api/state":
                    self.send_json(200, store.latest_batch() or {
                        "batch_id": None, "report": None, "reviewed": [],
                    })
                elif path == "/api/servers":
                    include = parse_qs(urlsplit(self.path).query).get("include_archived") == ["1"]
                    self.send_json(200, {"servers": store.list_servers(include)})
                elif path.startswith(("/api/history/", "/api/export/", "/api/pdf/")):
                    try:
                        batch_id = int(path.rsplit("/", 1)[-1])
                    except ValueError:
                        raise RequestError(400, "ID de lote inválido.") from None
                    if path.startswith("/api/export/"):
                        content = store.export_batch(batch_id)
                        if content is None:
                            raise RequestError(404, "Lote no encontrado.")
                        store.record_action(user["username"], "report.export", str(batch_id))
                        self.send(200, content, "application/octet-stream", [
                            ("Content-Disposition", f'attachment; filename="aegis-report-{batch_id}.aegis"'),
                        ])
                    elif path.startswith("/api/pdf/"):
                        batch = store.load_batch(batch_id)
                        if batch is None:
                            raise RequestError(404, "Lote no encontrado.")
                        content = crear_pdf_analisis(batch)
                        store.record_action(user["username"], "report.export.pdf", str(batch_id))
                        self.send(200, content, "application/pdf", [
                            ("Content-Disposition", f'attachment; filename="aegis-report-{batch_id}.pdf"'),
                        ])
                    else:
                        batch = store.load_batch(batch_id)
                        if batch is None:
                            raise RequestError(404, "Lote no encontrado.")
                        self.send_json(200, batch)
                else:
                    raise RequestError(404, "Not found")
                return
            relative = unquote(path).lstrip("/") or "index.html"
            if relative == "register":
                relative = "index.html"
            target = (static / relative).resolve()
            if not target.is_relative_to(static.resolve()) or not target.is_file():
                raise RequestError(404, "Not found")
            self.send(200, target.read_bytes(), guess_type(target.name)[0] or "application/octet-stream")

        def do_POST(self):
            self.dispatch(self.post_request)

        def post_request(self):
            path = urlsplit(self.path).path
            public = {"/api/auth/setup", "/api/auth/login", "/api/auth/register",
                      "/api/mobile/login"}
            server_route = re.fullmatch(
                r"/api/servers/([a-z0-9][a-z0-9-]{0,31})/(collect|test|update|archive|restore)", path)
            if path not in public | {"/api/auth/logout", "/api/users", "/api/servers",
                                    "/api/analyze", "/api/review", "/api/auth/password",
                                    "/api/auth/revoke-others"} and not server_route:
                raise RequestError(404, "Not found")
            host = self.headers.get("Host")
            scheme = "https" if secure_cookies else "http"
            mobile = (path == "/api/mobile/login" or self.headers.get("Authorization")
                      or self.headers.get("X-Aegis-Client"))
            if mobile:
                self.require_mobile_transport()
                if path in public and path != "/api/mobile/login":
                    raise RequestError(403, "Utiliza el punto de acceso móvil para iniciar sesión.")
            elif not host or self.headers.get("Origin") != f"{scheme}://{host}":
                raise RequestError(403, "Origin not allowed")
            if path in public or path == "/api/auth/password":
                with auth_lock:
                    now = time.monotonic()
                    while auth_attempts and now - auth_attempts[0] >= 60:
                        auth_attempts.popleft()
                    if len(auth_attempts) >= 20:
                        raise RequestError(429, "Demasiados intentos. Espera un minuto.")
                    auth_attempts.append(now)
            user = None
            if path not in public:
                user, token, csrf = self.require_user()
                if not secrets.compare_digest(self.headers.get("X-CSRF-Token", ""), csrf):
                    raise RequestError(403, "Token CSRF inválido.")
            size = int(self.headers.get("Content-Length", "0"))
            if size > (16 * 1024 if path == "/api/review" else MAX_BODY):
                raise RequestError(413, "Solicitud demasiado grande; máximo 2 MB por archivo.")
            if size <= 0:
                raise ValueError("Tamaño de solicitud inválido.")
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise TypeError("Se requiere un objeto JSON.")
            if path == "/api/auth/revoke-others":
                count = primary.revoke_other_sessions(user, token)
                self.send_json(200, {"revoked": count})
                return
            if path == "/api/auth/password":
                current, new = payload.get("current_password"), payload.get("new_password")
                if not isinstance(current, str) or not 1 <= len(current) <= 128:
                    raise ValueError("Introduce tu contraseña actual.")
                if not isinstance(new, str) or not PASSWORD_MIN_LENGTH <= len(new) <= 128:
                    raise ValueError("La nueva contraseña debe tener entre 12 y 128 caracteres.")
                if current == new:
                    raise ValueError("Elige una contraseña diferente de la actual.")
                if not primary.change_password(user, current, new):
                    raise RequestError(403, "La contraseña actual no es correcta.")
                self.send_auth_session(user)
                return
            if path == "/api/auth/logout":
                primary.revoke_session(token, user["username"])
                self.send_json(200, {}, () if mobile else self.session_headers("", "", 0))
                return
            if path in public or path == "/api/users":
                if path == "/api/users":
                    self.require_admin(user)
                username, password = payload.get("username"), payload.get("password")
                if not isinstance(username, str) or not ACCOUNT_NAME.fullmatch(username):
                    raise ValueError("El usuario debe tener entre 3 y 32 caracteres válidos.")
                if not isinstance(password, str) or not PASSWORD_MIN_LENGTH <= len(password) <= 128:
                    raise ValueError("La contraseña debe tener entre 12 y 128 caracteres.")
                try:
                    if path == "/api/auth/setup":
                        self.send_auth_session(primary.create_first_admin(username, password), 201)
                    elif path == "/api/auth/register":
                        if not allow_registration:
                            raise RequestError(403, "Solicita una cuenta a tu administrador.")
                        self.send_auth_session(primary.register_analyst(username, password), 201)
                    elif path == "/api/users":
                        role = payload.get("role", "user")
                        if role not in {"admin", "user"}:
                            raise RequestError(400, "Rol inválido.")
                        created = primary.create_user(username, password, role=role,
                                                      created_by=user["username"])
                        self.send_json(201, {"user": created})
                    else:
                        authenticated = primary.authenticate(username, password)
                        if authenticated is None:
                            raise RequestError(401, "Usuario o contraseña incorrectos.")
                        self.send_auth_session(authenticated)
                except sqlite3.IntegrityError:
                    raise RequestError(409, "Ya existe una cuenta con ese usuario.") from None
                except ValueError as error:
                    raise RequestError(409, str(error)) from error
                return
            store = self.workspace(user)
            is_demo = user["username"] == demo_user
            if path == "/api/servers" or (server_route and server_route[2] == "update"):
                self.require_admin(user)
                existing = store.get_server(server_route[1]) if server_route else None
                if server_route and existing is None:
                    raise RequestError(404, "Servidor no encontrado.")
                server_id = server_route[1] if server_route else payload.get("id")
                hostname, username = payload.get("hostname"), payload.get("username")
                server_id = server_id.strip() if isinstance(server_id, str) else server_id
                hostname = hostname.strip() if isinstance(hostname, str) else hostname
                username = username.strip() if isinstance(username, str) else username
                port, key_file = payload.get("port", 22), payload.get("key_file") or None
                if not isinstance(server_id, str) or not SERVER_ID.fullmatch(server_id):
                    raise ValueError("ID inválido: usa minúsculas, números y guiones.")
                try:
                    ipaddress.ip_address(hostname)
                    valid_ip = True
                except ValueError:
                    valid_ip = False
                if isinstance(hostname, str) and re.fullmatch(r"[0-9.]+", hostname) and not valid_ip:
                    raise ValueError("IP inválida: IPv4 requiere cuatro grupos, por ejemplo 192.168.1.50.")
                if not isinstance(hostname, str) or not (valid_ip or HOSTNAME.fullmatch(hostname)):
                    raise ValueError("Nombre de host o IP inválidos.")
                if type(port) is not int or not 1 <= port <= 65535:
                    raise ValueError("El puerto debe estar entre 1 y 65535.")
                if not isinstance(username, str) or not USERNAME.fullmatch(username):
                    raise ValueError("Nombre de usuario Linux inválido.")
                if key_file is not None:
                    if not isinstance(key_file, str) or len(key_file) > 512:
                        raise ValueError("La ruta de la clave SSH es inválida.")
                    key_file = key_file.strip().strip('"')
                    key_file = str(Path(key_file).expanduser()) if key_file else None
                try:
                    if existing:
                        store.update_server(server_id, hostname, port, username,
                                            key_file or existing["key_file"])
                    else:
                        store.add_server(server_id, hostname, port, username, key_file)
                except sqlite3.IntegrityError:
                    raise RequestError(409, "Ya existe un servidor con ese ID.") from None
                store.record_action(user["username"], "server.update" if existing else "server.add", server_id)
                self.send_json(201, {"server": {"id": server_id, "hostname": hostname,
                                                "port": port, "username": username}})
                return
            if server_route:
                server_id, action = server_route.groups()
                config = store.get_server(server_id)
                if config is None:
                    raise RequestError(404, "Servidor no encontrado.")
                if action in {"archive", "restore"}:
                    self.require_admin(user)
                    store.set_server_archived(server_id, action == "archive")
                    store.record_action(user["username"], f"server.{action}", server_id)
                    self.send_json(200, {"archived": action == "archive"})
                    return
                if store.server_archived(server_id):
                    raise RequestError(409, "Restaura el servidor antes de conectarlo.")
                hours = payload.get("since_hours", 1)
                if type(hours) is not int or not 1 <= hours <= 24:
                    raise ValueError("since_hours debe ser un entero entre 1 y 24.")
                passphrase = payload.get("passphrase") or None
                if passphrase is not None and (not isinstance(passphrase, str) or len(passphrase) > 1024):
                    raise ValueError("La frase de la clave SSH es inválida.")
                server = LinuxServer(config["id"], config["hostname"], config["port"],
                                     config["username"], config["key_file"])
                if action == "test":
                    result = ssh_demo.probe(server) if is_demo else probe_connection(server, passphrase=passphrase)
                    store.record_action(user["username"], "server.test", server_id)
                    self.send_json(200, result)
                    return
                store.record_action(user["username"], "server.collect", server_id)
                now = datetime.now(UTC)
                events = ssh_demo.collect(server) if is_demo else collect_auth_events(
                    server, since=now-timedelta(hours=hours), until=now, passphrase=passphrase)
                source = f"demo:ssh-simulated:{server_id}" if is_demo else f"linux-ssh:{server_id}"
            elif path == "/api/review":
                batch_id, alert_id, reviewed = payload.get("batch_id"), payload.get("alert_id"), payload.get("reviewed")
                if type(batch_id) is not int or batch_id < 1:
                    raise ValueError("batch_id inválido.")
                if not isinstance(alert_id, str) or not 1 <= len(alert_id) <= 128 or type(reviewed) is not bool:
                    raise ValueError("Alerta o estado de revisión inválidos.")
                if not store.set_review(batch_id, alert_id, reviewed):
                    raise RequestError(404, "Alerta no encontrada.")
                store.record_action(user["username"], "alert.review" if reviewed else "alert.reopen", alert_id)
                self.send_json(200, {"reviewed": reviewed})
                return
            else:
                if "events" not in payload:
                    raise ValueError("Se requiere events.")
                events, source = payload["events"], payload.get("source", "import")
                if isinstance(events, list) and len(events) > 5000:
                    raise ValueError("Maximo 5000 eventos por lote.")
                if not isinstance(source, str) or len(source) > 255:
                    raise ValueError("Fuente inválida.")
            report = process(events, source)
            batch_id = store.save_batch(report)
            store.record_action(user["username"], "analysis.create", str(batch_id))
            self.send_json(200, {"batch_id": batch_id, "report": report, "reviewed": []})

    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--static", type=Path, default=Path("frontend/dist"))
    parser.add_argument("--database", type=Path)
    parser.add_argument("--encryption-key", type=Path)
    parser.add_argument("--generate-key", action="store_true")
    parser.add_argument("--retention-days", type=int, default=30)
    parser.add_argument("--tls-cert", type=Path)
    parser.add_argument("--tls-key", type=Path)
    operating_mode = parser.add_mutually_exclusive_group()
    operating_mode.add_argument("--demo-user")
    operating_mode.add_argument("--live-only", action="store_true",
                                help="Use the real workspace regardless of the local lab configuration.")
    parser.add_argument("--enable-mobile-api", action="store_true",
                        help="Enable native mobile sessions over HTTPS (off by default).")
    args = parser.parse_args()
    if args.database is None:
        args.database = Path("work/live/aegis.sqlite3" if args.live_only else "work/aegis.sqlite3")
    config = Path("work/demo-user.txt")
    if not args.live_only and args.demo_user is None and config.is_file():
        args.demo_user = config.read_text(encoding="utf-8").strip() or None
    key_path = args.encryption_key or Path.home() / ".aegis" / "storage.key"
    if args.generate_key:
        try:
            load_or_create_key(key_path)
        except EncryptionError as error:
            parser.error(str(error))
        print(f"Clave AEGIS disponible: {key_path.resolve()}")
        return
    if not (args.static / "index.html").is_file():
        parser.error("Primero compila frontend con npm run build.")
    if args.retention_days < 1:
        parser.error("--retention-days debe ser al menos 1.")
    if bool(args.tls_cert) != bool(args.tls_key):
        parser.error("HTTPS requiere --tls-cert y --tls-key juntos.")
    if args.enable_mobile_api and not args.tls_cert:
        parser.error("--enable-mobile-api requiere HTTPS con certificado y clave TLS.")
    context = None
    if args.tls_cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        try:
            context.load_cert_chain(args.tls_cert, args.tls_key)
        except (OSError, ssl.SSLError) as error:
            parser.error(str(error))
    server = ThreadingHTTPServer((args.host, args.port), handler_for(
        args.static, args.database, args.retention_days, key_path,
        secure_cookies=context is not None, demo_user=args.demo_user,
        enable_mobile_api=args.enable_mobile_api, allow_registration=not args.live_only))
    if context:
        server.socket = context.wrap_socket(server.socket, server_side=True)
    print(f"AEGIS: {'https' if context else 'http'}://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
