---
title: "feat: Add calendar customer Drive workflow"
type: feat
status: completed
date: 2026-05-11
origin: docs/brainstorms/2026-05-11-hybrid-plugin-calendar-customer-workflow-requirements.md
---

# feat: Add calendar customer Drive workflow

## Summary

Extend the existing TypeScript CLI/runtime with a customer-selection preparation layer, Google Calendar read support, customer-aware local job folders, and a year/month/day/customer Drive hierarchy. The plan keeps processing, upload, sharing verification, and retry in deterministic services while adding seams that a future plugin UI can drive without rewriting core workflow behavior.

---

## Problem Frame

The current workflow imports and uploads media, but it still treats each job as an anonymous timestamped dump under a single date folder. The dropzone needs each one-dump-per-customer job to be tied to a Calendar customer and stored under the operational Drive archive structure defined in the origin document.

---

## Requirements

- R1. Retrieve all Google Calendar events for the jump day when preparing a customer-specific import.
- R2. Treat Calendar event formats as variable; do not require the same `Name - WhatsApp - age - weight - jump type` structure for every event.
- R3. Extract a customer name from each relevant Calendar event, assuming every relevant event contains at least a customer name.
- R4. Present jump-day customer names to the operator before committing the media dump to a customer folder.
- R5. Require operator selection of the customer for the connected GoPro/SD dump; do not implement fully automatic final customer matching in this plan.
- R6. Name the local customer folder `TD_<CUSTOMER NAME>` after customer selection.
- R7. Ensure the local customer folder contains `FOTOS` and `VIDEOS` child folders.
- R8. Store original video files under local `VIDEOS`.
- R9. Store extracted JPG screenshots under local `FOTOS`.
- R10. Allow setup/configuration to provide or select the Google Drive root folder URL.
- R11. Upload using the Drive hierarchy `<Drive root>/YYYY/##-MON/TANDEM dd/mm/yyyy/TD_<CUSTOMER NAME>/FOTOS|VIDEOS`.
- R12. Use `YYYY` for year folders.
- R13. Use Portuguese `##-MON` month folders: `01-JAN`, `02-FEV`, `03-MAR`, `04-ABR`, `05-MAI`, `06-JUN`, `07-JUL`, `08-AGO`, `09-SET`, `10-OUT`, `11-NOV`, `12-DEZ`.
- R14. Keep day folders in `TANDEM dd/mm/yyyy` format.
- R15. Check and create only missing Drive year, month, day, customer, `FOTOS`, or `VIDEOS` folders.
- R16. Preserve a future frontend seam where the operator can choose the local destination folder/location without editing source files.
- R17. Until a frontend exists, allow the local parent folder to continue coming from guided setup/configuration while keeping behavior UI-compatible.
- R18. Maintain a local CSV upload log that records at least upload date, customer name, Google Drive folder link, and upload status.
- R19. Upload or update the CSV log file in the configured Google Drive root folder every time the log changes.
- R20. The upload status values must include at least `not uploaded`, `uploaded`, and `failed`.

**Origin actors:** A1 Dropzone operator, A2 Local worker/plugin runtime, A3 AI/control-plane assistant, A4 Google Calendar, A5 Google Drive.
**Origin flows:** F1 Customer-assisted media import, F2 Local customer folder creation, F3 Google Drive hierarchy creation and upload, F4 Future UI local folder selection.
**Origin acceptance examples:** AE1 mixed-format Calendar selection, AE2 local `TD_Maria Silva/FOTOS|VIDEOS`, AE3 Drive hierarchy creation for May 11, 2026, AE4 reuse existing year/month/day folders, AE5 future UI local destination selection.

---

## Scope Boundaries

- Do not build the frontend UI in this plan; only keep the workflow and command seams UI-ready.
- Do not add WhatsApp sending.
- Do not implement automatic final customer matching without operator selection.
- Do not add card wipe behavior.
- Do not replace the local worker with a cloud-only n8n execution layer.
- Do not implement frontend dashboard details.
- Do not require Calendar fields beyond the customer name for this step.

### Deferred to Follow-Up Work

- Plugin/front-end local-folder picker: wire the future UI to the customer/job preparation seam after the CLI behavior is stable.
- WhatsApp delivery: use the selected customer/event metadata and public Drive link in a later workflow.
- AI-assisted Calendar parsing: improve messy event parsing after deterministic operator selection is proven.
- Cloud integration layer: optionally hand off post-upload cloud actions to n8n/Composio after local media state remains authoritative.

---

