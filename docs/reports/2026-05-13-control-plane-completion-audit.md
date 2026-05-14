# Control Plane Completion Audit

Date: May 13, 2026

## Objective restated as concrete deliverables

The FLY Video Automation control plane is complete only when an operator can download/install the app and run the daily SD/GoPro ingest workflow from the UI without CLI commands:

1. Download a release artifact and run an automatic installer.
2. Launch the app and have the local backend start automatically on the same machine.
3. Configure all required paths/auth/runtime settings from the UI and keep them after refresh/restart.
4. Set Google auth from the UI, or clearly document any unavoidable OAuth limitation.
5. Detect inserted SD/GoPro-style media through the UI.
6. Select a customer from Google Calendar or enter a manual customer in the UI.
7. Require an explicit source-delete decision before import.
8. Create the customer folder/subfolders locally.
9. Copy videos locally before any extraction/upload/destructive action.
10. Extract JPG frames locally.
11. Verify copied local files by deterministic file metadata before source deletion.
12. Delete source files only when the operator selected yes and verification passed.
13. Create/locate Drive folders under the configured root.
14. Upload files, verify public sharing, and expose the Drive link in the UI.
15. Log upload results to CSV.
16. Keep all visible interactive UI elements wired to backend behavior; no decorative/useless buttons.
17. Validate the flow with agent-browser and document remaining gaps instead of guessing.

## Prompt-to-artifact checklist

| Requirement | Evidence inspected | Status |
| --- | --- | --- |
| No CLI for normal packaged operation | Tauri shell starts bundled backend from `Contents/Resources/fly-video-backend`; packaged app smoke returned `/health` OK; installer smoke copied app and launched installed copy. | Covered locally |
| Downloadable/operator artifact | `.github/workflows/release-control-plane.yml` uploads `control-plane-macos-operator-package`; `scripts/package-control-plane.mjs` creates `.app`, zip, installer command, manifest, README. | Covered for unsigned/dev + CI artifact |
| Automatic install process | `Install FLY Video Control Plane.command` copies app to `/Applications` or `~/Applications` and opens it; temp-dir installer smoke passed. | Covered locally |
| Backend/frontend connection | `CONTROL_PLANE_API_ORIGIN` is `http://127.0.0.1:8787`; release preflight checks frontend API origin and backend entrypoint; agent-browser showed no `Control plane error`. | Covered |
| `customers is not defined` regression | `apps/control-plane-web/src/lib/api-client.ts` loads `/api/customers`; `tests/control-plane/web-api-client.test.ts` covers startup customer loading. | Covered |
| Google Calendar names visible | Live backend/API and agent-browser smoke loaded today's Google Calendar customer choice. | Covered with real token |
| Auth button not useless | UI calls `POST /api/auth`; backend returns `already_authenticated`, OAuth URL, or actionable config issue; no hardcoded alert remains. | Covered |
| UI Google auth | Browser-assisted OAuth URL + paste-code completion route exists and is tested. The UI now accepts either the short authorization code or a pasted `http://localhost/?code=...` redirect URL and extracts the code server-side. Existing installed client redirect URI is `http://localhost`, so automatic callback capture is intentionally not claimed. | Partial; limitation documented |
| Settings persistence | `POST /api/config` persists expanded config, creates first-run directories; agent-browser refresh showed settings stayed populated. | Covered |
| Media detection | UI sidebar toggles `/api/detection`; Mac detector scans configured mount roots for `DCIM`; agent-browser source-detected smokes passed. | Covered with temp SD-shaped source |
| Customer selection/manual customer | Calendar choice rendered; manual customer import through UI created jobs. | Covered |
| Delete prompt Y/N gate | Import buttons disabled until explicit decision; both No and Yes branches were agent-browser smoked. | Covered |
| Local folder/subfolders | E2E smokes created `TD_<customer>/VIDEOS` and `TD_<customer>/FOTOS`. | Covered |
| Local copy before frames/upload/delete | State evidence shows source fingerprint size equals local copy size before upload/delete; source deletion happened after verification. | Covered |
| JPG extraction | Fake FFmpeg in E2E smokes created JPG files under `FOTOS`; extraction path validated at runtime. | Covered with fake FFmpeg; real FFmpeg covered by CLI tests |
| Local verification by names/sizes | Wipe/source-deletion services verify local files; E2E evidence shows matching sizes. | Covered |
| Delete source if Y | Yes-branch UI smoke resulted in `sourceDeletion.status=deleted`, deletedFiles populated, source file absent. | Covered with temp source |
| Keep source if N | No-branch UI smoke kept source file and recorded `sourceDeletion.status=not_requested`. | Covered with temp source |
| Drive folder creation/upload/share | Real Drive workflow completed uploads and returned public folder links in UI. | Covered with real Google Drive |
| CSV logging | E2E upload logs recorded `status=uploaded` with Drive links. | Covered |
| No useless visible buttons | Retry/Drive/Auth/Detection/Save/Verify/Import actions have backend handlers or are disabled until valid. Agent-browser smokes exercised key interactive elements. | Mostly covered; continue checking during UX passes |
| Full validation | `npm test` passed 48 files/136 tests; `npm run build --silent`; `node scripts/release-control-plane.mjs`; package and installer smokes passed. | Covered locally |

