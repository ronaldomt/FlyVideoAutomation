---
title: "fix: Make control-plane detection controls and panels operator-useful"
type: fix
status: active
date: 2026-05-13
origin: docs/brainstorms/2026-05-11-standalone-local-control-plane-requirements.md
---

# fix: Make control-plane detection controls and panels operator-useful

## Summary

Fix the two operator-facing control-plane failures that are making the UI feel decorative instead of useful: the Media Detection control must actually start/stop the same runtime behavior operators currently rely on through the CLI, and dense panels must become scrollable so long lists stay visible inside the app.

This is a narrow usability/runtime repair, not a broad redesign. The plan keeps the deterministic runtime as the source of truth and makes the browser UI a real control surface for that runtime.

---

## Problem Frame

The standalone control plane exists to remove terminal friction for daily operators. Right now it violates that product goal in two visible ways:

1. The Media Detection toggle appears in the UI, but the user still has to use the CLI for media to become detectably operational. The backend currently stores an enabled flag and can scan sources, but it does not yet own a resident watcher/control loop equivalent to `fly-video watch`.
2. Panels such as Media Detection can contain more content than the viewport shows, but their bodies are not independently scrollable. Important job/source rows can disappear inside fixed-height visual boxes.

These directly affect origin R8, R9, R11, R19, and AE2/AE3 from the standalone-control-plane requirements.

---

## Assumptions

- "Detection button is not working" means the UI control must start/stop the actual media-detection/watch behavior needed for normal operation, not merely flip a transient API flag or run a one-shot source scan.
- The first repair should target the existing macOS path because this is the currently working CLI detection surface; Windows should continue to report capability honestly rather than pretending parity exists.
- The visual simplification should prioritize scrollable, operator-useful sections over a full redesign or new feature set.

---

## Requirements

- R1. The Media Detection UI control must start and stop the real local detection/watch loop through the localhost backend.
- R2. The UI must show truthful detection state: off, starting, watching, source detected, unsupported, error, and stopping where applicable.
- R3. The backend must not bypass existing deterministic source-selection, customer-selection, local-copy, queue, or wipe gates.
- R4. Long UI sections must be scrollable within the visible control-plane viewport, especially Media Detection, Background Upload Queue, Job History, and Wipe Eligibility.
- R5. The UI must preserve local-first, same-machine operation and must not introduce LAN, cloud, AI, or terminal-dependent behavior.
- R6. Validation must cover both the backend detection lifecycle and the scrollability/layout contract so this does not regress again.

**Origin actors:** A1 Dropzone operator, A2 Standalone local control plane, A3 Local worker/runtime, A5 Installed operating system services.
**Origin flows:** F2 Run the daily media loop, F4 Operate from job history.
**Origin acceptance examples:** AE2, AE3, AE6.

---

## Scope Boundaries

### Deferred for later

- AI assistance inside the local app.
- Cloud sync for job history and multi-client operation.
- LAN access or remote access from other devices.
- Richer customer communication flows such as WhatsApp.
- Hosted backend orchestration across multiple machines or customers.

### Outside this product's identity

- A product whose normal operation still requires the operator to run CLI commands for detection.
- A product that marks media safety or detection state based on UI guesses instead of deterministic backend/runtime state.
- A broad redesign that delays the two concrete operator blockers reported here.

### Deferred to Follow-Up Work

- Full Windows media watcher parity. This plan should preserve explicit unsupported/capability output until a Windows detector exists.
- Full shell/login-start automation beyond the already-scaffolded backend/shell lifecycle.
- Wipe execution itself. This plan only concerns detection controls and scrollable visibility.

---

## Context & Research

### Relevant Code and Patterns

- `apps/control-plane-web/src/App.tsx` owns the current production UI sections, including `DetectionSection`, `QueueSection`, `HistorySection`, `WipeSection`, and the `Toggle` component.
- `apps/control-plane-web/src/lib/api-client.ts` posts `POST /api/detection?enabled=<bool>` and normalizes detection state for the UI.
- `src/control-plane/api/routes/detection-routes.ts` currently delegates POSTs to `DetectionService.setEnabled`.
- `src/control-plane/services/detection-service.ts` currently stores an in-memory enabled flag and runs `detector.detectSources()` only when `state()` is queried.
- `src/cli/commands/watch.ts`, `src/platform/watcher.ts`, and `src/platform/mac/watcher.ts` are the existing working runtime pattern for ongoing media detection.
- `src/control-plane/services/operator-loop-service.ts` is already the UI-safe processing seam that should be used when watcher-triggered work enters the local processing flow.
- `apps/control-plane-web/src/styles.css` currently gives the whole main area one scrollbar, while individual section bodies are not capped or scrollable.
- `tests/control-plane/detection-service.test.ts`, `tests/control-plane/routes-detection.test.ts`, `tests/control-plane/operator-loop-service.test.ts`, and `tests/control-plane/web-app.test.ts` are the relevant test anchors.

