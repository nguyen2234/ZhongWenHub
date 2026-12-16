# P06 Findings — AI & Competency

## Audit record

- Branch: `integration/zhongwenhub-consolidated`
- Source HEAD at audit start: `8594de6d73d75b2416dc93885390e0649413f023`
- Environment/database: Testing; `ZhongWenHub_Test` on `DESKTOP-CFII6FK\SQLEXPRESS` verified read-only with `sqlcmd`. No database writes performed during this source audit.
- Status: REPORT FIRST source audit completed; implementation and QA in progress. Findings below are confirmed by source inspection unless explicitly marked pending. They are not runtime acceptance results.
- Scope: P06-01 through P06-04 and the P06 gate in `GRADUATION_DEMO_ACCEPTANCE.md`; includes the AI Tutor, conversation/live interface, speaking, exercise/grading, diagnostics, personalized learning, competency, recommendations, teacher analytics, admin provider configuration, usage, RBAC and limits.

## Exact acceptance scope

- **P06-01 — Admin AI V2:** inspect active configuration; advanced settings collapsed by default; choose provider/model; masked key; test and save a valid permitted test configuration; preserve the active key and reject wrong-key/endpoint mismatch without replacing active configuration; inspect status and Usage. Reuse the historical real Gemini API evidence at `5c092d9` only for that API evidence; this run still needs UI interactions.
- **P06-02 — Student AI:** use the AI Tutor/chat, conversation/live and speaking screens; where credential, quota, device and cost authorization allow, make a real request and verify response/history; exercise retry, error and cancel, microphone permission and pronunciation/tones where available. Do not make repeated paid calls. Record unavailable key/device as BLOCKED.
- **P06-03 — Learning/teaching AI:** use diagnostic assessment, AI exercise/grading, personalized path, competency profile/radar and AI analytics against real P03/P05 work/progress; preserve unevaluated state and do not fabricate mastery or AI answers. Teacher analytics/AI assistance must be limited to the teacher's own class.
- **P06-04 — Usage/security/limits:** reconcile Usage, RBAC and limits; test daily limit and fail-safe in isolation. Current provider `DailyLimit` counts every successful `AiUsageLog` row globally since UTC midnight (not per user, feature, or provider); the user Tutor entitlement separately counts that user's successful rows. Neither database count-then-call check is an absolute concurrency cap. No Mock provider may stand in for real integration evidence.
- **Gate:** evidence for the Admin → Student AI UI flow, result and usage; report unavailable provider/device dependent functions separately; preserve the finalized AI V2 design.

## Source audit findings

| ID | Status/severity | Finding and evidence | Required remediation / verification |
|---|---|---|---|
| P06-F01 | FIXED IN SOURCE / P1 | `AILivePage.tsx` previously relied on browser `SpeechRecognition`; captured audio was not sent to backend. | Uses `MediaRecorder` and existing `speakingService.sendConversationAudioMessage`; targeted/browser verification remains pending. |
| P06-F02 | OPEN / P1 | AI Live auto-speech still uses browser `pronunciationPlayback`. Backend conversation DTO has no generated-audio contract and no backend TTS implementation was found. | Backend-generated TTS and audio playback still need implementation and provider verification. |
| P06-F03 | CONFIRMED / P2 | Existing conversation service already persists sessions/messages in `ai_conversation_sessions` and `ai_messages`, filters session reads by owner, tracks model/token/latency on assistant messages, and calls the configured `IAIProvider` with scenario/HSK context and recent history. | Preserve this subsystem; verify ownership, reload/history, usage, error and multi-turn behavior with targeted tests and isolated runtime evidence. |
| P06-F04 | PARTIALLY FIXED / P2 | `SendAudioMessageAsync` invokes `ISpeechRecognitionService` and forwards recognized text into `SendMessageAsync`. Controller and service now cap requests/audio at 10 MB, check session ownership before STT, reject non-audio MIME and unsupported types, and the Gemini STT client has a bounded timeout and no raw provider body logging. Duration remains byte-bounded rather than independently measured. | Add targeted regression coverage and verify real provider handling, empty transcripts, and media recorder formats. |
| P06-F05 | CONFIRMED / P2 | `AIConversationService.CallProviderSafeAsync` logs provider success/failure through the persistent `IAIUsageLogger`; application entities and migration include the existing conversation/session and usage stores. | Check usage rows, model/token reporting and limit behavior against the actual DB and Admin Usage UI; do not fabricate costs/tokens. |
| P06-F06 | REPORT FIRST COMPLETE / FIXES IN PROGRESS | Traced admin provider config storage/protection, provider routing, conversation endpoints and persistence, AI usage logging, AI feature endpoint surface, and role policy. Confirmed mismatch: STT reads only `GeminiOptions`/environment while admin AI provider stores its active credential in protected `ai_provider_config_json`; selected provider/model routing is not shared with STT. | Align STT credentials/provider routing safely; finish checking all feature screens and authorization with runtime accounts. |
| P06-F07 | IN PROGRESS | Latest required technical checks: FE lint completed with existing warnings, FE tests 615 passed, TypeScript/build passed; Backend API build passed; backend unit 545 passed. No real browser/provider/microphone acceptance or usage DB evidence yet. | Run role-based UI and provider acceptance; report external blockers precisely. |
| P06-F08 | CONFIRMED / P1 | Admin provider config is encrypted in `ai_provider_config_json` and routed by `ConfigurableAIProvider`, while STT still reads only `GeminiOptions`/environment. AI Live voice currently has no backend TTS. | Align STT routing/secrets and implement compatible TTS; retain credentials server-side. |

