# Sentinel agents

“Agent” means a narrow Python component with a clear input, output, and responsibility. It does not mean an autonomous system with broad machine access.

## Roles

### Collector Sentinel

- Accepts a configured, authorized source.
- Produces raw records and source metadata.
- First task: read a local JSON fixture.

### Normalizer Sentinel

- Validates required fields and produces the AEGIS event contract.
- Records validation failures without silently discarding data.

### Detection Sentinel

- Evaluates deterministic rules against normalized events.
- Emits explainable alerts referencing rule IDs.

### Triage Sentinel

- Groups duplicate alerts and assigns a review priority.
- Does not alter systems, block traffic, or execute commands.

### Orchestrator

- Coordinates the above stages, captures run metadata, and stops safely on errors.

## Implementation rule

Implement one role at a time and give it fixture-based tests before integrating it with the next role.
