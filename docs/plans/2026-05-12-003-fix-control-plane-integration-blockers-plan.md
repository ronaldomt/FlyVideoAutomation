---
title: "fix: Resolve control plane integration blockers"
type: fix
status: active
date: 2026-05-12
origin: docs/reports/2026-05-12-control-plane-integration-blockers-handoff.md
---

# fix: Resolve control plane integration blockers

## Summary

Resolve the next two integration blockers in the standalone control plane: the missing live backend runtime contract behind the localhost API, and the incorrect Tauri frontend asset path that still prevents shell packaging even after the web app builds successfully. This plan turns the current mostly-tested pieces into one coherent integration path: browser UI -> localhost API on the expected port -> resident shell build/package contract.

---

## Problem Frame

The last blocker-fix slice repaired the Vite entrypoint and Rust prerequisite visibility, but the integration report shows the system is still not wired end-to-end.

The failures are now different from the previous plan:

1. The browser/control-plane stack has no reliable **live backend runtime contract**. Direct curls to `127.0.0.1:8787` fail, which means the API server is tested in isolation but is not actually being started as a running local service through a real entrypoint.
2. The Tauri shell still has an **asset-resolution contract bug**. The web app builds, but `tauri build` cannot find `frontendDist`, which means the shell packaging config is still pointing at the wrong path.
3. The frontend/runtime contract is internally inconsistent. The browser app currently targets `http://127.0.0.1` with no `:8787` port, while the validation report expects the API on `127.0.0.1:8787`.

So the repo is no longer blocked by missing tools or a broken Vite root. It is now blocked by **integration seams that were scaffolded and tested separately but not yet composed into one real runtime contract**.

---

## Current Diagnosis

Based on the report and the current repo state:

- `src/control-plane/api/server.ts` exposes routes and a startable HTTP server abstraction, but the repo does not yet show a production entrypoint that composes real services and binds that server to the fixed localhost port used in validation.
- `src/control-plane/runtime/backend-supervisor.ts` supervises a child process and health-checks it, but its current tests still model launching `dist/src/control-plane/api/server.js`, which is not the same as a real composed backend process.
- `apps/control-plane-web/src/app-contract.ts` still points the frontend at `http://127.0.0.1` with no explicit API port, so the browser-side contract does not match the reported runtime expectation.
- `apps/control-plane-shell/src-tauri/tauri.conf.json` sets `frontendDist` to `../control-plane-web/dist`, but from `src-tauri/` that path resolves under `apps/control-plane-shell/` rather than the sibling `apps/control-plane-web/` directory. This matches the observed Tauri error.
- The release preflight now correctly validates web-entrypoint and Rust/Cargo prerequisites, but it does not yet prove that the backend runtime can be launched or that the Tauri asset path resolves to a real dist directory.

---

## Requirements

This plan carries forward only the requirements directly affected by the new integration blockers.

- R1. The standalone product must remain buildable and packageable through a repeatable local and GitHub release path.
- R3. The product must launch a same-machine browser UI that can actually talk to a live localhost backend.
- R5. The product must own its bootstrap/runtime expectations rather than leaving integration seams implicit.
- R7. The product's launcher/runtime behavior must support a real resident local service path.
- R8. The control-plane UI must be able to consume real config/auth/detection/runtime/job state from the local backend.
- R23. The first version remains same-machine only and localhost-bound.

**Acceptance examples in focus:** AE1 standalone install/bootstrap, AE2 auto-start/login behavior, AE6 job/history/details visibility.

---

## Scope Boundaries

### In scope

- Establishing a canonical localhost backend runtime contract for the control plane.
- Aligning frontend API origin expectations with the real backend port.
- Fixing the Tauri `frontendDist` packaging path and related shell-build contract.
- Extending validation so these integration seams are checked directly rather than inferred from isolated tests.

### Deferred for later

- Cloud sync, remote access, or multi-machine orchestration.
- Automatic installation of Node/Rust/system prerequisites from product scripts.
- Deep shell UX enhancements beyond what is required to prove runtime and packaging integration.

### Explicit non-goals

- Replacing React/Vite or Tauri.
- Re-architecting the control-plane domain services.
- Broad product behavior changes unrelated to the current integration failures.

---

## Context & Research

### Relevant code and repo patterns