## Components identified so far

- Frontend AI Live: `Fontend/src/features/ai-live/pages/AILivePage.tsx`; AI service contracts: `Fontend/src/features/ai/services/ai-learning-engine.service.ts`, `Fontend/src/features/ai/services/speaking.service.ts`.
- Backend conversation API: `Backend/src/Api/Controllers/AILearningEngineController.cs`; business logic: `Backend/src/Business/AILearning/AIConversationService.cs`; provider abstraction/configuration: `Backend/src/Business/AITutor/IAIProvider.cs`, `ConfigurableAIProvider.cs`; STT: `Backend/src/Business/AILearning/Services/Speech/GeminiSpeechRecognitionService.cs`; usage: `Backend/src/Business/AITutor/EfAIUsageLogger.cs`.
- Existing persistence: `ai_conversation_sessions`, `ai_messages`, and `AiUsageLogs` in the current EF model/migrations.
- API surface already present in the controller includes conversation list/detail/start/message/audio/preferences/end, AI exercises/attempts/adaptive sessions, error analysis, recommendations, competency, diagnostics, and speaking practice/history/stats. Exact routes and all consumers remain under audit.

## Verification and remediation log

Source changes are in progress in `AILivePage.tsx`, `AILearningEngineController.cs`, `AIConversationService.cs`, and `GeminiSpeechRecognitionService.cs`. Backend request-size and format validation, session ownership before STT, and microphone MediaRecorder submission are implemented. Full P06 acceptance is not met. External provider, configured credential and physical microphone acceptance remain unverified. A separate EF design-time migration incident affecting Dev is documented in `GRADUATION_DEMO_ACCEPTANCE.md`; Test migration/read-back evidence for VIDEO-ENH is recorded in `VIDEO_ENH_FINDINGS.md`.

## Runtime acceptance update — 2026-12-12

- Environment guard confirmed the live API uses `ZhongWenHub_Test` (`isTestDatabase:true`). Runtime used separate Admin and Student browser contexts; no Dev or production writes were made.
- Admin AI Management UI showed the active Gemini provider/model and masked credential. Student completed three UI-recorded voice turns using browser-captured audio from an existing HSK lesson audio asset (not a physical microphone). Each turn exercised recording, upload, real Gemini speech recognition, conversation response, backend WAV TTS, playback and stop. Refresh showed persisted history.
- Isolated DB read-back for conversation `2acd46a2-80b8-4eb5-b756-3834bb1272e1` and Student `38D2FBF1-6CA2-4A95-B9C4-7D6CAD08F569`: status `COMPLETED`, 7 messages, ended timestamp. Usage records observed for conversation, STT and TTS; provider responses were non-mock. Some provider replies needed the existing app fallback after malformed response content, and a later retry encountered Gemini HTTP 429; these are recorded, not hidden.
- Browser evidence: `Fontend/e2e/p06-real-voice-workflow.spec.ts`, command `bunx playwright test e2e/p06-real-voice-workflow.spec.ts --project=desktop-1440 --workers=1` — 1 passed. The captured asset substitutes for live microphone input; physical mic, permission denial, unsupported/empty/invalid audio, cross-user ownership negatives, interruption/error UI, remaining diagnostic/exercise/personalized path/competency/teacher analytics, and Admin Usage UI reconciliation were not run. P06 is not a final pass.
- Fix: `SpeechProviderProfileResolver` now resolves unset `AI_CONVERSATION` routing to `default`, matching Admin UI semantics; previously valid configured Gemini voice requests failed before reaching providers. Backend unit suite passed 547/547; FE lint, tests (617/617), and production build completed. Lint/build emit pre-existing warnings.

