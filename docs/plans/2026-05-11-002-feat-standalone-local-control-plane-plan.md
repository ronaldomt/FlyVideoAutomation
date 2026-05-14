---
title: "feat: Add standalone local control plane"
type: feat
status: active
date: 2026-05-11
origin: docs/brainstorms/2026-05-11-standalone-local-control-plane-requirements.md
---

# feat: Add standalone local control plane

## Summary

Wrap the existing Node/TypeScript runtime in a distributable standalone local product that installs from GitHub, launches automatically on login, opens a same-machine browser UI, and orchestrates setup, auth, detection, queueing, wipe gating, and job history. The plan preserves the current deterministic runtime as the source of truth while adding a packaged app shell, local control-plane API, and background queue/service lifecycle needed for a real operator-facing product.

---

## Problem Frame

The current repo now has a capable local automation runtime, but it is still shaped like a developer-operated CLI. That is a mismatch for the product direction in the origin requirements, which calls for a downloadable cross-platform local product that removes terminal friction and supports the real repeated ingest loop that operators need during the day.

---

## Requirements

- R1. The product must be distributable from GitHub as something a user can download and install directly.
- R2. The product must be a standalone local product rather than requiring the user to begin with Codex, Claude Code, MCPs, or an AI plugin environment.
- R3. The product must launch a same-machine browser UI as its main interface.
- R4. The product must support both Mac and Windows.
- R5. The product must own first-time installation/bootstrap of the local worker dependencies and local services needed for normal operation.
- R6. The product must open directly without requiring sign-in to use the app itself, while still supporting required sign-in for external services such as Google.
- R7. The product must install and manage background services automatically, including starting media detection automatically on login by default with an operator-visible opt-out.
- R8. The UI must let the operator handle setup, auth recovery, and configuration without editing files or working in terminal during normal operation.
- R9. The UI must let the operator start or stop media detection.
- R10. The UI must support the existing customer-selection workflow as part of running a job.
- R11. The UI must guide the operator through the smallest successful daily loop: open system, turn on media detection, insert media, choose customer, run the job, and repeat.
- R12. After local processing finishes, the system must inform the operator that local files are ready while background upload may still be queued or running.
- R13. “Local files are ready” must mean it is safe to remove the inserted media and continue the loop with another media source.
- R14. The system must allow an optional wipe action after local files are ready.
- R15. Wipe eligibility must depend on deterministic verification that all source media files exist in the local folder with matching names and matching file sizes.
- R16. The system must not require upload completion before allowing the next local ingest loop to begin.
- R17. Background uploads must run one at a time in a queue.
- R18. While uploads are queued or running in the background, the system must still allow new media to be processed locally.
- R19. The UI must expose enough status for the operator to understand whether a job is waiting locally, queued, uploading, uploaded, or failed.
- R20. The UI must include a local job list/history.
- R21. Failed jobs must be retryable directly from the job list/history by double-clicking the job.
- R22. Right-clicking a job must open job details.
- R23. The first version must be same-machine only and not require LAN access or remote access from other devices.
- R24. The first version must keep job history local-only, while avoiding design choices that would block future cloud sync.
- R25. The first version must defer AI assistance rather than making AI a dependency of the product’s normal operation.

**Origin actors:** A1 Dropzone operator, A2 Standalone local control plane, A3 Local worker/runtime, A4 Google services, A5 Installed operating system services.
**Origin flows:** F1 Install and bootstrap the product, F2 Run the daily media loop, F3 Queue and upload in the background, F4 Operate from job history.
**Origin acceptance examples:** AE1 standalone install/bootstrap, AE2 auto-start on login, AE3 local-ready loop, AE4 wipe eligibility, AE5 serial background queue, AE6 double-click retry and right-click details.

---

## Scope Boundaries

### Deferred for later

- AI assistance inside the local app.
- Cloud sync for job history and multi-client operation.
- LAN access or remote access from other devices.
- Richer customer communication flows such as WhatsApp.
- Hosted backend orchestration across multiple machines or customers.

### Outside this product's identity

- A product that requires the operator to already be an AI-tool user before installation.
- A product whose normal day-to-day operation depends on terminal commands or direct config-file editing.
- A product that treats the browser UI as only a thin setup wizard while real operations still happen outside the control plane.

