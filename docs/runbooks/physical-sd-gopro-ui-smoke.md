# Physical SD/GoPro UI smoke runbook

Use this runbook only with **expendable media**. The final `Yes` branch intentionally deletes source files from the card/camera after deterministic local verification.

## Purpose

This is the last hardware validation needed before treating the control plane as operator-ready. It verifies real removable-media behavior, macOS permissions, real GoPro/SD folder semantics, UI-only operation, local copy/JPG extraction, Drive upload/sharing, CSV logging, and optional source deletion.

## Preconditions

- Use the packaged operator app, not terminal commands for normal operation.
- Google auth and Drive root are configured in the UI.
- FFmpeg path is configured in the UI.
- Local import root and upload-log path are configured in the UI.
- Use a card/camera that can be safely modified.
- Put a small real test video under a GoPro/SD-style path such as `DCIM/100GOPRO/GX_TEST.MP4`.
- If validating deletion, make a backup first or use disposable media.

## Smoke A: detect real media without mutation

1. Insert the SD card or connect the GoPro.
2. Open **FLY Video Control Plane** from the installed app.
3. Turn on **Media Detection** from the sidebar.
4. Expected UI result:
   - Header shows `Detection · Source detected`.
   - Media Detection panel shows the mounted source path, file count, and size.
   - If multiple sources are present, import buttons stay blocked until the operator resolves the source choice.
5. Record:
   - macOS volume path.
   - source label.
   - detected videos and sizes.
   - screenshot path.

## Smoke B: full import with `No, keep source files`

1. In the detected source panel, choose **No, keep source files**.
2. Select a calendar customer or enter a manual customer.
3. Click the import button.
4. Wait for the job to reach `Complete` in **Job History**.
5. Verify:
   - Local folder exists: `TD_<customer>/`.
   - `VIDEOS/` contains the copied MP4(s).
   - `FOTOS/` contains extracted JPG(s).
   - Local copied file sizes match the source file sizes.
   - The source files still exist on the SD/GoPro.
   - Job History shows `Complete` and a wired `Drive ↗` button.
   - CSV upload log contains the job row with `status=uploaded` and the Drive folder link.

## Smoke C: full import with `Yes, after local verification`

Only run this on expendable media.

1. Put a second disposable test video on the card/camera.
2. Turn Media Detection on again if needed.
3. Choose **Yes, after local verification**.
4. Select a calendar customer or enter a manual customer.
5. Click the import button.
6. Wait for `Complete` in **Job History**.
7. Verify:
   - Local copied file sizes match the original source fingerprints recorded in state.
   - JPG frames exist under `FOTOS/`.
   - Source-deletion state is `deleted`.
   - The deleted file path is listed in `deletedFiles`.
   - The source file no longer exists on the card/camera.
   - Upload log has `status=uploaded`.
   - Drive link opens from the UI.

## Evidence template

```text
Date:
Mac:
App artifact/version:
Volume path:
Filesystem/card/camera type:

Detection:
- Source ID/path:
- Videos detected:
- UI screenshot:

No-delete job:
- Job ID:
- Customer:
- Local VIDEOS evidence:
- Local FOTOS evidence:
- Source files still present:
- Drive link:
- CSV row:

Delete job:
- Job ID:
- Customer:
- Local copy size check:
- SourceDeletion state:
- Source files absent:
- Drive link:
- CSV row:

Permission prompts or issues:
Decision: PASS / FAIL
```

## Stop conditions

Stop and do not continue destructive validation if:

- macOS asks for an unclear permission grant.
- more than one source appears and the intended source is ambiguous.
- source file sizes are unexpectedly large.
- the media is not confirmed expendable.
- any local copy size differs from the source fingerprint.
- Drive auth, upload, or sharing verification fails.
