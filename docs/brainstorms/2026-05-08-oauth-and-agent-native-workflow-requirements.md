---
date: 2026-05-08
topic: oauth-and-agent-native-workflow
---

# OAuth Unblock and Model-Agnostic Plugin Workflow Direction

## Summary

Move the immediate Google Drive blocker from service-account upload to OAuth user login, then retry the preserved local job. Preserve the longer-term product direction as a Codex/Claude Code plugin-first workflow that is model-agnostic: AI may orchestrate setup and operations through markdown instructions and deterministic tools, but commands/hooks must verify risky state such as upload completion, public sharing, duplicate imports, and future card wipe readiness.

---

## Problem Frame

The May 8 local test report shows the core dropzone media pipeline is working locally through config loading, FFmpeg detection, source detection, MP4 copy, JPG extraction, ledger tracking, retry, and multiple-source safety. The remaining blocker is Google Drive upload authentication/storage behavior: the configured service account can reach the shared personal My Drive folder, but upload fails because service accounts do not have usable storage quota for this personal-Drive workflow.

The product also needs a day-to-day experience that does not depend on editing config files or repeatedly using terminal commands. The preferred product shape is now a plugin targeted first at Codex/Claude Code users: the user installs the plugin, runs a setup command, answers guided prompts, grants required permissions, completes Google OAuth, and gets a background watcher/worker installed. The plugin should not be locked to one model vendor; its instructions, state files, and tool contracts should remain usable by another AI harness or local open-source model later.

---

## Actors

- A1. Dropzone operator: Runs or supervises the workflow and needs a simple day-to-day interface.
- A2. Google Drive user account: The actual Google user whose Drive should receive uploaded folders through OAuth.
- A3. Automation pipeline: Deterministic commands that copy, extract, upload, share, verify, retry, and record state.
- A4. Plugin control plane: Codex/Claude Code plugin commands that guide setup, configuration, auth, status, repair, and workflow supervision.
- A5. AI workflow operator: A model/harness that can read markdown instructions, inspect state, call tools, and handle flexible or inconsistent cases.
- A6. Local runtime worker: Background watcher/worker installed by the plugin to detect media sources and run deterministic workflows even when a chat session is not actively supervising.
- A7. Customer calendar/source data: Semi-structured customer information that may not always follow the expected sequence.

---

## Key Flows

- F1. OAuth unblock and retry
  - **Trigger:** Current Drive upload is blocked by service-account storage quota.
  - **Actors:** A1, A2, A3
  - **Steps:**
    1. Operator runs a Google login/auth flow.
    2. Automation stores OAuth credentials/tokens locally in a safe, machine-local location.
    3. Configuration switches to OAuth mode for Google Drive uploads.
    4. Operator retries the preserved failed job from the local job folder.
    5. Pipeline uploads into the configured Drive root as the logged-in user and verifies public-link state before completion.
  - **Outcome:** The existing failed job can complete without reconnecting the fake SD card or changing the core local pipeline.
  - **Covered by:** R1, R2, R3, R4, R5, R6

- F2. Agent-native supervised workflow
  - **Trigger:** A future workflow run needs flexible handling, diagnosis, or messy data interpretation.
  - **Actors:** A1, A3, A4, A5, A7
  - **Steps:**
    1. AI reads markdown workflow instructions and current job/state files.
    2. AI chooses the next safe action or asks for clarification.
    3. AI calls deterministic commands/scripts to inspect or perform work.
    4. Commands return structured facts about source detection, import state, extraction, upload, sharing, retry, or customer data.
    5. AI summarizes progress, handles flexible exceptions, and only proceeds through risky gates when command-verified facts allow it.
  - **Outcome:** The system becomes flexible around messy operational inputs without letting AI invent critical completion or safety state.
  - **Covered by:** R14, R15, R16, R17, R18