## Final remediation/runtime update — 2026-12-12

- Preserved the prior real Gemini evidence above; it remains distinct from this run. The dedicated `p06-real-voice-workflow.spec.ts` already demonstrated three consecutive provider-backed voice turns, WAV TTS playback, history, SQL session/message and usage persistence. Its captured HSK lesson audio is automated fixture input, not physical microphone acceptance.
- Additional Student AI Tutor conversation regression: `bunx playwright test e2e/s08-ai-tutor.spec.ts --project=desktop-1440 --workers=1` passed 3/3. This suite deliberately uses controlled API fixtures to verify UI retry, duplicate-submit prevention, session switching and network retry; it is UI/error-path regression evidence, not real-provider evidence.
- Physical microphone/permission, invalid/empty/unsupported voice uploads, provider-specific STT/LLM/TTS failure paths, network interruption during a live provider turn, cross-user session access negatives, and AI Live stop-playback/resource cleanup are not evidenced in this run. Keep manual owner verification pending. Other acceptance-tracker items (diagnostic, AI exercise/grading, personalized learning, competency, teacher analytics and Admin Usage reconciliation) remain unverified; no claim of P06 final acceptance.
- Implementation status: backend STT/TTS routing and browser audio lifecycle remain implemented as recorded above. Automated real-provider voice runtime: previously verified. Physical microphone: not verified. Manual owner verification: pending. Final acceptance: OPEN.
- Manual microphone checklist: in Testing, sign in as a Student, open **AI Live 1:1**, allow microphone access, start/stop a Mandarin recording, confirm transcript and generated reply, play then stop generated audio, make a second recording, end session, reload and confirm history. Repeat with microphone permission denied and report the visible error. Do not include a recording in evidence.

## Isolated diagnostic and Admin Usage runtime update — 2026-12-12

- Added `Fontend/e2e/p06-diagnostic-admin-runtime.spec.ts`. On the verified Testing runtime, a separate Student browser context started the diagnostic, answered all 12 questions through the UI, submitted, and saw the result and screening-limitations notice. The submit returned HTTP 200.
- A separate Admin context opened `/ZhongWenHub/management/admin/ai-management`, observed the AI Usage panel and its request/success-failure/latency/token fields, confirmed the configured provider selector was Gemini, and refreshed Usage. The flow did not save configuration or issue a paid provider request.
- SQL read-back from `ZhongWenHub_Test.dbo.question_bank_practice_sessions` confirmed the UI submission persisted as a `COMPLETED` diagnostic for Student `38D2FBF1-6CA2-4A95-B9C4-7D6CAD08F569` (latest row `30107478-3EC7-45D7-A03E-0E25F12B2CE2`, completed `2026-12-12 09:29:02 UTC`, 12 answer keys). The database contained 18 non-mock AI usage rows at read-back. `bunx playwright test e2e/p06-diagnostic-admin-runtime.spec.ts --config=playwright.config.ts --project=desktop-1440 --workers=1` passed 1/1. Its first attempt failed only on a hidden native `<option>` locator; the test was corrected to assert the visible provider `<select>` value and reran successfully.
- This evidence closes the diagnostic UI and Admin Usage observation subchecks only. It does not reconcile every displayed aggregate to SQL nor cover exercise generation/grading, personalized path, competency/radar, teacher own-class analytics, quota/fail-safe isolation, or physical microphone/permission/error/ownership cleanup. P06 remains OPEN; these acceptance items and owner microphone walkthrough remain pending.
- Limit semantics were checked against `ConfigurableAIProvider` and `EfAIUsageLogger`: provider profile daily limit is global across successful usage-log rows after UTC midnight; Tutor entitlement is per-user successful rows since UTC midnight. Existing isolated `AdminAiProviderV2Tests` covers configured routing and a limit reached after a successful logged row using stubbed HTTP, but this run did not exercise quota/fail-safe persistence or concurrency behavior. Keep the P06 limit/fail-safe subcheck open.

