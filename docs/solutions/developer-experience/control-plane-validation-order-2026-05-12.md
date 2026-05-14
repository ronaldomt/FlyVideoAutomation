---
title: Validate control-plane web and Rust prerequisites before Tauri shell build
date: 2026-05-12
category: developer-experience
module: standalone control plane
problem_type: developer_experience
component: tooling
severity: medium
applies_when:
  - modifying the local control-plane web app or shell build flow
  - diagnosing why the standalone control plane will not build or serve locally
  - updating release or preflight checks for the packaged launcher
symptoms:
  - "`npm --prefix apps/control-plane-web run build` fails with `Could not resolve entry module \"index.html\"`."
  - "`npm --prefix apps/control-plane-web run dev` starts, but `http://127.0.0.1:5173/` returns `404 Not Found`."
  - "`tauri build` fails late with a Rust/Cargo error or with a missing-web-assets message that hides the earlier layer that is actually broken."
root_cause: missing_workflow_step
resolution_type: workflow_improvement
related_components:
  - documentation
tags:
  - control-plane
  - tauri
  - vite
  - release-preflight
  - local-validation
---

# Validate control-plane web and Rust prerequisites before Tauri shell build

## Context

The first standalone control-plane productization slice introduced three moving parts at once: a Vite/React browser app under `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-web`, a Tauri launcher under `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-shell`, and a repo preflight script under `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/scripts/release-control-plane.mjs`.

Early validation mixed those layers together, which made failures look more mysterious than they really were. The actual resolved blockers were:

- the Vite entrypoint was incorrectly placed under `src/index.html` instead of the Vite app root, which broke both production build and the dev server root route;
- the release flow did not fail early on missing Rust/Cargo, so shell packaging errors appeared later and with less actionable context.

## Guidance

Validate the standalone control plane in this order:

1. Confirm the Vite root contract:
   - `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-web/index.html` must exist at the app root;
   - stale `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-web/src/index.html` should not remain as the active entrypoint.
2. Build the browser app first:

   ```bash
   npm --prefix apps/control-plane-web run build
   ```

3. If you need the live frontend, start dev server and verify `/` returns `200 OK`:

   ```bash
   npm --prefix apps/control-plane-web run dev
   curl -I http://127.0.0.1:5173/
   ```

4. Run the release/preflight check before attempting Tauri packaging:

   ```bash
   node scripts/release-control-plane.mjs
   ```

5. Only after those pass, build the shell:

   ```bash
   npm --prefix apps/control-plane-shell run build
   ```

Keep the web app on conventional Vite layout and keep preflight checks explicit about missing web inputs, stale entrypoints, and missing Rust/Cargo.

## Why This Matters

This validation order separates repo bugs from machine/toolchain issues.

Without that separation, a simple web-entrypoint mistake can look like a Tauri packaging problem, and a missing Rust toolchain can look like a broken app implementation. The test cycle becomes noisy, slower, and harder to hand off.

The improved order turns those into clean, early signals:

- web-layout regressions fail at the web layer;
- Rust/Cargo readiness fails at preflight;
- shell packaging only runs after the lower layers are known-good.

## When to Apply

- When changing `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-web/index.html`, Vite config, or frontend scaffolding.
- When changing `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-shell/src-tauri/tauri.conf.json` or shell packaging behavior.
- When updating `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/scripts/release-control-plane.mjs`.
- When a future validation report mentions `404 Not Found` at `127.0.0.1:5173`, missing `index.html`, or late Rust/Tauri build failures.

## Examples

Before:

- `npm test` and root `npm run build` passed, but the web app still failed with `Could not resolve entry module "index.html"`.
- Vite dev server started, but `http://127.0.0.1:5173/` returned `404 Not Found`.
- `tauri build` exposed missing Rust/Cargo only after deeper shell build steps.

After:

- `apps/control-plane-web/index.html` is the enforced root entrypoint.
- `npm --prefix apps/control-plane-web run build` passes.
- `curl http://127.0.0.1:5173/` returns `200 OK` while dev server is running.
- `node scripts/release-control-plane.mjs` fails early and clearly when Rust/Cargo is missing.
- The README, runbook, and release checklist all point to the same validation order.

## Related

- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-shell/README.md`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/docs/runbooks/standalone-control-plane-install.md`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/docs/releases/control-plane-release-checklist.md`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/docs/reports/2026-05-12-control-plane-integration-blockers-handoff.md`
