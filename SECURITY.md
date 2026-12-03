# Security model — AEGIS 1.0 RC1

AEGIS is a local defensive observability application. Bind published ports to
loopback and use the HTTPS launcher. The bundled Python HTTP server is not an
Internet-facing deployment architecture. A successful test suite is not an
independent security audit.

## Implemented controls

- Encrypted database and encrypted report exports with AES-256-GCM.
- Scrypt password hashes, eight-hour sessions, HttpOnly session cookies,
  SameSite=Strict, Secure cookies on HTTPS, same-origin and CSRF checks.
- Password changes require the current password, invalidate all old sessions,
  and issue a new session. Users can close their other sessions.
- Account lockout after repeated failed logins, plus a global local-instance
  limit of 20 authentication/password attempts per minute. Restart resets the
  global limiter; account lockouts persist. This is not a distributed limiter.
- CSP, frame denial, no-referrer, restricted browser permissions, no-store,
  request-size limits and connection read timeouts.
- SSH host-key verification and fixed, read-only journal collection.
- Duplicate event rejection and explainable host-level authentication signals.

## Boundaries

Analysts share the normal workspace; this is not tenant isolation. The optional
private demonstration workspace is explicitly simulated. Administrators manage
server configuration. Anyone with filesystem access to both the encryption key
and database can decrypt the data. Protect the Windows account and disk.

PDF exports are plaintext and may contain sensitive details. Store them
accordingly. The UI does not load fonts or scripts from third-party CDNs.
Style CSP permits inline styles for existing UI compatibility; scripts do not.

Before public hosting or mobile access: use a supported deployment server,
trusted certificates, explicit enrollment policy, distributed abuse controls,
MFA/recovery design, tenant/access review and an independent security review.

Session design reference:
https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html

## Backup and recovery

1. Stop AEGIS before copying its files to obtain a consistent snapshot.
2. Back up `work/aegis.sqlite3` and any `work/demo-*.sqlite3` databases.
3. Back up the matching encryption key (default: the user's `.aegis/storage.key`)
   separately in protected storage. Docker uses its configured secret instead.
4. Restore the database and matching key with AEGIS stopped, then restart HTTPS.
5. Check login and a known report. Keep the previous backup until verified.

Never commit databases, private keys, passwords or decrypted reports. Loss of
the encryption key means loss of access to the encrypted data.