## Remaining gaps blocking completion

1. **Physical SD/GoPro smoke is still required.** Temp SD-shaped folders exercise the deterministic flow, including destructive deletion, but they do not prove macOS permissions, real removable-media filesystem semantics, camera/card lock behavior, or real GoPro folder edge cases.
2. **Production signing/notarization is still external.** The local package is labeled `unsigned-dev`; release preflight now reports Apple signing/notarization readiness separately from Tauri updater signing, and the current local environment is missing `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and `APPLE_TEAM_ID`. A signed downloaded artifact has not been validated in this environment.
3. **OAuth automatic callback is intentionally not claimed.** The current configured OAuth client uses redirect URI `http://localhost`, not the backend origin/port. The UI supports browser-assisted OAuth with paste-code or pasted-redirect-URL completion; adding automatic callback requires confirming/updating the packaged OAuth redirect contract.

## Next required validation to mark complete

Use `docs/runbooks/physical-sd-gopro-ui-smoke.md` with expendable media only:

1. Put a small real GoPro/SD-style video on a removable card/camera under `DCIM/...`.
2. Launch the packaged app from the operator package, not the dev server.
3. Configure paths/auth in UI if needed.
4. Turn on Media Detection in the UI and confirm the physical source appears.
5. Run one `No, keep source files` import and verify local copy/JPG/upload/log/Drive link.
6. Run one `Yes, after local verification` import on expendable media and verify source file deletion on the physical card/camera.
7. Record exact device type, filesystem, macOS permission prompts, job IDs, Drive links, and upload-log rows.

Only after that hardware smoke and a signed/notarized artifact smoke should the overall objective be marked complete.

## Physical media detection addendum

A real mounted volume was present during this audit:

- Volume: `/Volumes/Untitled`
- Detected media folder: `/Volumes/Untitled/DCIM`
- Detected videos:
  - `DCIM/100GOPRO/GH014404X2.MP4` — 588,345,798 bytes
  - `DCIM/100GOPRO/GH014405X2.MP4` — 238,161,057 bytes

Validation performed:

- Started the control-plane backend with `config.json`.
- Enabled detection via `/api/detection`.
- Backend returned `status=source_detected` for source `Untitled:/Volumes/Untitled` with the two real GoPro-style videos above and no issues.
- Agent-browser opened the UI at `http://127.0.0.1:5173/` and confirmed the header showed `Detection · Source detected` with the real backend at `127.0.0.1:8787`.
- Screenshot evidence saved locally at `/tmp/fly-physical-detect.png`.

What was intentionally not done without operator approval:

- No import/upload was started from the real volume because the detected videos total about 826 MB and would upload real media to Drive.
- No destructive `Yes, after local verification` hardware test was run because the volume contents have not been confirmed expendable by the operator.

This reduces the physical hardware gap to the actual ingest/delete smoke only; real mounted-media detection itself is now verified.

## Current package regeneration addendum

After the latest OAuth, signing-readiness, source-delete wording, and persisted wipe-verification changes, the current operator package was regenerated and smoke-tested again.

Validation performed:

