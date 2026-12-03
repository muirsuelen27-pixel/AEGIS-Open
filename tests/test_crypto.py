import pytest

from aegis.crypto import (
    EncryptionError,
    decrypt_bytes,
    encrypt_bytes,
    load_key,
    load_or_create_key,
    write_exclusive,
)


def test_authenticated_encryption_round_trips_and_hides_plaintext(tmp_path):
    key = load_or_create_key(tmp_path / "key")
    message = b"fictional authentication event"

    encrypted = encrypt_bytes(message, key)

    assert encrypted.startswith(b"AEGISENC1")
    assert message not in encrypted
    assert decrypt_bytes(encrypted, key) == message


def test_tampering_and_wrong_keys_are_rejected(tmp_path):
    key = load_or_create_key(tmp_path / "key")
    encrypted = encrypt_bytes(b"event", key)
    altered = encrypted[:-1] + bytes([encrypted[-1] ^ 1])

    with pytest.raises(EncryptionError, match="clave no corresponde"):
        decrypt_bytes(altered, key)


def test_missing_decryption_key_is_never_silently_regenerated(tmp_path):
    with pytest.raises(EncryptionError, match="No se encontró la clave"):
        load_key(tmp_path / "missing.key")
    assert not (tmp_path / "missing.key").exists()


def test_encrypted_output_does_not_overwrite_an_existing_file(tmp_path):
    output = tmp_path / "report.aegis"
    output.write_bytes(b"original")

    with pytest.raises(FileExistsError):
        write_exclusive(output, b"replacement")

    assert output.read_bytes() == b"original"
