# Troubleshooting

## Missing config

Copy `src/config/config.example.json` to `config.json`, fill in `localImportRoot`, `driveRootFolder`, timezone, OAuth credentials, and run `npm run doctor`.

## OAuth login required

Run:

```bash
npm run start -- auth google
```

Then run `npm run doctor` again. OAuth tokens are stored at `googleAuth.tokenPath`; keep that path outside the repo.

## Missing Calendar scope

If auth was completed before Calendar support was added, the token may only include Drive scope. Run:

```bash
npm run start -- auth google
```

Approve the updated consent that includes Calendar event read access.

## Token path rejected

The auth command refuses to write OAuth tokens inside the project directory. Move `googleAuth.tokenPath` to a local config folder such as:

```text
~/.config/fly-video/fly-video-automation-oauth-token.json
```

## Missing FFmpeg

Install FFmpeg and either put it on PATH or set `ffmpegPath` to the executable path. `doctor` must report FFmpeg OK before real processing.

## No media source detected

The detector looks for camera-style content: a readable `DCIM` folder with supported video files such as `.MP4` or `.MOV`. It intentionally ignores ordinary USB folders without camera media.

## Multiple sources detected

The app pauses by design. Re-run:

```bash
npm run start -- process --source /Volumes/CARD_NAME
```

## No Calendar customer events

Processing stops before copying media if the configured `calendar.calendarId` has no readable events for the jump day. Confirm the Calendar ID, timezone, and OAuth account, then run again. Calendar event titles do not need a strict format, but each relevant event should contain a customer name.

## Operator cancelled customer selection

No job is created and no media is copied. Re-run the same command and select a customer.

## Ambiguous Drive folder

If two folders with the same expected name exist under the same Drive parent, the job fails for review instead of guessing. Rename, merge, or remove the duplicate folder in Drive, then retry.

## Drive upload failure: service account quota

For personal My Drive, switch to OAuth mode. Service-account mode is for Shared Drive/business setups where the service account has usable upload permissions.

## Share verification failure

If Drive account policy blocks public-link sharing, the upload may succeed but the job will not be marked complete. Use a Drive root/account where `anyone with the link` sharing is allowed, or manually review the folder.

## Missing local files on retry

Retry is safe only when the local job folder remains. If it has been moved or deleted, the command reports review-needed instead of pretending the job can continue.

## CSV upload log sync failed

The local CSV log lives at `uploadLog.localPath` and should also exist in the configured Drive root as `uploadLog.driveFileName`. If Drive log sync fails after media upload, the customer folder can still be complete; inspect logs and retry so the operational CSV is updated.