- `src/control-plane/api/server.ts` already contains the route surface and localhost-only bind guard; the missing piece is the composition/startup entrypoint, not the raw handler abstraction.
- `src/control-plane/services/config-service.ts`, `auth-service.ts`, `detection-service.ts`, and `job-service.ts` already provide the service seams needed to compose a live backend process.
- `src/config/config.ts`, `src/core/ledger.ts`, and `src/state/file-store.ts` already provide the config and persistence path needed for a real backend composition root.
- `src/control-plane/runtime/backend-supervisor.ts` is the correct place to supervise a backend process, but it currently needs a real command/entrypoint contract to supervise.
- `apps/control-plane-web/src/lib/api-client.ts` and `apps/control-plane-web/src/app-contract.ts` define the browser-side origin contract and currently encode the wrong API base URL for the reported integration target.
- `apps/control-plane-shell/src-tauri/tauri.conf.json` is the single source of truth for the shell's Vite dev/build integration and is the most likely cause of the asset-path packaging failure.
- `scripts/release-control-plane.mjs` is already the repo-level preflight surface and should remain the place where integration-level release blockers become visible.

---

## Key Technical Decisions

- Introduce a **real control-plane backend entrypoint** instead of relying on tests and abstractions alone. The next slice should create one canonical server bootstrap path that binds the API to the expected localhost port and composes real services.
- Treat the API origin and port as a **shared contract** across frontend, backend, shell, tests, and docs. The current mismatch between `http://127.0.0.1` and `http://127.0.0.1:8787` should be eliminated rather than patched locally in one layer.
- Fix Tauri packaging by correcting the **path contract**, not by adding workaround copies of frontend assets. The config should point to the real web-app dist location from `src-tauri/`.
- Extend validation to prove **runtime composition and asset resolution**, not just file presence and toolchain readiness.

---

## Open Questions

### Resolved during planning

- Backend symptom classification: this is not primarily a route-handler bug; it is a missing live composition/startup contract.
- Tauri symptom classification: this is not a web-build failure anymore; it is a wrong `frontendDist` resolution from the shell config.
- Fix direction: unify the API origin contract across layers instead of letting the browser, report, and shell each imply different local ports.

### Deferred to implementation

- Whether the backend entrypoint should live under `src/control-plane/api/` or `src/control-plane/runtime/`, as long as there is one canonical launch path.
- Whether the integration validation should become a dedicated smoke script, an expanded release preflight, or both.

---

## Implementation Units

### U1. Establish the live localhost backend runtime contract

**Goal:** Create the real backend entrypoint/composition path that starts the control-plane API on the expected localhost port with actual services wired in.

**Requirements:** R1, R3, R5, R7, R8, R23; supports AE1 and AE2

**Dependencies:** None

**Files:**
- Create: `src/control-plane/runtime/control-plane-backend.ts`
- Modify: `src/control-plane/api/server.ts`
- Modify: `src/control-plane/runtime/backend-supervisor.ts`
- Modify: `src/control-plane/runtime/runtime-health.ts`
- Modify: `src/cli/index.ts`
- Modify: `tests/control-plane/backend-supervisor.test.ts`
- Create: `tests/control-plane/backend-runtime.test.ts`
- Modify: `tests/control-plane/routes-runtime.test.ts`

**Approach:**
- Add one canonical backend bootstrap/composition module that loads config, constructs the real control-plane services, creates the localhost server, and listens on the fixed control-plane port used by validation.
- Point the backend supervisor at this real backend entrypoint rather than a placeholder/test-only command target.
- Keep the bind local-only and explicit so runtime behavior matches the current same-machine product boundary.

**Execution note:** Start with a failing integration-style runtime test that expects the backend contract to bind on the canonical localhost port and serve `/health` before changing supervisor wiring.

**Patterns to follow:**
- `src/control-plane/api/server.ts` already defines the server abstraction and route behavior.
- `src/config/config.ts`, `src/core/ledger.ts`, and `src/state/file-store.ts` already define the composition inputs the backend needs.

**Test scenarios:**
- Happy path: the backend entrypoint composes real services and starts a localhost-only API server on the canonical control-plane port.
- Happy path: `/health`, `/api/readiness`, `/api/jobs`, and runtime/config/auth/detection routes respond through the live process when dependencies are configured.
- Error path: invalid config prevents backend startup with a clear recoverable error rather than a silent missing server.
- Integration: backend supervisor launches the real backend entrypoint and can observe it becoming healthy.

**Verification:**
- Direct localhost requests to the control-plane API succeed through a real running backend process, not just through isolated route tests.

---

### U2. Unify frontend, shell, and tests around one API/asset contract

**Goal:** Remove the frontend origin mismatch and fix the Tauri asset path so browser, shell, and packaging all point at the same real integration targets.

**Requirements:** R1, R3, R5, R8, R23; supports AE1 and AE6