### Institutional Learnings

- `docs/solutions/developer-experience/control-plane-validation-order-2026-05-12.md` says control-plane changes should validate the web app first, then integration/preflight, then shell packaging. This plan follows that layering and does not hide UI/runtime regressions behind later Tauri checks.

### Current Live Observation

- Direct backend POSTs to `/api/detection?enabled=true` can flip the in-memory detection setting, but that is not sufficient for the operator requirement. The missing useful behavior is a backend-owned resident detection/watch lifecycle and clear UI feedback around it.

---

## Key Technical Decisions

- Treat UI detection enablement as a **runtime lifecycle command**, not as a passive boolean. The backend should start/stop a managed watcher/detection controller and expose its state.
- Reuse the existing watcher/coordinator path instead of inventing parallel UI-only detection logic. The UI must orchestrate the deterministic runtime, not replace it.
- Keep customer/source safety gates intact. If the watcher sees multiple sources or needs customer input, it should surface an operator-action state rather than auto-processing unsafely.
- Make scrollability a component/system style rule, not a one-off patch on Media Detection only. The same problem affects queues, histories, and wipe rows as data grows.
- Prefer a smaller, clearer operations screen over adding new panels. The immediate win is making the existing controls truthful and visible.

---

## Open Questions

### Resolved During Planning

- **Should the fix only make the toggle visually change?** No. The user has reported this repeatedly; the fix must connect the UI to the real detection behavior currently requiring CLI use.
- **Should scrollability be global page scroll only?** No. The complaint is about content inside boxes being clipped. Section bodies need their own max-height/overflow behavior where lists can grow.

### Deferred to Implementation

- **Exact watcher handle shape:** Implementation can choose whether to extend `DetectionService` directly or add a small `DetectionRuntimeController`, as long as start/stop/dispose behavior is deterministic and tested.
- **Exact source/customer prompt UX:** If detected media needs customer selection, implementation should use the existing simple customer-name input first; richer calendar/customer picker UX can remain separate.

---

## Implementation Units

### U1. Replace passive detection toggle with managed runtime lifecycle

**Goal:** Make `POST /api/detection?enabled=true|false` start and stop real media detection behavior, not just mutate an in-memory flag.

**Requirements:** R1, R2, R3, R5

**Dependencies:** None

**Files:**
- Modify: `src/control-plane/services/detection-service.ts`
- Modify: `src/control-plane/runtime/control-plane-backend.ts`
- Modify: `src/control-plane/api/routes/detection-routes.ts`
- Modify: `src/platform/watcher.ts`
- Modify: `src/platform/mac/watcher.ts`
- Test: `tests/control-plane/detection-service.test.ts`
- Test: `tests/control-plane/routes-detection.test.ts`
- Test: `tests/cli/watch-command.test.ts`

**Approach:**
- Introduce a managed detection lifecycle with explicit states such as disabled, starting, watching, source_detected, unsupported, error, and stopping.
- When enabled on macOS with a supported detector, create/start the watcher path used by CLI detection and retain a disposable handle.
- When disabled, close/dispose the watcher and report disabled without leaving timers/file watchers running.
- Keep direct `state()` calls safe: they may scan for current source state, but they should not be the only thing that makes detection operational.
- Preserve multiple-source pause behavior and do not auto-select a source.

**Execution note:** Start with characterization tests proving the current POST only flips state and does not start a watcher, then update the service to satisfy the real lifecycle contract.

**Patterns to follow:**
- `src/cli/commands/watch.ts` for creating the macOS detector/coordinator/watcher stack.
- `src/platform/watcher.ts` for duplicate-event and multiple-source guardrails.
- `src/control-plane/runtime/control-plane-backend.ts` for dependency composition.

