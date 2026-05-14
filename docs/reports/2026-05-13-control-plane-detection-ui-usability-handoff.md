---
title: "handoff: control-plane detection lifecycle and scrollable panels"
type: report
date: 2026-05-13
plan: docs/plans/2026-05-13-001-fix-control-plane-detection-ui-usability-plan.md
---

# handoff: control-plane detection lifecycle and scrollable panels

## What changed

- `POST /api/detection?enabled=true|false` now drives a managed detection lifecycle in `src/control-plane/services/detection-service.ts` instead of only flipping an in-memory flag.
- The lifecycle exposes explicit `disabled`, `starting`, `watching`, `source_detected`, `unsupported`, `error`, and `stopping` states through `/api/detection`.
- The control-plane backend composes the macOS mount watcher from `src/platform/mac/watcher.ts` so the UI can start/stop local media watching without requiring a separate CLI watch process.
- The React UI preserves lifecycle fields, renders operator-readable Media Detection status, and shows unsupported/error reasons in the panel.
- Media Detection local-ready/source lists, Background Upload Queue, Job History, and Wipe Eligibility now use reusable scroll containers for long row sets.
- `scripts/check-control-plane-integration.mjs` now asserts both the detection lifecycle contract and frontend scroll-container contract.

## Scope notes

- This keeps deterministic import/customer/wipe gates intact. Watcher events refresh source detection state; processing still goes through the existing explicit import/customer flow.
- Windows remains explicitly unsupported unless a detector is configured; the UI no longer pretends the watcher is running on unsupported platforms.
- Wipe execution remains out of scope; the UI only verifies deterministic eligibility.

## Validation run

- `npm run build --silent`
- `npm test -- --run tests/control-plane/detection-service.test.ts tests/control-plane/routes-detection.test.ts tests/control-plane/web-app.test.ts tests/control-plane/job-history-ui.test.ts tests/control-plane/integration-preflight.test.ts`
- `node scripts/check-control-plane-integration.mjs`

## Manual smoke still recommended

Run the local backend and Vite UI, toggle Media Detection on/off, inspect `http://127.0.0.1:8787/api/detection`, connect media if available, and verify long lists scroll inside the panels. The exact operator smoke flow is now documented in `docs/runbooks/standalone-control-plane-install.md`.

## Follow-up patch: startup snapshot and auth-action UX

Date: May 13, 2026

### What changed