- F3. Plugin setup and local worker install
  - **Trigger:** A Codex/Claude Code user installs the plugin and runs the setup command.
  - **Actors:** A1, A2, A3, A4, A6
  - **Steps:**
    1. Plugin checks required tools, permissions, runtime dependencies, and available integrations.
    2. Plugin asks whether the user wants step-by-step confirmation or mostly automatic setup.
    3. Plugin installs or guides installation of missing dependencies where allowed.
    4. Plugin asks for required information such as local import folder, Google Drive root folder URL, timezone, and auth preference.
    5. Plugin runs Google OAuth and validates Drive access.
    6. Plugin installs/starts the local watcher/worker and verifies status.
  - **Outcome:** A technical user can reach a working background automation without manually editing config files.
  - **Covered by:** R7, R8, R9, R10, R11, R12, R13

---

## Requirements

**Immediate OAuth unblock**
- R1. The next implementation pass must add an OAuth user-login path for Google Drive uploads.
- R2. OAuth mode must upload as the logged-in Google user, not as the current service account.
- R3. OAuth credentials/tokens must be stored locally outside committed repo files.
- R4. The app must support switching config/auth mode from service account to OAuth without changing the local import/extraction/retry pipeline.
- R5. After OAuth login, the existing preserved failed job must be retryable from local state without reconnecting the fake SD card.
- R6. A job must still only complete after Drive upload and public-link sharing are verified.

**Plugin setup and day-to-day usability direction**
- R7. Development and installation may remain terminal-based for now, but normal day-to-day operation should move toward a one-click power-on workflow.
- R8. Future configuration should be editable through a simple interface or guided setup flow rather than requiring direct edits to config files.
- R9. Operator-facing status should make auth state, Drive root, local import root, failed jobs, and retry actions understandable without reading raw logs.
- R10. The first productized control plane should target Codex/Claude Code plugin users rather than a standalone non-technical consumer app.
- R11. The plugin should provide a setup command that checks required tools, dependencies, permissions, auth state, local folders, Drive folder access, and watcher/worker status.
- R12. The plugin should ask whether the user wants step-by-step confirmation before setup actions or a mostly automatic setup where safe.
- R13. The plugin should collect required configuration values through guided prompts instead of requiring users to edit config files directly.
- R14. The plugin should install or configure a local runtime worker/watcher so day-to-day media detection and processing can run without depending on a live chat turn.
- R15. The plugin should expose operational commands such as setup, status, retry, logs, doctor/health, configure, and repair.

**Agent-native workflow direction**
- R16. The workflow should evolve toward markdown instructions/skills plus deterministic commands/tools, so an AI harness can inspect the system and run the workflow on the operator's behalf.
- R17. AI may handle flexible reasoning tasks such as parsing inconsistent customer calendar text, explaining failures, choosing recovery steps, and noticing mismatches.
- R18. AI must not be the only authority for risky truth/state decisions such as duplicate import status, upload completion, public sharing, job completion, source selection, or future card wipe safety.
- R19. Risky workflow gates must rely on command/hook verified facts before proceeding.
- R20. The workflow instructions, state files, and tool contracts must be model-agnostic enough that Codex, Claude Code, or a future local/open-source model can operate them.
- R21. Model-specific plugin affordances may improve the first Codex/Claude Code experience, but the core workflow must not depend on one model vendor's hidden state or proprietary reasoning behavior.

---

## Acceptance Examples

- AE1. **Covers R1-R6.** Given a job is failed at the uploading stage because service-account upload has no storage quota, when the operator completes OAuth login and runs retry, the app uploads the preserved local job as the logged-in user and marks complete only after public-link sharing is verified.
- AE2. **Covers R3, R4.** Given OAuth tokens exist locally, when config is inspected or committed, secrets are not present in committed repo files and the app can still determine that OAuth mode is active.
- AE3. **Covers R16-R21.** Given an AI workflow operator is supervising a job, when it needs to know whether upload succeeded, it must call a verification command/tool and use the structured result rather than infer success from a plausible log summary.
- AE4. **Covers R17-R19.** Given customer calendar text is missing one expected field or arrives in a different order, when the AI parses it, the AI may propose an interpretation but must route uncertain or customer-facing actions through confirmation or deterministic validation.
- AE5. **Covers R10-R15.** Given a Codex/Claude Code user has installed the plugin, when they run setup, the plugin checks dependencies, asks for setup style, collects required folder/auth values, runs OAuth, validates Drive access, and installs or starts the local watcher/worker.
- AE6. **Covers R14, R20, R21.** Given the local watcher/worker is installed, when no chat session is active, media detection and deterministic processing can still run from local config/state; later AI supervision can inspect the same files and tool outputs without relying on model-specific memory.