**Test scenarios:**
- Happy path: enabling detection on macOS starts a watcher/controller and returns a detection state that the UI can render as watching or source detected.
- Happy path: disabling detection closes the watcher/controller and subsequent state shows disabled/off.
- Edge case: enabling detection twice does not create duplicate watchers or duplicate processing of the same source.
- Edge case: unsupported platform returns explicit unsupported reason and does not pretend detection is watching.
- Error path: watcher startup failure returns a clear error state and leaves detection disabled or recoverable.
- Integration: route-level POST toggles exercise the same service lifecycle as direct service calls.

**Verification:**
- The UI toggle can replace the CLI for enabling/disabling media detection in the normal local control-plane workflow.

---

### U2. Wire detection lifecycle into operator-facing UI feedback

**Goal:** Make the Media Detection panel clearly show what the backend is doing and make the toggle feel actionable rather than decorative.

**Requirements:** R1, R2, R4, R5

**Dependencies:** U1

**Files:**
- Modify: `apps/control-plane-web/src/lib/api-client.ts`
- Modify: `apps/control-plane-web/src/App.tsx`
- Modify: `apps/control-plane-web/src/styles.css`
- Test: `tests/control-plane/web-app.test.ts`
- Test: `tests/control-plane/web-shell.test.ts`

**Approach:**
- Extend frontend detection normalization to preserve backend lifecycle fields instead of reducing everything to only `enabled`, `idle`, and `running`.
- Change the Media Detection heading/toggle area to state plain operator language: "Start watching for media", "Watching for SD/GoPro", "Source detected", "Unsupported", or "Could not start detection".
- Show the last error/unsupported reason in the panel instead of only an empty state.
- Disable the toggle only while a start/stop request is in flight; otherwise keep it usable.
- Keep the existing import/customer input path, but make it visually secondary to the detection lifecycle state.

**Patterns to follow:**
- Existing `Pill`, `Toggle`, and error-callout styling in `App.tsx`.
- Existing `postJson` error propagation in `api-client.ts`.

**Test scenarios:**
- Happy path: when backend detection state is watching, the UI shows detection on/watching and the header/sidebar no longer look off.
- Happy path: when a source exists, the UI shows source path, file count, size, and import action.
- Edge case: when backend says unsupported, the toggle does not misleadingly claim detection is running.
- Error path: failed toggle POST surfaces an operator-readable error and leaves the prior state visible.
- Integration: the web app source still posts `/api/detection` and now renders lifecycle state fields.

**Verification:**
- An operator can understand whether the system is actually watching without opening terminal logs.

---

### U3. Make section bodies scrollable and simplify dense panels

**Goal:** Ensure long lists inside the UI remain visible and usable without the operator losing rows inside fixed boxes.

**Requirements:** R4, R5, R6

**Dependencies:** None

**Files:**
- Modify: `apps/control-plane-web/src/App.tsx`
- Modify: `apps/control-plane-web/src/styles.css`
- Test: `tests/control-plane/web-app.test.ts`
- Test: `tests/control-plane/job-history-ui.test.ts`

**Approach:**
- Add reusable scroll container classes for data-heavy section bodies, for example Media Detection local-ready/source lists, Queue rows, Job History table, and Wipe Eligibility rows.
- Cap the height of data-heavy bodies based on viewport-friendly values while keeping the page itself scrollable.
- Keep section headers fixed within each box where useful so the operator can still tell what they are looking at while scrolling rows.
- Simplify repeated local-ready copy: show a concise count plus a scrollable list, not a large green block that consumes the panel.
- Ensure tables and rows support horizontal overflow for long job IDs and Drive URLs without breaking the layout.

**Patterns to follow:**
- Existing `.cp-main` page scrollbar and `.drawer-body` scroll behavior.
- Existing compact row styles such as `.queue-row`, `.wipe-row`, and `.cp-table`.

**Test scenarios:**
- Happy path: a long local-ready list in Media Detection becomes scrollable inside the panel.
- Happy path: Job History with many rows can be scrolled without losing access to later rows.
- Edge case: long job IDs and customer names do not force the whole page wider than the viewport.
- Edge case: small viewport still exposes controls, section headers, and scrollbars.
- Integration: rendered CSS includes reusable overflow rules for the data-heavy sections.

**Verification:**
- The user can see and interact with all items in Media Detection and other long panels from the browser UI.

---

### U4. Add focused browser/runtime validation for the two reported regressions

**Goal:** Lock the detection toggle and scrollability fixes into deterministic validation so they are not reported a fourth time.