- Fixed the web API startup snapshot so `/api/customers` is destructured into the snapshot instead of throwing `customers is not defined`.
- Added a regression test that loads the frontend API snapshot with customer choices, covering the calendar/customer route that feeds the import prompt.
- Replaced the hardcoded browser alert for Google auth with a backend-backed `POST /api/auth` action. The UI now asks the localhost backend for the current auth action.
- Added a browser-assisted OAuth flow: when OAuth credentials are configured and the token is missing/stale, the backend returns a Google consent URL; the UI opens/copies it, accepts the returned authorization code, and posts it back to `/api/auth?action=complete` so the backend exchanges the code and writes the token outside the repo.
- Improved OAuth completion UX so operators can paste either the short Google authorization code or the full `http://localhost/?code=...` redirect URL; the backend extracts the `code` parameter before token exchange.
- Cleaned up stale source-delete wording in the UI. The delete decision now accurately says the backend deletes only source videos that were copied locally and verified by name/size, and blocks deletion if verification fails.
- Persisted wipe/local-file verification results on the job record when the UI calls `Verify local files`, so verification evidence survives refresh/reload instead of living only in browser component state.
- Kept a deterministic fallback command only for unsupported or incomplete auth configurations.
- Expanded Settings & Configuration from three fields to the operator-critical config fields: import root, Drive root, timezone, FFmpeg path, state file, Google auth mode/profile/credential paths, Calendar ID, media watcher timings/mount roots, and upload-log settings.
- Extended `POST /api/config` so those fields are persisted through the backend config service instead of being browser-only form state.
- Added an explicit source-file deletion decision to the import flow. The UI now asks "Delete files from SD/GoPro after local verification?" and keeps customer import buttons disabled until the operator chooses yes or no.
- Extended `POST /api/import` with a required `deleteSourceFiles=true|false` parameter and records the operator decision on the job.
- Implemented deterministic source-file deletion when and only when the operator selected yes and local-ready verification passes. The runtime deletes the copied source video files before queueing upload and persists `sourceDeletion.status=deleted` on the job.
- Wired the control-plane backend to the real Google Drive workflow instead of the earlier placeholder upload workflow. Upload client/auth setup is lazy, so the backend can still start before upload auth is fixed.
- Added a background upload worker. Import and retry now kick the worker after enqueueing, and the worker drains queued uploads serially without requiring a CLI command.
- Added `npm run package:control-plane`, which exports an operator handoff package under `dist/control-plane-release/` with the `.app`, `FLY-Video-Control-Plane-macOS.zip`, `manifest.json`, and `README.txt`.
- Hardened the packaged shell so it creates a visible operator window and starts the bundled localhost backend automatically. The operator package now embeds compiled backend files, `node_modules`, and a bundled Node runtime under `Contents/Resources/fly-video-backend/`, so normal packaged startup no longer requires a separate CLI backend command.
- Added `Install FLY Video Control Plane.command` to the operator package/zip so a downloaded artifact has a double-click install path. The installer copies the app to `/Applications` when writable, otherwise `~/Applications`, removes quarantine metadata when possible, and opens the app.
- Added installer smoke controls (`FLY_VIDEO_INSTALL_DIR`, `FLY_VIDEO_SKIP_OPEN`, `FLY_VIDEO_SKIP_NOTIFICATION`) so the install path can be verified in automation without mutating `/Applications`.
- Updated the GitHub Actions release workflow so the macOS release job runs `npm run package:control-plane -- --skip-build` and uploads `dist/control-plane-release/**` as `control-plane-macos-operator-package`. This is the artifact operators should download for no-CLI installation; raw Tauri bundle outputs are still uploaded separately for diagnostics.
- Split release signing readiness into Apple code-signing/notarization vs Tauri updater signing. The release report/manifest now stays `unsigned-dev` unless Apple certificate + notarization environment is present, preventing updater-signing secrets from being mistaken for a production notarized app.
- Hardened the macOS release workflow to import `APPLE_CERTIFICATE` into a temporary keychain before `tauri build:release` and delete that keychain afterward, instead of merely passing signing variables through the environment.
- Added first-run backend bootstrap config mode for missing app config files; packaged launches now use the app config directory and let operators complete Settings in the UI instead of crashing before configuration exists.
- Fixed packaged backend entrypoint detection for symlinked launch paths such as `/tmp` resolving to `/private/tmp`, and added a shell resource-directory fallback based on the running `.app` executable. This was required for an unzipped downloaded-artifact smoke outside the repo build folder.
- Updated the release preflight/checklist and install runbook so the operator package export is part of the documented validation path.

### Gap intentionally documented

The OAuth flow is browser-assisted rather than automatic redirect-callback capture. Operators may still need to copy the authorization code from the Google redirect page into the UI, depending on the configured Google OAuth client redirect URI. A future polish pass can add a localhost callback listener only after the redirect URI contract is confirmed for packaged installs.

Source deletion is implemented and covered with temp-source tests, but it has not yet been validated against a physical SD card or GoPro mount. Before relying on it operationally, run a hardware smoke with expendable media and confirm macOS permissions, mount behavior, and camera/card filesystem semantics.

Background uploads are wired to the real Drive workflow and were live-smoked from the control-plane backend with the configured OAuth account. Remaining upload confidence gap: this used a temporary fake media source and fake FFmpeg helper, not a physical SD/GoPro with real video frames.

Installer/export is now locally packaged as an unsigned-dev macOS `.app` zip, and a local packaged-app smoke confirmed that launching the `.app` starts the bundled backend and returns `{"ok":true,"scope":"local-only"}` from `http://127.0.0.1:8787/health` without a separate CLI backend command. Remaining release gap: production signing/notarization and a real downloaded-artifact install smoke are still external to this local dev environment.

### Validation evidence

