---
title: "feat: Build GoPro/SD to Google Drive automation"
type: feat
status: completed
date: 2026-05-07
origin: docs/brainstorms/2026-05-07-gopro-drive-automation-requirements.md
---

# feat: Build GoPro/SD to Google Drive automation

## Summary

Build a greenfield TypeScript/Node CLI automation with a shared processing core, a macOS watcher/source-detection adapter for v1, and clear seams for future Windows support. The plan centers on safe local import, file-based job state, FFmpeg JPG extraction every 1 second, Google Drive API upload/share verification, retry behavior, and testable adapters.

---

## Problem Frame

The dropzone needs to remove repeated manual work from customer video delivery while preserving a safe recovery path. The upstream requirements define the product behavior and v1 boundaries; this plan defines the implementation structure that can be executed without inventing additional scope.

---

## Requirements

- R1. Include a watcher in v1 that detects eligible GoPro or SD card media sources on macOS.
- R2. Support a manual processor entry point so the workflow can run or retry without relying only on watcher behavior.
- R3. Identify valid media sources by GoPro/camera-style content, not only by volume name.
- R4. Do nothing except remain ready or log status when zero valid sources are detected.
- R5. Pause and require operator choice when multiple valid sources are detected.
- R6. Treat one GoPro or SD card dump as one customer/job folder.
- R7. Import new video files only.
- R8. Copy videos to a configured local import root before extracting JPG frames or uploading.
- R9. Keep local job folders after successful upload in v1.
- R10. Extract JPG frames from each imported video every 1 second into the same job folder.
- R11. Extract JPGs from the local copy, not directly from the GoPro or SD card.
- R12. Keep jobs recoverable and mark them failed/review-needed when JPG extraction fails.
- R13. Accept a configured Google Drive root folder URL or ID.
- R14. Look for a child Drive folder named `TANDEM dd/mm/yyyy` using the current jump date.
- R15. Create the correct Drive date folder if missing.
- R16. Upload the full local job folder into the correct Drive date folder.
- R17. Make the uploaded job folder public to anyone with the link.
- R18. Verify public-link sharing before marking the job complete.
- R19. Support personal or dropzone/shared Google account configuration without hardcoding identity.
- R20. Maintain a local import/job ledger sufficient to avoid duplicates and track job progress.
- R21. Mark a job complete only after copy, JPG extraction, Drive upload, public sharing, and completion logging all succeed.
- R22. If upload or public sharing fails, keep the local folder, mark pending/review-needed, and avoid reporting success.
- R23. Include a retry command for failed or pending jobs.
- R24. Retry safely without reconnecting media when local files are already present.
- R25. Validate v1 on macOS first.
- R26. Keep the core processor free of macOS-only assumptions so Windows support can be added later.
- R27. Limit OS-specific behavior to media-source detection, watcher setup, and OS notification mechanism.
- R28. Use simple logs and/or notifications for detected sources, processing status, completion, failures, and retry-needed states.
- R29. Do not require a menu bar app, tray app, or local dashboard.

**Origin actors:** A1 Dropzone operator, A2 Media source, A3 Automation watcher, A4 Shared processor, A5 Google Drive account.
**Origin flows:** F1 Hands-off import and upload, F2 Safe failure and retry.
**Origin acceptance examples:** AE1 multiple-source pause, AE2 new-video import and 1-second JPG extraction, AE3 Drive date-folder creation/upload, AE4 share verification failure, AE5 retry from local files.

---

## Scope Boundaries

- Customer-name folder renaming is deferred.
- WhatsApp link sharing is deferred.
- GoPro/SD card wiping or formatting is deferred.
- Automatic local deletion, cleanup, or archive compression is deferred.
- Menu bar, tray, and local dashboard UI are deferred.
- Full Windows implementation and Windows testing are deferred, but Windows readiness shapes the core processor boundary.
- Smart splitting of one dump into multiple customers by time gap is deferred.
- Processing all connected sources automatically at once is out of scope.
- Direct extraction from the GoPro or SD card without local copy is out of scope.

### Deferred to Follow-Up Work