## P06 runtime follow-up — 2026-12-12

- Added a permission-denial case to `p06-real-voice-workflow.spec.ts`. In the browser, denying microphone access leaves text conversation available, shows the permission error, and does not upload an audio message. This verifies the browser denial fallback only; physical microphone capture, unsupported/empty/invalid audio, provider failures, cross-user ownership, interruption and resource cleanup remain open.
- Updated the diagnostic/Admin Usage UI regression to capture the displayed aggregate and compare it to the backing non-mock `AiUsageLogs` rows in the same isolated Test database snapshot. The runtime UI and SQL values agreed: 29 total requests, 25 successful, 4 failed, average latency 1592 ms, and 14869 tokens. This closes aggregate reconciliation for that snapshot; quota/fail-safe persistence and concurrency remain unverified.
- Updated the Student exercise acceptance selectors to the current UI and verified the exercise launch/modal flow and Focus Mode Runner step interaction in the browser. These are UI workflow checks only; AI exercise generation/grading and resulting persisted score remain open. Personalized path, competency/radar, teacher own-class analytics, physical microphone and remaining voice negative cases also remain open.
- `student-exercise-acceptance.spec.ts` preserves the global XP completion assertion for regular exercises; only video completion has no XP reward scope. P06 remains OPEN pending the listed workflows and checks.

## P06 path and competency browser follow-up — 2026-12-13

- Corrected the local browser spec database preflight to require the runtime's `Testing` environment, `isTestDatabase=true`, and the isolated `ZhongWenHub_MigrationVerify_<32 hex>` database name. This prevents it from accepting the shared `ZhongWenHub_Test` target.
- `bunx playwright test e2e/p06-path-competency-runtime.spec.ts --project=desktop-1440 --workers=1 --reporter=list` passed 1/1. A Student logged in through the UI, opened the personalized learning path and competency results, and both headings/regions rendered; observed recommendations and competency API calls returned 2xx/3xx.
- AI exercise generation was inspected and intentionally not invoked: `GenerateExercisesAsync` calls the configured `IAIProvider` and logs provider usage before persisting generated exercises, so a runtime run could incur a real provider charge. Existing deterministic provider tests and a no-cost test seam are needed for the remaining exercise workflow. P06 remains OPEN.

## P06 deterministic regression follow-up — 2026-12-13