## Context & Research

### Relevant Code and Patterns

- `src/config/config.ts` already normalizes `localImportRoot`, `driveRootFolder`, `driveRootFolderId`, `timezone`, OAuth/service-account auth fields, and watcher settings.
- `src/drive/auth.ts` centralizes Google auth/client creation for Drive and can be extended to provide shared Google API auth for Calendar.
- `src/drive/drive-client.ts` defines a narrow `DriveClient` seam used by Drive folder, upload, and sharing services.
- `src/drive/folder-service.ts` currently creates a single `TANDEM dd/mm/yyyy` folder directly under the configured root; this should become a hierarchical resolver rather than spreading folder naming into upload code.
- `src/drive/uploader.ts` already recursively uploads a local folder and streams file contents, but it currently creates a new job folder under the date folder and does not intentionally target pre-created `FOTOS` and `VIDEOS` folders.
- `src/drive/workflow.ts` composes folder lookup, upload, and public sharing verification; preserving this orchestration boundary limits churn in CLI commands.
- `src/core/processor.ts` owns duplicate filtering, local copy, extraction, upload state transitions, and retry behavior; customer context should be explicit input to the processor rather than inferred from source media.
- `src/core/paths.ts` already centralizes local file-name safety and is the right place to add customer/job folder naming helpers.
- `src/media/frame-extractor.ts` already outputs JPGs at `fps=1`; it should accept a photo output directory rather than assuming the job root.
- `src/cli/commands/process.ts`, `src/cli/commands/watch.ts`, and `src/cli/commands/retry.ts` follow dependency-injection patterns in tests, which should be preserved for Calendar and operator-selection seams.
- `src/test-support/fake-drive.ts` supports folder lookup/creation and can be extended to assert hierarchy reuse, duplicate-folder handling, and log-file create/update behavior.

### Institutional Learnings

- No repo-local `docs/solutions/` directory exists yet.
- Earlier plans established that risky gates must be deterministic: source selection, duplicate import state, local copy, upload/share verification, retry readiness, and future wipe readiness remain command/state-verified rather than AI-inferred.
- Earlier test reports showed media processing, extraction, ledger, retry, and multiple-source pause behavior already work; this plan should preserve those invariants instead of reworking them.

### External References

