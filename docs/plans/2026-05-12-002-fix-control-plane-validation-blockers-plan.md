---
title: "fix: Resolve control plane validation blockers"
type: fix
status: active
date: 2026-05-12
origin: docs/plans/2026-05-12-001-feat-standalone-control-plane-productization-plan.md
---

# fix: Resolve control plane validation blockers

## Summary

Resolve the two post-implementation blockers that prevent the standalone control plane from validating cleanly: the Vite web app entrypoint/layout mismatch and the missing local Rust-toolchain prerequisite handling for the Tauri shell. This plan keeps the product direction unchanged and focuses on making the current repo build/dev/release path truthful, reproducible, and locally diagnosable.

---

## Problem Frame

The last implementation slice landed substantial standalone-control-plane functionality, but validation exposed two concrete blockers:

1. `apps/control-plane-web` is structured in a way that conflicts with the current Vite root assumptions, so `vite build` cannot resolve `index.html` and the dev server returns `404` on `/`.
2. `apps/control-plane-shell` now contains a real Tauri project, but local validation currently fails late because `cargo` is missing and the repo does not yet surface that prerequisite as an explicit preflight contract.

The first blocker is a repo logic/layout problem and should be fixed in code. The second is primarily an environment prerequisite, but the repo should make that prerequisite obvious and fail early with actionable guidance rather than leaving it implicit behind a later `tauri build` failure.

---

## Current Validation Findings

- Root control-plane tests passed.
- Root TypeScript build passed.
- Release contract script passed.
- Local backend API starts successfully on `127.0.0.1:8787`.
- `apps/control-plane-web` build fails with `Could not resolve entry module index.html`.
- `apps/control-plane-web` dev server starts, but `http://127.0.0.1:5173` returns `404`.
- `apps/control-plane-shell` build is blocked by missing local Rust toolchain (`cargo` not installed).

---

## Requirements

This plan is a follow-on validation fix, so it carries forward only the requirements directly affected by the current blockers.

- R1. The standalone product must remain GitHub-distributable and buildable through a repeatable release path.
- R3. The product must launch a same-machine browser UI as its main interface.
- R4. The product must support both Mac and Windows, including truthful prerequisite handling for packaged builds.
- R5. The product must own bootstrap/prerequisite expectations for the local product surface rather than relying on hidden developer knowledge.
- R8. The control-plane UI stack must be runnable and buildable locally through the repo contract.
- R23. The first version remains same-machine only and localhost-bound.

**Acceptance examples in focus:** AE1 standalone install/bootstrap, AE2 auto-start/login behavior, AE6 history/details UI visibility.

---

## Scope Boundaries

### In scope

- Fixing the `apps/control-plane-web` entrypoint/root mismatch so Vite dev/build work from the repo as currently wired.
- Making the Tauri shell prerequisite contract explicit in repo-side validation, scripts, and docs.
- Updating tests and release-validation surfaces so these failures are caught earlier next time.

### Deferred for later

- Installing Rust automatically from the product or repo scripts.
- Any redesign of the control-plane UI architecture beyond what is needed to repair the Vite entrypoint contract.
- Packaging/signing feature expansion beyond prerequisite and validation clarity.

### Explicit non-goals

- Changing the chosen frontend stack away from React/Vite.
- Reversing the Tauri shell direction.
- Introducing remote or multi-machine UI behavior.

---

## Context & Research

### Relevant code and repo patterns

- `apps/control-plane-web/vite.config.ts` currently uses the default Vite root (`process.cwd()`), which expects `index.html` at the app root.
- `apps/control-plane-web/src/index.html` exists under `src/`, which matches the observed `vite build` and `vite dev` failures.
- `apps/control-plane-shell/src-tauri/tauri.conf.json` points `beforeDevCommand` and `beforeBuildCommand` at the web app scripts and expects a working `frontendDist` from `apps/control-plane-web/dist`.
- `scripts/release-control-plane.mjs` currently checks for file presence and metadata only; it does not surface missing Rust prerequisites or broken web entrypoint layout.
- `tests/control-plane/web-shell.test.ts` still reads `apps/control-plane-web/src/index.html`, so the test contract is currently aligned with the broken layout rather than the intended Vite root behavior.
- `README.md`, `docs/runbooks/standalone-control-plane-install.md`, and `docs/releases/control-plane-release-checklist.md` already act as user/developer validation surfaces and should carry the corrected contract.

