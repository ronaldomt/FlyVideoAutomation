---
title: "feat: Add OAuth unblock and plugin workflow foundation"
type: feat
status: completed
date: 2026-05-08
origin: docs/brainstorms/2026-05-08-oauth-and-agent-native-workflow-requirements.md
---

# feat: Add OAuth unblock and plugin workflow foundation

## Summary

Implement the immediate Google Drive OAuth unblock by extending the existing Node CLI auth/config/Drive workflow, then document and scaffold the next plugin-first, model-agnostic control-plane direction. The active implementation proves OAuth user upload and retry from preserved local state while keeping service-account Shared Drive support and full plugin packaging deferred.

---

## Problem Frame

The May 8 test report shows the media pipeline now works locally through config, FFmpeg, source detection, copy, JPG extraction, ledger, retry, and safety pause behavior. The remaining blocker is Google Drive upload into a personal My Drive folder using a service account, which fails because that auth model has no usable storage quota for this workflow.

---

## Requirements

- R1. Add an OAuth user-login path for Google Drive uploads.
- R2. OAuth mode uploads as the logged-in Google user, not as the current service account.
- R3. OAuth credentials/tokens are stored locally outside committed repo files.
- R4. The app supports switching config/auth mode from service account to OAuth without changing the local import/extraction/retry pipeline.
- R5. After OAuth login, the existing preserved failed job is retryable from local state without reconnecting the fake SD card.
- R6. A job still only completes after Drive upload and public-link sharing are verified.
- R7. Development and installation may remain terminal-based for now, but day-to-day operation should move toward one-click power-on.
- R8. Future configuration should be editable through a simple interface or guided setup flow rather than direct config-file edits.
- R9. Operator-facing status should make auth state, Drive root, local import root, failed jobs, and retry actions understandable without raw log reading.
- R10. The first productized control plane targets Codex/Claude Code plugin users rather than a standalone non-technical consumer app.
- R11. The plugin should eventually provide a setup command that checks tools, dependencies, permissions, auth state, folders, Drive access, and watcher/worker status.
- R12. The plugin should eventually ask whether setup should be step-by-step or mostly automatic where safe.
- R13. The plugin should eventually collect required configuration through guided prompts.
- R14. The plugin should eventually install/configure a local runtime worker/watcher.
- R15. The plugin should eventually expose setup, status, retry, logs, doctor/health, configure, and repair commands.
- R16. The workflow should evolve toward markdown instructions/skills plus deterministic commands/tools.
- R17. AI may handle flexible reasoning tasks such as parsing inconsistent customer calendar text, explaining failures, choosing recovery steps, and noticing mismatches.
- R18. AI must not be the only authority for risky truth/state decisions.
- R19. Risky workflow gates must rely on command/hook verified facts before proceeding.
- R20. Workflow instructions, state files, and tool contracts must be model-agnostic enough for Codex, Claude Code, or a future local/open-source model.
- R21. Model-specific plugin affordances may improve the first Codex/Claude Code experience, but the core workflow must not depend on one model vendor's hidden state or proprietary reasoning.

**Origin actors:** A1 Dropzone operator, A2 Google Drive user account, A3 Automation pipeline, A4 Plugin control plane, A5 AI workflow operator, A6 Local runtime worker, A7 Customer calendar/source data.
**Origin flows:** F1 OAuth unblock and retry, F2 Agent-native supervised workflow, F3 Plugin setup and local worker install.
**Origin acceptance examples:** AE1 OAuth retry, AE2 token/config safety, AE3 command-verified AI supervision, AE4 uncertain customer parsing, AE5 plugin setup, AE6 background worker/model-agnostic inspection.

---

## Scope Boundaries

- Full AI harness implementation is not part of this immediate plan.
- Standalone non-technical consumer app is not the first target.
- Full plugin setup/control-plane implementation is deferred unless explicitly selected after OAuth is proven.
- Shared Drive + service-account production mode is deferred, not deleted.
- Google Workspace domain-wide delegation remains out of scope.
- Card wipe remains out of scope until completion verification is proven and explicitly gated.
- AI must not bypass deterministic verification for upload/share completion, duplicate detection, source selection, or wipe readiness.
- Model-specific optimizations must not make the workflow unusable by another model/harness.

