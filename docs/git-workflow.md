# Git workflow

## Daily loop

1. Pull the latest changes before starting work.
2. Create a focused branch: `feature/<short-topic>`, `docs/<topic>`, or `fix/<topic>`.
3. Keep one logical change per commit.
4. Run the relevant tests before committing.
5. Inspect `git status` and `git diff` before every commit.

## Commit style

Use short imperative messages, for example:

- `docs: define sentinel agent boundaries`
- `feat: load JSON event fixture`
- `test: cover invalid event timestamp`

## Never commit

- Secrets, tokens, passwords, or `.env` files.
- Real security logs, customer data, or machine-specific exports.
- Virtual environments, caches, and generated coverage files.