---

## Success Criteria

- The immediate preserved local job can be retried successfully after OAuth login.
- The project no longer depends on service-account upload into personal My Drive for the early/local workflow.
- The next planning handoff clearly separates immediate OAuth work from the plugin/control-plane and agent-native product work.
- Future AI orchestration is framed as powerful but bounded: flexible reasoning around messy cases, deterministic commands/hooks for safety-critical truth.
- The product direction supports Codex/Claude Code first while preserving model-agnostic instructions and tool contracts for a future local/open-source model.

---

## Scope Boundaries

- Implementing the full AI harness is not part of the immediate OAuth unblock.
- Building a standalone non-technical consumer app is not the first target.
- Building the full plugin setup/control plane is not part of the immediate OAuth unblock unless explicitly selected as the next implementation scope.
- Shared Drive + service-account production mode is deferred, not deleted.
- Google Workspace domain-wide delegation is out of scope unless the dropzone later confirms a Workspace/admin environment that needs it.
- Card wipe remains out of scope until completion verification is proven and explicitly gated.
- AI must not be allowed to bypass deterministic verification for upload/share completion, duplicate detection, source selection, or wipe readiness.
- Model-specific optimizations must not make the workflow unusable by another model/harness that can read the same markdown instructions and call the same deterministic tools.

---

## Key Decisions

- OAuth first: The current blocker is personal My Drive upload, so the next concrete implementation should move to OAuth user login and retry the preserved job.
- Service account later/business mode: Service accounts are still useful for Shared Drive/business deployments, but they are the wrong default for the current personal My Drive test path.
- Agent-native, not AI-only: The long-term system can use AI as the workflow operator, but safety-critical actions must remain command/hook verified.
- Plugin-first control plane: Productization should target Codex/Claude Code plugin users first, with setup/status/retry/repair commands that make the workflow feel guided without requiring a standalone app.
- Model-agnostic core: Markdown instructions, state files, and deterministic tool outputs should remain portable across Codex, Claude Code, and future local/open-source model harnesses.
- Productize after unblock: One-click operation and guided setup are real product goals, but Drive upload must be proven end-to-end first.

---

## Dependencies / Assumptions

- A Google OAuth client flow can be configured for the local app.
- The logged-in Google account has access to the configured Drive root folder.
- Existing local job state remains available for retry.
- The current deterministic commands can be shaped into AI-callable tools without rewriting the whole pipeline.
- Customer calendar data may be inconsistent enough to benefit from AI parsing and exception handling.
- Codex/Claude Code plugin users are an acceptable first target audience for the productized workflow.
- A local watcher/worker is still needed for dependable background operation because a plugin chat session may not always be active.

---

## Outstanding Questions

### Resolve Before Planning

- None.

### Deferred to Planning

- [Affects R1-R4][Technical] Choose the OAuth client type, token storage location, and login command shape.
- [Affects R4-R6][Technical] Decide how config represents auth mode and how retry chooses the active Drive auth provider.
- [Affects R7-R15][Product/technical] Decide the first plugin-control-plane slice after OAuth: setup command, status command, worker install, or guided configuration.
- [Affects R16-R21][Architecture] Decide how markdown instructions, state files, and deterministic scripts should be shaped so Claude Code, Codex, or another model can safely operate them.

---

## Seed Prompt for `/ce-plan`

Use this requirements document and `docs/reports/2026-05-08-google-drive-auth-test-report.md` as the source of truth. Plan the immediate OAuth user-login unblock first: add Google OAuth login, local token storage outside committed files, auth-mode switching away from service-account upload for personal My Drive, and retry of the preserved failed local job. Preserve service-account Shared Drive support as a deferred/business-mode path. Include a follow-up section for the plugin-first, model-agnostic workflow direction: Codex/Claude Code setup/status/retry/repair commands, local worker/watcher installation, markdown instructions plus deterministic tools, and command/hook verification before AI proceeds through risky gates.
