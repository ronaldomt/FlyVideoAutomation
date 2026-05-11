# FLY Video Automation Local Test Report

Date: **May 8, 2026**  
Repo: `/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation`  
Local import folder: `/Users/ronaldosmacbookpro/Desktop/TD_FLY`  
Drive folder tested: `https://drive.google.com/drive/folders/15Mo8Dq_PIpw7vDNroCkjkgWgI_bCy8Hv`

## Summary

The local automation pipeline is working through:

- Config loading
- FFmpeg detection
- Local source detection
- Copying MP4 from fake SD card
- Extracting JPG frames
- Ledger/state tracking
- Retry from local job folder
- Multiple-source safety pause

The remaining blocker is **Google Drive upload authentication/storage behavior**. A Google service account was created and configured correctly, but Google rejected upload because the target folder is in a personal **My Drive**, and service accounts do not have their own usable Drive storage quota for this workflow.

## What was configured

Created/updated:

```text
/Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation/config.json
```

Current important config values:

```json
{
  "localImportRoot": "/Users/ronaldosmacbookpro/Desktop/TD_FLY",
  "driveRootFolder": "https://drive.google.com/drive/folders/15Mo8Dq_PIpw7vDNroCkjkgWgI_bCy8Hv",
  "timezone": "America/Sao_Paulo",
  "googleAuth": {
    "profile": "fly-video-automation",
    "credentialsPath": "/Users/ronaldosmacbookpro/.config/fly-video/google-service-account.json"
  },
  "ffmpegPath": "/opt/homebrew/bin/ffmpeg",
  "statePath": "/Users/ronaldosmacbookpro/Desktop/TD_FLY/.fly-video-state.json"
}
```

Created Google service account:

```text
fly-video-automation@workspace-mcp-493019.iam.gserviceaccount.com
```

Credential JSON installed at:

```text
/Users/ronaldosmacbookpro/.config/fly-video/google-service-account.json
```

The user manually shared the Drive folder with the service account.

## Commands run and results

### 1. Doctor

```bash
npm run doctor
```

Result:

```text
Config OK
FFmpeg OK
Doctor complete
```

So local config and FFmpeg are valid.

### 2. Build/test

```bash
npm run build
npm test
```

Result:

```text
11 test files passed
30 tests passed
```

### 3. Fake SD card setup

Created fake card:

```text
/tmp/fly-card/DCIM/100GOPRO/GX010001.MP4
```

Source video copied from a small local MP4.

### 4. Manual process

```bash
npm run start -- process --source /tmp/fly-card
```

Result:

- Local job folder created:

```text
/Users/ronaldosmacbookpro/Desktop/TD_FLY/job-20260508T015538Z-cwj2id
```

- MP4 copied:

```text
/Users/ronaldosmacbookpro/Desktop/TD_FLY/job-20260508T015538Z-cwj2id/DCIM_100GOPRO_GX010001.mp4
```

- JPG frames extracted:

```text
001_DCIM_100GOPRO_GX010001_frame_000001.jpg
001_DCIM_100GOPRO_GX010001_frame_000002.jpg
001_DCIM_100GOPRO_GX010001_frame_000003.jpg
001_DCIM_100GOPRO_GX010001_frame_000004.jpg
001_DCIM_100GOPRO_GX010001_frame_000005.jpg
```

Initial Drive failure before credentials were installed:

```text
Could not load the default credentials.
```

### 5. Retry after service account setup

```bash
npm run start -- retry
```

After service account credentials were configured and the folder was shared, retry got past the previous auth/folder visibility issue, but failed at upload with:

```text
Service Accounts do not have storage quota.
Leverage shared drives, or use OAuth delegation instead.
```

Current ledger:

```text
/Users/ronaldosmacbookpro/Desktop/TD_FLY/.fly-video-state.json
```

Current job status:

```text
failed_needs_review
```

Failure stage:

```text
uploading
```

## Important finding

