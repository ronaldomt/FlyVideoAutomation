# AGENTS.md

## Project purpose

FLY Video Automation is a local-first media ingest and delivery system for tandem/dropzone operations.

Today it has two tightly related product surfaces:

1. **Deterministic CLI/runtime**
   - detects GoPro/SD-style media
   - imports **new files only**
   - copies locally first
   - extracts JPGs every 1 second
   - uploads to Google Drive
   - verifies public sharing
   - keeps retryable local state and CSV upload logs

2. **Standalone local control plane**
   - Tauri shell + React/Vite browser operations UI + localhost backend
   - same-machine only in v1
   - meant to remove terminal friction for operators
   - must orchestrate the deterministic runtime, not replace it

The core rule of this repo is:

> **AI and UI may guide, explain, and orchestrate, but risky workflow truth must come from deterministic commands, services, state files, and verification gates.**

---

## Read this first

If you are new to the repo, read in this order:

1. `README.md`
2. `docs/brainstorms/2026-05-07-gopro-drive-automation-requirements.md`
3. `docs/brainstorms/2026-05-11-standalone-local-control-plane-requirements.md`
4. `docs/architecture/agent-native-tool-contracts.md`
5. `docs/architecture/plugin-control-plane.md`
6. `docs/runbooks/standalone-control-plane-install.md`
7. `docs/solutions/developer-experience/control-plane-validation-order-2026-05-12.md`

Then check the most recent active plan and report before changing anything:

- Current integration fix plan: `docs/plans/2026-05-12-003-fix-control-plane-integration-blockers-plan.md`
- Latest integration handoff/report: `docs/reports/2026-05-12-control-plane-integration-blockers-handoff.md`
- Current completion audit: `docs/reports/2026-05-13-control-plane-completion-audit.md`

If you are working on an older surface, also inspect the relevant earlier plans under `docs/plans/`.

---

## Current architecture in plain English

### 1. Deterministic runtime is the source of truth

Keep these responsibilities in deterministic code, not chat/UI inference:

- source detection count and source choice gating
- customer selection persistence
- duplicate import detection
- local copy completion
- JPG extraction result
- upload result
- public-link sharing verification
- ledger job state
- retry readiness
- wipe eligibility
- CSV upload-log status and Drive sync result

Relevant code lives mainly under:

- `src/core/`
- `src/drive/`
- `src/platform/`
- `src/logging/`
- `src/calendar/`
- `src/config/`

### 2. Control plane orchestrates, but does not invent truth

Control-plane code lives mainly under:

- `apps/control-plane-web/`
- `apps/control-plane-shell/`
- `src/control-plane/`

The intended flow is:

- browser UI talks to localhost backend at `http://127.0.0.1:8787`
- localhost backend composes deterministic services through `src/control-plane/runtime/control-plane-backend.ts`
- shell supervises runtime and packaging/startup concerns
- operator-facing status is derived from real runtime state

The current React/Vite UI in `apps/control-plane-web/` is not a static mock. It is wired to the localhost backend and reads real config, auth, detection, queue, job-history, retry, import, and wipe-eligibility state through `apps/control-plane-web/src/lib/api-client.ts`.

Current UI/backend actions:

- setup/auth panel reads `/api/auth`, `/api/config`, and `/api/readiness`
- media detection toggles `/api/detection`
- detected-source import posts to `/api/import`
- failed-job retry posts to `/api/jobs/:id/retry`
- job history reads `/api/jobs` and queue state reads `/api/queue`
- wipe panel verifies through `/api/jobs/:id/wipe-eligibility`

The UI must keep presenting these as deterministic backend outcomes. Do not reintroduce sample-only job state as the operating truth.

### 3. Same-machine only in v1

Do not accidentally drift into LAN, hosted backend, or multi-machine behavior unless the user explicitly asks for a new product direction.

---

## Non-negotiable product invariants

Preserve these unless the user explicitly changes the requirements:

- **One GoPro/SD dump = one customer/job folder**
- **New files only**
- **Local copy before extraction or upload**
- **Keep local files for retry/recovery**
- **Background uploads run one at a time in a queue**
- **`local_ready` means safe to remove media**
- **wipe is gated by deterministic local verification**
- **job is not complete until upload + sharing verification succeed**
- **same-machine localhost-only control plane in v1**
- **AI assistance is deferred; product must work without AI**

For the standalone control plane specifically:

- the UI is browser-first
- the shell is small and packaging/startup-focused
- the backend must bind to localhost only
- job history stays local-first
- destructive wipe is not performed by the v1 UI; the UI only requests deterministic eligibility verification
- browser-visible status must come from backend routes, ledger state, deterministic service checks, or explicit operator input