- `npm --prefix apps/control-plane-web run build`
- `npm test -- --run tests/control-plane/routes-auth.test.ts tests/control-plane/web-api-client.test.ts tests/control-plane/web-app.test.ts`
- `npm test -- --run tests/control-plane/web-api-client.test.ts tests/control-plane/web-app.test.ts tests/control-plane/routes-config.test.ts`
- `npm test -- --run tests/control-plane/routes-customers-import.test.ts tests/control-plane/web-api-client.test.ts tests/control-plane/web-app.test.ts tests/core/processor.test.ts tests/control-plane/operator-loop-service.test.ts`
- `npm test -- --run tests/control-plane/source-deletion-service.test.ts tests/control-plane/operator-loop-service.test.ts tests/control-plane/routes-customers-import.test.ts tests/control-plane/web-api-client.test.ts tests/control-plane/web-app.test.ts tests/core/processor.test.ts`
- `npm test -- --run tests/control-plane/background-upload-worker.test.ts tests/control-plane/upload-queue.test.ts tests/control-plane/api-server.test.ts tests/control-plane/routes-customers-import.test.ts tests/control-plane/backend-runtime.test.ts`
- `npm run build`
- `node scripts/check-control-plane-integration.mjs`
- `node scripts/release-control-plane.mjs`
- `npm test`
- `npm --prefix apps/control-plane-shell run build`
- `npm run package:control-plane -- --skip-build`
- `npm run build --silent && npm test -- --run tests/control-plane/backend-runtime.test.ts tests/control-plane/tauri-config-contract.test.ts && npm run package:control-plane -- --skip-build`
- Packaged `.app` smoke: launching `dist/control-plane-release/FLY Video Control Plane.app/Contents/MacOS/fly-video-control-plane` started `Contents/Resources/fly-video-backend/node/bin/node ... control-plane-backend.js --config ~/Library/Application Support/com.jairvis.fly-video-control-plane/config.json`; `GET http://127.0.0.1:8787/health` returned `{"ok":true,"scope":"local-only"}`.
- Package zip listing confirmed `FLY Video Control Plane.app/Contents/Resources/fly-video-backend/node/bin/node`, `FLY Video Control Plane.app/Contents/Resources/fly-video-backend/dist/src/control-plane/runtime/control-plane-backend.js`, `node_modules/`, `Install FLY Video Control Plane.command`, `README.txt`, and `manifest.json` are included.
- Downloaded-artifact-style smoke: unzipped `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip` into `/tmp/fly-package-smoke`, confirmed `Install FLY Video Control Plane.command` is executable, launched the extracted `.app`, and `GET http://127.0.0.1:8787/health` returned `{"ok":true,"scope":"local-only"}` from the bundled backend.
- Installer smoke: unzipped the package, ran `Install FLY Video Control Plane.command` with `FLY_VIDEO_INSTALL_DIR=/tmp/fly-install-smoke FLY_VIDEO_SKIP_OPEN=1 FLY_VIDEO_SKIP_NOTIFICATION=1`, confirmed the app was copied to `/tmp/fly-install-smoke/FLY Video Control Plane.app`, launched the installed copy, and `GET http://127.0.0.1:8787/health` returned `{"ok":true,"scope":"local-only"}`.
- Agent-browser smoke against `http://127.0.0.1:5173/` while the packaged backend was running showed the UI connected to `127.0.0.1:8787` with no `Control plane error`, visible Setup/Auth, Media Detection, Upload Queue, Job History, Wipe Eligibility, and Settings surfaces, and the Settings fields populated from backend bootstrap/config state.
- Full regression pass after installer/shell changes: `npm test` reported 48 files and 136 tests passing; `npm run build --silent && node scripts/release-control-plane.mjs` also passed.
- OAuth redirect paste regression: `npm test -- --run tests/control-plane/routes-auth.test.ts tests/control-plane/web-app.test.ts` passed after adding code extraction from pasted redirect URLs; `npm run build --silent` passed.
- Signing readiness regression: `npm test -- --run tests/control-plane/release-contract.test.ts` passed; `node scripts/release-control-plane.mjs` now reports missing Apple signing/notarization variables explicitly, and `npm run package:control-plane -- --skip-build` writes the structured signing state into `manifest.json`.
- Signing workflow hardening regression: `npm test -- --run tests/control-plane/release-contract.test.ts` passed after adding the temporary keychain import/cleanup contract; `node scripts/release-control-plane.mjs` passed.
- Source-delete UX wording regression: `npm test -- --run tests/control-plane/web-app.test.ts` passed; `npm run build --silent` passed.
- Wipe verification persistence regression: `npm test -- --run tests/control-plane/api-server.test.ts tests/control-plane/web-app.test.ts` passed; `npm run build --silent` passed.
- Agent-browser UI end-to-end smoke with a temporary SD-card-shaped source under `/tmp/fly-ui-e2e/mounts/SDCARD/DCIM/100GOPRO/GX010001.MP4`, fake FFmpeg, real OAuth token, and real Drive root:
  - UI showed Drive connected and loaded today's Google Calendar customer choice.
  - Sidebar Media Detection toggle moved to `Source detected`.
  - UI required the explicit source-delete decision before import buttons enabled.
  - Manual customer import through the UI created job `job-20260513T165743Z-wocace`, copied the source video locally, created a JPG frame under `FOTOS`, uploaded through the background queue, and finished as `Complete` in Job History with a wired `Drive ↗` button.
  - Local verification evidence: original source size 30 bytes, copied local video size 30 bytes, source file still existed because `No, keep source files` was selected, CSV upload log recorded `status=uploaded`, and Drive folder link was `https://drive.google.com/drive/folders/1sKpluAoRYCwtMgLf26psr0jNSSgDyeyM`.