- `npm test` — 48 files, 138 tests passing.
- `npm run build --silent` — passed.
- `node scripts/check-control-plane-integration.mjs` — passed.
- `node scripts/release-control-plane.mjs` — passed and reported `signing.mode=unsigned-dev` with Apple signing/notarization variables missing.
- `npm --prefix apps/control-plane-shell run build` — passed.
- `npm run package:control-plane -- --skip-build` — produced `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip` at `2026-05-13T17:15:30.776Z`.
- Unzipped the current zip to `/tmp/fly-package-current`.
- Ran `Install FLY Video Control Plane.command` with `FLY_VIDEO_INSTALL_DIR=/tmp/fly-install-current FLY_VIDEO_SKIP_OPEN=1 FLY_VIDEO_SKIP_NOTIFICATION=1`.
- Confirmed the installed copy exists at `/tmp/fly-install-current/FLY Video Control Plane.app`.
- Launched the installed copy and verified `GET http://127.0.0.1:8787/health` returned `{"ok":true,"scope":"local-only"}` from the bundled backend.

Result: the current downloadable unsigned-dev operator package reflects the latest code and still satisfies the no-CLI local install/startup contract.

## Package verifier addendum

A deterministic package verifier now exists at `scripts/check-control-plane-package.mjs` and is exposed as `npm run check:control-plane-package`.

It verifies:

- exported `.app`
- installer command
- macOS zip
- `manifest.json`
- `README.txt`
- app executable
- bundled backend entrypoint
- bundled Node runtime
- `node_modules`
- manifest no-CLI runtime contract
- manifest signing mode
- matching entries inside the zip

Latest hardening on 2026-05-14:

- `npm run package:control-plane -- --skip-build` now invokes `checkControlPlanePackage()` before returning success, so local package generation fails if the `.app`, installer, zip, manifest, bundled backend, bundled Node runtime, or manifest runtime contract is missing/broken.
- `tests/control-plane/release-contract.test.ts` now asserts that the package script imports and calls the package verifier and that `package.json` exposes `npm run check:control-plane-package`.

Current result:

- `npm test -- --run tests/control-plane/release-contract.test.ts` passed.
- `npm run package:control-plane -- --skip-build` passed and returned `verification.ok=true` for `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip`.
- `npm run check:control-plane-package` passed for the same artifact.

## Non-destructive validation refresh — 2026-05-14

Per the current stop point, no physical media import/delete and no signing/notarization action was attempted. The following non-destructive gates were refreshed against the current working tree:

- `npm --prefix apps/control-plane-web run build` — passed.
- `npm run build` — passed.
- `node scripts/check-control-plane-integration.mjs` — passed with canonical origin `http://127.0.0.1:8787`, backend entrypoint present, frontend API origin correct, detection lifecycle contract present, scroll containers present, and Tauri `frontendDist` resolving to `apps/control-plane-web/dist`.
- `node scripts/release-control-plane.mjs` — passed with `signing.mode=unsigned-dev`; missing Apple signing/notarization variables remain explicit: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, and `APPLE_TEAM_ID`.
- `npm test` — passed: 48 test files, 138 tests.
- `npm --prefix apps/control-plane-shell run build` — passed and produced the macOS `.app` bundle.
- `npm run package:control-plane -- --skip-build` — passed and returned `verification.ok=true`; package timestamp `2026-05-14T12:44:01.995Z`.
- `npm run check:control-plane-package` — passed for `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip`.

Updated prompt-to-artifact status:

- UI/backend customer loading: covered by `/api/customers`, `loadSnapshot()` customer fetch, and regression tests; not currently blocked.
- Google auth from UI: covered by `/api/auth` start/complete routes and UI auth panel; supports already-authenticated state plus pasted auth code or pasted redirect URL. Automatic OAuth callback remains intentionally unclaimed until redirect contract is decided.
- Settings persistence: implemented and previously browser-verified; not re-smoked in this non-destructive pass.
- Detected media and operator import flow: implemented and previously UI-smoked with temporary SD-shaped media for both keep-source and delete-after-verification paths.
- Physical mounted-media detection: verified on `/Volumes/Untitled`; physical import/upload/delete remains gated on operator confirmation that media is expendable.
- No-CLI packaged install/startup: package structure and bundled-backend contract are verified deterministically; previous installed-app `/health` smoke passed.
- Signed/notarized operator release: not complete; current local artifact is explicitly `unsigned-dev`.

Remaining blockers before marking the overall objective complete:

1. Run the physical SD/GoPro full import/upload/delete smoke on confirmed expendable media.
2. Run signed/notarized production artifact smoke in an environment with Apple signing/notarization secrets.