---

## Current known focus

As of the latest UI integration pass, the main focus is **operating UI verification and narrow backend contract hardening**, not broad product redesign.

Recently completed integration work:

1. the React/Vite UI from the provided frontend design has been ported into `apps/control-plane-web/src/App.tsx` and `apps/control-plane-web/src/styles.css`
2. the browser app now uses the canonical backend origin `http://127.0.0.1:8787`
3. the localhost backend has live routes for detection toggle, deterministic import, retry, config save, job history, queue, and wipe-eligibility verification
4. Tauri shell packaging has been validated against the real built web assets
5. live browser verification showed the UI rendering backend data with no error banner

Before inventing broader work, check whether the latest docs/runbooks already cover the problem:

- `docs/plans/2026-05-12-003-fix-control-plane-integration-blockers-plan.md`
- `docs/runbooks/standalone-control-plane-install.md`
- `README.md`

---

## Working rules for agents

### Scope discipline

- Prefer extending the current plan/requirements direction over inventing adjacent features.
- Do not smuggle in WhatsApp, cloud sync, dashboards, AI assistant features, or card wiping unless explicitly requested.
- If the user asks for a new direction, capture it in docs first before broad implementation.

### Deterministic safety discipline

- Never bypass verification gates because “it probably worked”.
- If multiple sources are detected, preserve the operator-choice gate.
- If auth is missing, retry/setup should fail clearly before mutating job state.
- If sharing verification fails, do not mark the job complete.

### Repo hygiene

- Keep secrets, OAuth tokens, and credential files **outside** the repo.
- Do not commit machine-local credential paths as real working values.
- Prefer repo-relative paths in docs and plans.
- Avoid depending on `.DS_Store`, `node_modules/`, or generated artifacts for product logic.
- There is already substantial in-flight work in this repo; **do not revert unrelated user changes**.

### Documentation discipline

When behavior or validation contracts change, update the relevant docs in the same pass:

- `README.md`
- relevant runbook in `docs/runbooks/`
- relevant plan in `docs/plans/` if the execution shape changed materially
- `docs/solutions/` if you learned a reusable debugging/validation lesson

---

## Validation order

### Core CLI/runtime

Use the repo’s normal validation surfaces first:

- `npm test`
- `npm run build`
- `npm run doctor`

### Standalone control plane

Validate in this order unless a newer runbook supersedes it:

1. `npm --prefix apps/control-plane-web run build`
2. `npm run build`
3. `node scripts/check-control-plane-integration.mjs`
4. `node scripts/release-control-plane.mjs`
5. `npm test`
6. `npm --prefix apps/control-plane-shell run build`

If working on live frontend behavior, also verify the browser/UI contract and localhost API reachability explicitly.

Local development run path:

```bash
npm run build
node dist/src/control-plane/runtime/control-plane-backend.js --config config.json
npm --prefix apps/control-plane-web run dev -- --port 5173
```

Open the Vite URL from the terminal. If `5173` is already in use, Vite may choose the next port; the browser app still targets the backend at `http://127.0.0.1:8787`.

Read:

- `docs/runbooks/standalone-control-plane-install.md`
- `docs/solutions/developer-experience/control-plane-validation-order-2026-05-12.md`

---

## Useful file map

### Core workflow
- `src/core/processor.ts`
- `src/core/ledger.ts`
- `src/core/jobs.ts`
- `src/core/customer-job.ts`
- `src/media/frame-extractor.ts`
- `src/calendar/`
- `src/drive/`
- `src/logging/upload-log.ts`

### CLI
- `src/cli/index.ts`
- `src/cli/commands/`
- `src/cli/customer-selection.ts`

### Control plane
- `src/control-plane/api/`
- `src/control-plane/services/`
- `src/control-plane/runtime/`
- `src/control-plane/queue/`
- `apps/control-plane-web/`
- `apps/control-plane-shell/`

### Tests
- `tests/control-plane/`
- `tests/core/`
- `tests/drive/`
- `tests/calendar/`
- `tests/platform/`
- `tests/logging/`

---

## Preferred change style

- Make narrow, traceable changes.
- Preserve extension points for later productization.
- Favor small deterministic seams over clever abstractions.
- When debugging, start from the latest report/runbook/plan instead of assuming the current blocker.
- When writing plans, requirements, or reports, keep them concrete and execution-useful.

---

## If you are unsure

Ask:

1. Is this change preserving the deterministic runtime as source of truth?
2. Is this still same-machine local-first?
3. Am I fixing the current scoped blocker, or drifting into a new product?
4. Did I check the latest plan/report before changing direction?

If the answer to any of those is “no” or “not sure”, stop and re-read the current docs before proceeding.
