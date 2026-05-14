# Agent-native tool contracts

The workflow should be model-agnostic: Codex, Claude Code, or a future local model can supervise it because the truth lives in deterministic commands and state files.

## Source-of-truth facts

Agents may read and explain these facts, but must not invent or override them:

- config validation result
- OAuth/service-account auth mode and readiness
- local import root
- Drive root folder ID
- detected source count and selected source
- Calendar customer choices and selected customer
- ledger job status
- imported fingerprints
- local job folder presence
- frame extraction result
- Drive upload result
- public-link sharing verification result
- CSV upload log local/sync status

## Risky gates requiring deterministic verification

AI must not bypass these gates:

1. **Source selection:** if multiple valid sources exist, deterministic detection pauses; the operator must choose.
2. **Customer selection:** Calendar-derived customer options are advisory until the operator selects one; the selected customer is persisted before copy.
3. **Duplicate import state:** imported fingerprints in the ledger decide whether a video is new.
4. **Local copy before extraction/upload:** processor state must show copied local files.
5. **Job completion:** completion requires copy, extraction, upload, public share, and verification.
6. **Retry readiness:** retry requires preserved local job files and auth readiness.
7. **Future card wipe readiness:** wipe can only be considered after verified complete state and an explicit operator gate.

## AI-appropriate tasks

Agents can help with flexible reasoning where deterministic checks still own the final gate:

- explain failures in plain language
- choose a recovery path from doctor/status facts
- parse inconsistent customer/calendar text and ask for confirmation
- notice mismatch between intended Drive root and configured Drive root
- summarize failed jobs and likely next action

## Structured output direction

Future deterministic commands should support machine-readable output, for example:

```bash
fly-video doctor --json
fly-video status --json
fly-video retry --job job-id --json
```

The JSON should include status, facts, errors, next actions, and gate decisions. Markdown skills/plugins can render that state for humans, but should not replace it.
