---
date: 2026-05-11
topic: standalone-local-control-plane
---

# Standalone Local Control Plane Requirements

## Summary

This next product step defines a standalone local app that users can download from GitHub, install on Mac or Windows, and run through a same-machine browser UI. The app should own setup, configuration, auth, media detection, local job execution, background upload queueing, wipe eligibility, and job history without requiring terminal use in normal operation.

---

## Problem Frame

The current system has a working local automation core, but it still assumes a technically comfortable operator who can work through CLI setup, configuration files, OAuth steps, and command-driven recovery. That is acceptable during development, but it is too fragile and intimidating for a normal dropzone operator who just wants to install the system, turn it on, and run media jobs.

The original product instinct included an AI/plugin layer, but the current practical need is more fundamental: a distributable local product that removes terminal friction, manages the worker lifecycle, and supports the real operating loop of repeated media ingest plus queued background uploads. If the product cannot be installed and operated comfortably without developer tooling, later AI assistance will sit on top of the wrong foundation.

---

## Actors

- A1. Dropzone operator: Installs the product, runs daily media jobs, chooses customers, and needs the system to stay understandable without terminal work.
- A2. Standalone local control plane: Owns setup, configuration, auth guidance, UI state, job list/history, service lifecycle, and operator controls.
- A3. Local worker/runtime: Performs media detection, local copy, screenshot extraction, deterministic ledger updates, queue management, upload/share verification, and wipe gating.
- A4. Google services: Provide OAuth, Drive upload/share targets, and any already-local Calendar dependency needed by the workflow.
- A5. Installed operating system services: Start the app/runtime automatically on login and keep detection running unless the operator opts out.

---

## Key Flows

- F1. Install and bootstrap the product
  - **Trigger:** Operator downloads the product from GitHub and launches it on a machine with no prior Codex, Claude Code, MCP, or plugin setup.
  - **Actors:** A1, A2, A5
  - **Steps:** The product launches a local browser UI, checks prerequisites, installs or configures the local runtime pieces it needs, guides service setup, collects required configuration, and verifies the system is ready.
  - **Outcome:** The operator finishes with a usable local app and background runtime without needing terminal-led setup.
  - **Covered by:** R1, R2, R3, R4, R5, R6, R7

- F2. Run the daily media loop
  - **Trigger:** Operator opens the system, enables or confirms media detection, and inserts media.
  - **Actors:** A1, A2, A3
  - **Steps:** The system detects media, prompts for customer selection, runs local processing, informs the operator when local files are ready, optionally offers wipe, and returns to ready state for the next media source.
  - **Outcome:** The operator can run repeated one-dump-per-customer loops without waiting for uploads to finish.
  - **Covered by:** R8, R9, R10, R11, R12, R13, R14, R15, R16

- F3. Queue and upload in the background
  - **Trigger:** A job has completed local processing and is ready for upload.
  - **Actors:** A2, A3, A4
  - **Steps:** The system places jobs into a background upload queue, uploads them one at a time, updates job status/history, and continues allowing new local jobs to start while the queue drains.
  - **Outcome:** Local processing and background uploading are decoupled without losing deterministic status visibility.
  - **Covered by:** R12, R17, R18, R19

- F4. Operate from job history
  - **Trigger:** Operator reviews the local job list/history and interacts with an existing job.
  - **Actors:** A1, A2, A3
  - **Steps:** The operator sees job states, double-clicks a failed job to retry immediately, or right-clicks to inspect job details.
  - **Outcome:** Recovery and auditability are available from the UI, not only from logs or terminal commands.
  - **Covered by:** R20, R21, R22

---

## Requirements

**Product packaging and installation**
- R1. The product must be distributable from GitHub as something a user can download and install directly.
- R2. The product must be a standalone local product rather than requiring the user to begin with Codex, Claude Code, MCPs, or an AI plugin environment.
- R3. The product must launch a same-machine browser UI as its main interface.
- R4. The product must support both Mac and Windows.
- R5. The product must own first-time installation/bootstrap of the local worker dependencies and local services needed for normal operation.
- R6. The product must open directly without requiring sign-in to use the app itself, while still supporting required sign-in for external services such as Google.
- R7. The product must install and manage background services automatically, including starting media detection automatically on login by default with an operator-visible opt-out.

**Setup, configuration, and operations control**
- R8. The UI must let the operator handle setup, auth recovery, and configuration without editing files or working in terminal during normal operation.
- R9. The UI must let the operator start or stop media detection.
- R10. The UI must support the existing customer-selection workflow as part of running a job.
- R11. The UI must guide the operator through the smallest successful daily loop: open system, turn on media detection, insert media, choose customer, run the job, and repeat.

**Local processing, readiness, and wipe behavior**
- R12. After local processing finishes, the system must inform the operator that local files are ready while background upload may still be queued or running.
- R13. “Local files are ready” must mean it is safe to remove the inserted media and continue the loop with another media source.
- R14. The system must allow an optional wipe action after local files are ready.
- R15. Wipe eligibility must depend on deterministic verification that all source media files exist in the local folder with matching names and matching file sizes.
- R16. The system must not require upload completion before allowing the next local ingest loop to begin.