- Google Calendar `events.list` supports `calendarId`, `timeMin`, `timeMax`, `timeZone`, `singleEvents`, `orderBy`, pagination, and read-only Calendar scopes for retrieving jump-day events: [Events: list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list).
- Google Drive folders are files with MIME type `application/vnd.google-apps.folder`, created through `files.create` with folder MIME type and name: [Create and populate folders](https://developers.google.com/workspace/drive/api/guides/folder).
- Google Drive `files.list` supports searching/listing files and returning specific fields, which fits conservative parent/name/mime folder lookup before creation: [Search for files and folders](https://developers.google.com/workspace/drive/api/guides/search-files).
- Google Drive file content can be uploaded on create or update, and existing files should be updated with `files.update`/PATCH semantics rather than creating duplicates: [Upload file data](https://developers.google.com/drive/api/guides/manage-uploads), [files.update](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update).
- Google OAuth scopes include broad Drive scope and Calendar event read scopes; this workflow likely needs Drive write/share access plus Calendar read access: [OAuth 2.0 Scopes for Google APIs](https://developers.google.com/identity/protocols/oauth2/scopes).
- The existing `googleapis` Node client is official, supports OAuth/auth in the same package already used by this repo, and is appropriate to extend rather than adding a second Google client stack: [Google APIs Node.js Client](https://googleapis.dev/nodejs/googleapis/latest/index.html).

---

## Key Technical Decisions

- Extend the existing Google auth path instead of adding a second auth stack: Calendar and Drive should share the same OAuth token/client machinery, with scopes expanded during login when Calendar support is enabled.
- Default Calendar lookup to a configured calendar ID, with `primary` as the practical default: this keeps setup simple but leaves room for the dropzone to point at a dedicated customer calendar.
- Resolve the jump day from the configured timezone and current operating date for this plan: manual date override is useful later, but current requirements describe today's jump-day folder behavior.
- Introduce an explicit customer/job context before processor execution: the processor should receive the selected customer and destination root instead of deriving customer identity from file names, Calendar text, or AI state.
- Keep operator selection deterministic and blocking for now: mixed Calendar formats can help populate choices, but the workflow proceeds only after a selected customer is known.
- Create local `FOTOS` and `VIDEOS` before extraction/upload: local structure should mirror Drive and make retry behavior obvious.
- Make Drive hierarchy resolution idempotent and conservative: find-or-create each path segment under its immediate parent, and surface duplicate same-name folders under one parent as a review-needed condition instead of guessing.
- Preserve public-link sharing verification at the customer folder level: the customer folder is the share target because it contains both `FOTOS` and `VIDEOS`.
- Keep future UI support as an input boundary, not a UI implementation: CLI/config can provide the local destination now, while a later frontend can call the same preparation seam.
- Add a simple CSV upload log before a heavier logging system: CSV is enough for operator visibility and Drive sharing today, while keeping a later database/dashboard optional.
- Treat log sync as best-effort but visible: log failures should not make a successfully uploaded customer folder look failed, but they must be reported and retryable because the Drive root log is an operational record.

---

## Open Questions

### Resolved During Planning

- Calendar event source: use all events returned for the jump day, not only events matching a strict tandem string pattern.
- Calendar parsing baseline: extract an operator-facing name from the event summary/title first, preserve raw event context for display, and fall back to the full visible event summary when separators are inconsistent.
- Duplicate Drive folder names: because the origin requires checking existing structure and avoiding accidental duplicates, same-name folders under the same parent should be treated as ambiguous rather than silently choosing one.
- Future local folder UI seam: model local destination as an explicit job-preparation input/config value now, so a UI can supply it later.
- Upload log format: start with a local CSV file because the operator needs a simple auditable list before a dashboard exists.

### Deferred to Implementation

- Exact Calendar event parser heuristics: implementation should start simple and testable, then adjust based on real dropzone event titles.
- Exact terminal prompt UX: choose the simplest readable list format during implementation while keeping selection injectable/testable.
- Exact same-name customer collision handling: if two distinct events produce the same customer folder name on the same day, implementation should expose enough event context for the operator and avoid destructive merging.
- Exact JSON/status output additions: add only what is necessary to make this workflow observable now; broader plugin command contracts can follow the existing architecture docs later.
- Exact CSV filename and local path: choose clear defaults during implementation, with config override only if needed.

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```mermaid
flowchart TD
  A["process/watch detects exactly one media source"] --> B["Resolve jump day in configured timezone"]
  B --> C["List Calendar events for day"]
  C --> D["Parse display customer names with raw event context"]
  D --> E["Operator selects customer"]
  E --> F["Create local TD_customer structure"]
  F --> G["Copy videos to VIDEOS"]
  G --> H["Extract JPGs to FOTOS"]
  H --> I["Resolve Drive YYYY / month / TANDEM day / customer / FOTOS / VIDEOS"]
  I --> J["Upload videos and photos to matching folders"]
  J --> K["Share customer folder and verify public link"]
  K --> M["Append/update local CSV upload log"]
  M --> N["Sync CSV log to Drive root"]
  K --> L["Mark job complete"]
```

```mermaid
flowchart TB
  U1["U1 Config and auth scopes"] --> U2["U2 Calendar client and parser"]
  U1 --> U3["U3 Customer job context"]
  U2 --> U5["U5 CLI/watch selection flow"]
  U3 --> U4["U4 Local FOTOS/VIDEOS processing"]
  U3 --> U6["U6 Drive hierarchy upload"]
  U4 --> U6
  U5 --> U4
  U6 --> U8["U8 CSV upload log and Drive sync"]
  U8 --> U7["U7 Docs and operator runbooks"]
```

---

## Implementation Units

### U1. Configuration and Google auth scope foundation

**Goal:** Extend configuration and Google auth readiness so the app can read Calendar events and continue writing/sharing Drive folders with one user-oriented auth profile.

**Requirements:** R1, R10, R16, R17; supports F1, F3, F4

**Dependencies:** None

**Files:**
- Modify: `src/config/config.ts`
- Modify: `src/config/config.example.json`
- Modify: `src/drive/oauth.ts`
- Modify: `src/drive/auth.ts`
- Test: `tests/config/config.test.ts`
- Test: `tests/drive/oauth.test.ts`
- Test: `tests/drive/auth.test.ts`

**Approach:**
- Add optional Calendar configuration with a default calendar ID of `primary` and keep timezone as the date-boundary source.
- Replace the Drive-only OAuth scope constant with a Google scopes concept that includes Drive write/share capability and Calendar event read capability.
- Ensure `auth`/doctor behavior can detect when an existing OAuth token may need re-consent because Calendar scope was added after the earlier Drive-only OAuth implementation.
- Keep service-account mode structurally supported, but treat Calendar access as primarily OAuth-user oriented unless implementation proves a shared service-account deployment path is available.
- Preserve existing config loading defaults for `localImportRoot`, `driveRootFolder`, `statePath`, and watcher settings.

**Execution note:** Add config and auth tests first; auth-scope regressions are painful to discover only during manual OAuth testing.

**Patterns to follow:**
- `src/config/config.ts` normalization and validation patterns.
- `src/drive/oauth.ts` token-readiness and safe token path patterns.
- `tests/config/config.test.ts` and `tests/drive/auth.test.ts` dependency-light assertions.

**Test scenarios:**
- Happy path: config without explicit Calendar settings normalizes to a usable calendar ID default and preserves current Drive root parsing.
- Happy path: config with explicit Calendar ID normalizes that ID without changing Drive auth mode.
- Edge case: existing OAuth token with Drive-only scope is treated as needing re-auth or clearly reported as missing Calendar scope.
- Error path: missing OAuth client credentials still fails validation in OAuth mode before Calendar/Drive calls are attempted.
- Integration: `createGoogleApiAuth` remains usable by Drive client creation after scope changes.

**Verification:**
- Config/auth tests prove Calendar configuration is available to downstream units and old Drive behavior remains compatible.

---

### U2. Calendar event retrieval and customer-name extraction

**Goal:** Add a Calendar service that lists jump-day events and converts them into operator-selectable customer choices without requiring a strict event-title format.

**Requirements:** R1, R2, R3, R4, R5; covers F1 and AE1

**Dependencies:** U1

**Files:**
- Create: `src/calendar/calendar-client.ts`
- Create: `src/calendar/customer-events.ts`
- Create: `src/google/auth.ts`
- Modify: `src/drive/auth.ts`
- Test: `tests/calendar/customer-events.test.ts`
- Test: `tests/calendar/calendar-client.test.ts`

**Approach:**
- Define a small Calendar client boundary rather than letting CLI commands call `google.calendar` directly.
- Query the configured calendar for the local jump-day window using timezone-aware day bounds, `singleEvents`, start-time ordering, and pagination support.
- Represent each choice with a display customer name plus raw event context such as event summary and event start time, so duplicate or messy names remain understandable to the operator.
- Start with a conservative name extractor: prefer the first meaningful segment of the event summary/title, tolerate common separators, and fall back to the full summary when structure is inconsistent.
- Exclude cancelled/deleted events unless implementation discovers the Calendar API/client already filters them by default and tests pin that behavior.

**Execution note:** Add characterization-style parser tests with messy realistic event titles before wiring the parser into process/watch.

**Patterns to follow:**
- Existing fake client style from `src/test-support/fake-drive.ts` for API-boundary tests.
- Current logger/error patterns from CLI command tests.

**Test scenarios:**
- Covers AE1. Happy path: given events with `Name - WhatsApp - age - weight - HC`, parser returns `Name` as the display customer.
- Covers AE1. Happy path: given events with only a customer name, parser returns that name.
- Edge case: given events with extra separators or missing non-name fields, parser still returns a non-empty recognizable customer name.
- Edge case: given two events with the same parsed name but different times, choices preserve enough raw context to distinguish them in the operator list.
- Error path: Calendar API/list failure is surfaced as a preparation failure before local copy/extraction begins.
- Integration: Calendar listing handles pagination when the first response includes a next page token.

**Verification:**
- Calendar unit tests prove mixed-format events produce selectable choices, and no processor state changes are required to test parsing behavior.

---

### U3. Customer job context and UI-ready preparation seam

**Goal:** Introduce an explicit job context that carries selected customer identity, operating date, and local destination root into processing without hard-coding future UI assumptions.

**Requirements:** R4, R5, R6, R16, R17; covers F1, F4, AE1, AE5

**Dependencies:** U1, U2

**Files:**
- Modify: `src/core/jobs.ts`
- Modify: `src/core/processor.ts`
- Modify: `src/core/paths.ts`
- Create: `src/core/customer-job.ts`
- Test: `tests/core/processor.test.ts`
- Test: `tests/core/customer-job.test.ts`

**Approach:**
- Add customer-related fields to job state so retry/upload can recover the selected customer and folder names without re-reading Calendar.
- Add path helpers for safe customer folder names that preserve recognizable display names while avoiding unsafe local path characters.
- Change processor entrypoints to accept a job preparation/context object; keep a compatibility path only if needed for tests or non-customer local processing.
- Model the local parent folder as an input with config default today, so a future UI can supply a different destination without changing processor internals.
- Persist enough selected-event metadata for troubleshooting without making Calendar the source of truth during retry.

**Execution note:** Preserve current duplicate-import behavior while changing folder paths; add tests around ledger fingerprints before moving video destination paths.

**Patterns to follow:**
- `src/core/jobs.ts` job state and `Ledger` update patterns.
- `src/core/paths.ts` local filename safety helpers.
- Existing `Processor` tests for copy failures and imported-fingerprint safety.

**Test scenarios:**
- Covers AE2. Happy path: selected customer `Maria Silva` creates local job folder named `TD_Maria Silva` beneath the configured local parent.
- Covers AE5. Happy path: custom local destination input creates `TD_<CUSTOMER NAME>` beneath that destination instead of the default import root.
- Edge case: customer name with slashes, quotes, emoji, or extra whitespace is normalized into a safe folder name while retaining recognizable text.
- Edge case: retry uses persisted customer job context and does not require Calendar access again.
- Error path: missing customer selection causes processor preparation to fail before copying media.
- Integration: imported fingerprint ledger still prevents duplicate video import after folder structure changes.

**Verification:**
- Processor tests prove customer context controls local folder naming and retry remains tied to persisted state rather than fresh Calendar parsing.

---

### U4. Local `FOTOS`/`VIDEOS` media processing

**Goal:** Update local media processing so original videos and extracted JPG screenshots are stored in the required child folders under the selected customer folder.

**Requirements:** R6, R7, R8, R9; covers F2 and AE2

**Dependencies:** U3

**Files:**
- Modify: `src/core/processor.ts`
- Modify: `src/media/frame-extractor.ts`
- Modify: `src/core/paths.ts`
- Test: `tests/core/processor.test.ts`
- Test: `tests/media/frame-extractor.test.ts`

**Approach:**
- Ensure the processor creates `FOTOS` and `VIDEOS` under the customer job folder before copy/extraction.
- Copy source video files into `VIDEOS` and record those local paths in the job ledger.
- Let `FrameExtractor` receive an explicit photo output directory while continuing to validate source videos remain inside the job folder tree.
- Keep JPG extraction cadence at the existing `fps=1` behavior.
- Keep failure semantics: copy/extraction failures mark the job review-needed and keep already copied local files available for inspection/retry.

**Execution note:** Add or update processor tests around local path placement before changing extraction output paths.

**Patterns to follow:**
- Existing `Processor` copy and extraction state transitions.
- `FrameExtractor` path-safety guard.
- Existing frame extractor tests for FFmpeg argument assertions.

**Test scenarios:**
- Covers AE2. Happy path: original `.MP4` files are copied under `TD_Maria Silva/VIDEOS`.
- Covers AE2. Happy path: extracted `.jpg` files are written under `TD_Maria Silva/FOTOS`.
- Edge case: two source videos with the same base name from different source folders remain uniquely named under `VIDEOS`.
- Error path: FFmpeg failure leaves copied videos under `VIDEOS` and marks job as failed/review-needed.
- Integration: retry after extraction failure reuses existing `VIDEOS` paths and outputs JPGs to `FOTOS`.

**Verification:**
- Local filesystem tests show the required customer folder tree and media placement are created before any Drive upload occurs.

---

### U5. CLI/watch customer selection flow

**Goal:** Wire customer preparation into manual `process` and watcher-triggered processing so the operator chooses a Calendar customer before media is committed.

**Requirements:** R1, R2, R3, R4, R5, R16, R17; covers F1, F4, AE1, AE5

**Dependencies:** U2, U3

**Files:**
- Modify: `src/cli/commands/process.ts`
- Modify: `src/cli/commands/watch.ts`
- Modify: `src/platform/watcher.ts`
- Create: `src/cli/customer-selection.ts`
- Test: `tests/cli/process-command.test.ts`
- Test: `tests/cli/watch-command.test.ts`

**Approach:**
- Add a small operator-selection interface with a terminal implementation and test doubles.
- In `process`, after exactly one source is detected and before `Processor.processSource`, fetch Calendar choices and ask the operator to select one.
- In `watch`, preserve current multiple-source pause behavior; for a single source, run the same customer preparation flow before processing.
- Keep the selected customer and local destination as explicit inputs to the processor.
- Add non-interactive escape hatches only if they preserve the safety gate, such as a future command option that supplies a known customer selection from a UI/control plane; do not silently auto-select.

**Execution note:** Start with CLI tests using fake Calendar/customer selector dependencies; do not rely on real terminal input in automated tests.

**Patterns to follow:**
- Dependency injection in `processCommand`, `watchCommand`, and command tests.
- Existing `WatchCoordinator` duplicate-event guard and multiple-source pause behavior.

**Test scenarios:**
- Covers AE1. Happy path: `process --source` detects one source, lists Calendar choices through a fake selector, and calls processor with selected customer context.
- Covers AE1. Happy path: watcher single-source scan goes through the same customer selection path before processor execution.
- Edge case: no Calendar events for the jump day produces a clear no-customer-options result and does not copy media.
- Edge case: operator cancels selection and no job is created.
- Error path: Calendar retrieval failure is logged and processing stops before local copy.
- Integration: multiple-source detection still pauses before any Calendar selection or processing begins.

**Verification:**
- CLI/watch tests prove customer selection is now a pre-processing gate while existing source-safety behavior remains unchanged.

---

### U6. Hierarchical Drive folder resolution and targeted upload

**Goal:** Replace the single date-folder upload target with idempotent creation/reuse of the required Drive year/month/day/customer/media folder hierarchy.

**Requirements:** R10, R11, R12, R13, R14, R15; covers F3, AE3, AE4

**Dependencies:** U3, U4

**Files:**
- Modify: `src/drive/folder-service.ts`
- Modify: `src/drive/uploader.ts`
- Modify: `src/drive/workflow.ts`
- Modify: `src/drive/drive-client.ts` if the existing interface needs richer folder metadata
- Modify: `src/test-support/fake-drive.ts`
- Test: `tests/drive/folder-service.test.ts`
- Test: `tests/drive/uploader.test.ts`
- Test: `tests/drive/sharing.test.ts`
- Test: `tests/core/processor.test.ts`

**Approach:**
- Add folder-name helpers for year, Portuguese month, day, customer, `FOTOS`, and `VIDEOS` in one Drive-focused service or shared date-naming helper.
- Implement a parent-scoped `findOrCreateFolder` operation that filters by parent ID, exact name, folder MIME type, and non-trashed state.
- Resolve the hierarchy one segment at a time from configured Drive root to customer folder.
- Treat multiple same-name folder matches under the same parent as ambiguous and fail the job for review rather than guessing.
- Upload local `VIDEOS` contents to Drive `VIDEOS` and local `FOTOS` contents to Drive `FOTOS`, rather than recursively creating another nested copy of the customer folder.
- Share and verify the customer folder, not each child folder separately, so the public link covers both media types.
- Persist Drive IDs for the day/customer folder where useful for retry/status compatibility; keep existing `driveDateFolderId`, `driveJobFolderId`, and `publicLink` semantics understandable or rename/add fields carefully with migration-safe defaults.

**Execution note:** Add folder-service tests before touching the workflow; Drive hierarchy bugs are easier to catch at the fake-client boundary.

**Patterns to follow:**
- Existing `DriveFolderService.findOrCreateDateFolder` query style.
- Existing `DriveUploader` streaming upload and MIME inference.
- Existing `DriveSharingService.sharePublicAndVerify` completion rule.

**Test scenarios:**
- Covers AE3. Happy path: with only the Drive root existing, upload for May 11, 2026 creates `2026`, `05-MAI`, `TANDEM 11/05/2026`, `TD_Maria Silva`, `FOTOS`, and `VIDEOS`.
- Covers AE4. Happy path: with existing year/month/day folders, workflow reuses them and creates only missing customer/media folders.
- Happy path: files under local `VIDEOS` upload only to Drive `VIDEOS`; files under local `FOTOS` upload only to Drive `FOTOS`.
- Edge case: all 12 month numbers map to the required Portuguese abbreviations.
- Error path: duplicate same-name Drive folders under the same parent produce a review-needed failure rather than selecting an arbitrary ID.
- Error path: upload failure after some files are uploaded leaves the job failed/review-needed and retryable from the local customer folder.
- Integration: public sharing is created and verified on the customer folder after upload succeeds.

**Verification:**
- Fake Drive tests show exact folder hierarchy creation/reuse and upload placement, and processor integration tests still refuse to mark complete when upload/share verification fails.

---


### U8. Local CSV upload log and Drive-root sync

**Goal:** Add a simple operational log that records each customer upload locally as CSV and keeps a copy updated in the configured Google Drive root folder.

**Requirements:** R18, R19, R20; supports F3 and origin success criteria

**Dependencies:** U3, U6

**Files:**
- Create: `src/logging/upload-log.ts`
- Modify: `src/config/config.ts`
- Modify: `src/config/config.example.json`
- Modify: `src/drive/drive-client.ts`
- Modify: `src/drive/workflow.ts`
- Modify: `src/core/processor.ts`
- Modify: `src/test-support/fake-drive.ts`
- Test: `tests/logging/upload-log.test.ts`
- Test: `tests/drive/uploader.test.ts`
- Test: `tests/core/processor.test.ts`

**Approach:**
- Add a local CSV upload log with required columns for upload date, customer name, Google Drive customer folder link, and upload status.
- Use status values that include `not uploaded`, `uploaded`, and `failed`; add optional columns only if they materially help retry/troubleshooting, such as job ID or failure message.
- Write or update the local CSV at each meaningful upload state transition: before upload starts (`not uploaded`), after verified public link (`uploaded`), and after upload/share failure (`failed`).
- Sync the current CSV file to the configured Drive root folder after each local update. Use Drive file lookup by parent/name/mime and update the existing CSV file when present rather than creating duplicates.
- Keep customer upload success separate from log-sync success: a completed customer upload should remain complete if the CSV sync fails, but the log-sync failure must be visible in logs/status and retryable.
- Keep the initial format flat CSV rather than introducing a database or dashboard storage layer.

**Execution note:** Implement CSV read/write tests before wiring into Drive sync so log formatting stays stable and easy to inspect manually.

**Patterns to follow:**
- Existing `src/logging/logger.ts` for operational messaging.
- Existing `DriveUploader` and fake Drive patterns for create/upload behavior.
- `src/state/file-store.ts` style for durable local file writes.

**Test scenarios:**
- Happy path: a new job writes a `not uploaded` row with customer name before Drive upload begins.
- Happy path: after upload/share verification succeeds, the same job row is updated to `uploaded` with upload date and Google Drive customer folder link.
- Error path: when upload or sharing fails, the row is updated to `failed` and preserves enough customer/job context to troubleshoot.
- Integration: each local CSV update attempts to sync the CSV into the Drive root folder.
- Integration: when the Drive root already contains the CSV log file, sync updates that file instead of creating a duplicate.
- Edge case: CSV values with commas, quotes, or newlines in customer names or messages are escaped correctly.
- Error path: Drive log-sync failure is reported without changing a successfully uploaded customer folder back to failed.

**Verification:**
- Tests prove the CSV can be opened as a normal comma-separated file, status transitions are reflected correctly, and Drive root sync creates/updates one log file.

---

### U7. Operator docs, status, and plan-compatible smoke checks

**Goal:** Update docs and operator guidance so the new Calendar/customer workflow can be configured, tested, and later driven by plugin/UI surfaces.

**Requirements:** R10, R16, R17, R18, R19, R20; supports all origin success criteria

**Dependencies:** U1, U5, U6, U8

**Files:**
- Modify: `README.md`
- Modify: `docs/runbooks/google-drive-auth.md`
- Modify: `docs/runbooks/mac-smoke-test.md`
- Modify: `docs/runbooks/troubleshooting.md`
- Modify: `docs/architecture/agent-native-tool-contracts.md`
- Modify: `docs/architecture/plugin-control-plane.md`
- Test: `tests/cli/process-command.test.ts` or targeted command/status tests if status output changes

**Approach:**
- Document the new required OAuth consent/scope expectation for Drive plus Calendar access.
- Document the configured Drive root behavior and the resulting `YYYY/##-MON/TANDEM dd/mm/yyyy/TD_<CUSTOMER NAME>/FOTOS|VIDEOS` structure.
- Update smoke-test guidance to include a fake source plus fake or manual Calendar/customer-selection path.
- Update troubleshooting guidance for no Calendar events, ambiguous Drive folders, missing Calendar scope, operator-cancelled selection, failed uploads, and failed CSV log sync.
- Document the local CSV upload log location, required columns, status meanings, and Drive-root copy behavior.
- Update architecture docs only where they need to mention the new deterministic gate: customer selection is confirmed operator input and must be persisted before processing/upload.

**Patterns to follow:**
- Existing runbook style in `docs/runbooks/google-drive-auth.md`, `docs/runbooks/mac-smoke-test.md`, and `docs/runbooks/troubleshooting.md`.
- Architecture boundaries in `docs/architecture/agent-native-tool-contracts.md` and `docs/architecture/plugin-control-plane.md`.

**Test scenarios:**
- Test expectation: documentation-only changes do not require separate automated tests unless status/command output changes; command-output tests should be added if docs depend on new stable output.

**Verification:**
- Docs explain the daily operator path, setup implications, and failure/retry behavior without requiring source-file edits for normal use.

---

## System-Wide Impact

- **Interaction graph:** `process` and `watch` gain a new pre-processing gate: source detection -> Calendar retrieval -> operator selection -> processor. `retry` should not depend on Calendar once customer context is persisted.
- **Error propagation:** Calendar errors, no choices, operator cancellation, duplicate Drive folder matches, upload failures, and sharing failures must surface as explicit non-complete states; none should be hidden as successful jobs. CSV log-sync failures should surface separately from customer upload success/failure.
- **State lifecycle risks:** Jobs created before customer selection would be misleading. The implementation should either delay job creation until selection succeeds or persist a clearly non-processing preparation state outside the normal ledger. Upload log rows must stay in sync with ledger state transitions enough that operators do not see stale `not uploaded` rows after success/failure.
- **API surface parity:** Manual `process`, watcher processing, retry, and future UI/plugin invocation should share the same customer job context contract.
- **Integration coverage:** Tests need to prove the end-to-end handoff from selected customer to local folder structure to Drive hierarchy; isolated Calendar/parser tests are not enough.
- **Unchanged invariants:** Duplicate import filtering remains ledger/fingerprint-driven, exactly-one-source detection remains deterministic, FFmpeg extraction remains local, and job completion still requires verified upload/share state.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Existing OAuth token lacks Calendar scope after earlier Drive-only auth | Detect/report missing Calendar scope and guide re-auth through the existing auth command. |
| Calendar event titles are messier than expected | Keep parser conservative, display raw event context, and require operator selection before processing. |
| Duplicate Drive folders exist with the expected same name under one parent | Treat as ambiguous and fail for review rather than guessing and uploading to the wrong archive branch. |
| Watcher workflow blocks waiting for operator selection | Accept this for Mac-first operator-supervised workflow; preserve non-interactive future seam for UI/plugin-provided selection. |
| Local customer folder collisions for same customer name/day | Persist selected event context and avoid destructive overwrites; implementation should fail/review or reuse only when safe. |
| Retry accidentally re-queries Calendar and selects a different customer | Persist selected customer/job context before copy/upload; retry reads job state only. |
| Folder-name sanitization makes customer unrecognizable | Normalize unsafe filesystem characters but preserve readable display names in ledger/logs and folder names where possible. |
| CSV log sync creates duplicate files in Drive root | Find by Drive root parent and expected CSV name first, then update the existing file with Drive update semantics. |
| CSV log update fails after successful customer upload | Keep the customer job complete, report the log-sync failure separately, and make log sync retryable. |

---

## Documentation / Operational Notes

- Update setup docs to tell the operator that Google OAuth must authorize both Drive upload/share and Calendar event read access.
- Update smoke tests to include one fake customer selection path, one Drive hierarchy assertion, and one CSV log update/sync assertion.
- Keep the runbooks Mac-first, but avoid wording that would make Windows support harder later.
- Note that the future UI local-folder picker should call into the same customer job preparation/context path rather than bypassing it.

---

## Sources & References

- **Origin document:** [docs/brainstorms/2026-05-11-hybrid-plugin-calendar-customer-workflow-requirements.md](docs/brainstorms/2026-05-11-hybrid-plugin-calendar-customer-workflow-requirements.md)
- Related architecture: [docs/architecture/agent-native-tool-contracts.md](docs/architecture/agent-native-tool-contracts.md)
- Related architecture: [docs/architecture/plugin-control-plane.md](docs/architecture/plugin-control-plane.md)
- Existing OAuth/plugin plan: [docs/plans/2026-05-08-001-feat-oauth-plugin-workflow-plan.md](docs/plans/2026-05-08-001-feat-oauth-plugin-workflow-plan.md)
- Google Calendar events list: [Events: list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
- Google Drive folder creation: [Create and populate folders](https://developers.google.com/workspace/drive/api/guides/folder)
- Google Drive file/folder search: [Search for files and folders](https://developers.google.com/workspace/drive/api/guides/search-files)
- Google Drive upload/update file data: [Upload file data](https://developers.google.com/drive/api/guides/manage-uploads), [files.update](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update)
- Google OAuth scopes: [OAuth 2.0 Scopes for Google APIs](https://developers.google.com/identity/protocols/oauth2/scopes)
- Google Node client: [Google APIs Node.js Client](https://googleapis.dev/nodejs/googleapis/latest/index.html)
