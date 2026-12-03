# Roadmap

Updated after local accounts, audit logging, encrypted storage, and the Linux SSH lab collector (AEGIS 0.3).

## Milestone 0 — Foundation

- [x] Create repository scaffolding and planning documents.
- [x] Set Python 3.12+ as the minimum and test Python 3.13 in CI.
- [x] Configure Ruff and Pytest as development tools.

## Milestone 1 — Safe event pipeline

- [x] Define the normalized Python and C# event contracts.
- [x] Add shared fictional JSON fixtures and fixture-based tests.
- [x] Implement the JSON-fixture Collector Sentinel.
- [x] Validate required fields before events reach detection.

## Milestone 2 — Explainable detections

- [x] Add a deterministic rule with ID, severity, condition, and explanation.
- [x] Alert on at least 3 failed logins for one host in a 5-minute window.
- [x] Keep alerts advisory and include the matching event IDs.

## Milestone 3 — Local review experience

- [x] Provide a local React interface and Python API.
- [x] Persist report history and alert review state in SQLite.
- [x] Encrypt SQLite storage and downloaded report files with AES-256-GCM.
- [x] Delete batches older than the configurable 30-day default.
- [x] Add an explicit Linux `sshd` journal collector over verified SSH.
- [x] Keep the collector read-only, time-bounded, and limited to normalized auth events.
- [x] Add a first-admin setup flow, local accounts, role checks, and expiring sessions.
- [x] Protect API mutations with same-origin checks and CSRF tokens.
- [x] Keep shared analysis/server data encrypted and audit account and review actions.
- [x] Remove generated fictional activity from the normal application workflow.

## Next milestones

### Delivered in 1.0 RC1

- [x] Security center, password rotation and revocation of other sessions.
- [x] Browser security headers and bounded authentication attempts.
- [x] Duplicate rejection and success-after-failures correlation.
- [x] Original vector identity and Web Scanner team credit.
- [x] HTTPS local launcher and documented backup/recovery model.

### Release gates and later work

- [ ] Add a history export/delete workflow and document database backup.
- [ ] Improve shared Python/C# contract conformance tests.
- [ ] Test the collector against a user-created Ubuntu Server VM.
- [ ] Design an explicitly enabled, read-only Windows Server event source; do not activate it by default.
- [ ] Add TLS and a deployment threat model before considering access beyond loopback.
- Cloud deployment, autonomous remediation, and automatic responses remain out of scope.
