# Standalone local control plane install runbook

This runbook captures the v1 packaging contract for the standalone FLY Video control plane.

## Operator-facing behavior

1. Download the product package from GitHub releases.
2. Unzip it and double-click `Install FLY Video Control Plane.command`.
3. The installer copies the app to `/Applications` when possible, otherwise `~/Applications`, and opens it.
4. The resident shell starts the bundled local backend on `127.0.0.1` and opens the browser UI.
5. First run enters bootstrap mode; normal launches open the daily operations screen.
6. Login/startup is enabled by default, with an operator-visible opt-out.

## Runtime boundaries

- The browser UI is same-machine only.
- The local backend must bind to localhost only.
- Job history remains local in the existing ledger-backed state.
- Local processing can reach `local_ready` before background upload completes.
- Background uploads run through the serial upload queue.
- The browser UI may trigger detection, deterministic source import, retry, config save, and wipe-eligibility verification through localhost API calls.
- Destructive wipe is not performed by the UI in this v1 surface; the wipe panel only asks the deterministic backend to verify local files.

## Local development run

```bash
npm run build
node dist/src/control-plane/runtime/control-plane-backend.js --config config.json
npm --prefix apps/control-plane-web run dev -- --port 5173
```

Open the Vite URL from the terminal. The browser app expects the backend at `http://127.0.0.1:8787`.

## Local validation order

```bash
npm --prefix apps/control-plane-web run build
npm run build
node scripts/check-control-plane-integration.mjs
node scripts/release-control-plane.mjs
npm --prefix apps/control-plane-shell run build
npm run package:control-plane -- --skip-build
npm run check:control-plane-package
```

The web app must have `apps/control-plane-web/index.html` at the Vite project root. The browser API origin is `http://127.0.0.1:8787`, and Tauri `frontendDist` must resolve to `apps/control-plane-web/dist`. If the preflight reports missing `cargo`, install Rust/Cargo from https://rustup.rs/ before attempting the Tauri shell build.

## Operator package export

After the Tauri shell build succeeds, export the operator handoff package:

```bash
npm run package:control-plane -- --skip-build
```

This creates:

- `dist/control-plane-release/FLY Video Control Plane.app`
- `dist/control-plane-release/Install FLY Video Control Plane.command`
- `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip`
- `dist/control-plane-release/manifest.json`
- `dist/control-plane-release/README.txt`

The package command runs `scripts/check-control-plane-package.mjs` before it exits successfully. Keep `npm run check:control-plane-package` as an explicit standalone verification step when auditing an already-created artifact or downloaded CI artifact.

The exported `.app` includes `Contents/Resources/fly-video-backend/` with the compiled backend, production dependencies, and a bundled Node runtime. Opening the app should start `http://127.0.0.1:8787` automatically; operators should not need to run `node dist/src/control-plane/runtime/control-plane-backend.js` for normal packaged use.

For a clean one-command local package, run without `--skip-build`:

```bash
npm run package:control-plane
```

Operator install path:

1. Download `FLY-Video-Control-Plane-macOS.zip` from the `control-plane-macos-operator-package` release artifact.
2. Unzip it.
3. Double-click `Install FLY Video Control Plane.command`.
4. Confirm the app opens on the same Mac used for media ingest.
5. Confirm the UI loads and the backend health endpoint is reachable at `http://127.0.0.1:8787/health`.
6. Complete Settings and Google auth in the UI.

Installer smoke without touching `/Applications`:

```bash
rm -rf /tmp/fly-install-smoke
FLY_VIDEO_INSTALL_DIR=/tmp/fly-install-smoke \
FLY_VIDEO_SKIP_OPEN=1 \
FLY_VIDEO_SKIP_NOTIFICATION=1 \
  "/path/to/unzipped/Install FLY Video Control Plane.command"
"/tmp/fly-install-smoke/FLY Video Control Plane.app/Contents/MacOS/fly-video-control-plane"
curl -sS http://127.0.0.1:8787/health
```

Expected health response: `{"ok":true,"scope":"local-only"}`.

For the final hardware validation, use `docs/runbooks/physical-sd-gopro-ui-smoke.md`.

## Manual operations smoke test

After starting the backend and Vite UI locally:

1. Open the browser UI and confirm the header shows `127.0.0.1:8787`.
2. In **Media Detection**, click the toggle to start watching. The panel should move from `Off` to `Watching`, `Source detected`, `Unsupported`, or `Error`; it must not stay as a decorative on/off flag with no lifecycle state.
3. Confirm the backend agrees:

   ```bash
   curl -sS http://127.0.0.1:8787/api/detection
   ```

   Expected response shape includes `detection.lifecycle.status` and the deterministic `detection.sources` result.
4. If SD/GoPro media is available, connect it and wait for **Source detected** with source path, file count, and size. If multiple sources appear, the UI must not auto-import; choose a single source/customer path before processing.
5. Toggle Media Detection off and confirm the panel returns to `Off` and the backend reports `detection.settings.enabled: false`.
6. Seed or load enough rows to overflow **Media Detection**, **Background Upload Queue**, **Job History**, and **Wipe Eligibility**. Each panel's row body should scroll independently while the section heading and page remain usable.


## Release hardening still external

- Actual signing certificates and notarization credentials are supplied by release CI.
- Auto-update delivery remains deferred.
- Full Windows media-detection parity remains capability-gated until implemented.