### Deferred to Follow-Up Work

- Codex/Claude Code plugin package: create the installable plugin structure, slash commands/skills, and setup flow after OAuth retry is proven.
- Local worker install: add plugin-driven launchd/Windows-service installation after the runtime auth model is stable.
- Model-agnostic AI harness: shape a formal tool/state contract and optional local-model runner after deterministic commands expose enough structured facts.
- Customer calendar parsing: add AI-assisted parsing and confirmation after upload/share is reliable.

---

## Context & Research

### Relevant Code and Patterns

- `src/config/config.ts` already defines `googleAuth.credentialsPath` and `googleAuth.tokenPath`, normalizes paths, validates readable credential files, and exposes `AppConfig`.
- `src/drive/auth.ts` currently creates the Google Drive client through `GoogleAuth` with a service-account key file and Drive scope.
- `src/drive/drive-client.ts` exposes the Drive client boundary used by folder, upload, sharing, and workflow code.
- `src/drive/workflow.ts` composes folder lookup/creation, upload, and public sharing verification; the OAuth change should feed the same workflow rather than duplicating Drive behavior.
- `src/cli/index.ts` currently routes `doctor`, `process`, `watch`, and `retry`; OAuth should add an auth/login command without changing existing command semantics.
- `src/cli/commands/retry.ts`, `src/cli/commands/process.ts`, and `src/cli/commands/watch.ts` call `createGoogleDriveClient(config)`, so auth-provider switching can be centralized.
- `docs/reports/2026-05-08-google-drive-auth-test-report.md` records the preserved failed job and confirms that retry/local state are already working.
- Tests exist for retry, Drive upload, sharing verification, source detection, and processor behavior; new auth behavior should extend the same Vitest pattern with fake auth/Drive seams.

### Institutional Learnings

- No repo-local `docs/solutions/` entries exist yet.
- The project already has two upstream brainstorm artifacts and one implementation plan. This plan should not relitigate the media pipeline that the report says is already working.

### External References

