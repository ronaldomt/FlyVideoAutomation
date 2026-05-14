---
title: "feat: Productize standalone control plane"
type: feat
status: active
date: 2026-05-12
origin: docs/plans/2026-05-11-002-feat-standalone-local-control-plane-plan.md
---

# feat: Productize standalone control plane

## Summary

Finish the standalone control plane by binding the shell scaffold to a real packaged launcher, wiring the browser UI to live localhost APIs, supervising the runtime at login, and shipping repeatable Mac/Windows release artifacts. This follow-on plan assumes the first slice already landed the bootstrap decision logic, local API skeleton, queue foundation, `local_ready`/`queued` states, and operator-service scaffolds.

---

## Problem Frame

The repo now has the right foundations for a standalone product, but it is still not a real operator-installable application. The current shell is only a TypeScript scaffold, the browser UI is static, the detection/runtime controls are not yet wired through the control plane, and packaging/startup behavior is still a runbook rather than a shipped product surface.

That leaves an uncomfortable middle state: the deterministic backend is moving toward the right product shape, but the operator-facing entrypoint still behaves like a developer prototype. This plan closes that gap by turning the current scaffolds into a packaged resident launcher plus a live same-machine browser app that can actually start, supervise, and operate the workflow.

---

## Current Baseline

The following foundations already exist and should be treated as the starting point for this plan rather than re-designed:

- `apps/control-plane-shell/` contains first-run vs normal vs recovery launch-decision logic.
- `apps/control-plane-web/` contains the initial same-machine UI contract and static screen scaffold.
- `src/control-plane/api/server.ts` exposes localhost-only health, readiness, jobs, job details, and retry enqueue routes.
- `src/control-plane/queue/upload-queue.ts` provides serial upload queuing.
- `src/control-plane/services/job-service.ts` and `src/control-plane/services/wipe-service.ts` provide history/detail/readiness and deterministic local verification seams.
- `src/core/jobs.ts` now includes `local_ready` and `queued` states.
- `docs/runbooks/standalone-control-plane-install.md` captures the intended packaged behavior, but release hardening is still deferred.

---

## Requirements

This plan does not introduce a new product direction. It completes the still-open parts of the prior standalone-control-plane requirements and plan.

### Carry-forward requirements in focus

- R1-R7. The product must be installable from GitHub as a standalone local product, launch a same-machine browser UI, and manage startup/runtime behavior on Mac and Windows.
- R8-R11. The UI must own setup, auth recovery, configuration, detection controls, and the daily operator loop.
- R12-R18. The control plane must preserve the `local_ready` safety boundary and serial background upload behavior while allowing repeated local ingest.
- R19-R24. The UI must expose live job state, history, retry/details interactions, and remain same-machine/local-only while preserving a future cloud-sync path.
- R25. AI remains out of scope for this slice.

**Acceptance examples carried forward:** AE2 auto-start/login behavior, AE3 local-ready loop, AE5 serial background queue, AE6 history retry/details.

---

## Scope Boundaries

### In scope

- Real shell framework binding for the packaged launcher.
- Live browser UI implementation replacing the static scaffold.
- Localhost API expansion for config, auth, detection, run/queue state, and operator actions.
- Runtime supervision and login-start behavior.
- Release packaging and signing/notarization integration points for GitHub-distributed installers.
- Platform-aware UX for Mac and Windows, including explicit handling when a capability is not yet implemented on one platform.

### Deferred for later

- AI assistance inside the control plane.
- Cloud sync, hosted backend, or multi-machine coordination.
- Auto-update infrastructure.
- Rich customer communication features such as WhatsApp.
- Any redesign of the deterministic ledger, upload semantics, or customer-folder rules beyond the API/UI wiring needed to expose them.

### Explicit non-goals

- Replacing the deterministic runtime with a browser-owned workflow engine.
- Turning the packaged shell into a primary embedded desktop-window application.
- Parallel background uploads.

---

## Context & Research

### Relevant code and repo patterns

