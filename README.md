# FLY Video Automation

Mac-first CLI automation for importing GoPro/SD-card videos, extracting JPG frames, uploading to Google Drive, and keeping retryable local state.

## What v1 does

- Detects GoPro/SD-style media sources on macOS by content (`DCIM` + videos), not just by volume name.
- Copies new videos into one local job folder per connected dump.
- Extracts JPG frames every 1 second from the local copy using FFmpeg.
- Finds or creates `TANDEM dd/mm/yyyy` under a configured Google Drive root folder.
- Uploads the complete local job folder, makes the uploaded job folder public by link, and verifies sharing before completion.
- Keeps local job folders and a file-based ledger so failed/pending jobs can be retried without reconnecting the card.
- Supports OAuth user upload for personal My Drive and service-account mode for future Shared Drive/business deployment.

## Non-goals for v1

No customer renaming, WhatsApp sharing, card wiping/formatting, automatic local cleanup, compression, dashboard, tray app, or menu bar app.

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

`process`, `watch`, and `retry` share the same Drive auth factory and processor. If multiple valid sources are detected, the app pauses and asks the operator to choose a source manually with `process --source`.

## State and retry

The ledger is stored at `statePath` from config, or `<localImportRoot>/.fly-video-state.json` by default. A job is marked complete only after copy, frame extraction, Drive upload, public sharing, and verification all succeed. Upload/share/extraction failures remain `failed_needs_review` and keep the local folder for retry.

If OAuth login is missing, `retry` exits before mutating the job state and tells you to run `auth google`.

## Runbooks

- [Google Drive auth](docs/runbooks/google-drive-auth.md)
- [Mac smoke test](docs/runbooks/mac-smoke-test.md)
- [Troubleshooting](docs/runbooks/troubleshooting.md)
- [Plugin control plane](docs/architecture/plugin-control-plane.md)