- Google Drive Node.js quickstart documents local/browser OAuth for a Node CLI app and notes authorization information is stored on the filesystem for later runs: [Google Drive Node.js quickstart](https://developers.google.com/workspace/drive/api/quickstart/nodejs).
- Google’s `OAuth2Client` supports consent URL generation and token exchange through `generateAuthUrl` and `getToken`: [OAuth2Client reference](https://cloud.google.com/nodejs/docs/reference/google-auth-library/latest/google-auth-library/oauth2client).
- Claude plugin/skill docs show plugin packages can bundle commands, skills, agents, hooks, and MCP servers, and skills are file-based workflows with `SKILL.md`: [Claude plugins](https://docs.claude.com/en/docs/claude-code/plugins), [Claude Code skills](https://code.claude.com/docs/en/slash-commands).
- Claude custom slash commands and plugin commands are markdown-file based and support plugin-provided commands, which matches the plugin-control-plane direction: [Claude slash commands](https://docs.claude.com/en/docs/claude-code/slash-commands).

---

## Key Technical Decisions

- Centralize auth-provider selection in the existing Drive client factory: `process`, `watch`, and `retry` should not each learn OAuth details.
- Add explicit auth mode to config: distinguish OAuth, service account, and future delegated/shared-drive paths without inferring behavior only from which path fields are present.
- Use OAuth as the default local/personal-Drive path: this directly addresses the service-account storage quota blocker from the test report.
- Preserve service-account support: service account remains valuable for Shared Drive/business deployment, but it should stop being the only path.
- Store tokens outside the repo: OAuth token files belong under a machine-local config directory or configured token path, and examples/docs must not encourage committing secrets.
- Keep upload/share verification unchanged: OAuth changes who authenticates, not the rule that a job completes only after public-link sharing is verified.
- Treat plugin/control-plane work as a follow-up foundation: document command names, model-agnostic contracts, and safety gates now, but do not block OAuth retry on plugin packaging.

---

## Open Questions

### Resolved During Planning

- OAuth path: implement OAuth user login first because the current Drive root is personal My Drive and the preserved job is retryable once auth is fixed.
- Service account path: keep it as an alternate auth mode for Shared Drive/business use rather than deleting it.
- Plugin scope: record plugin-first/model-agnostic direction, but keep the active implementation focused on OAuth unblock.

### Deferred to Implementation

- Exact OAuth helper package vs direct `OAuth2Client`: use the simplest local browser flow that works with the existing ESM/Node 20 stack and is testable.
- Exact default token path: choose a safe OS-appropriate default during implementation, while keeping config override support.
- Exact local browser callback UX: choose whether the login command uses local callback server, copy-paste code flow, or helper-library behavior based on current Google library support.
- Exact plugin file layout: defer until the plugin-control-plane follow-up plan.

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```mermaid
flowchart TD
  A["auth/login command"] --> B["OAuth flow"]
  B --> C["local token file outside repo"]
  C --> D["config auth mode = oauth"]
  E["service account credentials"] --> F["config auth mode = service_account"]
  D --> G["Drive client factory"]
  F --> G
  G --> H["existing Drive workflow"]
  H --> I["retry preserved job"]
  I --> J["upload + share verification"]
  J --> K["job complete only after verified"]
```

```mermaid
flowchart TD
  A["Future plugin setup/status/repair commands"] --> B["markdown instructions / skills"]
  B --> C["deterministic CLI tools"]
  C --> D["structured state and verification output"]
  D --> E["AI workflow operator"]
  E --> F{"Risky gate?"}
  F -- "yes" --> C
  F -- "no / flexible reasoning" --> G["explain, recover, parse, suggest"]
```

---

## Implementation Units

### U1. Auth config model and validation

**Goal:** Extend config to represent explicit auth modes, OAuth client credentials, OAuth token path, and preserved service-account settings without breaking existing config loading.

**Requirements:** R1, R2, R3, R4, R6, R20, R21; AE1, AE2

**Dependencies:** None

**Files:**
- Modify: `src/config/config.ts`
- Modify: `src/config/config.example.json`
- Modify: `README.md`
- Test: `tests/config/config.test.ts`
- Test: `tests/cli/process-command.test.ts`

**Approach:**
- Add an explicit `googleAuth.mode` concept with supported modes for OAuth and service account.
- Preserve backward compatibility for existing service-account config where reasonable, but make the normalized config explicit.
- Add fields for OAuth client credentials and token path while keeping token files out of committed examples.
- Update validation so service-account mode checks key-file readability, while OAuth mode checks client credentials and token readiness appropriately for each command.
- Update examples/docs to show OAuth as the personal/local default and service-account as Shared Drive/business mode.

**Execution note:** Implement config normalization and validation tests before changing runtime auth behavior.

**Patterns to follow:**
- Existing `normalizeConfig`, `validateConfigPaths`, and test helper config patterns.

**Test scenarios:**
- Happy path: given OAuth config with client credentials path and token path, config normalizes auth mode and resolves local paths.
- Happy path: given current service-account config, config still normalizes to service-account mode and preserves credential path behavior.
- Edge case: given OAuth mode with no token yet, setup/login commands can still load config, while upload/retry commands report that login is required.
- Error path: given service-account mode with unreadable key file, validation fails with an actionable credential error.
- Covers AE2. Error path: given config example content, no OAuth token or service-account secret value is embedded in committed config examples.

**Verification:**
- Config tests prove OAuth/service-account mode selection, token-path safety, and backward compatibility for the current config shape.

---

### U2. OAuth login command and token lifecycle

**Goal:** Add a user-facing OAuth login/auth command that performs local browser authorization, stores tokens outside committed files, and reports auth readiness.

**Requirements:** R1, R2, R3, R4, R9; F1; AE1, AE2

**Dependencies:** U1

**Files:**
- Create: `src/cli/commands/auth.ts`
- Modify: `src/cli/index.ts`
- Create: `src/drive/oauth.ts`
- Modify: `src/drive/auth.ts`
- Test: `tests/cli/auth-command.test.ts`
- Test: `tests/drive/oauth.test.ts`

**Approach:**
- Add a CLI entry point such as `auth google` or `login` that can be run before retry.
- Use Google OAuth client credentials for an installed/local app flow and request Drive scope needed for folder creation/upload/share.
- Store obtained tokens at the configured token path or safe default local config path.
- Make the command idempotent enough to report existing valid token state instead of forcing login every time.
- Keep OAuth implementation behind a small service boundary so tests can mock consent URL generation and token exchange.

**Execution note:** Tests should use fake OAuth providers and local temp token files; automated tests should not open a real browser or call Google.

**Patterns to follow:**
- Existing CLI command dependency-injection style used by `doctorCommand` and `retryCommand`.
- Google Drive Node.js quickstart's local/browser authorization model.

**Test scenarios:**
- Happy path: given OAuth client credentials and no token, auth command completes a mocked consent flow and writes token data outside the repo.
- Happy path: given an existing valid token, auth command reports already authenticated without re-running consent.
- Edge case: given token path parent directory does not exist, auth command creates it safely.
- Error path: given OAuth consent/token exchange fails, command reports auth failure and does not write a partial valid token.
- Covers AE2. Error path: token file path points inside repo or committed config area; command rejects or warns before writing secrets there.

**Verification:**
- A developer can run the auth command in mocked tests without Google access, and the command shape is ready for manual OAuth smoke validation.

---

### U3. Drive client auth-provider selection

**Goal:** Make `createGoogleDriveClient(config)` select OAuth or service-account auth based on config while preserving the existing Drive workflow interfaces.

**Requirements:** R2, R4, R5, R6; F1; AE1

**Dependencies:** U1, U2

**Files:**
- Modify: `src/drive/auth.ts`
- Modify: `src/drive/drive-client.ts`
- Modify: `src/cli/commands/process.ts`
- Modify: `src/cli/commands/retry.ts`
- Modify: `src/cli/commands/watch.ts`
- Test: `tests/drive/auth.test.ts`
- Test: `tests/cli/retry-command.test.ts`

**Approach:**
- Keep the existing `DriveClient` interface stable so folder/upload/sharing services do not change.
- In the auth factory, construct the appropriate Google auth client from config mode.
- In OAuth mode, load stored token credentials and fail clearly if login has not happened.
- In service-account mode, preserve current key-file behavior.
- Ensure all caller commands continue to ask only for a `DriveClient`, not for provider-specific details.

**Execution note:** Characterize the current service-account path before introducing OAuth branch behavior so existing tests keep proving it is not broken.

**Patterns to follow:**
- Existing `GoogleDriveWorkflow` composition in `src/drive/workflow.ts`.
- Existing retry command dependency injection for avoiding real Drive in tests.

**Test scenarios:**
- Happy path: given OAuth mode and readable token, Drive client factory uses OAuth provider and returns the same `DriveClient` shape.
- Happy path: given service-account mode and readable key file, Drive client factory preserves current service-account behavior.
- Error path: given OAuth mode with missing token, retry/process/watch fail with a login-required message rather than attempting service-account upload.
- Error path: given unknown auth mode, client factory fails fast with an actionable config error.
- Covers AE1. Integration: retry command with OAuth-mode config reaches the injected/shared Drive workflow path without requiring source media.

**Verification:**
- Auth tests prove provider selection; existing Drive folder/upload/sharing tests continue to pass without provider-specific rewrites.

---

### U4. Retry smoke path and auth-aware doctor/status

**Goal:** Make the operator-facing commands clearly show OAuth readiness and support the preserved failed-job retry flow after login.

**Requirements:** R5, R6, R7, R8, R9; F1; AE1

**Dependencies:** U1, U2, U3

**Files:**
- Modify: `src/cli/commands/doctor.ts`
- Modify: `src/cli/commands/retry.ts`
- Modify: `src/logging/logger.ts`
- Modify: `docs/reports/2026-05-08-google-drive-auth-test-report.md`
- Test: `tests/cli/process-command.test.ts`
- Test: `tests/cli/retry-command.test.ts`
- Test: `tests/cli/auth-command.test.ts`

**Approach:**
- Extend `doctor` to report auth mode and whether the active mode is ready for upload.
- Ensure retry gives a clear next step if OAuth login is missing.
- Preserve the existing local-job retry behavior: no source media should be required after files are already copied.
- Update the report or append a follow-up note after manual validation so future sessions know whether OAuth retry succeeded.

**Execution note:** Keep this focused on operator status clarity; do not build a full `/status` plugin command in this unit.

**Patterns to follow:**
- Existing `doctor` output style and retry failure handling.

**Test scenarios:**
- Happy path: doctor reports OAuth mode ready when token exists.
- Happy path: doctor reports service-account mode when configured that way.
- Error path: doctor reports OAuth login required when token is missing.
- Covers AE1. Integration: after mocked OAuth readiness, retry resumes the failed local job and reaches upload/share workflow.
- Error path: retry with missing OAuth token exits before mutating the job into a misleading new failure state.

**Verification:**
- Operator can distinguish "config OK but OAuth login missing" from upload/runtime failures.
- Manual validation instructions identify the preserved job retry command and expected completion gate.

---

### U5. OAuth docs and manual validation runbook

**Goal:** Update operator/developer docs so the OAuth path can be set up, validated, retried, and distinguished from deferred service-account/Shared Drive mode.

**Requirements:** R1, R3, R5, R6, R7, R8, R9; AE1, AE2

**Dependencies:** U1, U2, U3, U4

**Files:**
- Modify: `README.md`
- Modify: `docs/runbooks/google-drive-auth.md`
- Modify: `docs/runbooks/mac-smoke-test.md`
- Modify: `docs/runbooks/troubleshooting.md`

**Approach:**
- Make OAuth the recommended local/personal My Drive setup.
- Explain service-account mode as a Shared Drive/business option, not the default personal My Drive path.
- Document where OAuth tokens live and why they must not be committed.
- Add manual validation steps for login, doctor, retry, and public-link verification.
- Keep terminal-based instructions acceptable for development while signaling the upcoming plugin setup direction.

**Patterns to follow:**
- Current README/runbook structure.
- The May 8 test report's exact failure and preserved retry state.

**Test scenarios:**
- Test expectation: none -- documentation-only unit. Verification is by review plus manual validation against the commands implemented in U2-U4.

**Verification:**
- A future session can follow the docs to configure OAuth and retry without rediscovering the service-account quota issue.

---

### U6. Model-agnostic plugin workflow foundation document

**Goal:** Capture the follow-up plugin/control-plane architecture in repo docs so later planning can build `/setup`, `/status`, `/retry`, `/repair`, local worker install, and AI-safe tool contracts without re-opening product scope.

**Requirements:** R10, R11, R12, R13, R14, R15, R16, R17, R18, R19, R20, R21; F2, F3; AE3, AE4, AE5, AE6

**Dependencies:** U4, U5

**Files:**
- Create: `docs/architecture/plugin-control-plane.md`
- Create: `docs/architecture/agent-native-tool-contracts.md`
- Modify: `docs/plans/2026-05-08-001-feat-oauth-plugin-workflow-plan.md`

**Approach:**
- Document the target plugin shape: plugin commands/skills as setup/control plane, local worker as background runtime, deterministic CLI/tools as source of truth.
- Define the model-agnostic contract in plain terms: markdown instructions, structured command outputs, state files, and explicit safety gates.
- List which commands should exist in the future plugin and which deterministic runtime command each should call or inspect.
- Define risky gates that AI must not bypass: duplicate import state, upload complete, public link verified, source selection, job completion, future card wipe readiness.
- Keep this as architecture/handoff, not implementation of the plugin package.

**Execution note:** This unit is documentation/architecture, but it should be precise enough for a later `/ce-plan` to create the plugin package plan.

**Patterns to follow:**
- Claude plugin docs: plugins can bundle commands, skills, agents, hooks, and MCP servers.
- Claude skills docs: skills are file-based workflows with `SKILL.md` and optional scripts/resources.

**Test scenarios:**
- Test expectation: none -- architecture documentation. It should be reviewed for traceability to R10-R21 and for not expanding the immediate OAuth implementation.

**Verification:**
- The architecture docs make clear what a Codex/Claude Code plugin should do, what remains model-agnostic, and which safety gates require deterministic verification.

---

## System-Wide Impact

- **Interaction graph:** Config, auth, Drive client factory, CLI commands, retry, doctor, and Drive workflow are affected. Media import/extraction logic should remain unchanged.
- **Error propagation:** OAuth missing/expired/failing states should surface as auth readiness or login-required errors, not as generic upload failures.
- **State lifecycle risks:** The preserved failed job must remain retryable; auth failures should not corrupt ledger state or mark jobs complete.
- **API surface parity:** `process`, `watch`, and `retry` should all use the same auth-provider selection through the Drive client factory.
- **Integration coverage:** Mocked OAuth plus mocked Drive tests are required; a manual Google OAuth smoke test is still needed for real browser consent and token behavior.
- **Unchanged invariants:** Jobs complete only after upload and public-share verification; service account support remains available for future Shared Drive mode; no card wipe, customer parsing, or full plugin package lands in this immediate implementation.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| OAuth local browser flow is awkward in terminal-only sessions | Keep development terminal-based, document the local browser requirement, and make auth errors explicit |
| Tokens are accidentally committed | Store tokens outside repo by default, validate/warn on unsafe paths, and update `.gitignore`/docs |
| OAuth scope is too narrow for upload/share | Use Drive scope appropriate for folder creation, upload, permission creation, and verification; verify with manual smoke test |
| Service-account behavior regresses | Keep service-account mode tests and make provider selection explicit |
| Retry mutates job state on auth-readiness failure | Fail before upload workflow when OAuth token is missing and preserve retryable state |
| Plugin work expands the OAuth fix | Keep plugin/control-plane output to architecture docs and follow-up planning only |
| Model-specific plugin assumptions leak into core workflow | Define model-agnostic tool/state contracts and deterministic safety gates in docs |

---

## Documentation / Operational Notes

- OAuth setup docs must mention that Google’s local/browser authorization requires a local machine with browser access.
- The May 8 test report should be updated or followed up after OAuth retry succeeds/fails so future sessions inherit current evidence.
- The plugin-control-plane docs should explicitly distinguish plugin setup/control-plane commands from the local runtime worker/watcher.
- The local runtime remains a deterministic CLI/worker; AI/plugin layers supervise and repair but do not replace safety checks.

---

## Sources & References

- **Origin document:** [docs/brainstorms/2026-05-08-oauth-and-agent-native-workflow-requirements.md](../brainstorms/2026-05-08-oauth-and-agent-native-workflow-requirements.md)
- Test report: [docs/reports/2026-05-08-google-drive-auth-test-report.md](../reports/2026-05-08-google-drive-auth-test-report.md)
- Existing plan: [docs/plans/2026-05-07-001-feat-gopro-drive-automation-plan.md](2026-05-07-001-feat-gopro-drive-automation-plan.md)
- Config/auth code: `src/config/config.ts`, `src/drive/auth.ts`, `src/drive/drive-client.ts`, `src/drive/workflow.ts`
- CLI/retry code: `src/cli/index.ts`, `src/cli/commands/doctor.ts`, `src/cli/commands/retry.ts`
- Google Drive Node.js OAuth quickstart: [https://developers.google.com/workspace/drive/api/quickstart/nodejs](https://developers.google.com/workspace/drive/api/quickstart/nodejs)
- Google OAuth2Client reference: [https://cloud.google.com/nodejs/docs/reference/google-auth-library/latest/google-auth-library/oauth2client](https://cloud.google.com/nodejs/docs/reference/google-auth-library/latest/google-auth-library/oauth2client)
- Claude plugins: [https://docs.claude.com/en/docs/claude-code/plugins](https://docs.claude.com/en/docs/claude-code/plugins)
- Claude slash commands: [https://docs.claude.com/en/docs/claude-code/slash-commands](https://docs.claude.com/en/docs/claude-code/slash-commands)
- Claude Code skills: [https://code.claude.com/docs/en/slash-commands](https://code.claude.com/docs/en/slash-commands)
