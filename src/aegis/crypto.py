"""Authenticated file encryption for AEGIS data exports."""

from __future__ import annotations

import argparse
import os
import secrets
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

FILE_MAGIC = b"AEGISENC1"
NONCE_SIZE = 12
KEY_SIZE = 32


class EncryptionError(ValueError):
    """Raised when an encrypted file cannot be safely read or written."""


def load_key(path: Path) -> bytes:
    path = Path(path).expanduser()
    try:
        key = path.read_bytes()
    except FileNotFoundError as error:
        raise EncryptionError(f"No se encontró la clave: {path}") from error
    if len(key) != KEY_SIZE:
        raise EncryptionError(f"La clave debe tener exactamente {KEY_SIZE} bytes.")
    return key


def load_or_create_key(path: Path) -> bytes:
    path = Path(path).expanduser()
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if path.exists():
        return load_key(path)

    key = AESGCM.generate_key(bit_length=256)
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        return load_or_create_key(path)
    with os.fdopen(descriptor, "wb") as key_file:
        key_file.write(key)
        key_file.flush()
        os.fsync(key_file.fileno())
    return key


def encrypt_bytes(data: bytes, key: bytes) -> bytes:
    nonce = secrets.token_bytes(NONCE_SIZE)
    return FILE_MAGIC + nonce + AESGCM(key).encrypt(nonce, data, FILE_MAGIC)


def decrypt_bytes(data: bytes, key: bytes) -> bytes:
    minimum_size = len(FILE_MAGIC) + NONCE_SIZE + 16
    if not data.startswith(FILE_MAGIC) or len(data) < minimum_size:
        raise EncryptionError("El archivo no es un informe cifrado AEGIS válido.")
    nonce_start = len(FILE_MAGIC)
    nonce = data[nonce_start:nonce_start + NONCE_SIZE]
    try:
        return AESGCM(key).decrypt(nonce, data[nonce_start + NONCE_SIZE:], FILE_MAGIC)
    except InvalidTag as error:
        raise EncryptionError(
            "La clave no corresponde al archivo o los datos fueron alterados."
        ) from error


def write_exclusive(path: Path, data: bytes) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "wb") as output:
        output.write(data)
        output.flush()
        os.fsync(output.fileno())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="action", required=True)
    generate = subparsers.add_parser("generate-key", help="crear una clave AES-256")
    generate.add_argument("--output", type=Path, required=True)
    encrypt = subparsers.add_parser("encrypt", help="cifrar un archivo con AES-256-GCM")
    encrypt.add_argument("input", type=Path)
    encrypt.add_argument("--output", type=Path, required=True)
    encrypt.add_argument("--key-file", type=Path, required=True)
    decrypt = subparsers.add_parser("decrypt", help="descifrar un informe .aegis")
    decrypt.add_argument("input", type=Path)
    decrypt.add_argument("--output", type=Path, required=True)
    decrypt.add_argument("--key-file", type=Path, required=True)
    args = parser.parse_args()

    try:
        if args.action == "generate-key":
            key = load_or_create_key(args.output)
            print(f"Clave AEGIS disponible: {args.output.expanduser().resolve()}")
            return 0

        if args.action == "encrypt":
            if args.input.resolve() == args.output.resolve():
                raise EncryptionError("El archivo de salida debe ser distinto del original.")
            key = load_or_create_key(args.key_file)
            encrypted = encrypt_bytes(args.input.read_bytes(), key)
            write_exclusive(args.output, encrypted)
            print(f"Archivo cifrado: {args.output.resolve()}")
            return 0

        key = load_key(args.key_file)
        plaintext = decrypt_bytes(args.input.read_bytes(), key)
        write_exclusive(args.output, plaintext)
        print(f"Informe descifrado: {args.output.resolve()}")
        return 0
    except (OSError, EncryptionError) as error:
        parser.exit(2, f"No se pudo completar la operación: {error}\n")


if __name__ == "__main__":
    raise SystemExit(main())
