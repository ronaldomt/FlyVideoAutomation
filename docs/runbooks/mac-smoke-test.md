# Mac smoke test

Use this before real dropzone usage.


## Standalone UI hardware smoke

The current operator-facing validation path is UI-first. For packaged-app physical SD/GoPro validation, use:

- `docs/runbooks/physical-sd-gopro-ui-smoke.md`

The CLI smoke sections below remain useful for deterministic runtime debugging, but they are not enough to sign off the no-CLI control plane objective.

## 1. Auth and doctor

Configure OAuth first for personal My Drive:

```bash
npm run start -- auth google
npm run doctor
```

Expected result: doctor reports config OK, OAuth ready, and FFmpeg OK. If doctor says OAuth login is required, run `auth google` before processing or retrying.

## 2. Local fake source

```bash
mkdir -p /tmp/fly-card/DCIM/100GOPRO
cp /path/to/small-test-video.mp4 /tmp/fly-card/DCIM/100GOPRO/GX010001.MP4
npm run start -- process --source /tmp/fly-card
```

Expected result:

- The command lists Calendar customer choices for the jump day and waits for an operator selection.
- One local customer folder appears under `localImportRoot`, named `TD_<CUSTOMER NAME>`.
- The MP4 is copied into `TD_<CUSTOMER NAME>/VIDEOS` before frames are extracted.
- JPG files named like `001_GX010001_frame_000001.jpg` appear under `TD_<CUSTOMER NAME>/FOTOS`.
- `YYYY/##-MON/TANDEM dd/mm/yyyy/TD_<CUSTOMER NAME>/FOTOS|VIDEOS` exists under the configured Drive root.
- The media files are uploaded by the OAuth Google user into the matching Drive `FOTOS` and `VIDEOS` folders.
- Public-link sharing is verified before the ledger marks it complete.
- `fly-video-upload-log.csv` is updated locally and synced to the Drive root.

## 3. Multiple-source pause

Create two fake sources or connect two cards. Run watcher or process without `--source`. Expected result: the app logs a multiple-source pause and does not process both automatically.

## 4. Retry smoke

Temporarily break Drive auth or sharing policy, run a process, then restore auth and run:

```bash
npm run start -- retry
```

Expected result: retry resumes from the local job folder and does not require the original media source.
