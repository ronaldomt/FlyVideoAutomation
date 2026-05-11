---
date: 2026-05-11
topic: hybrid-plugin-calendar-customer-workflow
---

# Hybrid Plugin Calendar Customer Workflow Requirements

## Summary

This next evolution makes the GoPro/SD workflow customer-aware and calendar-assisted while keeping the local worker/plugin as the deterministic execution layer. The system will use Google Calendar to present the jump-day customer list, let the operator choose the correct customer for the connected media dump, create the required local and Google Drive folder structure, and upload videos/photos into separate customer subfolders.

---

## Problem Frame

The current automation can import media, extract JPG screenshots, and upload to Google Drive, but the dropzone workflow still needs human context to connect each GoPro/SD dump to the right tandem customer. Customer information already exists in Google Calendar, but event title formats are not perfectly consistent: some entries may include WhatsApp number, age, weight, or jump type, while others may only reliably expose the customer name.

The Google Drive archive also has operational structure beyond a single date folder. The dropzone separates media by year, month, jump day, customer, and media type. If the automation does not understand that structure, operators still need to manually move or rename files after upload, which weakens the value of the watcher-driven workflow.

---

## Actors

- A1. Dropzone operator: Connects the GoPro or SD card, chooses the customer, and needs a simple daily workflow.
- A2. Local worker/plugin runtime: Detects media, performs deterministic processing, creates local folders, uploads to Drive, and verifies workflow state.
- A3. AI/control-plane assistant: Guides setup, status, repair, and future cloud workflow orchestration without becoming the source of truth for risky state.
- A4. Google Calendar: Provides jump-day event names used to build the customer selection list.
- A5. Google Drive: Stores the final customer folder structure and shareable media.

---

## Key Flows

- F1. Customer-assisted media import
  - **Trigger:** Operator connects exactly one valid GoPro/SD media source.
  - **Actors:** A1, A2, A4
  - **Steps:** The runtime detects the source, reads all Google Calendar events for the jump day, extracts/displays customer names, and asks the operator to select which customer the dump belongs to.
  - **Outcome:** The job has a confirmed customer identity before local folder creation, extraction, or upload proceeds.
  - **Covered by:** R1, R2, R3, R4, R5

- F2. Local customer folder creation
  - **Trigger:** Operator selects a customer for the detected media source.
  - **Actors:** A1, A2
  - **Steps:** The runtime creates or reuses a local customer folder named for the selected customer, ensures it contains `FOTOS` and `VIDEOS`, copies videos into `VIDEOS`, and places extracted JPG screenshots into `FOTOS`.
  - **Outcome:** The local job folder mirrors the final Drive customer structure and remains available for retry/repair.
  - **Covered by:** R6, R7, R8, R9

- F3. Google Drive hierarchy creation and upload
  - **Trigger:** Local processing is ready to upload.
  - **Actors:** A2, A5
  - **Steps:** The runtime uses the configured Drive root, checks for the required year, month, day, customer, `FOTOS`, and `VIDEOS` folders, creates any missing folders, uploads videos to `VIDEOS`, uploads JPGs to `FOTOS`, and verifies the share/upload state before marking the job complete.
  - **Outcome:** Drive contains the same customer/media-type structure as the local job, under the correct year/month/day hierarchy.
  - **Covered by:** R10, R11, R12, R13, R14, R15

- F4. Future UI local folder selection
  - **Trigger:** A future frontend UI is available for daily operation.
  - **Actors:** A1, A2, A3
  - **Steps:** The UI lets the operator choose the local destination folder/location for a job or setup profile while preserving the deterministic folder naming and processing rules.
  - **Outcome:** The workflow is not locked to editing config files or terminal-only local folder selection.
  - **Covered by:** R16, R17

---

## Requirements

**Calendar customer selection**
- R1. The workflow must retrieve all Google Calendar events for the jump day when preparing a customer-specific import.
- R2. The workflow must treat event formats as variable and must not require every event to follow the same `Name - WhatsApp - age - weight - jump type` structure.
- R3. The workflow must extract a customer name from each calendar event, with the assumption that every relevant event contains at least a customer name.
- R4. The workflow must present the jump-day customer names to the operator before committing the media dump to a customer folder.
- R5. The workflow must require operator selection of the customer for the connected GoPro/SD dump; fully automatic final customer matching is not part of this step.

**Local customer folder structure**
- R6. After customer selection, the local customer folder must be named `TD_<CUSTOMER NAME>`.
- R7. The local customer folder must contain two child folders named `FOTOS` and `VIDEOS`.
- R8. Original video files must be stored under the local `VIDEOS` folder.
- R9. Extracted JPG screenshots must be stored under the local `FOTOS` folder.

**Google Drive hierarchy and upload**
- R10. Setup/configuration must allow the operator to provide or select the Google Drive root folder URL.
- R11. The workflow must use this Drive hierarchy for uploads:
  ```text
  <Drive root>/
    YYYY/
      ##-MON/
        TANDEM dd/mm/yyyy/
          TD_<CUSTOMER NAME>/
            FOTOS/
            VIDEOS/
  ```
