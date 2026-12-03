# Architecture

## Goal

AEGIS is a local-first, defensive observability platform. Its purpose is to make a small, understandable pipeline for authorized system events—not to replace an enterprise security product.

## First vertical slice

```text
configured server or imported JSON -> collector -> normalizer -> rule evaluator -> alert output
```

Each stage should be independently testable and should exchange plain, versioned Python data models. The normal application workflow does not create sample events.

## Components

| Component | Responsibility | First-version boundary |
|---|---|---|
| Collector Sentinel | Reads one explicitly approved input source | JSON fixtures or read-only Linux `sshd` journal over verified SSH |
| Normalizer Sentinel | Converts raw records into a common event shape | No enrichment from the internet |
| Detection Sentinel | Applies transparent, deterministic rules | No automatic response |
| Triage Sentinel | Groups and prioritizes alerts for review | Advisory output only |
| Orchestrator | Runs the pipeline and records outcomes | Local process only |
| Storage | Persists shared local batches, review state, accounts, and audit records | AES-256-GCM encrypted SQLite; 30-day retention by default |
| C# event contract | Shares an event representation with C# work | Validation only |

## Guardrails

- Every data source must be configured explicitly and be read-only in the first milestone.
- Keep raw input, normalized events, and alerts distinguishable.
- Rules must include an identifier, rationale, severity, and test cases.
- An alert is a recommendation for a human; it must never trigger a destructive action.
- Treat logs as potentially sensitive. Do not commit real production logs, secrets, API tokens, or personal data.

## Proposed event contract

The event model has `event_id`, `timestamp`, `source`, `category`, `host`, `payload`, and `schema_version`.

The equivalent C# contract lives in `dotnet/Aegis.Contracts/`. Both language
implementations must preserve the same field names and validation rules.

## Current application boundaries

- The application analyzes explicitly imported JSON or SSH login events from a configured Linux server; it does not generate fictional activity in the normal UI.
- `AEGIS-AUTH-001` reports three or more failed logins for one host in a five-minute window.
- Report batches are pruned after 30 days by default. Server configuration, accounts, sessions, and audit records are stored in encrypted SQLite; sessions expire after eight hours.
- Database and exported report data use AES-256-GCM. The key stays outside the database in a separate local key file.
- SSH verifies server host keys against `known_hosts`, uses key-based authentication, and executes only a fixed read-only `journalctl` query.
- The web UI has a first-admin setup, analyst self-registration, admin-managed roles, CSRF protection, session expiry, and an audit log. Keep it bound to loopback; the HTTP server is not designed for remote exposure.
- Windows Server collection is deferred and must be explicitly enabled and read-only if added.