**Requirements:** R1, R2, R4, R6

**Dependencies:** U1, U2, U3

**Files:**
- Modify: `tests/control-plane/integration-preflight.test.ts`
- Modify: `scripts/check-control-plane-integration.mjs`
- Modify: `docs/runbooks/standalone-control-plane-install.md`
- Modify: `docs/reports/2026-05-12-control-plane-integration-blockers-handoff.md` or create a new handoff report if execution uncovers new blockers

**Approach:**
- Add a preflight assertion that the detection route exposes lifecycle-capable state and not only static route presence.
- Add a web-source/style assertion for scrollable data panels.
- During implementation, verify the live UI in the browser: click the detection toggle, confirm the UI changes state, confirm the backend state changes, and confirm long lists scroll.
- Update the runbook with the expected manual smoke flow for detection and scrollability.

**Patterns to follow:**
- `scripts/check-control-plane-integration.mjs` for actionable contract checks.
- `docs/solutions/developer-experience/control-plane-validation-order-2026-05-12.md` for validation order.

**Test scenarios:**
- Integration: backend detection toggle preflight fails if `/api/detection` cannot start/stop lifecycle state.
- Integration: frontend scrollability check fails if data-heavy panels lose the scroll container classes.
- Manual smoke: local browser confirms the toggle and panel scroll behavior against `127.0.0.1:5174` and backend `127.0.0.1:8787`.

**Verification:**
- The next control-plane validation report can explicitly say whether the detection toggle and scrollable panels pass or fail.

---

## System-Wide Impact

- **Interaction graph:** UI toggle -> `api-client.ts` -> `/api/detection` -> detection lifecycle service -> macOS watcher/coordinator -> operator loop when media is detected.
- **Error propagation:** watcher/detector startup failures must travel back as detection state/errors that the UI renders, not only terminal logs.
- **State lifecycle risks:** duplicate watcher handles, stale enabled flags, and leaving file watchers open are the main risks. Start/stop must be idempotent and disposable.
- **API surface parity:** CLI `watch` remains valid, but normal standalone operation should no longer require it. Backend/UI and CLI should share the same watcher semantics.
- **Integration coverage:** unit tests prove lifecycle contracts; browser smoke proves the operator can actually use the toggle and scroll the panels.
- **Unchanged invariants:** one source/customer job boundary, deterministic local copy, serial upload queue, local-ready/wipe verification, and same-machine localhost-only operation remain unchanged.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Detection service grows into a broad runtime rewrite | Keep the first implementation to start/stop/status around the existing watcher/coordinator path. |
| UI says detection is on while watcher failed | Make lifecycle state include explicit error/unsupported states and render them prominently. |
| Duplicate watchers process the same media more than once | Make enable idempotent and add tests for double-enable behavior. |
| Scroll fixes hide important controls inside nested scroll traps | Keep headers and controls outside the scrollable row lists where possible; only rows/lists scroll. |
| Windows support regresses into fake success | Preserve explicit unsupported/capability behavior until real Windows detection exists. |

---

## Documentation / Operational Notes

- Update `docs/runbooks/standalone-control-plane-install.md` with a manual smoke test: open the UI, toggle Media Detection on/off, verify backend state, insert/connect media if available, and confirm long lists scroll.
- If execution uncovers that the current UI-safe customer selection is insufficient for watcher-triggered operation, capture that as a follow-up rather than blocking this targeted toggle/scroll repair.
- Do not document terminal commands as the normal operator path for detection after this fix; terminal commands can remain developer diagnostics.

---

## Sources & References

- **Origin document:** [docs/brainstorms/2026-05-11-standalone-local-control-plane-requirements.md](../brainstorms/2026-05-11-standalone-local-control-plane-requirements.md)
- Related plan: [docs/plans/2026-05-12-001-feat-standalone-control-plane-productization-plan.md](2026-05-12-001-feat-standalone-control-plane-productization-plan.md)
- Related code: `apps/control-plane-web/src/App.tsx`
- Related code: `apps/control-plane-web/src/lib/api-client.ts`
- Related code: `src/control-plane/services/detection-service.ts`
- Related code: `src/cli/commands/watch.ts`
- Related code: `src/platform/watcher.ts`
- Related learning: [docs/solutions/developer-experience/control-plane-validation-order-2026-05-12.md](../solutions/developer-experience/control-plane-validation-order-2026-05-12.md)