**Background queue and upload orchestration**
- R17. Background uploads must run one at a time in a queue.
- R18. While uploads are queued or running in the background, the system must still allow new media to be processed locally.
- R19. The UI must expose enough status for the operator to understand whether a job is waiting locally, queued, uploading, uploaded, or failed.

**Job history and recovery**
- R20. The UI must include a local job list/history.
- R21. Failed jobs must be retryable directly from the job list/history by double-clicking the job.
- R22. Right-clicking a job must open job details.

**Product direction and boundaries**
- R23. The first version must be same-machine only and not require LAN access or remote access from other devices.
- R24. The first version must keep job history local-only, while avoiding design choices that would block future cloud sync.
- R25. The first version must defer AI assistance rather than making AI a dependency of the product’s normal operation.

---

## Acceptance Examples

- AE1. **Covers R1, R2, R3, R5, R6.** Given a new operator downloads the product from GitHub onto a machine without prior AI tooling, when they install and launch it, the product opens a local browser UI and guides them through setup without requiring Codex, Claude Code, or terminal-first bootstrap.
- AE2. **Covers R7, R8, R9.** Given the product is already installed, when the operator logs into the machine, the background services and media detection start automatically unless the operator has turned that behavior off in settings.
- AE3. **Covers R10, R11, R12, R13, R16.** Given the operator inserts media and selects a customer, when local processing completes, the system marks the job locally ready, tells the operator the media is safe to remove, and allows the next media source to be processed even if upload has not finished.
- AE4. **Covers R14, R15.** Given local processing is complete, when the system offers wipe, wipe is allowed only after deterministic verification that each source media file exists locally with matching name and file size.
- AE5. **Covers R17, R18, R19.** Given multiple locally ready jobs exist, when the system uploads in the background, it processes uploads one at a time in queue order while still allowing additional local jobs to enter the system.
- AE6. **Covers R20, R21, R22.** Given a failed job appears in job history, when the operator double-clicks it, retry starts immediately; when the operator right-clicks it, job details open instead.

---

## Success Criteria

- A non-technical dropzone operator can install and start using the product without depending on developer-oriented terminal workflows.
- The operator can run repeated ingest loops without waiting for uploads to finish between customers.
- “Local files are ready” becomes a trusted operational boundary for safe removal and optional wipe.
- Failed jobs are understandable and recoverable from the UI.
- The requirements handoff is clear enough that planning does not need to invent the product’s packaging shape, daily operator loop, queue model, wipe boundary, or recovery behavior.

---

## Scope Boundaries

### Deferred for later

- AI assistance inside the local app.
- Cloud sync for job history and multi-client operation.
- LAN access or remote access from other devices.
- Richer customer communication flows such as WhatsApp.
- Hosted backend orchestration across multiple machines or customers.

### Outside this product's identity

- A product that requires the operator to already be an AI-tool user before installation.
- A product whose normal day-to-day operation depends on terminal commands or direct config-file editing.
- A product that treats the browser UI as only a thin setup wizard while real operations still happen outside the control plane.

---

## Key Decisions

- Standalone local product first: the first-touch experience should be a downloadable local product, not an AI plugin ecosystem dependency.
- Browser-based local UI: using a same-machine browser UI preserves flexibility and platform agnosticism without making the product remote-first.
- Local runtime remains the deterministic source of truth: the UI orchestrates, but risky workflow state still depends on verified local worker/runtime facts.
- Queue uploads serially: one-at-a-time uploads reduce operator ambiguity and keep the product easier to reason about in v1.
- Use local readiness as the operational safety boundary: the operator should not be blocked on upload completion to continue working.
- Defer AI: the product must be fully usable without AI before an assistant layer is added.

---

## Dependencies / Assumptions

- The existing local worker/runtime capabilities remain available as the operational core beneath the new control plane.
- Google authentication and related external-service setup can be guided from the app even if some underlying steps still rely on local system/browser behavior.
- Cross-platform support for Mac and Windows is a product requirement even if rollout depth may differ by platform during implementation planning.
- The current local customer-selection and upload pipeline are stable enough to be wrapped by a local UI/control plane rather than redesigned from scratch.
- Local-only state should be structured in a way that could later map to cloud sync, but cloud sync itself is not required now.

---

## Outstanding Questions

### Deferred to Planning

- [Affects R1, R5, R7][Technical] What exact installation shape best satisfies GitHub-distributed standalone install plus same-machine browser UI on both Mac and Windows?
- [Affects R5, R7][Technical] How should the product install, start, stop, and update local background services on Mac and Windows while keeping the UI experience consistent?
- [Affects R8, R9, R20][Technical] What is the smallest local backend/control-plane surface needed to expose configuration, detection state, queue state, and job history to the browser UI?
- [Affects R14, R15][Technical] How should wipe execution and verification be implemented safely across both operating systems after local verification passes?
- [Affects R24][Needs research] What local data model choices best preserve a future path to cloud sync without overbuilding v1?
