# Standalone Control Plane Integration Blockers Handoff

Date: May 12, 2026  
Repo: `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation`

## Context

This handoff is for follow-up planning after the recent standalone control-plane productization and blocker-fix implementation work.

## Validation that passed

- `npm test` passed
- `npm run build` passed
- `npm --prefix apps/control-plane-web run build` passed
- `node scripts/release-control-plane.mjs` passed and reported Rust/Cargo present
- `cargo --version` was effectively validated through preflight output
- Vite dev server `/` was previously reported as fixed and returning `200 OK`

## Symptoms observed

### 1. Local API endpoints not reachable on port 8787

Running:

```bash
curl http://127.0.0.1:8787/health
curl http://127.0.0.1:8787/api/config
curl http://127.0.0.1:8787/api/auth
curl http://127.0.0.1:8787/api/detection
curl http://127.0.0.1:8787/api/runtime
curl http://127.0.0.1:8787/api/queue
curl http://127.0.0.1:8787/api/jobs
```

returned:

```text
curl: (7) Failed to connect to 127.0.0.1 port 8787 after 0 ms: Couldn't connect to server
```

for every route.

### 2. Tauri shell build still fails even though web build succeeds

Running:

```bash
cd /Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation
node scripts/release-control-plane.mjs
npm --prefix apps/control-plane-shell run build
```

Preflight output reported success:

```json
{
  "ok": true,
  "productName": "FLY Video Control Plane",
  "version": "0.1.0",
  "targets": ["dmg", "msi", "app"],
  "signing": "unsigned-dev",
  "validationOrder": [
    "web-entrypoint",
    "web-build",
    "rust-cargo-prerequisite",
    "tauri-shell-build"
  ],
  "inputs": {
    "ok": true,
    "missing": [],
    "stale": []
  },
  "toolchain": {
    "cargo": {
      "ok": true,
      "command": "cargo",
      "version": "cargo 1.95.0 (f2d3ce0bd 2026-03-21)"
    }
  }
}
```

Then Tauri build ran the web build successfully:

```text
Running beforeBuildCommand `npm --prefix ../control-plane-web run build`
...
dist/index.html                  0.33 kB
dist/assets/index-BtmCgrhF.js  196.56 kB
✓ built in 641ms
```

But `tauri build` still failed with:

```text
Unable to find your web assets, did you forget to build your web app? Your frontendDist is set to "../control-plane-web/dist" (which is `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-shell/src-tauri/../control-plane-web/dist`).
```

### 3. Integration state is still unclear between frontend dev server and localhost API

Current observed state:

- frontend dev server can start
- root web route was previously reported as returning `200 OK`
- direct curls to `127.0.0.1:8787` failed
- Tauri shell build still cannot complete due to web-assets resolution failure

## Files likely relevant for follow-up investigation

- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-web/`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-web/src/`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-shell/`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/apps/control-plane-shell/src-tauri/tauri.conf.json`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/src/control-plane/api/`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/src/control-plane/runtime/`
- `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/scripts/release-control-plane.mjs`

## Requested outcome for CE-plan

Please diagnose the above symptoms and produce the next fix plan.