- Targeted backend provider/security regressions: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/backend-assignment --no-restore --filter "FullyQualifiedName~AdminAiProviderV2Tests|FullyQualifiedName~AIPhase3PersonalizationUnitTests" --verbosity quiet` passed **16/16**. This verifies configured routing, encrypted/masked keys, preservation on failed verification, daily limit enforcement, zero answer leakage, and deterministic exercise/answer logic using test providers.
- Confirmed the running API is Testing against the unique disposable `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`; no shared or primary DB writes occurred in this test run.
- The untracked `p06-ai-exercise-runtime.spec.ts` expects the shared DB name and invokes configured provider generation. It was not run; first defect is the incorrect DB expectation, and a runtime run also needs explicit Mock provider routing or approved non-billing provider before exercising the persisted UI workflow. No real provider request or AI-generated result is claimed.
- P06 remains **OPEN**. AI exercise browser persistence, real-provider evidence (only if explicitly authorized), and other outstanding Issue #53 workflows remain unverified.

## P06 deterministic browser exercise follow-up — 2026-12-13

- The earlier note above saying the browser workflow was not run is superseded for the deterministic test-provider path only. No real Gemini/provider request was made.
- Commit `1f1c5b7` adds `Fontend/e2e/p06-ai-exercise-runtime.spec.ts`: a separate Admin browser context routes `AI_EXERCISE_GEN` temporarily to the existing Testing-only `MockAIProvider`, restores the original provider configuration in `finally`, then a Student generates, answers, submits, refreshes and verifies persisted grading. The DB guard requires Testing and `ZhongWenHub_MigrationVerify_<32 hex>`.
- Targeted browser command `bunx playwright test e2e/p06-ai-exercise-runtime.spec.ts --project=desktop-1440 --retries=0 --reporter=list` passed **1/1** with `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5180` and the explicitly isolated disposable DB connection. SQL read-only reconciliation confirmed exercise `bb4891f2-eca0-41ef-841d-a59e72d9841e` and attempt `7771bf6b-a728-4fae-aecc-fb63eb2639dd` share the student owner; selected/correct index 0 and persisted `IsCorrect=true`. Duplicate submit returned the same attempt ID.
- P06 remains **OPEN**: remaining Issue #53 voice, AI chat/history, ownership, personalization, analytics and wider regression criteria are not covered by this subflow.

## P06 cross-student AI exercise ownership follow-up — 2026-12-13

- Extended Fontend/e2e/p06-ai-exercise-runtime.spec.ts with a second Student browser session. The second student could not discover the first student's generated exercise and received HTTP 404 when attempting submission. The original student's UI generation, grading, refresh persistence and duplicate-submit idempotency remain asserted.
- Targeted run with PLAYWRIGHT_BASE_URL=http://127.0.0.1:5180 bunx playwright test e2e/p06-ai-exercise-runtime.spec.ts --project=desktop-1440 --retries=0 --reporter=list passed 1/1 on isolated Testing database ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143; provider routing used Mock and was restored in inally. No real provider call was made.
- This closes cross-student ownership coverage for generated AI exercises only. P06 remains OPEN for conversation ownership/history, voice failure/cleanup, personalization/analytics and remaining Issue #53 criteria.

## Stored AI routing safety — 2026-12-15

- Input: malformed stored configuration or an explicit route to a missing/disabled profile. Output: HTTP 502 before any provider call. A selected non-mock profile without its own key now returns 503 before any call, preventing fallback to a default credential.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/ai-routing --no-restore --filter "FullyQualifiedName~AdminAiProviderV2Tests|FullyQualifiedName~AIPhase3PersonalizationUnitTests" --verbosity quiet` passed 21/21. Tests use in-memory settings and an HTTP handler that fails on any outbound request.
- No paid provider, shared database or physical microphone was used. P06 remains open for the remaining voice/device and analytics acceptance criteria.

## Conversation ownership and completion — 2026-12-15

- Conversation operations now require the authenticated owner and a `CONVERSATION` session. Message reads are scoped to that owner. Repeated or concurrent completion records one practice attempt.
- In-memory `ConversationOwnershipTests` passed 1/1 with a mock provider. It checks cross-user read/send/audio/end/preferences denial, rejects a tutor session, and confirms text conversation does not create speaking-audio competency evidence.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/ai-conversation-sql --filter FullyQualifiedName~ConversationCompletionSqlServerTests --logger 'console;verbosity=normal'` passed 1/1. Two concurrent completions produced one attempt and a COMPLETED session on a newly created, guarded SQL Server database, which the test removed. No live provider was called.
- Physical microphone and live-provider acceptance remain unverified.

## Learning path ownership and input — 2026-12-15

- Completing a daily task now updates a linked path only when the path belongs to the same student. Invalid HSK targets outside 1–6 are rejected before changing existing paths.
- `AIPhase4LearningPathUnitTests` passed 9/9. Guarded UI testing saved HSK 1 goals, generated a path and completed a task. A second student received 403. SQL read-back confirmed the goal, active path and task states on the isolated Testing database. The API used the mock provider.

## Learning companion access — 2026-12-15

- Recommendations require Student access. Class and homework suggestions exclude inactive memberships, archived classes and cancelled sessions. Submitted, grading, graded and late submissions are excluded from upcoming homework.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/companion-access --filter 'FullyQualifiedName~WalletAndCompanionTests' --verbosity quiet` passed 9/9. A focused integration test for anonymous and Teacher denial passed 1/1 on the verified disposable Testing database with Mock provider configuration. No live AI call was made.
