---
date: 2026-05-07
topic: gopro-drive-automation
---

# GoPro/SD Media to Google Drive Automation

## Summary

Define a Mac-first, Windows-ready hands-off batch automation for dropzone customer media. When a GoPro or SD card is connected, the system should detect new videos, import them into one local job folder, extract JPG frames every 1 second, upload the folder into the correct Google Drive date folder, make it public by link, and preserve enough state to retry safely.

---

## Problem Frame

The dropzone currently handles customer video delivery through a manual routine: connect a GoPro or SD card, create a local folder, copy videos, extract JPG screenshots, upload the folder to Google Drive, place it under the correct jump-day folder, and make the folder public by link. The Google Drive structure is date-based, and each customer delivery needs to land in the right date folder.

This manual flow is repetitive, time-sensitive, and easy to interrupt during operations. The first automation should reduce operator effort while avoiding destructive behavior, because later steps such as customer-based folder renaming, WhatsApp sharing, and card wiping depend on a trustworthy core ingest/upload pipeline.

---

## Actors

- A1. Dropzone operator: Connects the GoPro or SD card, monitors success/failure, and uses retry or manual review when needed.
- A2. Media source: A GoPro or directly mounted SD card containing customer video files.
- A3. Automation watcher: Detects eligible media sources and triggers processing.
- A4. Shared processor: Imports new videos, extracts JPGs, uploads to Google Drive, shares the folder, and records job state.
- A5. Google Drive account: Personal or dropzone/shared Google account configured for upload and sharing.

---

## Key Flows

- F1. Hands-off import and upload
  - **Trigger:** A valid GoPro or SD card source is connected.
  - **Actors:** A1, A2, A3, A4, A5
  - **Steps:**
    1. Watcher detects an eligible media source.
    2. System confirms exactly one source should be processed.
    3. Processor identifies new video files only.
    4. Processor creates one local job folder for the dump.
    5. Processor copies new videos into the local job folder.
    6. Processor extracts JPG frames every 1 second into the same job folder.
    7. Processor finds or creates the correct Google Drive date folder.
    8. Processor uploads the job folder, makes it public by link, verifies the share state, and records completion.
  - **Outcome:** Customer media and extracted JPGs are available in Google Drive under the correct date folder, with a public link and a completed local job record.
  - **Covered by:** R1, R2, R3, R4, R5, R6, R7, R8, R9, R10

- F2. Safe failure and retry
  - **Trigger:** Copying, JPG extraction, upload, or sharing fails.
  - **Actors:** A1, A4, A5
  - **Steps:**
    1. Processor keeps the local job folder.
    2. Processor records the failure state and error context.
    3. Processor does not mark the job complete.
    4. Operator can run a retry command for failed or pending jobs without reconnecting the media source when local files are already present.
  - **Outcome:** Failed work is recoverable and visible without duplicate imports or unsafe cleanup.
  - **Covered by:** R8, R9, R11, R12, R13

```mermaid
flowchart TD
  A["GoPro or SD card connected"] --> B["Watcher detects media source"]
  B --> C{"Exactly one valid source?"}
  C -- "No" --> D["Pause and notify operator"]
  C -- "Yes" --> E["Find new videos only"]
  E --> F["Create local job folder"]
  F --> G["Copy videos locally"]
  G --> H["Extract JPGs every 1 second"]
  H --> I["Find or create Drive folder TANDEM dd/mm/yyyy"]
  I --> J["Upload job folder"]
  J --> K["Set and verify public link"]
  K --> L["Mark job complete"]
  G -. "failure" .-> M["Keep local files and mark pending/review"]
  H -. "failure" .-> M
  J -. "failure" .-> M
  K -. "failure" .-> M
```

---

## Requirements

**Source detection and triggering**
- R1. The system must include a watcher in v1 that detects eligible GoPro or SD card media sources on macOS.
- R2. The system must also support a manual processor entry point so the core workflow can be run or retried without relying only on watcher behavior.
- R3. The source detector must identify valid media sources by GoPro/camera-style content, not only by device or volume name.
- R4. If zero valid sources are detected, the system should do nothing except remain ready or log status.
- R5. If multiple valid sources are detected, the system must pause and require operator choice rather than processing all sources automatically.

**Import model**
- R6. One GoPro or SD card dump must be treated as one customer/job folder.
- R7. The system must import new video files only, avoiding duplicate processing of files already imported in previous runs.
- R8. The system must copy videos to a configured local import root before extracting JPG frames or uploading.
- R9. The system must keep local job folders after successful upload in v1.

**JPG extraction**
- R10. The system must extract JPG frames from each imported video every 1 second and save those JPG files in the same local job folder as the copied videos.
- R11. JPG extraction must happen from the local copy, not directly from the GoPro or SD card.
- R12. If JPG extraction fails for one video, the system must keep the job recoverable and mark it as failed or needing review rather than falsely completing the job.

**Google Drive upload and sharing**
- R13. The system must accept a configured Google Drive root folder URL or ID where date folders are stored.
- R14. The system must look for a child Drive folder named `TANDEM dd/mm/yyyy` using the current jump date.
- R15. If the correct Drive date folder does not exist, the system must create it.
- R16. The system must upload the full local job folder into the correct Drive date folder.
- R17. The system must make the uploaded job folder public to anyone with the link.
- R18. The system must verify that public-link sharing actually succeeded before marking the job complete.
- R19. The system must support either a personal Google account or a dropzone/shared Google account through configuration, without hardcoding one account identity.

