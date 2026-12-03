"""Encrypted local SQLite storage for reports, servers, and review state."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import tempfile
import threading
import unicodedata
from collections.abc import Iterator
from contextlib import closing, contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from aegis.crypto import encrypt_bytes, load_key, load_or_create_key

DATABASE_MAGIC = b"AEGISSQL1"
NONCE_SIZE = 12
SESSION_HOURS = 8
LOGIN_FAILURE_LIMIT = 5
LOGIN_LOCKOUT_MINUTES = 15


class StorageError(RuntimeError):
    """Raised when the encrypted database cannot be read or written."""


class SQLiteStore:
    """Encrypt the complete SQLite database before it is written to disk."""

    def __init__(
        self,
        path: Path,
        retention_days: int = 30,
        key_path: Path | None = None,
    ) -> None:
        if retention_days < 1:
            raise ValueError("retention_days must be at least 1.")
        self.path = Path(path).expanduser()
        self.retention_days = retention_days
        self.key_path = Path(key_path).expanduser() if key_path else (
            Path.home() / ".aegis" / "storage.key"
        )
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        if self.path.is_file() and self.path.read_bytes().startswith(DATABASE_MAGIC):
            self._key = load_key(self.key_path)
        else:
            self._key = load_or_create_key(self.key_path)
        with self._database():
            pass

    def _open_memory_database(self) -> sqlite3.Connection:
        connection = sqlite3.connect(":memory:", timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        if self.path.exists():
            content = self.path.read_bytes()
            if content.startswith(DATABASE_MAGIC):
                minimum_size = len(DATABASE_MAGIC) + NONCE_SIZE + 16
                if len(content) < minimum_size:
                    connection.close()
                    raise StorageError("La base de datos cifrada está truncada.")
                nonce_start = len(DATABASE_MAGIC)
                nonce = content[nonce_start:nonce_start + NONCE_SIZE]
                try:
                    plaintext = AESGCM(self._key).decrypt(
                        nonce,
                        content[nonce_start + NONCE_SIZE:],
                        DATABASE_MAGIC,
                    )
                except InvalidTag as error:
                    connection.close()
                    raise StorageError(
                        "La clave local no corresponde a la base de datos cifrada."
                    ) from error
                connection.deserialize(plaintext)
            elif content.startswith(b"SQLite format 3\x00"):
                with closing(sqlite3.connect(self.path)) as legacy:
                    connection.deserialize(legacy.serialize())
            else:
                connection.close()
                raise StorageError("El archivo de datos no es una base AEGIS reconocida.")
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS batches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                report_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS reviews (
                batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
                alert_id TEXT NOT NULL,
                reviewed_at TEXT NOT NULL,
                PRIMARY KEY (batch_id, alert_id)
            );
            CREATE TABLE IF NOT EXISTS servers (
                id TEXT PRIMARY KEY,
                hostname TEXT NOT NULL,
                port INTEGER NOT NULL,
                username TEXT NOT NULL,
                key_file TEXT
            );
            CREATE TABLE IF NOT EXISTS server_archives (
                server_id TEXT PRIMARY KEY REFERENCES servers(id),
                archived_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
                created_at TEXT NOT NULL,
                created_by TEXT
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                csrf_hash TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT,
                action TEXT NOT NULL,
                resource TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS login_attempts (
                username TEXT PRIMARY KEY,
                failures INTEGER NOT NULL,
                window_started_at TEXT NOT NULL,
                locked_until TEXT
            );
            """
        )
        return connection

    @contextmanager
    def _database(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            try:
                connection = self._open_memory_database()
            except OSError as error:
                raise StorageError("No se pudo leer el almacenamiento cifrado.") from error
            try:
                yield connection
                connection.commit()
                try:
                    self._write_encrypted(connection.serialize())
                except OSError as error:
                    raise StorageError(
                        "No se pudo guardar el almacenamiento cifrado."
                    ) from error
            finally:
                connection.close()

    def _write_encrypted(self, plaintext: bytes) -> None:
        nonce = os.urandom(NONCE_SIZE)
        ciphertext = AESGCM(self._key).encrypt(nonce, plaintext, DATABASE_MAGIC)
        encrypted = DATABASE_MAGIC + nonce + ciphertext
        descriptor, temporary_name = tempfile.mkstemp(
            prefix=".aegis-", suffix=".tmp", dir=self.path.parent
        )
        try:
            with os.fdopen(descriptor, "wb") as temporary:
                temporary.write(encrypted)
                temporary.flush()
                os.fsync(temporary.fileno())
            if os.name != "nt":
                os.chmod(temporary_name, 0o600)
            os.replace(temporary_name, self.path)
        finally:
            if os.path.exists(temporary_name):
                os.unlink(temporary_name)

    def _prune(self, connection: sqlite3.Connection) -> None:
        cutoff = (datetime.now(UTC) - timedelta(days=self.retention_days)).isoformat()
        connection.execute("DELETE FROM batches WHERE created_at < ?", (cutoff,))

    @staticmethod
    def _load(connection: sqlite3.Connection, batch_id: int) -> dict[str, Any] | None:
        row = connection.execute(
            "SELECT report_json FROM batches WHERE id = ?", (batch_id,)
        ).fetchone()
        if row is None:
            return None
        report = json.loads(row["report_json"])
        reviewed = connection.execute(
            "SELECT alert_id FROM reviews WHERE batch_id = ? ORDER BY alert_id",
            (batch_id,),
        ).fetchall()
        return {
            "batch_id": batch_id,
            "report": report,
            "reviewed": [review["alert_id"] for review in reviewed],
        }

    def save_batch(self, report: dict[str, Any]) -> int:
        report_json = json.dumps(report, ensure_ascii=False)
        with self._database() as connection:
            self._prune(connection)
            cursor = connection.execute(
                "INSERT INTO batches (created_at, report_json) VALUES (?, ?)",
                (report["processed_at"], report_json),
            )
            return int(cursor.lastrowid)

    def list_batches(self) -> list[dict[str, Any]]:
        with self._database() as connection:
            self._prune(connection)
            rows = connection.execute(
                "SELECT id, report_json FROM batches ORDER BY id DESC"
            ).fetchall()
            batches = []
            for row in rows:
                report = json.loads(row["report_json"])
                batches.append({
                    "batch_id": row["id"],
                    "source": report["source"],
                    "processed_at": report["processed_at"],
                    "received": report["received"],
                    "alerts": len(report["alerts"]),
                    "rejected": len(report["rejected"]),
                })
            return batches

    def load_batch(self, batch_id: int) -> dict[str, Any] | None:
        with self._database() as connection:
            self._prune(connection)
            return self._load(connection, batch_id)

    def latest_batch(self) -> dict[str, Any] | None:
        with self._database() as connection:
            self._prune(connection)
            row = connection.execute(
                "SELECT id FROM batches ORDER BY id DESC LIMIT 1"
            ).fetchone()
            return None if row is None else self._load(connection, row["id"])

    def set_review(self, batch_id: int, alert_id: str, reviewed: bool) -> bool:
        with self._database() as connection:
            self._prune(connection)
            row = connection.execute(
                "SELECT report_json FROM batches WHERE id = ?", (batch_id,)
            ).fetchone()
            if row is None:
                return False
            report = json.loads(row["report_json"])
            if not any(alert.get("alert_id") == alert_id for alert in report["alerts"]):
                return False
            if reviewed:
                connection.execute(
                    "INSERT OR REPLACE INTO reviews (batch_id, alert_id, reviewed_at) "
                    "VALUES (?, ?, ?)",
                    (batch_id, alert_id, datetime.now(UTC).isoformat()),
                )
            else:
                connection.execute(
                    "DELETE FROM reviews WHERE batch_id = ? AND alert_id = ?",
                    (batch_id, alert_id),
                )
            return True

    def export_batch(self, batch_id: int) -> bytes | None:
        with self._database() as connection:
            self._prune(connection)
            batch = self._load(connection, batch_id)
            if batch is None:
                return None
            plaintext = json.dumps(batch, ensure_ascii=False, indent=2).encode("utf-8")
            return encrypt_bytes(plaintext, self._key)

    def add_server(
        self,
        server_id: str,
        hostname: str,
        port: int,
        username: str,
        key_file: str | None,
    ) -> None:
        with self._database() as connection:
            connection.execute(
                "INSERT INTO servers (id, hostname, port, username, key_file) "
                "VALUES (?, ?, ?, ?, ?)",
                (server_id, hostname, port, username, key_file),
            )

    def update_server(self, server_id, hostname, port, username, key_file):
        with self._database() as connection:
            connection.execute(
                "UPDATE servers SET hostname=?, port=?, username=?, key_file=? WHERE id=?",
                (hostname, port, username, key_file, server_id),
            )

    def set_server_archived(self, server_id: str, archived: bool) -> None:
        with self._database() as connection:
            if archived:
                connection.execute(
                    "INSERT OR IGNORE INTO server_archives VALUES (?, ?)",
                    (server_id, datetime.now(UTC).isoformat()),
                )
            else:
                connection.execute("DELETE FROM server_archives WHERE server_id=?", (server_id,))

    def server_archived(self, server_id: str) -> bool:
        with self._database() as connection:
            return connection.execute(
                "SELECT 1 FROM server_archives WHERE server_id=?", (server_id,),
            ).fetchone() is not None

    def list_servers(self, include_archived=False) -> list[dict[str, Any]]:
        with self._database() as connection:
            rows = connection.execute(
                "SELECT id, hostname, port, username, a.archived_at FROM servers s "
                "LEFT JOIN server_archives a ON a.server_id=s.id "
                + ("" if include_archived else "WHERE a.server_id IS NULL ") + "ORDER BY id"
            ).fetchall()
            results = []
            for row in rows:
                item = dict(row)
                archived_at = item.pop("archived_at")
                if include_archived:
                    item["archived"] = archived_at is not None
                results.append(item)
            return results

    def get_server(self, server_id: str) -> dict[str, Any] | None:
        with self._database() as connection:
            row = connection.execute(
                "SELECT id, hostname, port, username, key_file FROM servers WHERE id = ?",
                (server_id,),
            ).fetchone()
            return None if row is None else dict(row)

    @staticmethod
    def normalize_username(username: str) -> str:
        return unicodedata.normalize("NFKC", username).strip().casefold()

    @staticmethod
    def _password_hash(password: str, salt: bytes | None = None) -> str:
        salt = salt or secrets.token_bytes(16)
        digest = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=2**15,
            r=8,
            p=1,
            dklen=32,
            maxmem=128 * 1024 * 1024,
        )
        return f"scrypt$32768$8$1${salt.hex()}${digest.hex()}"

    @classmethod
    def _verify_password(cls, password: str, encoded: str) -> bool:
        try:
            algorithm, n, r, p, salt_hex, digest_hex = encoded.split("$")
            if algorithm != "scrypt":
                return False
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(digest_hex)
            actual = hashlib.scrypt(
                password.encode("utf-8"),
                salt=salt,
                n=int(n),
                r=int(r),
                p=int(p),
                dklen=len(expected),
                maxmem=128 * 1024 * 1024,
            )
        except (ValueError, TypeError):
            return False
        return hmac.compare_digest(actual, expected)

    @staticmethod
    def _audit(
        connection: sqlite3.Connection,
        username: str | None,
        action: str,
        resource: str,
    ) -> None:
        connection.execute(
            "INSERT INTO audit_log (username, action, resource, created_at) "
            "VALUES (?, ?, ?, ?)",
            (username, action, resource[:255], datetime.now(UTC).isoformat()),
        )

    def account_status(self) -> dict[str, Any]:
        with self._database() as connection:
            row = connection.execute(
                "SELECT COUNT(*) AS count FROM users"
            ).fetchone()
            return {"setup_required": row["count"] == 0}

    def create_first_admin(self, username: str, password: str) -> dict[str, Any]:
        username = self.normalize_username(username)
        password_hash = self._password_hash(password)
        with self._database() as connection:
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute("SELECT 1 FROM users LIMIT 1").fetchone():
                raise ValueError("La cuenta inicial ya fue creada.")
            connection.execute(
                "INSERT INTO users (username, password_hash, role, created_at) "
                "VALUES (?, ?, 'admin', ?)",
                (username, password_hash, datetime.now(UTC).isoformat()),
            )
            self._audit(connection, username, "account.setup", username)
            return self._public_user(
                connection.execute(
                    "SELECT id, username, role FROM users WHERE username = ?",
                    (username,),
                ).fetchone()
            )

    def register_analyst(self, username: str, password: str) -> dict[str, Any]:
        username = self.normalize_username(username)
        password_hash = self._password_hash(password)
        with self._database() as connection:
            connection.execute("BEGIN IMMEDIATE")
            if not connection.execute(
                "SELECT 1 FROM users WHERE role = 'admin' LIMIT 1"
            ).fetchone():
                raise ValueError("Primero debe configurarse una cuenta administradora.")
            connection.execute(
                "INSERT INTO users (username, password_hash, role, created_at) "
                "VALUES (?, ?, 'user', ?)",
                (username, password_hash, datetime.now(UTC).isoformat()),
            )
            self._audit(connection, None, "account.register", username)
            row = connection.execute(
                "SELECT id, username, role FROM users WHERE username = ?",
                (username,),
            ).fetchone()
            return self._public_user(row)

    @staticmethod
    def _public_user(row: sqlite3.Row) -> dict[str, Any]:
        return {"id": row["id"], "username": row["username"], "role": row["role"]}

    def create_user(
        self,
        username: str,
        password: str,
        *,
        role: str = "user",
        created_by: str,
    ) -> dict[str, Any]:
        username = self.normalize_username(username)
        if role not in {"admin", "user"}:
            raise ValueError("Rol de cuenta inválido.")
        password_hash = self._password_hash(password)
        with self._database() as connection:
            connection.execute(
                "INSERT INTO users (username, password_hash, role, created_at, created_by) "
                "VALUES (?, ?, ?, ?, ?)",
                (username, password_hash, role, datetime.now(UTC).isoformat(), created_by),
            )
            self._audit(connection, created_by, "account.create", username)
            row = connection.execute(
                "SELECT id, username, role FROM users WHERE username = ?",
                (username,),
            ).fetchone()
            return self._public_user(row)

    def list_users(self) -> list[dict[str, Any]]:
        with self._database() as connection:
            rows = connection.execute(
                "SELECT id, username, role, created_at, created_by FROM users ORDER BY id"
            ).fetchall()
            return [dict(row) for row in rows]

    def authenticate(self, username: str, password: str) -> dict[str, Any] | None:
        username = self.normalize_username(username)
        now = datetime.now(UTC)
        with self._database() as connection:
            connection.execute("BEGIN IMMEDIATE")
            attempt = connection.execute(
                "SELECT failures, window_started_at, locked_until "
                "FROM login_attempts WHERE username = ?",
                (username,),
            ).fetchone()
            if (
                attempt
                and attempt["locked_until"]
                and datetime.fromisoformat(attempt["locked_until"]) > now
            ):
                return None
            row = connection.execute(
                "SELECT id, username, password_hash, role FROM users WHERE username = ?",
                (username,),
            ).fetchone()
            dummy_hash = (
                "scrypt$32768$8$1$"
                "00112233445566778899aabbccddeeff$"
                "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"
            )
            valid = self._verify_password(
                password,
                row["password_hash"] if row else dummy_hash,
            )
            if row and valid:
                connection.execute("DELETE FROM login_attempts WHERE username = ?", (username,))
                self._audit(connection, username, "auth.login", "session")
                return self._public_user(row)

            if attempt and now - datetime.fromisoformat(attempt["window_started_at"]) < timedelta(
                minutes=LOGIN_LOCKOUT_MINUTES
            ):
                failures = attempt["failures"] + 1
                window_started_at = attempt["window_started_at"]
            else:
                failures = 1
                window_started_at = now.isoformat()
            locked_until = (
                (now + timedelta(minutes=LOGIN_LOCKOUT_MINUTES)).isoformat()
                if failures >= LOGIN_FAILURE_LIMIT
                else None
            )
            connection.execute(
                "INSERT OR REPLACE INTO login_attempts "
                "(username, failures, window_started_at, locked_until) VALUES (?, ?, ?, ?)",
                (username, failures, window_started_at, locked_until),
            )
            self._audit(connection, username, "auth.login_failed", "session")
            return None

    def create_session(self, user_id: int) -> tuple[str, str]:
        token = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(32)
        now = datetime.now(UTC)
        with self._database() as connection:
            connection.execute(
                "INSERT INTO sessions (token_hash, user_id, csrf_hash, created_at, expires_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (
                    hashlib.sha256(token.encode()).hexdigest(),
                    user_id,
                    hashlib.sha256(csrf.encode()).hexdigest(),
                    now.isoformat(),
                    (now + timedelta(hours=SESSION_HOURS)).isoformat(),
                ),
            )
        return token, csrf

    def get_session(self, token: str, csrf: str) -> dict[str, Any] | None:
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        csrf_hash = hashlib.sha256(csrf.encode()).hexdigest()
        now = datetime.now(UTC)
        with self._database() as connection:
            row = connection.execute(
                "SELECT users.id, users.username, users.role, sessions.csrf_hash, "
                "sessions.expires_at FROM sessions JOIN users ON users.id = sessions.user_id "
                "WHERE sessions.token_hash = ?",
                (token_hash,),
            ).fetchone()
            if not row or datetime.fromisoformat(row["expires_at"]) <= now:
                connection.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
                return None
            if not hmac.compare_digest(csrf_hash, row["csrf_hash"]):
                return None
            return self._public_user(row)

    def revoke_session(self, token: str, username: str) -> None:
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        with self._database() as connection:
            connection.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
            self._audit(connection, username, "auth.logout", "session")

    def record_action(self, username: str, action: str, resource: str) -> None:
        with self._database() as connection:
            self._audit(connection, username, action, resource)

    def list_sessions(self, user_id: int, current_token: str) -> list[dict]:
        current = hashlib.sha256(current_token.encode()).hexdigest()
        with self._database() as connection:
            connection.execute("DELETE FROM sessions WHERE expires_at <= ?",
                               (datetime.now(UTC).isoformat(),))
            rows = connection.execute(
                "SELECT token_hash, created_at, expires_at FROM sessions WHERE user_id = ? "
                "ORDER BY created_at DESC", (user_id,),
            ).fetchall()
            return [{"created_at": row["created_at"], "expires_at": row["expires_at"],
                     "current": row["token_hash"] == current} for row in rows]

    def revoke_other_sessions(self, user: dict, current_token: str) -> int:
        current = hashlib.sha256(current_token.encode()).hexdigest()
        with self._database() as connection:
            count = connection.execute(
                "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?",
                (user["id"], current),
            ).rowcount
            self._audit(connection, user["username"], "auth.revoke_others", str(count))
            return count

    def change_password(self, user: dict, current_password: str, new_password: str) -> bool:
        with self._database() as connection:
            row = connection.execute("SELECT password_hash FROM users WHERE id = ?",
                                     (user["id"],)).fetchone()
            if not row or not self._verify_password(current_password, row["password_hash"]):
                self._audit(connection, user["username"], "auth.password_failed", "account")
                return False
            connection.execute("UPDATE users SET password_hash = ? WHERE id = ?",
                               (self._password_hash(new_password), user["id"]))
            connection.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
            self._audit(connection, user["username"], "auth.password_changed", "account")
            return True

    def list_audit(self, limit: int = 200) -> list[dict[str, Any]]:
        with self._database() as connection:
            rows = connection.execute(
                "SELECT username, action, resource, created_at "
                "FROM audit_log ORDER BY id DESC LIMIT ?",
                (min(max(limit, 1), 500),),
            ).fetchall()
            return [dict(row) for row in rows]
