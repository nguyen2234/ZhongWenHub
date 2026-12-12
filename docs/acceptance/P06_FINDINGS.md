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
- **P06-04 — Usage/security/limits:** reconcile Usage, RBAC and limits; test daily limit and fail-safe in isolation. Document that the current stated limit counts successful calls by UTC day and is not an absolute independent concurrency cap. No Mock provider may stand in for real integration evidence.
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