- Windows source detector and watcher adapter: implement after macOS v1 is stable and a Windows machine is available for validation.
- Card wipe routine: implement only after complete-job verification is proven reliable.
- Customer delivery workflow: customer-based rename and WhatsApp sharing belong to a later product pass.
- Operator UI: menu bar, tray, or dashboard should be considered only after the CLI workflow has real dropzone usage feedback.

---

## Context & Research

### Relevant Code and Patterns

- This is a greenfield repo; there are no existing application modules, tests, package configuration, or local conventions to preserve.
- The origin requirements document is the primary local artifact: `docs/brainstorms/2026-05-07-gopro-drive-automation-requirements.md`.
- Because the repo is empty, the plan should create a minimal TypeScript CLI project with clear module boundaries rather than adapting existing code.

### Institutional Learnings

- No repo-local `docs/solutions/` learnings exist yet.
- The requirements doc already captures the important product decisions from the brainstorm, including fail-safe completion, local-copy retention, and future card-wipe gating.

### External References

- Google Drive API search supports folder/file filtering with `files.list`, query strings, field selection, and parent-folder queries: [Search for files and folders](https://developers.google.com/drive/api/guides/search-files).
- Google Drive folders are files with MIME type `application/vnd.google-apps.folder` and can be created with `files.create`: [Create and populate folders](https://developers.google.com/workspace/drive/api/guides/folder).
- Google Drive uploads should use resumable upload for large files and interruption-prone transfers: [Upload file data](https://developers.google.com/drive/api/v3/manage-uploads).
- Google Drive permissions can be created for a file/folder using `permissions.create`; concurrent permission operations on the same file are not supported: [permissions.create](https://developers.google.com/drive/api/reference/rest/v3/permissions/create).
- Google’s Node client supports OAuth2/service-account style authentication and Drive media uploads using streams: [google-api-nodejs-client](https://github.com/googleapis/google-api-nodejs-client).
- FFmpeg is a general media converter that reads inputs, applies filters, and writes outputs; frame-rate filtering is supported through its filter system: [ffmpeg documentation](https://ffmpeg.org/ffmpeg.html), [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html).
- Node’s raw `fs.watch` has platform caveats, so watcher behavior should be isolated behind an adapter and not treated as the durable core contract: [Node.js fs.watch](https://nodejs.org/api/fs.html).
- Chokidar provides normalized cross-platform file watching and supports waiting for chunked writes to settle, but v4 no longer supports glob patterns directly: [chokidar](https://www.npmjs.com/package/chokidar).

---

## Key Technical Decisions

- TypeScript/Node CLI foundation: Node is cross-platform, has official Google API support, can spawn FFmpeg, can inspect filesystems, and keeps future Windows support feasible.
- Shared processor as the center: watcher, manual command, and retry command should all call the same processing orchestration instead of duplicating workflow logic.
- Adapter boundary for OS-specific behavior: macOS source discovery, watcher setup, and notifications are separate from the core processor; future Windows adapters can implement the same conceptual interfaces.
- Google Drive API over desktop sync: direct API integration gives explicit folder lookup/creation, upload result handling, permission creation, and share verification instead of depending on opaque sync state.
- FFmpeg as an external binary dependency: v1 should check for FFmpeg and invoke it for extraction, rather than bundling video-processing logic into the app.
- File-based local state first: a JSON or SQLite-lite style state file is enough for a single-machine v1; a full database is unnecessary carrying cost.
- New-file fingerprint: the initial duplicate-detection fingerprint should use stable source metadata available before copy, with room to strengthen later if collisions or renamed files become a real problem.
- Upload safety over throughput: Drive uploads and permission changes should be serialized per job folder so folder state is understandable and permission operations are not concurrent on the same folder.

---

## Open Questions

### Resolved During Planning

- Technology stack: use TypeScript/Node for CLI, watcher, filesystem orchestration, Google Drive integration, and testability.
- Google Drive integration method: use the Google Drive API through Google’s Node client instead of Google Drive desktop sync.
- JPG extraction tool: use FFmpeg as an external binary dependency checked by the app.
- State store shape: use a local file-based state store for v1 rather than a database.
- Test strategy: use mocked Drive calls and fake media folders for normal test coverage; reserve real Drive/GoPro tests for manual smoke validation.

### Deferred to Implementation

- Exact package manager and dependency versions: choose during scaffolding based on available local tooling.
- Exact auth setup UX: decide the smallest OAuth/service-account bootstrap flow while implementing the Drive client.
- Exact import fingerprint fields: finalize after inspecting representative GoPro/SD file metadata, but keep it metadata-based and ledger-backed for v1.
- Exact notification mechanism on macOS: implement the simplest reliable operator signal available without adding a UI.
- Exact JPG naming convention: choose during implementation, but it must avoid collisions across multiple source videos in one job folder.

---

## Output Structure

    package.json
    tsconfig.json
    vitest.config.ts
    README.md
    .gitignore
    src/
      cli/
        index.ts
        commands/
          process.ts
          retry.ts
          watch.ts
          doctor.ts
      config/
        config.ts
        config.example.json
      core/
        processor.ts
        jobs.ts
        ledger.ts
        source.ts
        paths.ts
      media/
        ffmpeg.ts
        frame-extractor.ts
      drive/
        auth.ts
        drive-client.ts
        folder-service.ts
        uploader.ts
        sharing.ts
      platform/
        source-detector.ts
        watcher.ts
        notifications.ts
        mac/
          source-detector.ts
          watcher.ts
          notifications.ts
        windows/
          source-detector.placeholder.ts
          watcher.placeholder.ts
      logging/
        logger.ts
      state/
        file-store.ts
      test-support/
        fixtures.ts
        fake-drive.ts
    tests/
      core/
        processor.test.ts
        ledger.test.ts
        source.test.ts
      media/
        frame-extractor.test.ts
      drive/
        folder-service.test.ts
        uploader.test.ts
        sharing.test.ts
      platform/
        mac-source-detector.test.ts
      cli/
        process-command.test.ts
        retry-command.test.ts
        watch-command.test.ts

The tree is a scope declaration showing the expected shape. The implementer may adjust names or grouping if implementation reveals a simpler layout, but the adapter/core separation should remain intact.

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```mermaid
flowchart TD
  A["watch command"] --> B["macOS watcher adapter"]
  C["process command"] --> D["shared processor"]
  E["retry command"] --> D
  B --> F["source detector"]
  F --> D
  D --> G["ledger/job state"]
  D --> H["local import folder"]
  D --> I["FFmpeg frame extractor"]
  D --> J["Drive folder service"]
  D --> K["Drive uploader"]
  D --> L["Drive sharing verifier"]
  D --> M["logs/notifications"]
```

```mermaid
stateDiagram-v2
  [*] --> detected
  detected --> copying
  copying --> copied
  copied --> extracting_frames
  extracting_frames --> frames_extracted
  frames_extracted --> uploading
  uploading --> uploaded
  uploaded --> sharing
  sharing --> complete
  copying --> failed_needs_review
  extracting_frames --> failed_needs_review
  uploading --> failed_needs_review
  sharing --> failed_needs_review
  failed_needs_review --> retrying
  retrying --> uploading
  retrying --> extracting_frames
```

---

## Implementation Units

### U1. Project scaffold and configuration foundation

**Goal:** Create the TypeScript CLI project skeleton, configuration loading, sample config, and dependency checks needed by all later units.

**Requirements:** R2, R13, R19, R25, R26, R28

**Dependencies:** None

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `README.md`
- Create: `src/cli/index.ts`
- Create: `src/cli/commands/doctor.ts`
- Create: `src/config/config.ts`
- Create: `src/config/config.example.json`
- Test: `tests/cli/process-command.test.ts`

**Approach:**
- Establish a CLI with commands for `doctor`, `process`, `watch`, and `retry`, even if later units fill in most behavior.
- Define config fields for local import root, Drive root folder URL/ID, timezone, Google auth profile/credential path, FFmpeg path, and watcher options.
- Keep config portable across macOS and Windows by avoiding platform-specific path assumptions in default values.
- Add a `doctor` command that can report missing config and missing external dependencies without running the workflow.

**Execution note:** Start with tests around config validation and CLI command dispatch before filling in downstream behavior.

**Patterns to follow:**
- Origin document scope and boundaries in `docs/brainstorms/2026-05-07-gopro-drive-automation-requirements.md`.

**Test scenarios:**
- Happy path: given a complete config file, loading config returns normalized values for import root, Drive root ID/URL, timezone, and FFmpeg path.
- Edge case: given no config file, the CLI reports actionable setup guidance rather than trying to process media.
- Error path: given a config with a missing local import root or invalid Drive root identifier, validation fails before watcher or processor work starts.
- Error path: given FFmpeg is not found on PATH and no configured FFmpeg path exists, `doctor` reports the missing dependency.

**Verification:**
- A developer can run the CLI help/doctor command and see required configuration and dependency status.
- Config parsing has test coverage and does not require real Google Drive or media devices.

---

### U2. Local job ledger and state lifecycle

**Goal:** Implement the local state model that tracks imports, prevents duplicate video processing, records job progress, and enables safe retry.

**Requirements:** R7, R20, R21, R22, R23, R24; F2; AE5

**Dependencies:** U1

**Files:**
- Create: `src/core/jobs.ts`
- Create: `src/core/ledger.ts`
- Create: `src/state/file-store.ts`
- Test: `tests/core/ledger.test.ts`

**Approach:**
- Model jobs as stateful local records with enough progress markers to distinguish copied, extracted, uploaded, shared, complete, and failed/review-needed work.
- Track imported source videos using a v1 metadata fingerprint that can be computed before copying.
- Make state writes durable enough that process interruption does not silently lose in-progress jobs.
- Keep job state independent of macOS volume paths so retry can work from local job folders after the source is disconnected.

**Execution note:** Implement state transitions test-first because fail-safe completion is the core safety guarantee.

**Patterns to follow:**
- Origin state expectations from F2 and requirements R20-R24.

**Test scenarios:**
- Happy path: given a new source video fingerprint, the ledger reports it as new and records it after successful copy.
- Edge case: given a previously imported fingerprint, the ledger excludes it from a later import batch.
- Error path: given a job fails during upload, the ledger marks it failed/review-needed and does not mark complete.
- Error path: given a process interruption after copy but before upload, reloading state preserves enough information to retry from the local folder.
- Covers AE5. Integration: given a failed job with local files present, retry lookup returns the local job folder without requiring source media.

**Verification:**
- Ledger tests prove duplicate prevention, state persistence, failed-state preservation, and retry lookup.

---

### U3. Cross-platform source model and macOS source detection

**Goal:** Detect eligible GoPro/SD media sources on macOS by content, while preserving an adapter seam for future Windows detection.

**Requirements:** R1, R3, R4, R5, R25, R26, R27; F1; AE1

**Dependencies:** U1, U2

**Files:**
- Create: `src/core/source.ts`
- Create: `src/platform/source-detector.ts`
- Create: `src/platform/mac/source-detector.ts`
- Create: `src/platform/windows/source-detector.placeholder.ts`
- Test: `tests/core/source.test.ts`
- Test: `tests/platform/mac-source-detector.test.ts`

**Approach:**
- Define a platform-neutral source description with root path, detected media folders, candidate videos, and source metadata.
- Implement macOS detection by scanning likely mounted-volume roots and validating camera-style content such as `DCIM` plus supported video files.
- Treat multiple valid sources as a pause condition rather than auto-processing.
- Keep Windows detection as an explicit placeholder with the expected contract documented in code comments and tests around the shared interface.

**Execution note:** Use fake mounted-volume fixtures for tests; do not require a real GoPro or SD card in automated tests.

**Patterns to follow:**
- Requirements R3-R5 and AE1 from the origin document.

**Test scenarios:**
- Happy path: given one fake mounted volume with `DCIM` and `.MP4` files, source detection returns one valid source.
- Edge case: given a mounted volume without camera-style folders or videos, source detection ignores it.
- Covers AE1. Edge case: given two valid fake sources, detection returns a multiple-source result that requires operator choice.
- Error path: given an unreadable candidate folder, detection logs or records the issue without crashing the watcher.
- Integration: source detection output can be consumed by the shared processor without macOS-only fields.

**Verification:**
- Tests prove source detection is content-based, handles zero/one/multiple sources, and keeps platform-specific logic behind the adapter.

---

### U4. Shared processor and local import workflow

**Goal:** Implement the core orchestration that creates one local job folder per dump, imports new videos only, and prepares jobs for media extraction and upload.

**Requirements:** R2, R6, R7, R8, R9, R20, R21; F1; AE2

**Dependencies:** U1, U2, U3

**Files:**
- Create: `src/core/processor.ts`
- Create: `src/core/paths.ts`
- Create: `src/cli/commands/process.ts`
- Test: `tests/core/processor.test.ts`
- Test: `tests/cli/process-command.test.ts`

**Approach:**
- Processor accepts a source from any detector/command path and creates a timestamped local job folder under the configured import root.
- Processor filters candidate videos through the ledger before copying.
- Processor copies files locally before any FFmpeg or Drive work starts.
- Processor records each meaningful state transition so retry and review can understand where the job stopped.
- Manual `process` command can run the same processor against detected sources or a supplied local test/source path.

**Execution note:** Implement new-file filtering and local-copy behavior test-first, because incorrect duplicate handling creates operational confusion.

**Patterns to follow:**
- Requirements R6-R9 and AE2 from the origin document.

**Test scenarios:**
- Covers AE2. Happy path: given one source with three new videos and two previously imported videos, processor copies only the three new videos into one local job folder.
- Edge case: given a valid source with no new videos, processor logs no-op status and does not create a misleading completed job.
- Error path: given a copy failure for one video, processor marks the job failed/review-needed and keeps already copied files.
- Integration: manual process command invokes the shared processor and does not duplicate watcher logic.

**Verification:**
- Processor tests prove one-dump/one-folder behavior, new-file filtering, local-copy-before-processing, and safe copy failure handling.

---

### U5. FFmpeg frame extraction

**Goal:** Extract JPG frames every 1 second from locally copied videos and preserve recoverable job state when extraction fails.

**Requirements:** R10, R11, R12, R21, R22; F1, F2; AE2

**Dependencies:** U1, U2, U4

**Files:**
- Create: `src/media/ffmpeg.ts`
- Create: `src/media/frame-extractor.ts`
- Test: `tests/media/frame-extractor.test.ts`

**Approach:**
- Wrap FFmpeg invocation behind a small media service so command construction, process execution, and error mapping are isolated from the processor.
- Extract frames from local copied video paths only.
- Name JPGs so frames from multiple videos in the same job folder cannot collide.
- Treat extraction failure as a job failure/review-needed condition rather than a partial success.
- Keep the extractor independently testable by mocking process execution; add optional manual smoke guidance for a real MP4 file.

**Execution note:** Unit-test command construction and failure mapping without requiring FFmpeg; add a manual smoke verification note for real video extraction.

**Patterns to follow:**
- FFmpeg docs for input/output processing and filters.
- Origin requirements R10-R12.

**Test scenarios:**
- Covers AE2. Happy path: given a local copied video, extractor requests 1-frame-per-second JPG output in the job folder.
- Edge case: given two videos with the same base name from different source folders, output names remain collision-safe.
- Error path: given FFmpeg exits unsuccessfully, extractor returns a structured failure and processor marks the job failed/review-needed.
- Error path: given an input path outside the local job folder, extraction is rejected to preserve R11.

**Verification:**
- Tests prove 1-second extraction intent, local-only input enforcement, collision-safe naming, and failure propagation.

---

### U6. Google Drive folder, upload, sharing, and verification

**Goal:** Integrate with Google Drive API to find/create the tandem date folder, upload the local job folder, set public-link permissions, and verify sharing before completion.

**Requirements:** R13, R14, R15, R16, R17, R18, R19, R21, R22; F1, F2; AE3, AE4

**Dependencies:** U1, U2, U4, U5

**Files:**
- Create: `src/drive/auth.ts`
- Create: `src/drive/drive-client.ts`
- Create: `src/drive/folder-service.ts`
- Create: `src/drive/uploader.ts`
- Create: `src/drive/sharing.ts`
- Create: `src/test-support/fake-drive.ts`
- Test: `tests/drive/folder-service.test.ts`
- Test: `tests/drive/uploader.test.ts`
- Test: `tests/drive/sharing.test.ts`

**Approach:**
- Parse the configured Drive root URL/ID into a root folder ID used by Drive API calls.
- Locate date folders by exact name under the configured root and create the folder when missing.
- Upload local job folder contents into a new Drive folder under the date folder.
- Use stream-based uploads for media/JPG files so large GoPro videos do not need to fit in memory.
- Create public reader permission on the uploaded job folder and then verify the folder is no longer limited/private before marking the job complete.
- Serialize permission changes for a job folder to avoid conflicting concurrent permission operations.
- Keep auth profile/config generic enough for personal or shared/dropzone accounts.

**Execution note:** Mock Drive API behavior in normal tests; add a manual smoke checklist for real Drive credentials and a non-production folder.

**Patterns to follow:**
- Google Drive API search, folder creation, upload, and permission references listed in Context & Research.

**Test scenarios:**
- Covers AE3. Happy path: given no matching `TANDEM dd/mm/yyyy` folder under the root, folder service creates it and returns its ID.
- Happy path: given an existing matching date folder under the root, folder service reuses it instead of creating a duplicate.
- Happy path: given a local job folder with videos and JPGs, uploader creates a Drive job folder and uploads all files under it.
- Covers AE4. Error path: given sharing creation succeeds but verification says visibility is still limited, the job is marked failed/review-needed and not complete.
- Error path: given upload failure after some files are uploaded, job remains retryable and local files are preserved.
- Integration: mocked Drive flow covers find/create date folder, upload job folder, set permission, verify sharing, and complete-state transition.

**Verification:**
- Drive tests prove date-folder creation/reuse, upload behavior, public-share verification, failure handling, and no false completion.

---

### U7. Watcher, retry command, logging, and operator visibility

**Goal:** Wire the macOS watcher and retry command into the shared processor, and provide simple operator-facing status through logs/notifications.

**Requirements:** R1, R2, R4, R5, R22, R23, R24, R27, R28, R29; F1, F2; AE1, AE5

**Dependencies:** U1, U2, U3, U4, U5, U6

**Files:**
- Create: `src/platform/watcher.ts`
- Create: `src/platform/mac/watcher.ts`
- Create: `src/platform/notifications.ts`
- Create: `src/platform/mac/notifications.ts`
- Create: `src/cli/commands/watch.ts`
- Create: `src/cli/commands/retry.ts`
- Create: `src/logging/logger.ts`
- Test: `tests/cli/watch-command.test.ts`
- Test: `tests/cli/retry-command.test.ts`

**Approach:**
- Watcher monitors for mounted-source changes on macOS and calls source detection after a debounce/stability window.
- Watcher does not own workflow logic; it hands selected sources to the shared processor.
- Add protection against overlapping processing for the same source.
- Retry command finds failed/pending jobs in the ledger and resumes from the latest safe local state.
- Logs should make the major operator states visible: waiting, source detected, multiple sources paused, importing, extracting, uploading, sharing, complete, failed/retry-needed.
- Notifications remain simple and optional; logs are the durable source of truth.

**Execution note:** Use fake watcher events and fake ledger jobs in automated tests; do not depend on actual macOS mount events in CI/local tests.

**Patterns to follow:**
- Chokidar or Node watcher behavior should be wrapped, not exposed directly across the app.
- Origin requirements R1-R5 and R23-R29.

**Test scenarios:**
- Covers AE1. Edge case: given watcher detects multiple valid sources, it logs/notifications a pause state and does not start processing automatically.
- Happy path: given watcher detects exactly one valid source, it invokes the shared processor once after the debounce/stability window.
- Error path: given the same source emits repeated mount/change events, watcher does not start overlapping duplicate jobs.
- Covers AE5. Happy path: given a failed upload job with local files present, retry command resumes the upload/share path without source media.
- Error path: given retry is requested for a job missing local files, the command reports review-needed rather than pretending it can continue.

**Verification:**
- Watch/retry tests prove watcher-to-processor integration, duplicate-event guardrails, multiple-source pause behavior, and safe retry.

---

### U8. End-to-end validation docs and manual smoke checklist

**Goal:** Document setup, configuration, and manual smoke validation for the first Mac-tested workflow without adding v1 product scope.

**Requirements:** R25, R28, R29; success criteria from origin

**Dependencies:** U1, U2, U3, U4, U5, U6, U7

**Files:**
- Modify: `README.md`
- Create: `docs/runbooks/mac-smoke-test.md`
- Create: `docs/runbooks/google-drive-auth.md`
- Create: `docs/runbooks/troubleshooting.md`

**Approach:**
- Document how to configure local import root, Drive root folder ID/URL, timezone, auth, and FFmpeg.
- Document the expected operator lifecycle for watch, process, retry, and doctor commands.
- Include a Mac smoke checklist using a test SD-card-like folder and a non-production Drive root folder.
- Explicitly list v1 non-goals so future work does not accidentally implement WhatsApp, wipe-card, cleanup, or dashboard scope inside this plan.

**Patterns to follow:**
- Keep docs operator-focused and plain-language; avoid leaking internal implementation details more than necessary.

**Test scenarios:**
- Test expectation: none -- this unit is documentation/runbook work, not feature-bearing code.

**Verification:**
- A new operator/developer can read the README/runbooks and understand setup, smoke validation, retry, and what v1 intentionally does not do.

---

## System-Wide Impact

- **Interaction graph:** CLI commands, watcher adapter, shared processor, ledger, FFmpeg extractor, Drive services, and logger/notifications all interact through the processor boundary.
- **Error propagation:** Failures should travel back as structured job failures that update ledger state and operator logs; they should not escape as unhandled crashes during normal processing.
- **State lifecycle risks:** Partial copy, partial extraction, partial upload, and partial share states are expected and must remain retryable/reviewable.
- **API surface parity:** Manual process, watcher-triggered process, and retry should use the same processor/state rules.
- **Integration coverage:** Mocked Drive integration and fake media fixtures are required because unit tests alone will not prove multi-step job lifecycle behavior.
- **Unchanged invariants:** v1 never wipes cards, never deletes local copies, never sends WhatsApp messages, and never auto-processes multiple sources at once.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Google auth setup is harder than expected for personal/shared accounts | Keep auth isolated in `src/drive/auth.ts`, document the chosen setup, and test Drive logic with mocks before real credentials are required |
| Drive upload succeeds but public sharing is blocked by account/admin policy | Verify sharing after permission changes and keep job failed/review-needed if public-link state cannot be confirmed |
| Watcher fires multiple events for one mount/source | Add debounce/stability window and processor overlap guard |
| Duplicate detection misses renamed or altered files | Start with metadata fingerprint and keep the ledger boundary easy to strengthen later |
| FFmpeg unavailable or incompatible | `doctor` checks dependency before processing; extractor reports structured failure |
| Large GoPro files cause memory pressure | Use local copy first and stream uploads rather than buffering whole files |
| Windows readiness gets lost during Mac-first implementation | Keep OS-specific code inside platform adapters and include placeholder Windows adapter files/contracts |
| Job state corrupts after interruption | Use durable state writes and tests for reload/retry scenarios |

---

## Documentation / Operational Notes

- `README.md` should explain installation, config, `doctor`, `watch`, `process`, and `retry` at an operator-friendly level.
- `docs/runbooks/google-drive-auth.md` should explain the chosen v1 auth setup and how to switch from personal to dropzone/shared account config.
- `docs/runbooks/mac-smoke-test.md` should validate the workflow with a fake SD-card-style source and a non-production Drive root folder before real dropzone usage.
- `docs/runbooks/troubleshooting.md` should cover missing FFmpeg, missing config, multiple source detection, Drive auth failure, upload failure, share verification failure, and retry.

---

## Sources & References

- **Origin document:** [docs/brainstorms/2026-05-07-gopro-drive-automation-requirements.md](../brainstorms/2026-05-07-gopro-drive-automation-requirements.md)
- Google Drive file/folder search: [Search for files and folders](https://developers.google.com/drive/api/guides/search-files)
- Google Drive folder creation: [Create and populate folders](https://developers.google.com/workspace/drive/api/guides/folder)
- Google Drive uploads: [Upload file data](https://developers.google.com/drive/api/v3/manage-uploads)
- Google Drive permissions: [permissions.create](https://developers.google.com/drive/api/reference/rest/v3/permissions/create)
- Google Node client: [google-api-nodejs-client](https://github.com/googleapis/google-api-nodejs-client)
- FFmpeg CLI docs: [ffmpeg documentation](https://ffmpeg.org/ffmpeg.html)
- FFmpeg filters: [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html)
- Node watcher caveats: [Node.js fs.watch](https://nodejs.org/api/fs.html)
- Chokidar watcher library: [chokidar](https://www.npmjs.com/package/chokidar)