**Dependencies:** U1

**Files:**
- Modify: `apps/control-plane-web/src/app-contract.ts`
- Modify: `apps/control-plane-web/src/lib/api-client.ts`
- Modify: `apps/control-plane-shell/src-tauri/tauri.conf.json`
- Modify: `apps/control-plane-shell/src-tauri/src/lib.rs`
- Modify: `tests/control-plane/web-shell.test.ts`
- Modify: `tests/control-plane/web-app.test.ts`
- Modify: `tests/control-plane/release-contract.test.ts`
- Create: `tests/control-plane/tauri-config-contract.test.ts`

**Approach:**
- Promote the localhost API origin, including port, into a single consistent contract used by the browser UI, shell launcher metadata, and test suite.
- Correct the Tauri `frontendDist` path so it resolves to the actual `apps/control-plane-web/dist` directory from the `src-tauri/` working directory.
- Make tests assert the real integration contract rather than permissive localhost-only assumptions that hide the port mismatch.

**Patterns to follow:**
- `apps/control-plane-web/src/app-contract.ts` is already the right place for browser-visible runtime constants.
- `apps/control-plane-shell/src-tauri/tauri.conf.json` is already the right place for frontend dev/build integration configuration.

**Test scenarios:**
- Happy path: the browser app targets the canonical localhost API origin including the real control-plane port.
- Happy path: Tauri config resolves `frontendDist` to the built web-app output directory.
- Error path: release/shell contract tests fail if the API origin port drifts or the Tauri asset path regresses.
- Integration: the shell metadata and browser contract describe the same backend origin.

**Verification:**
- The frontend fetch contract and the shell packaging contract stop disagreeing about where the backend and frontend artifacts live.

---

### U3. Add end-to-end integration preflight for backend reachability and shell packaging inputs

**Goal:** Make the next validation pass catch these integration seams directly through repo-side smoke checks and updated docs.

**Requirements:** R1, R3, R5, R7, R8; supports AE1 and AE2

**Dependencies:** U1, U2

**Files:**
- Modify: `scripts/release-control-plane.mjs`
- Create: `scripts/check-control-plane-integration.mjs`
- Modify: `README.md`
- Modify: `docs/runbooks/standalone-control-plane-install.md`
- Modify: `docs/releases/control-plane-release-checklist.md`
- Modify: `tests/control-plane/release-contract.test.ts`
- Create: `tests/control-plane/integration-preflight.test.ts`

**Approach:**
- Extend repo validation beyond file/toolchain checks so it can verify backend reachability assumptions and key shell/web integration inputs.
- Keep the preflight layered: backend contract, browser/API contract, then Tauri packaging contract.
- Update docs so the local validation order reflects the actual new system shape rather than the earlier blocker set.

**Patterns to follow:**
- `scripts/release-control-plane.mjs` is already the deterministic repo preflight surface.
- Existing release/runbook docs already describe the operator/developer validation sequence and should remain the canonical written contract.

**Test scenarios:**
- Happy path: integration preflight confirms canonical backend origin, expected shell/web inputs, and release-contract metadata.
- Error path: missing live backend entrypoint or unreachable health endpoint produces an explicit integration failure reason.
- Error path: broken Tauri frontendDist contract fails the preflight before a costly packaging attempt.
- Integration: docs and tests stay aligned on the same backend port, validation order, and shell/web contract.

**Verification:**
- A contributor can run one documented validation path and immediately see whether the control plane is failing at backend startup, browser/API contract, or shell asset packaging.

---

## Sequencing

1. **U1 first** because there is no trustworthy integration story until the backend can actually start on the expected localhost port.
2. **U2 next** because the frontend and shell contracts must then be aligned to that real runtime.
3. **U3 last** to lock the repaired runtime/asset contract into preflight checks and docs.

---

## Risks and Mitigations

- **Risk: backend entrypoint work turns into a broad domain-service rewrite.** Mitigation: keep U1 focused on composition/bootstrap only; reuse existing services and route handlers.
- **Risk: port/origin constants drift again across layers.** Mitigation: centralize the contract and add explicit tests for it.
- **Risk: packaging checks become slow or flaky.** Mitigation: keep preflight mostly structural and local-health-based, not a full packaged-app execution loop.

---

## Validation Checklist

- The plan addresses the three concrete report findings: unreachable localhost API, wrong Tauri asset path, and frontend/backend contract ambiguity.
- All file references are repo-relative.
- Each implementation unit includes explicit test file paths and scenarios.
- The plan stays focused on integration wiring rather than re-opening broader productization scope.