### External references

- Vite documents that `index.html` is the application entrypoint and lives at the project root unless a different `root` is explicitly configured: [Vite guide](https://vite.dev/guide/), [Vite shared `root` option](https://vite.dev/config/shared-options/).
- Tauri's Vite guidance assumes a working frontend dev server/dist contract and uses `beforeDevCommand`, `beforeBuildCommand`, `devUrl`, and `frontendDist` as the integration seam: [Tauri + Vite guide](https://v2.tauri.app/start/frontend/vite/).

---

## Key Technical Decisions

- Fix the web app by **aligning the file layout to Vite defaults**, not by layering on a custom root override. Moving `index.html` to `apps/control-plane-web/` keeps the app conventional and makes the Tauri integration easier to reason about.
- Treat missing Rust as a **repo-visible prerequisite**, not a mysterious build failure. The repo should not attempt to install Rust automatically in this slice, but it should detect and explain the requirement before a developer hits a late `tauri build` error.
- Strengthen the validation contract at the **repo boundary**, not only in CI. Local contributors should be able to run one predictable validation path and immediately learn whether the web app layout or Tauri prerequisites are broken.

---

## Open Questions

### Resolved during planning

- Web fix direction: prefer moving `index.html` to the app root over reconfiguring Vite around a `src/` root.
- Rust handling: document and validate the prerequisite rather than trying to auto-install toolchains from repo scripts.

### Deferred to implementation

- Whether the prerequisite check should live inside the existing release-contract script, a new dedicated control-plane preflight script, or both.
- Whether the root `npm run doctor` surface should eventually grow a dedicated control-plane packaging/prerequisite mode.

---

## Implementation Units

### U1. Repair the control-plane web root and entrypoint contract

**Goal:** Make the React/Vite web app build and serve correctly from `apps/control-plane-web` using the conventional Vite project-root entrypoint.

**Requirements:** R1, R3, R8, R23; supports AE1 and AE6

**Dependencies:** None

**Files:**
- Create: `apps/control-plane-web/index.html`
- Modify: `apps/control-plane-web/vite.config.ts`
- Modify: `apps/control-plane-web/package.json`
- Modify: `apps/control-plane-web/README.md`
- Modify: `apps/control-plane-web/src/main.tsx`
- Modify: `tests/control-plane/web-shell.test.ts`
- Modify: `tests/control-plane/web-app.test.ts`

**Approach:**
- Move the HTML entrypoint to the app root so the current Vite dev/build commands and Tauri hooks operate against the expected file layout.
- Keep the existing React entry module structure under `src/`; only the HTML entrypoint contract should change unless implementation reveals a second-order path issue.
- Update tests so they assert the corrected root-level entrypoint rather than preserving the broken layout.

**Patterns to follow:**
- Current `vite.config.ts` uses the default Vite root contract.
- `apps/control-plane-shell/src-tauri/tauri.conf.json` already assumes a normal Vite dev/build lifecycle.

**Test scenarios:**
- Happy path: `apps/control-plane-web` build resolves the root-level `index.html` and produces `dist/` output.
- Happy path: dev server serves `/` successfully on `127.0.0.1:5173` and the page points to the React entry module.
- Edge case: root HTML still resolves `/src/main.tsx` correctly after the move.
- Integration: Tauri `beforeDevCommand` and `beforeBuildCommand` remain compatible with the repaired web-app layout.

**Verification:**
- The web app no longer returns `404` at `/`, and the Vite build no longer fails on missing `index.html`.

---

### U2. Add explicit control-plane prerequisite and release preflight checks

**Goal:** Surface missing Rust/Tauri prerequisites early and clearly through repo validation surfaces.

**Requirements:** R1, R4, R5, R8; supports AE1 and AE2

**Dependencies:** U1

**Files:**
- Modify: `scripts/release-control-plane.mjs`
- Modify: `apps/control-plane-shell/package.json`
- Modify: `apps/control-plane-shell/README.md`
- Modify: `README.md`
- Modify: `docs/runbooks/standalone-control-plane-install.md`
- Modify: `docs/releases/control-plane-release-checklist.md`
- Modify: `tests/control-plane/release-contract.test.ts`
- Create: `tests/control-plane/toolchain-prereqs.test.ts`

**Approach:**
- Expand the current release/preflight contract so it can report whether required control-plane build inputs exist and whether the local Rust toolchain prerequisite is available.
- Keep this check descriptive and non-destructive: it should report what is missing and where the requirement applies, not attempt automatic toolchain installation.
- Make sure both shell-local docs and top-level docs describe the same validation order: web build first, then Rust/Tauri prerequisite confirmation, then shell build.

**Patterns to follow:**
- Existing `scripts/release-control-plane.mjs` already acts as a deterministic contract surface.
- Existing repo documentation already uses `doctor`/preflight-style language for prerequisites.

**Test scenarios:**
- Happy path: prereq/release check reports expected metadata when web inputs exist and Rust is available.
- Error path: missing `cargo` yields a clear, actionable prerequisite message instead of an opaque downstream build failure.
- Error path: missing web entrypoint/build inputs fails the release contract before any Tauri build attempt.
- Integration: documentation and release-contract tests stay aligned on the expected validation order.

**Verification:**
- A contributor can tell immediately whether the repo is blocked by web layout, missing Rust, or a real Tauri logic problem.

---

### U3. Re-baseline local validation around the repaired web and shell contracts

**Goal:** Make the control-plane validation path reproducible after the fixes land, so the same blockers are caught by tests and documented smoke flow.

**Requirements:** R1, R3, R5, R8; supports AE1 and AE2

**Dependencies:** U1, U2

**Files:**
- Modify: `docs/releases/control-plane-release-checklist.md`
- Modify: `docs/runbooks/standalone-control-plane-install.md`
- Modify: `README.md`
- Modify: `tests/control-plane/release-contract.test.ts`
- Modify: `tests/control-plane/web-shell.test.ts`
- Modify: `tests/control-plane/web-app.test.ts`

**Approach:**
- Update the documented validation sequence to match the real repo contract established by U1 and U2.
- Ensure the tests verify the repaired entrypoint path and the strengthened release/preflight expectations together rather than leaving them as separate tribal knowledge.
- Keep the rerun order aligned with the user's observed blocker sequence: web first, then prerequisite visibility, then Tauri build.

**Patterns to follow:**
- Existing release-checklist and runbook files are already the home for validation and installer expectations.
- Existing control-plane tests use lightweight file-contract assertions and should keep that style unless a stronger assertion is needed.

**Test scenarios:**
- Happy path: docs/tests agree on the validation order and expected artifacts.
- Integration: release-contract coverage fails if the repo regresses to a broken web entrypoint location or drops prerequisite guidance.
- Edge case: validation guidance remains useful even when shell build cannot run because the environment lacks Rust.

**Verification:**
- The repo has one coherent story for validating the standalone control plane locally after this fix lands.

---

## Sequencing

1. **U1 first** because the web entrypoint/layout issue is the only confirmed repo-side logic failure.
2. **U2 next** so shell validation stops failing late and opaquely when Rust is missing.
3. **U3 last** to lock the repaired validation order into docs and tests.

---

## Risks and Mitigations

- **Risk: fixing the web layout by changing too many paths at once introduces new breakage.** Mitigation: keep the change narrow — HTML entrypoint alignment first, broader refactors only if the build still fails.
- **Risk: prereq checks become over-engineered and try to manage the developer machine.** Mitigation: keep them advisory and fail-fast, not auto-installing.
- **Risk: tests preserve stale path assumptions.** Mitigation: update the file-contract tests in the same slice as the layout change.

---

## Validation Checklist

- The plan addresses both reported blockers and does not drift back into broader productization work.
- All file references are repo-relative.
- Each unit includes explicit test paths and scenarios.
- The recommended execution order from the validation summary is preserved: web fix first, then prereq visibility, then shell build retry.