### Deferred to Follow-Up Work

- GitHub release automation and signed installer hardening beyond what is required to prove the packaged app flow.
- Auto-update delivery infrastructure after the first packaged installer flow is stable.
- In-app analytics/telemetry beyond essential local diagnostics.

---

## Context & Research

### Relevant Code and Patterns

- `src/cli/index.ts` exposes the current command surface (`auth`, `doctor`, `process`, `watch`, `retry`) and is the existing integration seam for a packaged control plane.
- `src/core/processor.ts`, `src/core/ledger.ts`, and `src/core/jobs.ts` hold the deterministic job lifecycle, imported-fingerprint rules, local copy/extraction flow, retry semantics, and customer/job context.
- `src/cli/commands/process.ts` and `src/cli/commands/watch.ts` already implement customer selection before processing; these flows should be lifted behind a UI-safe service boundary rather than rewritten.
- `src/logging/upload-log.ts` already introduces an operator-facing CSV status artifact and can contribute to UI job/state presentation.
- `src/platform/mac/*` contains the only current watcher/source-detection implementation; `src/platform/windows/source-detector.placeholder.ts` confirms Windows support is still a planned gap, not an existing feature.
- `src/state/file-store.ts` plus the ledger format provide an existing local persistence anchor for job history.
- The repo currently has no existing browser UI, local HTTP API, installer, desktop shell, or background-service management pattern.

### Institutional Learnings

- Prior requirements and plans consistently keep the local runtime as the deterministic source of truth; this plan should preserve that boundary rather than moving risky decisions into the UI layer.
- The user explicitly wants installation and day-to-day operation to avoid terminal work, while still accepting that underlying scripts/services may exist beneath the UI.
- The user also explicitly wants the UI to auto-open on login and media detection to auto-start by default with opt-out.

### External References

