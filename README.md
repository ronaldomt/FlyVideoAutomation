# FLY Video Automation

Mac-first CLI automation for importing GoPro/SD-card videos, extracting JPG frames, uploading to Google Drive, and keeping retryable local state.

## What v1 does

- Detects GoPro/SD-style media sources on macOS by content (`DCIM` + videos), not just by volume name.
- Reads jump-day Google Calendar events and asks the operator to choose the customer for the connected dump.
- Copies new videos into `TD_<CUSTOMER NAME>/VIDEOS`.
- Extracts JPG frames every 1 second into `TD_<CUSTOMER NAME>/FOTOS` using FFmpeg.
- Finds or creates `YYYY/##-MON/TANDEM dd/mm/yyyy/TD_<CUSTOMER NAME>/FOTOS|VIDEOS` under a configured Google Drive root folder.
- Uploads videos/photos into the matching Drive folders, makes the customer folder public by link, and verifies sharing before completion.
- Maintains a local CSV upload log and syncs it to the Drive root folder.
- Keeps local job folders and a file-based ledger so failed/pending jobs can be retried without reconnecting the card.
- Supports OAuth user upload for personal My Drive and service-account mode for future Shared Drive/business deployment.

## Non-goals for v1

No WhatsApp sharing, card wiping/formatting, automatic local cleanup, compression, dashboard, tray app, or menu bar app.

## Setup

```bash
npm install
cp src/config/config.example.json config.json
# edit config.json
npm run doctor
```

Recommended local/personal Drive auth is OAuth:

```json
{
  "googleAuth": {
    "mode": "oauth",
    "profile": "dropzone",
    "clientCredentialsPath": "/Users/operator/.config/fly-video/google-oauth-client.json",
    "tokenPath": "/Users/operator/.config/fly-video/dropzone-oauth-token.json"
  }
}
```

Required config fields:

- `localImportRoot`: writable local folder where job folders and state live.
- `driveRootFolder`: Google Drive folder URL or ID that contains the date folders.
- `timezone`: timezone used for the Drive date folder name.
- `calendar.calendarId`: Google Calendar ID to read for customer choices; defaults to `primary`.
- `uploadLog.localPath`: local CSV log path; defaults under `localImportRoot`.
- `uploadLog.driveFileName`: CSV filename to create/update in the Drive root.
- `googleAuth.mode`: `oauth` for personal/local My Drive, `service_account` for Shared Drive/business deployment.
- `googleAuth.clientCredentialsPath`: OAuth desktop-app client JSON path for OAuth mode.
- `googleAuth.tokenPath`: local OAuth token path outside the repo for OAuth mode.
- `googleAuth.credentialsPath`: service-account JSON path for service-account mode.
- `ffmpegPath`: usually `ffmpeg` if it is on PATH.

OAuth token files and Google credential JSON files must stay outside committed repo files.

## Commands

```bash
npm run doctor
npm run start -- auth google
npm run start -- process --source /path/to/fake-or-mounted-card
npm run start -- watch
npm run start -- retry
npm run start -- retry --job job-id
```

`process` and `watch` pause after source detection to list Calendar customer choices. The selected customer is persisted in the job state before media is copied, so `retry` does not re-query Calendar or ask again. If multiple valid sources are detected, the app pauses and asks the operator to choose a source manually with `process --source`.

## State and retry

The ledger is stored at `statePath` from config, or `<localImportRoot>/.fly-video-state.json` by default. A job is marked complete only after copy, frame extraction, Drive upload, public sharing, and verification all succeed. Upload/share/extraction failures remain `failed_needs_review` and keep the local folder for retry. The CSV log records `not uploaded`, `uploaded`, and `failed` states with customer name and Drive link.

If OAuth login is missing, `retry` exits before mutating the job state and tells you to run `auth google`.

## Runbooks

- [Google Drive auth](docs/runbooks/google-drive-auth.md)
- [Mac smoke test](docs/runbooks/mac-smoke-test.md)
- [Troubleshooting](docs/runbooks/troubleshooting.md)
- [Plugin control plane](docs/architecture/plugin-control-plane.md)

## Standalone control plane productization

The standalone product has a Tauri launcher, React/Vite browser operations UI, localhost API, backend supervision services, and release-contract checks.

To run the working local UI during development:

```bash
npm run build
node dist/src/control-plane/runtime/control-plane-backend.js --config config.json
npm --prefix apps/control-plane-web run dev -- --port 5173
```

Then open the Vite URL shown in the terminal. The UI talks to the backend at `http://127.0.0.1:8787`, reads real config/auth/detection/job state, can toggle detection, can request a deterministic import for a detected source/customer, can retry failed jobs, can save basic config fields, and can verify wipe eligibility without deleting files.

Local validation order:

```bash
npm --prefix apps/control-plane-web run build
npm run build
node scripts/check-control-plane-integration.mjs
node scripts/release-control-plane.mjs
npm test
```

For packaged shell builds, install Rust/Cargo first if the preflight reports it missing, then run:

```bash
npm --prefix apps/control-plane-shell run build
```

For full signed release bundles, use `npm --prefix apps/control-plane-shell run build:release` in the release environment.

Release packaging is defined in `.github/workflows/release-control-plane.yml` and `docs/releases/control-plane-release-checklist.md`. Signing/notarization credentials are supplied by CI; without those secrets the release script reports an explicit `unsigned-dev` build mode.