The core product logic works locally. The blocker is not FFmpeg, local copying, frame extraction, source detection, or retry. The blocker is the Google Drive auth/storage model.

Service account + personal My Drive is the wrong model for upload unless one of these is true:

1. The target is a **Google Shared Drive**, where the service account is added as a member with upload permissions.
2. The app switches from service-account auth to **OAuth user login**, so files are uploaded as Ronaldo's actual Google account.
3. The app supports Google Workspace domain-wide delegation, which is probably overkill and may not apply to a personal Gmail account.

## Multiple-source safety test

A temporary fake mount root was created with two fake cards:

```text
/tmp/fly-multi-mounts/CARD_A
/tmp/fly-multi-mounts/CARD_B
```

Command:

```bash
npm run start -- process --config /tmp/fly-multi-config.json
```

Result:

```text
Multiple valid sources detected. Re-run with --source <path> to choose one.
```

Command:

```bash
npm run start -- watch --once --config /tmp/fly-multi-config.json
```

Result:

```text
Multiple valid media sources detected; operator choice required
```

This safety behavior works.

## Watcher test

```bash
npm run start -- watch --once
```

Result:

```text
Waiting for a valid GoPro or SD media source
```

This is expected because no real SD card was mounted under `/Volumes`.

## Recommendation for Brainstorm team

The next decision is **which Google Drive auth model the product should use**.

### Option A — Shared Drive + service account

Good if this is for a dropzone/business setup.

Pros:

- Works well for unattended automation.
- No user browser login needed during operation.
- Clean machine/service identity.
- More reliable for production.

Cons:

- Requires Google Shared Drive, likely Google Workspace.
- Personal Gmail My Drive is not enough.
- Setup is more admin-like.

### Option B — OAuth user login

Good if this is for a personal Gmail / simple local Mac setup.

Pros:

- Matches how the user naturally thinks: “upload to my Drive.”
- Avoids service account storage quota issue.
- Easier for solo/operator use.

Cons:

- Requires app changes.
- Need local token storage.
- Need refresh-token handling.
- Need first-time browser consent flow.

### Recommended direction

For this project's likely early use case, I recommend **Option B: OAuth user login**, unless the product is explicitly targeting a Google Workspace/dropzone business environment with Shared Drives.

The app should support a command like:

```bash
npm run start -- auth google
```

or:

```bash
npm run start -- login
```

Expected flow:

1. Opens Google browser login.
2. User signs in.
3. App stores OAuth token locally, probably under:

```text
/Users/ronaldosmacbookpro/.config/fly-video/google-oauth-token.json
```

4. `config.json` switches from service-account auth to OAuth profile.
5. `retry` works against personal My Drive.

## Current handoff state

Local job is still preserved and retryable:

```text
/Users/ronaldosmacbookpro/Desktop/TD_FLY/job-20260508T015538Z-cwj2id
```

Once Drive auth is fixed, this should be enough to rerun:

```bash
cd /Users/ronaldosmacbookpro/JAirvis/Codex/FLY_VideoAutomation
npm run start -- retry
```

No need to reconnect the fake SD card.

## Follow-up implementation note: OAuth unblock

A follow-up implementation added OAuth user-login support so personal My Drive uploads can run as the logged-in Google user instead of the service account.

New commands/config:

```bash
npm run start -- auth google
npm run doctor
npm run start -- retry
```

OAuth config uses:

```json
{
  "googleAuth": {
    "mode": "oauth",
    "clientCredentialsPath": "/Users/ronaldosmacbookpro/.config/fly-video/google-oauth-client.json",
    "tokenPath": "/Users/ronaldosmacbookpro/.config/fly-video/fly-video-automation-oauth-token.json"
  }
}
```

Expected preserved-job validation: after OAuth login, `retry` should use the existing local job folder and should not require `/tmp/fly-card` to be reconnected. If OAuth token is missing, retry exits before changing the job state.