- Agent-browser UI end-to-end smoke for the destructive `Yes, after local verification` branch with a temporary SD-card-shaped source under `/tmp/fly-ui-delete-e2e/mounts/SDCARD/DCIM/100GOPRO/GX020001.MP4`, fake FFmpeg, real OAuth token, and real Drive root:
  - UI required the source-delete decision, accepted `Yes, after local verification`, and enabled manual import only after the explicit decision plus customer name.
  - Job `job-20260513T170131Z-gsan4a` completed through the same UI-driven copy, JPG extraction, background upload, sharing verification, and CSV logging path.
  - Local verification/deletion evidence: source fingerprint size 37 bytes, local copied video size 37 bytes, JPG frame existed under `FOTOS`, `sourceDeletion.status=deleted`, `deletedFiles` included `/tmp/fly-ui-delete-e2e/mounts/SDCARD/DCIM/100GOPRO/GX020001.MP4`, the source file no longer existed, CSV upload log recorded `status=uploaded`, and Drive folder link was `https://drive.google.com/drive/folders/1XV50vQ5UDiMlDQfN1aKsJcwCzMqfDAny`.
- Live backend smoke:
  - `GET http://127.0.0.1:8787/health` returned OK
  - `GET http://127.0.0.1:8787/api/auth` returned authenticated OAuth state
  - `POST http://127.0.0.1:8787/api/auth` returned `already_authenticated` with the current token path
  - `GET http://127.0.0.1:8787/api/customers` returned the Google Calendar customer choices for May 13, 2026
- Agent-browser smoke at `http://127.0.0.1:5173/` showed no `Control plane error`, rendered job/config/auth state, toggled Media Detection to `Watching`, rendered the expanded Settings form, saved the current configuration, refreshed the page, and confirmed the settings remained populated without a browser error.
- Agent-browser smoke with a temporary detected media source showed the source-detected UI, the explicit delete yes/no prompt, disabled import buttons before the decision, and enabled calendar import after choosing "No, keep source files".
- Live backend smoke with a temporary detected media source, fake FFmpeg, manual customer, and `deleteSourceFiles=true` copied the file locally, marked the job queued, persisted `sourceDeletion.status=deleted`, and confirmed the original source file was removed.
- Live Drive smoke with a temporary detected media source, fake FFmpeg helper, manual customer `Codex Control Plane Smoke 20260513T153854Z`, and `deleteSourceFiles=false` completed the background upload through the control-plane backend. Evidence: job `job-20260513T153854Z-7jhv5h` reached `complete`, public Drive folder link was `https://drive.google.com/drive/folders/1i4c_g80Z7Szq7yGbbycBwqwcQO1CgaT9`, queue returned empty, and local CSV log contained `status=uploaded` with the same Drive link.
- Agent-browser smoke after the live Drive upload showed no `Control plane error`, Job History count `1`, the smoke job as `Complete`, and a wired `Drive ↗` button.
- Operator package export produced `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip`; `unzip -l` confirmed the archive contains `FLY Video Control Plane.app/Contents/MacOS/fly-video-control-plane`.

## Current package regeneration after final hardening

Date: May 13, 2026

After the OAuth redirect paste, signing-readiness, source-delete wording, and persisted wipe-verification changes, the operator package was regenerated and smoke-tested again.

Validation evidence:

- `npm test` passed with 48 files and 138 tests.
- `npm run build --silent` passed.
- `node scripts/check-control-plane-integration.mjs` passed.
- `node scripts/release-control-plane.mjs` passed and reported `signing.mode=unsigned-dev` with Apple signing/notarization variables missing.
- `npm --prefix apps/control-plane-shell run build` passed.
- `npm run package:control-plane -- --skip-build` produced the current `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip`.
- Installer smoke installed the current package to `/tmp/fly-install-current` without touching `/Applications`.
- Launching the installed copy started the bundled backend and `GET http://127.0.0.1:8787/health` returned `{"ok":true,"scope":"local-only"}`.

## Package verifier hardening

Date: May 13, 2026

Added `scripts/check-control-plane-package.mjs` and `npm run check:control-plane-package` so the downloadable no-CLI artifact is verified deterministically. The verifier checks the exported `.app`, installer command, zip, manifest, README, bundled Node runtime, bundled backend entrypoint, `node_modules`, manifest runtime contract, signing mode, and matching entries inside the zip.

Validation evidence:

- `npm run check:control-plane-package` passed for the current package.
- `npm test -- --run tests/control-plane/release-contract.test.ts` passed after wiring the verifier into the release contract/checklist.
