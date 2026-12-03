import json
import sqlite3
from datetime import UTC, datetime, timedelta

import pytest

from aegis.storage import DATABASE_MAGIC, SQLiteStore, StorageError


def report(processed_at):
    return {
        "processed_at": processed_at,
        "source": "fixture",
        "received": 1,
        "events": [],
        "rejected": [],
        "alerts": [{"alert_id": "alert-1"}],
    }


def test_batches_and_reviews_are_persisted(tmp_path):
    database = tmp_path / "aegis.sqlite3"
    key_path = tmp_path / "storage.key"
    store = SQLiteStore(database, key_path=key_path)
    batch_id = store.save_batch(report(datetime.now(UTC).isoformat()))
    assert store.set_review(batch_id, "alert-1", True)

    assert database.read_bytes().startswith(b"AEGISSQL1")
    assert b"report_json" not in database.read_bytes()
    reopened = SQLiteStore(database, key_path=key_path).load_batch(batch_id)

    assert reopened["reviewed"] == ["alert-1"]
    assert reopened["report"]["source"] == "fixture"


def test_old_batches_are_removed_by_retention(tmp_path):
    store = SQLiteStore(
        tmp_path / "aegis.sqlite3",
        retention_days=30,
        key_path=tmp_path / "storage.key",
    )
    old_date = (datetime.now(UTC) - timedelta(days=31)).isoformat()
    old_batch = store.save_batch(report(old_date))
    store.save_batch(report(datetime.now(UTC).isoformat()))

    batches = store.list_batches()

    assert len(batches) == 1
    assert batches[0]["batch_id"] != old_batch
    assert store.load_batch(old_batch) is None


def test_review_cannot_target_an_unknown_alert(tmp_path):
    store = SQLiteStore(
        tmp_path / "aegis.sqlite3",
        key_path=tmp_path / "storage.key",
    )
    batch_id = store.save_batch(report(datetime.now(UTC).isoformat()))

    assert not store.set_review(batch_id, "unknown", True)


def test_wrong_key_fails_closed(tmp_path):
    database = tmp_path / "aegis.sqlite3"
    SQLiteStore(database, key_path=tmp_path / "first.key")
    (tmp_path / "different.key").write_bytes(b"x" * 32)

    with pytest.raises(StorageError, match="clave local no corresponde"):
        SQLiteStore(database, key_path=tmp_path / "different.key")


def test_encrypted_export_can_be_decrypted_with_the_key(tmp_path):
    from aegis.crypto import decrypt_bytes, load_or_create_key

    store = SQLiteStore(
        tmp_path / "aegis.sqlite3",
        key_path=tmp_path / "storage.key",
    )
    batch_id = store.save_batch(report(datetime.now(UTC).isoformat()))

    encrypted = store.export_batch(batch_id)

    assert encrypted.startswith(b"AEGISENC1")
    assert b"report_json" not in encrypted
    decoded = decrypt_bytes(encrypted, load_or_create_key(tmp_path / "storage.key"))
    assert b'"source": "fixture"' in decoded


def test_existing_plaintext_database_is_migrated_without_losing_batches(tmp_path):
    database = tmp_path / "aegis.sqlite3"
    with sqlite3.connect(database) as connection:
        connection.executescript(
            """
            CREATE TABLE batches (
                id INTEGER PRIMARY KEY,
                created_at TEXT NOT NULL,
                report_json TEXT NOT NULL
            );
            CREATE TABLE reviews (
                batch_id INTEGER NOT NULL,
                alert_id TEXT NOT NULL,
                reviewed_at TEXT NOT NULL,
                PRIMARY KEY (batch_id, alert_id)
            );
            """
        )
        connection.execute(
            "INSERT INTO batches VALUES (1, ?, ?)",
            (
                datetime.now(UTC).isoformat(),
                json.dumps(report(datetime.now(UTC).isoformat())),
            ),
        )
    connection.close()

    store = SQLiteStore(database, key_path=tmp_path / "storage.key")

    assert database.read_bytes().startswith(DATABASE_MAGIC)
    restored = store.load_batch(1)
    assert restored["report"]["source"] == "fixture"


def test_accounts_sessions_and_audit_persist_encrypted(tmp_path):
    database = tmp_path / "aegis.sqlite3"
    key_path = tmp_path / "storage.key"
    store = SQLiteStore(database, key_path=key_path)
    admin = store.create_first_admin("Admin", "correct horse battery")

    authenticated = store.authenticate("admin", "correct horse battery")
    assert authenticated == admin
    assert store.authenticate("admin", "wrong password") is None

    token, csrf = store.create_session(admin["id"])
    assert store.get_session(token, csrf) == admin
    assert store.get_session(token, "incorrect-csrf") is None
    store.revoke_session(token, admin["username"])
    assert store.get_session(token, csrf) is None

    reopened = SQLiteStore(database, key_path=key_path)
    assert reopened.authenticate("ADMIN", "correct horse battery") == admin
    actions = [entry["action"] for entry in reopened.list_audit()]
    assert "account.setup" in actions
    assert "auth.login_failed" in actions
    assert "auth.logout" in actions
    assert b"correct horse battery" not in database.read_bytes()
