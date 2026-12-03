# AEGIS 1.0 RC1

Release candidate for the local Windows edition; not yet a public-hosting or
mobile release. Existing accounts, database formats and the event schema remain
compatible. Developed by the Web Scanner team; the official related-project URL
has not been supplied, so no placeholder link is published.

## Included

- React workspace: event import/filtering, alerts/review, report history,
  encrypted export and PDF export, accounts/audit, server configuration,
  connection diagnostics, SSH collection, archive/restore and private demo.
- Security center: actual transport status, session list, revoke other sessions,
  password change with session rotation, retention visibility.
- AUTH-001: repeated login failures. AUTH-002: success following at least three
  failures on the same host within five minutes. Correlation does not establish
  that failures and success belong to the same person.
- Duplicate event IDs rejected within a batch, preserving rejection reasons.
- Original vector AEGIS monogram, favicon, local fonts, reduced-motion support.
- Python/C# schema interoperability and three reproducible C# scenarios.

## Validation and release gates

Checkpoint on 2026-11-14: 61 Python tests passed, Ruff passed, 16 C# tests passed,
React production build passed, and npm audit reported zero known vulnerabilities.
Browser validation in an isolated HTTPS workspace confirmed login, transport
status, session listing and revocation of another session; no browser warnings
or errors were recorded. Password rotation, CSRF rejection and session
invalidation were tested through the API. The live local health endpoint reports
`1.0.0-rc.1`. Python dependency vulnerability auditing remains pending.

- Run Python tests and Ruff; run `dotnet test Aegis.sln`.
- Run `npm ci`, `npm run build` and `npm audit` in frontend.
- Verify security center, password change and session revocation in the browser.
- Build and smoke-test both Docker configurations on a Docker-enabled machine.
- Verify real SSH against the authorized Linux lab (simulated SSH is not evidence).
- Run a backup/restore rehearsal using a copy of the workspace.
- Review changes and secrets before making a release commit/tag.

Docker is not installed on the development machine at this checkpoint. Do not
label Docker or real-VM validation successful based on unit tests alone.

## Next edition

Mobile requires a separately designed secure remote API and account enrollment.
Do not expose this local server publicly just to connect iOS or Android.
