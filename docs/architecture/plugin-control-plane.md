# Plugin control plane architecture

This document captures the next product direction after OAuth retry is proven. It is a handoff for a future plugin/package plan, not an implementation of the plugin in this repo pass.

## Target shape

The first productized control plane should target Codex and Claude Code plugin users. The plugin wraps the deterministic CLI/runtime that already owns source detection, copy, extraction, Drive upload, sharing verification, and ledger state.

Future plugin commands:

| Plugin command | Deterministic runtime source of truth |
| --- | --- |
| `/fly-setup` | `doctor`, config validation, dependency checks, auth readiness checks |
| `/fly-configure` | guided writes to local config file outside committed secrets |
| `/fly-status` | ledger read, auth mode/readiness, import root, Drive root, watcher/worker status |
| `/fly-retry` | `retry` command output and job ledger transitions |
| `/fly-logs` | structured logs and ledger failure records |
| `/fly-repair` | doctor/status facts plus guided recovery steps |
| `/fly-watch` | local worker/watcher install and health state |
| `/fly-customers` | Calendar event read result for the configured jump day and selected-customer gate |

## Setup flow

The plugin should ask whether setup should be step-by-step or mostly automatic where safe. It should collect:

- local import root
- Drive root folder URL/ID
- Calendar ID, defaulting to `primary`
- timezone
- OAuth client credentials path or service-account credentials path
- token path outside the repo
- FFmpeg path
- watcher mount roots
- local CSV upload log path and Drive log filename
- whether to install a local runtime worker

The plugin may make suggestions, but deterministic commands must verify the final facts.

## Local worker boundary

The local worker/watcher is still a deterministic runtime. The plugin can install, start, stop, and inspect it, but job completion is not inferred from chat state. Completion comes from the ledger after customer selection, upload, public-link sharing verification, and CSV log update/sync attempts.

## Deferred package contents

A later plugin package may bundle:

- markdown command files
- skills with `SKILL.md`
- hook scripts
- deterministic helper scripts/tools
- optional MCP server for structured state reads

Do not make the core workflow dependent on one harness or one model vendor.