- `apps/control-plane-shell/src/bootstrap.ts` already defines the launch-state contract (`bootstrap`, `normal`, `recover`) and should remain the decision seam even after a real shell framework is introduced.
- `src/control-plane/api/server.ts` currently proves the localhost-only boundary and should stay the entrypoint for all UI traffic.
- `src/control-plane/services/job-service.ts` and `src/control-plane/services/wipe-service.ts` are the right place for operator-safe application logic; avoid pushing those rules into UI code.
- `src/core/processor.ts`, `src/core/ledger.ts`, `src/core/jobs.ts`, `src/cli/commands/watch.ts`, and `src/cli/commands/process.ts` remain the current runtime authority and should be lifted behind service adapters, not replaced with CLI-output parsing.
- `src/platform/mac/` contains the current real detection path; `src/platform/windows/source-detector.placeholder.ts` means Windows capability truth must be surfaced honestly in the UI until parity exists.
- `tests/control-plane/` already exists and should remain the home for shell, API, queue, UI-contract, and wipe tests.

### Institutional learnings

- The user wants a product that opens directly, starts on login, opens the browser UI automatically, and removes terminal dependence during normal operation.
- Risky workflow truth must remain deterministic. The control plane can guide and orchestrate, but it cannot invent job truth, wipe truth, or upload truth.
- The product should be usable without AI and without any existing Codex/Claude environment.

### External references