- R12. Year folders must use the `YYYY` format.
- R13. Month folders must use Portuguese month abbreviations in `##-MON` format: `01-JAN`, `02-FEV`, `03-MAR`, `04-ABR`, `05-MAI`, `06-JUN`, `07-JUL`, `08-AGO`, `09-SET`, `10-OUT`, `11-NOV`, `12-DEZ`.
- R14. Day folders must keep the existing `TANDEM dd/mm/yyyy` format.
- R15. The workflow must check whether each required Drive folder already exists and create only the missing year, month, day, customer, `FOTOS`, or `VIDEOS` folders.

**Future UI and control-plane seam**
- R16. The workflow must preserve a future frontend seam where the operator can choose the local destination folder/location without editing source files.
- R17. Until a frontend exists, the local parent folder may continue to come from guided setup or configuration, as long as the behavior remains compatible with future UI selection.

---

## Acceptance Examples

- AE1. **Covers R1, R2, R3, R4, R5.** Given a jump day with Calendar events in mixed formats, when one GoPro/SD dump is detected, the workflow presents all extractable customer names and waits for the operator to choose one before creating the customer job folder.
- AE2. **Covers R6, R7, R8, R9.** Given the operator selects customer `Maria Silva`, when local processing starts, the workflow creates or uses `TD_Maria Silva` with `FOTOS` and `VIDEOS`, places original videos in `VIDEOS`, and places extracted JPG screenshots in `FOTOS`.
- AE3. **Covers R10, R11, R12, R13, R14, R15.** Given the configured Drive root exists but the current year/month/day folders are missing, when upload begins for May 11, 2026, the workflow creates `2026`, `05-MAI`, `TANDEM 11/05/2026`, the customer folder, and the `FOTOS`/`VIDEOS` child folders before uploading media into the correct locations.
- AE4. **Covers R15.** Given the year, month, and day folders already exist in Drive, when a new customer is processed, the workflow reuses the existing date hierarchy and creates only the missing customer/media folders.
- AE5. **Covers R16, R17.** Given a future UI is added, when the operator chooses a local destination folder, the workflow uses that destination while preserving `TD_<CUSTOMER NAME>/FOTOS` and `TD_<CUSTOMER NAME>/VIDEOS` beneath it.

---

## Success Criteria

- The operator no longer needs to manually rename or reorganize a customer folder after import/upload for the normal one-dump-per-customer workflow.
- The Drive archive lands in the correct year/month/day/customer/media-type hierarchy without duplicate date folders for the same day.
- Mixed Calendar event formats do not block the daily workflow as long as customer names can be presented for operator selection.
- The local folder structure mirrors the Drive customer folder structure, making retry and troubleshooting straightforward.
- The handoff to `/ce-plan` is clear enough that planning does not need to invent Calendar selection behavior, folder naming formats, or Drive hierarchy rules.

---

## Scope Boundaries

- Building the frontend UI is deferred; this requirements doc only preserves the seam for future local folder selection.
- WhatsApp sending remains out of scope for this step.
- Automatic final customer matching without operator selection remains out of scope for this step.
- Card wipe routines remain out of scope for this step.
- A full cloud-only n8n execution layer replacing the local worker remains out of scope.
- Frontend dashboard implementation details remain out of scope.
- Calendar fields beyond customer name, such as WhatsApp number, age, weight, and jump type, may be useful later but are not required to drive this step.

---

## Key Decisions

- Keep the local worker/plugin as the execution source of truth: The physical media source, FFmpeg processing, local retry state, Drive upload verification, and safety gates remain deterministic rather than AI-inferred.
- Use operator customer selection as the safety gate: Calendar data can be messy, so the workflow should assist selection instead of pretending the final match can always be automatic.
- Mirror local and Drive structures: Keeping `TD_<CUSTOMER NAME>/FOTOS/VIDEOS` in both places makes troubleshooting, retry, and future UI behavior easier to reason about.
- Treat Drive root as configurable: The operator should provide/select the root folder URL, and the system should derive or use the required hierarchy beneath it.
- Preserve hybrid architecture direction: Cloud tools such as n8n/Composio may later help with integrations, but this step should not make them mandatory for local media processing.

---

## Dependencies / Assumptions

- Google Calendar access will be available through the same user-oriented authentication direction chosen for Google Drive, or through an equivalent guided setup flow.
- Every relevant Calendar event for the jump day contains at least a customer name.
- The system can determine the jump day from the current configured operating date unless a later plan introduces manual date override behavior.
- Customer names may need safe folder-name normalization, but the visible name should remain recognizable to the operator.
- Existing Drive folder matching should be conservative enough to avoid accidental duplicate hierarchies for the same year/month/day/customer.

---

## Outstanding Questions

### Deferred to Planning

- [Affects R1, R3][Technical] How should Calendar event titles/descriptions be parsed to extract names while preserving a clear fallback for manual correction?
- [Affects R10, R15][Technical] How should Drive folder lookup handle duplicate folders with the same expected name under the same parent?
- [Affects R16, R17][Technical] What is the smallest control-plane interface that keeps local folder selection UI-ready without building the UI now?