**Job state, safety, and retry**
- R20. The system must maintain a local import/job ledger sufficient to avoid duplicate imports and track each job's progress.
- R21. A job must only be marked complete after video copy, JPG extraction, Drive upload, public sharing, and completion logging all succeed.
- R22. If upload or public sharing fails, the system must keep the local folder, mark the job pending or needing review, and avoid reporting success.
- R23. v1 must include a retry command for failed or pending jobs.
- R24. Retry behavior must be safe to run without reconnecting the media source when the local job folder already contains the copied videos.

**Cross-platform posture**
- R25. v1 must be validated on macOS first.
- R26. The core processor requirements must avoid macOS-only assumptions so Windows support can be added later through Windows-specific source detection and watcher behavior.
- R27. OS-specific behavior should be limited to media-source detection, watcher setup, and any operating-system notification mechanism.

**Operator visibility**
- R28. v1 should use simple logs and/or notifications to show detected sources, processing status, completed jobs, failures, and retry-needed states.
- R29. v1 should not require a menu bar app, tray app, or local dashboard.

---

## Acceptance Examples

- AE1. **Covers R1, R3, R5.** Given two SD cards with camera-style media are connected, when the watcher scans for sources, the system pauses and asks the operator which one to process instead of importing both.
- AE2. **Covers R6, R7, R8, R10.** Given one SD card contains three new videos and several previously imported videos, when processing starts, the system creates one local job folder, copies only the three new videos, and extracts JPG frames every 1 second into that job folder.
- AE3. **Covers R13, R14, R15, R16.** Given the configured Drive root does not contain today's `TANDEM dd/mm/yyyy` folder, when a job is ready to upload, the system creates the date folder and uploads the job folder inside it.
- AE4. **Covers R17, R18, R21, R22.** Given the upload succeeds but public-link sharing fails or cannot be verified, when the job finishes its upload step, the system keeps the local job folder, records the failure, and does not mark the job complete.
- AE5. **Covers R2, R23, R24.** Given a job failed during Drive upload after local copy and JPG extraction succeeded, when the operator runs retry, the system retries from the local job folder without requiring the GoPro or SD card to be reconnected.

---

## Success Criteria

- A dropzone operator can connect a GoPro or SD card and have the system automatically process one customer/job dump with little or no manual work.
- New videos are not duplicated across repeated runs.
- Each successful job produces a local folder containing videos and JPG frames extracted every 1 second.
- Each successful job appears in the correct Google Drive date folder and has a verified public link permission.
- Failed jobs are recoverable, visible, and not confused with completed jobs.
- The requirements are clear enough for `/ce-plan` to choose implementation details without inventing product behavior, scope boundaries, or success criteria.

---

## Scope Boundaries

- Customer-name folder renaming is deferred.
- WhatsApp link sharing is deferred.
- GoPro/SD card wiping or formatting is deferred.
- Automatic local deletion, cleanup, or archive compression is deferred.
- Menu bar, tray, and local dashboard UI are deferred.
- Full Windows implementation and Windows testing are deferred, but Windows readiness must shape the core processor boundary.
- Smart splitting of one dump into multiple customers by time gap is deferred.
- Processing all connected sources automatically at once is out of scope.
- Direct extraction from the GoPro or SD card without local copy is out of scope.

---

## Key Decisions

- Watcher plus shared processor: The watcher should trigger processing, but the processor should own import, JPG extraction, upload, sharing, logging, and retry behavior so manual and watcher flows stay consistent.
- Mac-first, Windows-ready: macOS is the first validation target because no Windows test machine is available now, but the core behavior should not be designed around macOS-only assumptions.
- New-files-only import: The system should prevent duplicate processing because cards may not always be wiped between customers.
- Local copy retained: Local folders should remain after upload in v1 to make recovery and verification safer.
- Fail-safe completion: A job should not be marked complete unless upload and public sharing are verified.
- Future wipe-card gate: Any later wipe routine should only become available after a job has reached verified complete status.

---

## Dependencies / Assumptions

- FFmpeg or an equivalent cross-platform video-processing capability will be available for JPG extraction.
- Google Drive authentication can be configured on the machine running the automation.
- The operator can provide a Google Drive root folder URL or ID for the date-folder parent.
- The automation can use the local timezone/date convention appropriate for the dropzone.
- Drive folder names may use `TANDEM dd/mm/yyyy`; local filesystem folder names should avoid slash-based date formatting where the operating system disallows it.
- The first implementation can use simple logs/notifications rather than a full UI.

---

## Outstanding Questions

### Resolve Before Planning

- None.

### Deferred to Planning

- [Affects R7, R20][Technical] Decide the safest first import-ledger fingerprint for detecting already imported videos.
- [Affects R1, R3, R27][Technical] Decide the macOS watcher and source-detection mechanism while preserving a future Windows adapter boundary.
- [Affects R13-R19][Needs research] Decide the Google Drive integration method and authentication setup that works for personal and shared/dropzone accounts.
- [Affects R10-R12][Technical] Decide exact JPG naming, collision behavior, and failure handling for multi-video jobs.
- [Affects R28][Technical] Decide the simplest operator notification/log format for v1.

---

## Seed Prompt for `/ce-plan`

Use this requirements document as the source of truth for planning the first implementation of the GoPro/SD media to Google Drive automation. Plan a Mac-first implementation that remains Windows-ready by isolating watcher/source-detection behavior from the shared processor. Do not add customer-name renaming, WhatsApp sharing, card wiping, dashboard UI, or local cleanup to v1. Include validation steps for new-file import behavior, JPG extraction every 1 second, Drive date-folder creation, public-link verification, fail-safe job state, and retry of pending/failed jobs.