- Tauri v2 documents sidecar-style packaging, autostart, capabilities, and platform distribution, which fits the small resident launcher + browser-first UI shape better than a full desktop-window product: [Tauri autostart](https://v2.tauri.app/plugin/autostart/), [Tauri capabilities](https://v2.tauri.app/security/capabilities/), [Tauri distribute](https://v2.tauri.app/distribute/).
- Node.js documents `node:child_process.spawn()` and detached/background process behavior, which is relevant for supervising the packaged backend runtime from a launcher process: [Node.js child_process](https://nodejs.org/api/child_process.html).
- Vite remains a current lightweight path for building a fast local web UI bundle: [Vite guide](https://vite.dev/guide/).
- React remains a current mainstream choice for stateful operator UIs, and Create React App is explicitly deprecated, which matters for scaffolding decisions: [React installation](https://react.dev/learn/installation), [React quick start](https://react.dev/learn).
- Playwright remains the current official path for end-to-end browser testing across Mac and Windows and is a good fit for the operator-loop smoke tests this slice needs: [Playwright introduction](https://playwright.dev/docs/intro), [Playwright running tests](https://playwright.dev/docs/running-tests).

---

## Key Technical Decisions

- Resolve the shell framework choice now: use **Tauri v2** for the packaged launcher. This matches the product shape better than Electron because the shell is intentionally narrow, browser-first, and startup-focused rather than a large embedded-window app.
- Treat the launcher as a **resident supervisor**, not just a one-shot opener. In v1 the Tauri app should stay alive in the background, ensure the local backend is running, and reopen the browser UI on demand. This avoids a more complex separate OS-daemon installation matrix while still satisfying the "managed local services" intent.
- Package the current Node runtime as a **supervised sidecar/backend process** rather than rewriting the runtime in Rust or shelling out to the existing CLI text interface. The shell may spawn the backend, but the browser UI must talk to typed localhost APIs.
- Build the browser app as a **real stateful frontend** rather than extending the current static HTML contract. The UI now needs polling/live refresh, detection toggles, job actions, setup flows, context menus, and job-detail state; a component-based frontend is the right level of abstraction.
- Use **React + Vite + TypeScript** for the browser app. This is an inference from the needed interaction complexity plus the lack of any existing frontend stack; it is preferable to inventing a custom DOM-state system on top of the static scaffold.
- Keep the product **same-machine and localhost-only** even after the UI becomes richer. The launcher opens a local URL, the API binds only to loopback, and no remote UI support is added.
- Make platform capability truth explicit. If Windows detection parity is not fully implemented during this slice, the product must present that state directly instead of pretending the workflow is fully symmetric.

---

## Open Questions

### Resolved during planning

- Shell binding: move forward with Tauri v2 rather than leaving the shell framework undecided.
- Runtime model: use a resident launcher supervising a backend sidecar instead of installing a fully separate OS service in v1.
- Frontend model: replace the static scaffold with a real React/Vite app instead of continuing with plain static HTML.

### Deferred to implementation

- Whether the backend sidecar should be launched as a pure Node runtime bundle or a SEA/bundled executable per platform.
- Whether browser auto-open on login should be rate-limited when the operator logs in multiple times quickly or the app restarts after a crash.
- The exact Windows detection parity path; this plan requires truthful UX and API wiring either way, but implementation must decide whether parity lands in this slice or remains preview-gated.

---

## Alternative Approaches Considered

- **Electron launcher**: technically viable and friendlier to a pure JavaScript stack, but heavier than needed for a browser-first control plane and less aligned with the user's "small local app" preference.
- **Separate platform services plus a thin opener app**: gives very strong OS-native service control, but adds avoidable complexity across LaunchAgents, Windows services/tasks, and installer scripts before the product even has a live operator UI.
- **Keep extending the static web scaffold**: would reduce near-term dependency churn, but would produce brittle custom UI state management just when the product needs richer interactions, details panels, setup state, and queue visibility.

---

## Output Structure

    apps/
      control-plane-shell/
        package.json
        src/
        src-tauri/
      control-plane-web/
        package.json
        vite.config.ts
        src/
        public/
    src/
      control-plane/
        api/
        services/
        runtime/
        state/
      platform/
        mac/
        windows/
    tests/
      control-plane/
      platform/
    docs/
      runbooks/
      releases/

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```mermaid
flowchart TD
  A["Tauri launcher starts on manual open or login"] --> B["Launcher checks install/bootstrap state"]
  B --> C["Launcher ensures backend sidecar is healthy"]
  C --> D["Launcher opens localhost browser UI"]
  D --> E["React/Vite app calls localhost API"]
  E --> F["Control-plane services expose config, auth, detection, queue, jobs"]
  F --> G["Deterministic runtime and ledger"]
  G --> H["Serial upload queue"]
  G --> I["Wipe verification"]
```

```mermaid
flowchart TB
  U1["U1 Tauri shell binding and supervisor"] --> U2["U2 Runtime supervision and login-start"]
  U1 --> U3["U3 Live frontend implementation"]
  U3 --> U4["U4 API expansion and runtime wiring"]
  U4 --> U5["U5 Detection controls and operator loop"]
  U1 --> U6["U6 Release packaging and signing hardening"]
  U3 --> U6
  U4 --> U6
```

---

## Implementation Units

### U1. Bind the shell scaffold to a real Tauri launcher

**Goal:** Turn the current shell scaffold into a packaged launcher that can own bootstrap state, run as a small resident app, and open the browser UI.

**Requirements:** R1-R7, R23; covers AE2

**Dependencies:** None

**Files:**
- Modify: `apps/control-plane-shell/package.json`
- Create: `apps/control-plane-shell/src-tauri/`
- Create: `apps/control-plane-shell/src-tauri/Cargo.toml`
- Create: `apps/control-plane-shell/src-tauri/tauri.conf.json`
- Create: `apps/control-plane-shell/src-tauri/src/lib.rs`
- Create: `apps/control-plane-shell/src-tauri/src/main.rs`
- Modify: `apps/control-plane-shell/src/bootstrap.ts`
- Modify: `apps/control-plane-shell/README.md`
- Test: `tests/control-plane/shell-launcher.test.ts`

**Approach:**
- Convert the current placeholder shell package into a real Tauri launcher project.
- Keep the existing bootstrap decision contract intact, but let the Tauri layer own app startup, single-instance handling, and browser opening.
- Add an explicit shell-side state store for install/bootstrap completion, launcher health, and last recovery reason.
- Ensure the launcher can remain resident after opening the browser so runtime supervision does not depend on the tab staying open.

**Patterns to follow:**
- Preserve `apps/control-plane-shell/src/bootstrap.ts` as the product-level launch-policy seam.
- Preserve the localhost-only boundary already established in `src/control-plane/api/server.ts`.

**Test scenarios:**
- Happy path: configured install starts the launcher, keeps a resident process, and opens the browser UI.
- Happy path: first run enters bootstrap mode and still opens the UI.
- Edge case: second launcher invocation focuses/reuses the existing app rather than starting duplicate supervisors.
- Error path: missing backend artifact yields recovery mode with a visible bootstrap/repair reason.

**Verification:**
- A packaged launcher exists and can distinguish first run, normal run, and recoverable broken run without terminal help.

---

### U2. Add runtime supervision and login-start behavior

**Goal:** Make the packaged launcher actually manage the backend process and login-start behavior instead of only documenting those expectations.

**Requirements:** R5-R9, R23; covers AE2

**Dependencies:** U1

**Files:**
- Create: `src/control-plane/runtime/backend-supervisor.ts`
- Create: `src/control-plane/runtime/runtime-health.ts`
- Create: `src/control-plane/runtime/runtime-state.ts`
- Modify: `apps/control-plane-shell/src-tauri/src/lib.rs`
- Modify: `apps/control-plane-shell/src-tauri/tauri.conf.json`
- Modify: `apps/control-plane-shell/src/bootstrap.ts`
- Test: `tests/control-plane/backend-supervisor.test.ts`
- Test: `tests/control-plane/login-start.test.ts`
- Test: `tests/platform/mac/login-start.test.ts`
- Test: `tests/platform/windows/login-start.test.ts`

**Approach:**
- Introduce a backend supervisor that starts, health-checks, restarts, and stops the local control-plane backend sidecar.
- Use Tauri autostart for login behavior, with default-enabled state and UI-visible opt-out.
- Separate launcher startup from browser visibility so the app can keep detection/upload alive even when the browser closes.
- Add explicit health and crash-recovery signals that the UI can surface instead of leaving operator failures hidden.

**Patterns to follow:**
- Localhost health semantics already present in `/health`.
- Existing launch-decision contract in `apps/control-plane-shell/src/bootstrap.ts`.

**Test scenarios:**
- Happy path: login start launches the supervisor, backend becomes healthy, and browser opens automatically.
- Happy path: operator disables auto-start and the next login does not reopen the app automatically.
- Edge case: backend crash triggers supervised restart without corrupting queued jobs.
- Error path: repeated health-check failure transitions the launcher into recover mode with a surfaced reason.
- Platform contract: Mac and Windows startup adapters both persist the same product-level setting shape even if underlying mechanisms differ.

**Verification:**
- The launcher truly owns startup and backend liveness instead of deferring that responsibility to manual scripts.

---

### U3. Replace the static web scaffold with a live operator UI

**Goal:** Ship a real same-machine browser app for setup, detection control, queue visibility, job history, retry, details, and settings.

**Requirements:** R3, R6, R8-R11, R19-R24; covers AE3, AE5, AE6

**Dependencies:** U1

**Files:**
- Modify: `apps/control-plane-web/package.json`
- Create: `apps/control-plane-web/vite.config.ts`
- Create: `apps/control-plane-web/src/main.tsx`
- Create: `apps/control-plane-web/src/App.tsx`
- Create: `apps/control-plane-web/src/components/`
- Create: `apps/control-plane-web/src/screens/`
- Create: `apps/control-plane-web/src/lib/api-client.ts`
- Modify: `apps/control-plane-web/src/app-contract.ts`
- Replace: `apps/control-plane-web/src/index.html`
- Test: `tests/control-plane/web-app.test.tsx`
- Test: `tests/control-plane/job-history-ui.test.tsx`
- Test: `tests/control-plane/operator-loop.spec.ts`

**Approach:**
- Replace the static scaffold with a component-based UI that consumes typed localhost APIs.
- Keep the screen model aligned to the product requirements: setup/auth/config, detection/runtime status, live queue/current jobs, history/details, settings.
- Support the operator interactions already committed in the requirements: double-click retry for failed jobs and right-click details.
- Keep the app browser-first and same-machine only; no auth wall for the app itself.

**Patterns to follow:**
- The static UI contract in `apps/control-plane-web/src/app-contract.ts` is the starting vocabulary, not throwaway text.
- Existing Vitest pattern in `tests/control-plane/web-shell.test.ts` should evolve into component tests rather than being abandoned.

**Test scenarios:**
- Happy path: setup screen shows readiness/auth/config state and transitions into the daily operations screen once ready.
- Happy path: job history renders `local_ready`, `queued`, `uploading`, `uploaded`, and failure states with clear operator labels.
- Happy path: double-clicking a failed job retries immediately; right-clicking opens details.
- Edge case: backend unreachable shows a recoverable local-service-down state rather than a blank page.
- Integration: browser smoke test covers open app, see detection state, see queue/history, retry a failed job.

**Verification:**
- The browser UI becomes a real operator console instead of a static contract page.

---

### U4. Expand the localhost API and service layer for live control-plane operations

**Goal:** Expose the missing control-plane routes and service adapters needed by the live UI and launcher.

**Requirements:** R5-R12, R17-R24; covers AE3, AE5, AE6

**Dependencies:** U2, U3

**Files:**
- Modify: `src/control-plane/api/server.ts`
- Create: `src/control-plane/api/routes/config-routes.ts`
- Create: `src/control-plane/api/routes/auth-routes.ts`
- Create: `src/control-plane/api/routes/detection-routes.ts`
- Create: `src/control-plane/api/routes/runtime-routes.ts`
- Create: `src/control-plane/services/config-service.ts`
- Create: `src/control-plane/services/auth-service.ts`
- Create: `src/control-plane/services/detection-service.ts`
- Modify: `src/control-plane/services/job-service.ts`
- Modify: `src/control-plane/queue/upload-queue.ts`
- Modify: `src/cli/index.ts`
- Test: `tests/control-plane/routes-config.test.ts`
- Test: `tests/control-plane/routes-detection.test.ts`
- Test: `tests/control-plane/routes-runtime.test.ts`

**Approach:**
- Expand the API from proof-of-concept routes into a real control-plane surface: config get/update, auth state/action, detection status/toggle, runtime status, queue status, active jobs, and details.
- Reuse current runtime modules behind typed services instead of spawning the CLI and scraping stdout.
- Add stable response shapes that preserve future cloud-sync compatibility: durable job ids, timestamps, normalized statuses, and explicit capability flags.
- Keep write actions deterministic and narrow: toggles, retry, setup actions, browser-open safe actions.

**Patterns to follow:**
- The current localhost-only `createControlPlaneServer` contract.
- Existing ledger-backed job read paths in `JobService`.
- Existing queue semantics in `UploadQueue`.

**Test scenarios:**
- Happy path: config/auth/detection/runtime routes return structured state that the UI can render directly.
- Happy path: toggling detection updates persisted operator settings and runtime state.
- Edge case: unsupported platform capability is returned explicitly with a reason rather than masked as generic failure.
- Error path: invalid config update returns actionable validation errors.
- Integration: retry route keeps using queue semantics and never bypasses the serial upload discipline.

**Verification:**
- The browser UI and launcher can operate the product through typed APIs without shelling out to CLI transcript parsing.

---

### U5. Wire detection controls and the local operator loop into the runtime

**Goal:** Connect the control plane to the real media-detection and processing loop so the operator can run jobs from the UI while preserving the local-ready/upload-queue boundary.

**Requirements:** R9-R18; covers AE3, AE5

**Dependencies:** U4

**Files:**
- Create: `src/control-plane/services/operator-loop-service.ts`
- Modify: `src/control-plane/services/detection-service.ts`
- Modify: `src/core/processor.ts`
- Modify: `src/cli/commands/watch.ts`
- Modify: `src/cli/commands/process.ts`
- Modify: `src/platform/mac/source-detector.ts`
- Modify: `src/platform/windows/source-detector.placeholder.ts`
- Test: `tests/control-plane/operator-loop-service.test.ts`
- Test: `tests/control-plane/detection-service.test.ts`
- Test: `tests/platform/mac/source-detector-control.test.ts`
- Test: `tests/platform/windows/source-detector-capability.test.ts`

**Approach:**
- Add a UI-safe orchestration service that can start/stop detection, surface inserted-media state, request customer selection data, trigger processing, and publish job progress.
- Preserve the current deterministic runtime decisions around local copy, screenshot extraction, ledger writes, and background queue entry.
- Make the "safe to remove" and optional wipe moments explicit UI states derived from real runtime verification.
- Surface Windows capability honestly: if detection parity is still incomplete, return a clear capability state and prevent false-positive operator actions.

**Patterns to follow:**
- Existing watcher/processor flow in `src/cli/commands/watch.ts` and `src/core/processor.ts`.
- Existing deterministic local verification in `WipeService`.

**Test scenarios:**
- Happy path: detection enabled, media inserted, customer chosen, job reaches `local_ready`, upload queues behind it, and the UI can start another local run.
- Happy path: wipe eligibility is offered only after deterministic verification passes.
- Edge case: detection stopped by operator prevents accidental auto-processing.
- Edge case: upload queue busy does not block a new local processing cycle.
- Platform contract: Windows path returns either a functioning detector or an explicit unsupported state, never a silent no-op.

**Verification:**
- The operator can actually run the required ingest loop from the UI while the backend preserves the current safety and queue guarantees.

---

### U6. Harden packaging, signing, and release verification for GitHub distribution

**Goal:** Turn the launcher/backend/web bundle into repeatable GitHub release artifacts with explicit signing/notarization hooks and smoke verification.

**Requirements:** R1-R7, R23; supports AE2 and overall installability

**Dependencies:** U1-U5

**Files:**
- Create: `apps/control-plane-shell/src-tauri/icons/`
- Create: `scripts/release-control-plane.*`
- Create: `.github/workflows/release-control-plane.yml`
- Create: `docs/releases/control-plane-release-checklist.md`
- Modify: `docs/runbooks/standalone-control-plane-install.md`
- Modify: `README.md`
- Test: `tests/control-plane/release-contract.test.ts`
- Test: `tests/control-plane/installer-smoke.spec.ts`

**Approach:**
- Add deterministic build/release scripts that produce GitHub-distributable artifacts for Mac and Windows from the new shell/web/backend packaging layout.
- Wire signing/notarization configuration points into the build, even when the actual certificates/secrets are environment-provided and may not exist in every local developer machine.
- Add a release checklist and installer smoke path so packaging stops being "best effort" and becomes a product contract.
- Keep installer verification same-machine and operator-focused: install, launch, bootstrap, login restart, open browser UI, detect backend health.

**Patterns to follow:**
- Existing runbook contract in `docs/runbooks/standalone-control-plane-install.md`.
- Tauri distribution/signing guidance from the official docs.

**Test scenarios:**
- Happy path: build pipeline emits versioned Mac and Windows artifacts with the expected launcher/web/backend payload.
- Happy path: installer smoke test verifies app launch, browser open, localhost backend health, and persisted startup preference.
- Edge case: missing signing secrets still yields a clearly labeled unsigned/dev build path instead of a broken release pipeline.
- Error path: release packaging fails fast when required artifacts or metadata are missing.

**Verification:**
- The product can be built into real GitHub release artifacts and verified with a repeatable install smoke flow.

---

## Sequencing

1. **U1 first** to lock the shell framework and app boundary.
2. **U2 next** so the launcher actually owns startup and backend liveness.
3. **U3 and U4 together** to replace the static UI with a live local control plane.
4. **U5 after U4** to connect the UI actions to real detection and processing.
5. **U6 last** once the launcher, backend, and browser surfaces are all real enough to package and smoke-test.

---

## Risks and Mitigations

- **Risk: shell-framework churn delays the product.** Mitigation: resolve Tauri now and treat the shell as intentionally narrow.
- **Risk: browser UI grows faster than the API contract.** Mitigation: make U4 own typed route expansion before building UI-only workarounds.
- **Risk: launcher supervision hides backend failures.** Mitigation: explicit health states, restart limits, and surfaced recovery reasons.
- **Risk: Windows support is overstated while detection remains incomplete.** Mitigation: make capability truth explicit in API and UI, and gate unsupported operations cleanly.
- **Risk: packaging/signing becomes blocked on external certificates.** Mitigation: land build/release structure and smoke verification independently from secret ownership, while keeping signing hooks first-class.

---

## Validation Checklist

- Remaining standalone-control-plane gaps from the implementation report are each mapped to at least one implementation unit.
- Current foundations are treated as existing assets, not re-planned from zero.
- All file references are repo-relative.
- Each feature-bearing unit includes explicit test file paths and enumerated test scenarios.
- The plan preserves the deterministic runtime boundary and same-machine browser-product direction.
