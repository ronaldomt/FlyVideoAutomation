# Mac smoke test

Use this before real dropzone usage.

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

- One local job folder appears under `localImportRoot`.
- The MP4 is copied before frames are extracted.
- JPG files named like `001_GX010001_frame_000001.jpg` appear in the same job folder.
- A `TANDEM dd/mm/yyyy` folder exists under the configured Drive root.
- The job folder is uploaded by the OAuth Google user.
- Public-link sharing is verified before the ledger marks it complete.

## 3. Multiple-source pause

Create two fake sources or connect two cards. Run watcher or process without `--source`. Expected result: the app logs a multiple-source pause and does not process both automatically.

## 4. Retry smoke

Temporarily break Drive auth or sharing policy, run a process, then restore auth and run:

```bash
npm run start -- retry
```

Expected result: retry resumes from the local job folder and does not require the original media source.
