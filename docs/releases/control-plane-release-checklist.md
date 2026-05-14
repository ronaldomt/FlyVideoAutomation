# Control plane release checklist

## Validation order

Run validation in this order so blockers are diagnosed at the right layer:

1. Verify the Vite entrypoint contract: `apps/control-plane-web/index.html` must exist at the app root and load `/src/main.tsx`.
2. Build browser UI: `npm --prefix apps/control-plane-web run build`.
3. Build root TypeScript runtime: `npm run build` so `dist/src/control-plane/runtime/control-plane-backend.js` exists.
4. Run integration preflight: `node scripts/check-control-plane-integration.mjs`.
5. Run release/prerequisite preflight: `node scripts/release-control-plane.mjs`.
6. Build local Tauri app bundle: `npm --prefix apps/control-plane-shell run build`.
7. Export local operator package: `npm run package:control-plane -- --skip-build` (this now fails if package verification fails).
8. Verify package structure independently for audit/downloaded artifacts: `npm run check:control-plane-package`.
9. Build full release bundles in CI or a signing-capable environment: `npm --prefix apps/control-plane-shell run build:release`.
10. In GitHub Actions, confirm the macOS job uploads `control-plane-macos-operator-package` from `dist/control-plane-release/**`; this is the artifact operators should download for no-CLI installation.

## Integration contract

- Canonical API origin: `http://127.0.0.1:8787`.
- Backend entrypoint: `dist/src/control-plane/runtime/control-plane-backend.js`.
- Tauri frontendDist must resolve from `apps/control-plane-shell/src-tauri/` to `apps/control-plane-web/dist`.
- Tauri frontendDist config value: `../../control-plane-web/dist`.
- The packaged `.app` must include `Contents/Resources/fly-video-backend/` with the compiled backend, `node_modules`, and bundled `node/bin/node`.
- The shell must start the backend with `--config` pointing at the app config directory so first-run bootstrap/settings do not require a terminal.

## Build contract

- The browser UI uses conventional Vite root layout; `src/index.html` is invalid for this app.
- The preflight script checks required release inputs before any Tauri build attempt.
- The Tauri launcher build requires Rust/Cargo. If `cargo` is missing, install Rust from https://rustup.rs/ and rerun the preflight.

## Signing/notarization hooks

- macOS signing and notarization secrets are supplied by CI environment:
  - `APPLE_CERTIFICATE`
  - `APPLE_CERTIFICATE_PASSWORD`
  - `APPLE_SIGNING_IDENTITY`
  - `APPLE_ID`
  - `APPLE_PASSWORD`
  - `APPLE_TEAM_ID`
- Tauri updater signing, if used, is separate from Apple code signing:
  - `TAURI_SIGNING_PRIVATE_KEY`
  - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- Windows signing secrets are supplied by CI environment.
- The macOS GitHub Actions job imports `APPLE_CERTIFICATE` into a temporary keychain before `tauri build:release` and deletes that keychain afterward.
- Missing signing secrets must produce an explicit unsigned/dev build label, not a silently broken release.

## Installer smoke path

1. Confirm `dist/control-plane-release/FLY-Video-Control-Plane-macOS.zip` exists locally, or download the `control-plane-macos-operator-package` GitHub Actions artifact.
2. Unzip the artifact.
3. Confirm `Install FLY Video Control Plane.command` is present and executable.
4. Double-click the installer or run it from Finder-equivalent smoke automation.
5. Confirm it copies `FLY Video Control Plane.app` to `/Applications` when writable, otherwise `~/Applications`, and launches the app.
6. Confirm the app starts the bundled backend without a separate CLI command.
7. Confirm browser opens to the localhost UI.
8. Confirm `/health` is reachable on `http://127.0.0.1:8787/health`.
9. Confirm startup preference defaults on and can be disabled.
10. Confirm detection state, job history, queue, retry, and details are visible.