- Tauri v2 supports bundling sidecar binaries with desktop apps, which fits a small launcher shell wrapping the current runtime: [Tauri sidecars](https://v2.tauri.app/develop/sidecar/).
- Tauri v2 provides an autostart plugin for login/startup behavior and shell/open capability to open URLs in the default browser: [Tauri autostart plugin](https://v2.tauri.app/plugin/autostart/), [Tauri shell plugin](https://v2.tauri.app/plugin/shell/).
- Electron supports login-item management and external URL opening, which makes it a viable heavier alternative for a launcher/installer shell: [Electron app.setLoginItemSettings](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows), [Electron shell.openExternal](https://www.electronjs.org/docs/latest/api/shell#shellopenexternalurl-options).
- Node.js documents Single Executable Applications, which is relevant if the runtime is packaged as a single binary for sidecar/service use rather than shipped as raw Node scripts: [Node.js single executable applications](https://nodejs.org/api/single-executable-applications.html).

---

## Key Technical Decisions

- Use a small desktop launcher plus local web control-plane architecture: the product should package a desktop shell whose job is installation/bootstrap, login/start behavior, and browser launch, while the existing runtime evolves into a local service/API. This best matches R1-R8 without turning the browser UI into a pure website or requiring a heavy always-visible desktop window.
- Prefer a lightweight shell over a full embedded desktop-window product: the origin explicitly wants a small local app that opens in the browser, so the shell should behave as launcher/installer/service manager, not the primary UI surface.
- Preserve the current runtime as the operational authority: job state, wipe eligibility, duplicate detection, queue discipline, upload/share verification, and retry rules stay in local services backed by the existing ledger/runtime, not in frontend state.
- Introduce an explicit local queue/executor layer: current `process`/`watch` behavior uploads inline; the new product needs a persistent one-at-a-time background upload queue so local readiness and background upload can decouple cleanly.
- Separate “local ready” from “upload complete” in the domain model: the UI needs both concepts simultaneously because v1 success depends on continuing ingest before upload finishes.
- Build local-only APIs and storage with future cloud sync in mind: API and persistence shapes should carry stable job identifiers, timestamps, statuses, and customer context that could later sync externally without requiring a full rewrite.
- Treat cross-platform support as product parity with staged implementation detail: the plan must include Windows service/detection work explicitly rather than deferring it silently under a “Mac-first” implementation shape.

---

## Open Questions

### Resolved During Planning

- Product entrypoint: use a downloadable standalone local product rather than a plugin-first delivery path.
- UI shape: use a same-machine browser UI instead of a primary desktop window UI.
- Auto-open behavior: the browser UI should open automatically on login rather than only starting quietly in the background.
- Retry interaction: failed jobs retry immediately on double-click; right-click opens job details.

### Deferred to Implementation

- Exact shell framework choice between Tauri and Electron: the plan will recommend one direction, but implementation should validate packaging ergonomics against the real repo and release flow before locking the final choice forever.
- Exact updater/signing strategy: important for shipping, but not required to define the first internal product architecture.
- Exact Windows media-detection implementation mechanism: planning can name the boundary, but implementation must choose the real watcher/detection mechanism once Windows support work begins.

---

## Alternative Approaches Considered

- **Electron-first full desktop shell**: Attractive because the repo is already JavaScript/TypeScript, but heavier than the desired “small local app” shape and more likely to drift into an app-window-first product rather than a browser-first control plane.
- **Tauri launcher with runtime sidecar**: Better fit for a small local app that opens the browser and manages a packaged runtime, but introduces Rust/Tauri packaging complexity the repo does not currently use. Chosen as the recommended direction because it better matches product shape while still allowing the Node runtime to remain the core service.
- **Pure local web app plus manual OS scripts**: Simpler short term, but fails the product requirement that installation/bootstrap and auto-start behavior be owned by the product rather than by terminal/manual system setup.

---

## Output Structure

    apps/
      control-plane-shell/
        [desktop launcher project]
      control-plane-web/
        [browser UI project]
    src/
      control-plane/
        api/
        services/
        queue/
        state/
      platform/
        mac/
        windows/
    tests/
      control-plane/
      platform/

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```mermaid
flowchart TD
  A["Desktop shell starts on install/login"] --> B["Ensure local runtime service is installed and running"]
  B --> C["Open browser UI on same machine"]
  C --> D["UI talks to local control-plane API"]
  D --> E["Control-plane orchestrates runtime, config, auth, queue, and history"]
  E --> F["Existing deterministic worker/runtime"]
  F --> G["Media detect + customer selection + local processing"]
  F --> H["Background serial upload queue"]
  F --> I["Wipe eligibility verification"]
```

```mermaid
flowchart TB
  U1["U1 Packaged shell and bootstrap"] --> U2["U2 Local control-plane backend/API"]
  U2 --> U3["U3 Job model and queue refactor"]
  U2 --> U4["U4 Browser UI shell and setup flows"]
  U3 --> U5["U5 Detection and processing controls"]
  U3 --> U6["U6 Job history, retry, and details UI"]
  U3 --> U7["U7 Wipe verification and action"]
  U1 --> U8["U8 Login/startup and release packaging"]
  U4 --> U8
```

---

## Implementation Units

### U1. Standalone shell and bootstrap foundation

**Goal:** Introduce the standalone local product shell that can install, launch, and supervise the local control plane from a GitHub-distributed package.

**Requirements:** R1, R2, R3, R4, R5, R6, R7; covers F1 and AE1, AE2

**Dependencies:** None

**Files:**
- Create: `apps/control-plane-shell/`
- Create: `apps/control-plane-shell/README.md`
- Create: `apps/control-plane-shell/package.json` or equivalent shell manifest
- Create: `apps/control-plane-shell/src/`
- Modify: `README.md`
- Test: `tests/control-plane/shell-bootstrap.test.ts`

**Approach:**
- Create a dedicated launcher shell project inside the repo rather than mixing packaging concerns into the current CLI package.
- Make the shell responsible for first-run bootstrap checks, starting the local backend service, and opening the browser UI automatically.
- Capture installation state so the product can distinguish first-run bootstrap from daily launch behavior.
- Keep the shell narrow: installation/bootstrap, login behavior, browser launch, service supervision, and operator entrypoint.

**Execution note:** Start with shell-state and bootstrap-decision tests before binding to real packaging APIs.

**Patterns to follow:**
- Current repo uses TypeScript/Node and should preserve that runtime seam where possible.
- Existing CLI entrypoint separation in `src/cli/index.ts`.

**Test scenarios:**
- Covers AE1. Happy path: fresh install enters bootstrap mode and opens the local browser flow.
- Happy path: already configured install starts the backend service and opens the browser UI directly.
- Edge case: bootstrap partially completed from a previous failed run resumes safely instead of starting from scratch silently.
- Error path: required runtime component missing during launch produces a recoverable bootstrap-needed state rather than a blank app.
- Integration: shell start distinguishes first run vs normal run using persisted local install state.

**Verification:**
- A packaged shell can reason about first-run vs normal-run state and knows how to open the control plane in the browser without manual commands.

---

### U2. Local control-plane backend and API surface

**Goal:** Expose a same-machine backend surface that the browser UI can use for setup, config, auth state, service state, detection control, queue state, and job history.

**Requirements:** R3, R5, R6, R8, R9, R19, R20, R23, R24; covers F1, F2, F3, F4

**Dependencies:** U1

**Files:**
- Create: `src/control-plane/api/server.ts`
- Create: `src/control-plane/api/routes/`
- Create: `src/control-plane/services/`
- Create: `src/control-plane/state/`
- Modify: `src/cli/index.ts`
- Test: `tests/control-plane/api-server.test.ts`
- Test: `tests/control-plane/routes.test.ts`

**Approach:**
- Add a local-only API/backend layer rather than letting the browser UI call CLI commands directly.
- Reuse existing runtime services behind explicit application-service boundaries so config/auth/queue/history become structured state instead of CLI transcript parsing.
- Bind only to localhost/same-machine interfaces in v1.
- Model the backend around product capabilities the UI needs: setup readiness, config read/write, auth status and action triggers, detection status, queue status, job list, retry, and wipe action.

**Execution note:** Start with request/response contract tests for the control-plane API before wiring the frontend.

**Patterns to follow:**
- Existing runtime domain objects in `src/core/*`, `src/config/*`, `src/drive/*`, and `src/logging/upload-log.ts`.
- File-backed local persistence already used in `src/state/file-store.ts`.

**Test scenarios:**
- Happy path: local API exposes current config, runtime readiness, and job history on localhost.
- Happy path: API can trigger auth recovery, detection start/stop, retry, and wipe requests through application services.
- Edge case: backend starts while runtime state files already contain active or failed jobs.
- Error path: backend returns actionable failure state when config/auth prerequisites are missing.
- Integration: localhost-only binding is enforced and no remote-network mode is exposed in v1.

**Verification:**
- The browser UI has a stable local backend contract and does not need to scrape terminal output to operate.

---

### U3. Job model and serial background queue refactor

**Goal:** Refactor the runtime so local processing completion and background uploading are separate tracked states, with a one-at-a-time persistent upload queue.

**Requirements:** R11, R12, R13, R16, R17, R18, R19, R20, R24; covers F2, F3 and AE3, AE5

**Dependencies:** U2

**Files:**
- Modify: `src/core/jobs.ts`
- Modify: `src/core/ledger.ts`
- Modify: `src/core/processor.ts`
- Create: `src/control-plane/queue/upload-queue.ts`
- Create: `src/control-plane/services/job-service.ts`
- Modify: `src/drive/workflow.ts`
- Test: `tests/core/processor.test.ts`
- Test: `tests/core/ledger.test.ts`
- Test: `tests/control-plane/upload-queue.test.ts`

**Approach:**
- Extend the job lifecycle so “local ready” and “upload complete” are separate visible states.
- Move upload triggering out of the foreground process path into a persistent serialized executor.
- Persist queue position/execution state locally so restart/relogin does not lose background upload intent.
- Preserve existing deterministic upload/share verification rules, but execute them from the queue worker rather than inline in the ingest flow.
- Ensure new local ingest work is not blocked by queued or active uploads.

**Execution note:** Add characterization coverage around current processor completion/failure behavior before splitting local-ready vs upload-complete states.

**Patterns to follow:**
- Existing ledger/job persistence patterns.
- Existing retry semantics and upload-log synchronization behavior.

**Test scenarios:**
- Covers AE3. Happy path: local processing completes and marks job locally ready before upload completion.
- Covers AE5. Happy path: multiple jobs enter the queue and upload strictly one at a time.
- Edge case: app restart with queued or in-flight jobs resumes queue state safely.
- Error path: queue upload failure marks only the affected job failed while later jobs remain queued.
- Integration: new local ingest can proceed while one queued job uploads in the background.

**Verification:**
- Runtime state makes a clear distinction between local readiness and upload completion, and queue order is durable across process restarts.

---

### U4. Browser UI shell, setup, and configuration flows

**Goal:** Build the same-machine browser UI that handles first-run setup, config editing, auth guidance, and overall operator navigation.

**Requirements:** R3, R5, R6, R8, R11, R23, R25; covers F1, F2 and AE1, AE2

**Dependencies:** U2

**Files:**
- Create: `apps/control-plane-web/`
- Create: `apps/control-plane-web/package.json`
- Create: `apps/control-plane-web/src/`
- Create: `apps/control-plane-web/src/routes/`
- Create: `apps/control-plane-web/src/components/`
- Test: `tests/control-plane/web-setup-flow.test.ts`

**Approach:**
- Build a browser UI focused on first-run bootstrap, configuration, auth state, and operations entrypoints.
- Keep setup and normal operations as one coherent control-plane product, not separate admin tools.
- Use backend-provided readiness facts to drive the UI instead of inventing readiness in the frontend.
- Keep the first-run journey explicit: install status, config, Google auth, service readiness, and ready-to-operate state.

**Execution note:** Start with end-to-end UI flow tests or page-contract tests around setup states before polishing visual details.

**Patterns to follow:**
- Browser UI should mirror the same-machine control-plane product, not the current terminal UX.
- Existing repo has no frontend pattern; the chosen frontend stack should stay small and align with the packaging shell.

**Test scenarios:**
- Covers AE1. Happy path: first-run UI walks through readiness until the product can operate.
- Covers AE2. Happy path: returning operator lands in operations view with detection already active by default.
- Edge case: partially configured app returns the operator to the missing setup step instead of showing a broken main view.
- Error path: auth or service bootstrap failure surfaces a guided recovery path in the UI.
- Integration: UI state derives from backend readiness endpoints rather than hidden local assumptions.

**Verification:**
- An operator can complete setup and reach the daily operations view from the browser UI alone.

---

### U5. Detection control and local processing orchestration

**Goal:** Connect browser controls to media detection, customer selection, and local processing so the UI can drive the real day-to-day loop.

**Requirements:** R9, R10, R11, R12, R13, R16; covers F2 and AE3

**Dependencies:** U2, U3, U4

**Files:**
- Modify: `src/cli/customer-selection.ts`
- Create: `src/control-plane/services/detection-service.ts`
- Create: `src/control-plane/services/process-service.ts`
- Modify: `src/platform/watcher.ts`
- Modify: `src/cli/commands/watch.ts`
- Test: `tests/control-plane/detection-service.test.ts`
- Test: `tests/control-plane/process-service.test.ts`
- Test: `tests/cli/watch-command.test.ts`

**Approach:**
- Replace terminal-only customer selection assumptions with a service boundary that can be satisfied by the browser UI.
- Expose detection on/off state and source-detected events to the UI.
- Keep the current “choose customer before processing” safety gate, but surface it as a browser interaction rather than a terminal prompt.
- Ensure local-ready completion pushes the system back into “ready for next media” without waiting on upload completion.

**Execution note:** Add service-level tests for replacing terminal selection before changing the watcher/process entrypoints.

**Patterns to follow:**
- Existing `watchCommand` / `processCommand` customer-preparation flow.
- Current source-detection pause semantics for zero/multiple sources.

**Test scenarios:**
- Covers AE3. Happy path: source detection plus customer choice leads to local processing and local-ready status.
- Happy path: operator can stop and re-start detection from the UI.
- Edge case: multiple sources still pause and require explicit choice outside the normal happy path.
- Error path: customer-selection cancellation stops processing without creating a misleading local-ready state.
- Integration: UI-driven selection replaces terminal prompt without bypassing the existing safety gate.

**Verification:**
- The browser UI can drive the ingest loop directly while preserving the runtime’s source-selection and customer-selection guarantees.

---

### U6. Job history, retry, and detail interactions

**Goal:** Build the local job list/history and operator interactions for retry and detail inspection.

**Requirements:** R19, R20, R21, R22, R24; covers F4 and AE6

**Dependencies:** U2, U3, U4

**Files:**
- Create: `src/control-plane/services/history-service.ts`
- Create: `apps/control-plane-web/src/routes/jobs/`
- Create: `apps/control-plane-web/src/components/job-list/`
- Modify: `src/cli/commands/retry.ts`
- Test: `tests/control-plane/history-service.test.ts`
- Test: `tests/control-plane/web-job-history.test.ts`
- Test: `tests/cli/retry-command.test.ts`

**Approach:**
- Use the existing ledger/job state as the source for local history rather than inventing a separate history store.
- Present job states in a way that distinguishes local-ready, queued, uploading, uploaded, and failed.
- Bind double-click to immediate retry for failed jobs only.
- Bind right-click to a detail view that surfaces customer, source, local paths, status transitions, and failure context.
- Keep stable job identifiers and timestamps so future cloud sync has clear anchors.

**Patterns to follow:**
- Existing retry command semantics and job ledger.
- Upload log entries as supplemental operator-facing information where useful.

**Test scenarios:**
- Covers AE6. Happy path: failed job double-click triggers immediate retry.
- Covers AE6. Happy path: right-click opens job details rather than retrying.
- Edge case: retry action is disabled or no-op for non-failed statuses.
- Edge case: history view remains coherent across app restart with persisted ledger state.
- Integration: retry triggered from UI updates the same runtime job state used elsewhere.

**Verification:**
- Operators can inspect and recover failed jobs entirely from the job list/history without terminal commands.

---

### U7. Wipe verification and post-local-ready action flow

**Goal:** Add the wipe-eligibility verification and action flow that is unlocked after local files are ready.

**Requirements:** R12, R13, R14, R15; covers F2 and AE4

**Dependencies:** U3, U5

**Files:**
- Create: `src/control-plane/services/wipe-service.ts`
- Modify: `src/core/processor.ts`
- Modify: `src/core/jobs.ts`
- Modify: `src/core/source.ts`
- Test: `tests/control-plane/wipe-service.test.ts`
- Test: `tests/core/processor.test.ts`
- Test: `tests/core/source.test.ts`

**Approach:**
- Add deterministic verification logic that compares source and local files by existence, original name, and file size before wipe is offered.
- Treat wipe eligibility as a separate verified state derived from local-ready jobs.
- Execute wipe only against the inserted media source that was just verified, not against generic mounted volumes.
- Preserve enough audit state to show that wipe was offered and/or executed.

**Execution note:** Start with verification logic tests before wiring destructive media actions.

**Patterns to follow:**
- Existing source fingerprint and local-path persistence patterns.
- Existing safe-state emphasis from the runtime and earlier requirements.

**Test scenarios:**
- Covers AE4. Happy path: exact source/local file-name and size match marks wipe eligible.
- Edge case: one missing local file blocks wipe eligibility.
- Edge case: one mismatched file size blocks wipe eligibility.
- Error path: wipe attempt on a source that is no longer mounted or no longer matches verification context fails safely.
- Integration: wipe becomes available only after local-ready state exists.

**Verification:**
- Wipe can only be triggered from a state that has passed deterministic source-to-local verification.

---

### U8. Login/startup behavior and packaged release flow

**Goal:** Complete the productized install/run shape with auto-open-on-login behavior, startup toggles, and GitHub-friendly packaged release outputs.

**Requirements:** R1, R4, R7, R23; covers F1 and AE2

**Dependencies:** U1, U4

**Files:**
- Modify: `apps/control-plane-shell/`
- Create: `docs/runbooks/standalone-control-plane-install.md`
- Modify: `README.md`
- Create: `.github/workflows/` as needed
- Test: `tests/control-plane/startup-behavior.test.ts`

**Approach:**
- Add startup-on-login defaults with opt-out persisted in product settings.
- Ensure login startup both starts the local runtime and opens the browser UI automatically.
- Define the GitHub release artifact shape for Mac and Windows installers/packages.
- Keep release automation/documentation sufficient for repeatable internal distribution before deeper update/signing hardening.

**Patterns to follow:**
- Product requirements for direct GitHub installation and same-machine browser opening.
- Existing repo documentation style in `docs/runbooks/`.

**Test scenarios:**
- Covers AE2. Happy path: startup-enabled configuration opens the browser UI and starts runtime/detection on login.
- Edge case: startup opt-out disables automatic login launch but still allows manual launch.
- Error path: startup launch with broken backend state routes the operator into recovery/bootstrap instead of silent failure.
- Integration: packaged release artifacts include both platform deliverables expected by install docs.

**Verification:**
- A release can be produced from the repo that matches the intended “download from GitHub and install” operator experience.

---

## System-Wide Impact

- **Interaction graph:** Desktop shell, local backend/API, browser UI, runtime queue, watcher/detection, job ledger, upload log, and OS login/startup services all become part of one productized control-plane path.
- **Error propagation:** Shell bootstrap failures, backend readiness failures, auth failures, queue failures, retry failures, and wipe verification failures must surface as operator-facing recovery states rather than generic process errors.
- **State lifecycle risks:** The system now needs coordinated local state across install/bootstrap, queue execution, detection on/off, local-ready/wipe-eligible transitions, and UI-visible history.
- **API surface parity:** CLI, local API, UI actions, and background services must all operate against the same runtime truths; none can invent alternate job states.
- **Integration coverage:** Tests need to cross the shell/backend/runtime boundary, not only unit-test runtime internals.
- **Unchanged invariants:** Duplicate import detection, customer selection before processing, upload/share verification, and local runtime authority remain unchanged in principle even though new product layers are added.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Shell/framework choice introduces packaging complexity that slows delivery | Keep the shell narrow, choose a launcher-oriented framework, and isolate the runtime as a sidecar/service rather than rewriting it into the shell. |
| Cross-platform promise outpaces current Windows runtime support | Make Windows detection/service work an explicit tracked unit rather than an implied “later” gap. |
| Browser UI and local backend drift away from runtime truth | Route all state-changing actions through application services backed by the existing runtime/ledger. |
| Auto-open-on-login becomes noisy or disruptive | Persist an operator-visible opt-out and distinguish first-run bootstrap launch from normal daily startup. |
| Queue refactor breaks current synchronous upload assumptions | Add characterization tests around existing processor/ledger behavior before splitting local-ready and background-upload states. |
| Wipe action becomes dangerous if verification is too weak | Base wipe strictly on source-to-local name and size verification, and keep wipe unavailable otherwise. |

---

## Documentation / Operational Notes

- Add install/runbook docs specifically for the standalone control plane, separate from the current CLI-centric runbooks.
- Keep operator documentation centered on the browser UI and daily loop, not on terminal commands.
- Document local-only behavior explicitly so users do not assume LAN/cloud access in v1.
- Note the later path to AI assistance and cloud sync, but keep the v1 docs strict about what the product does today.

---

## Sources & References

- **Origin document:** [docs/brainstorms/2026-05-11-standalone-local-control-plane-requirements.md](docs/brainstorms/2026-05-11-standalone-local-control-plane-requirements.md)
- Existing runtime plan: [docs/plans/2026-05-11-001-feat-calendar-customer-drive-workflow-plan.md](docs/plans/2026-05-11-001-feat-calendar-customer-drive-workflow-plan.md)
- Related code: `src/cli/index.ts`
- Related code: `src/core/processor.ts`
- Related code: `src/core/ledger.ts`
- Related code: `src/cli/commands/process.ts`
- Related code: `src/cli/commands/watch.ts`
- Related code: `src/logging/upload-log.ts`
- Tauri sidecars: [Tauri sidecars](https://v2.tauri.app/develop/sidecar/)
- Tauri autostart: [Tauri autostart plugin](https://v2.tauri.app/plugin/autostart/)
- Tauri shell/open external URL: [Tauri shell plugin](https://v2.tauri.app/plugin/shell/)
- Electron login items: [Electron app.setLoginItemSettings](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows)
- Electron open external URL: [Electron shell.openExternal](https://www.electronjs.org/docs/latest/api/shell#shellopenexternalurl-options)
- Node SEA: [Node.js single executable applications](https://nodejs.org/api/single-executable-applications.html)
