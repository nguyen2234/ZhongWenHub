# ZhongWenHub persistent progress checkpoint

> Last reconciled: 2026-11-27 (Asia/Bangkok). Re-check Git/GitHub before acting; this file can become stale.

## Status contract

- `IMPLEMENTED`: code/docs exist, but required independent verification or acceptance is incomplete.
- `VERIFIED`: named evidence passed for the stated SHA/scope; this is not owner acceptance.
- `BLOCKED`: a required gate, fix, decision, environment or acceptance is still open.
- `COMPLETED`: required verification and explicit acceptance/merge gate are both recorded. Never infer this from implementation or green CI alone.

## Current checkpoint

| Field | Observed state |
|---|---|
| Active branch | `fix/full-stack-review-integration` (`82d4326`) |
| Remote | `origin` -> `https://github.com/nguyen2234/ZhongWenHub.git` |
| Dual-Agent Workflow | Lightweight AntiGravity (Single Writer) + Codex Local CLI (`gpt-5.6-sol`, `read-only` sandbox, `teamsoclo` provider) |
| Protected database | `ZhongWenHub_Dev` (Zero-Write; tests restricted to `ZhongWenHub_Test`, `ZhongWenHub_FreshTest`, `ZhongWenHub_Clean_{GUID}`) |
| Global MCPs reused | `serena`, `context7`, `microsoft-learn`, `playwright`, `chrome_devtools` |
| Completed Phase | **REAL SYSTEM INTEGRATION & FUNCTIONAL COMPLETION** (`DATABASE-SCHEMA-PARITY`: 65 app tables 100% parity vs `ZhongWenHub_Dev`, EF pending 0, `DBCC CHECKCONSTRAINTS` 0 violations; `AUTH-001..003` hardened; `AI-CONFIGURATION-UNIFICATION`: unified `SystemSettings` + `GeminiOptions`, live Gemini tested -> `PROVIDER_ERROR_HANDLED` HTTP 401 on current key `****_3Cw`, `recommendations/v2` -> `FALLBACK_SUCCESS`; `CONTENT-MANAGER-REAL-APIS`: 0 `mockContentManagerData` imports, 5 new `/api/v1/support/tickets/escalated/content-manager/*` endpoints; `BACKEND`: Unit 428/428 PASS, Integration 118/118 PASS; `FRONTEND`: `oxlint` 0 errors, `tsc -b` 0 errors, `bun test` 522/522 PASS, `vite build` PASS; `PLAYWRIGHT E2E`: 22/22 PASS; `CODEX_INDEPENDENT_REVIEW`: `verdict: PASS` [0 P0/P1, 3 P2]; xem [SYSTEM-FINAL-ACCEPTANCE-REPORT.md](file:///d:/ZhongWenHub/SYSTEM-FINAL-ACCEPTANCE-REPORT.md)) |
| Next Phase | **`LIVE_AI_KEY_PROVISIONING`** (thay Gemini API key hợp lệ vào User Secrets hoặc Admin AI Settings để chuyển `LIVE_AI_ACCEPTANCE` từ `PROVIDER_ERROR_HANDLED` sang `LIVE_PROVIDER_SUCCESS`; tùy chọn xử lý 3 P2 `CM-AUDIT-001/002` backend snapshot history) |

## P00 Audit Summary

- Backend Controllers (17): `Auth`, `Content`, `Learning`, `LearningPath`, `Exams`, `QuestionBank`, `Videos`, `AITutor`, `AILearningEngine`, `TeacherClasses`, `TeacherAssignments`, `TeacherAttendance`, `StudentHomework`, `AdminUsers`, `AdminDashboard`, `AdminOperations`, `System`.
- Missing Backend APIs/Entities identified for P04–P08: VIP subscription plans & entitlement management (`UserSubscription` entity exists without plan/controller), Teaching packages, Support ticket/report persistence & API, Notification system.
- Retired modules present for P01 cleanup: `Fontend/src/features/skills/*` (`SkillListeningPage`, `SkillReadingPage`, `SkillSpeakingPage`, `SkillWritingPage`, `mockSkillData`), SRS (`Fontend/src/features/vocabulary/srsEngine.ts`, `Fontend/src/features/learning/learning-srs.service.ts`), and standalone handwriting/letter-writing if present.
- Preserved (do not delete or develop further): `learning-path` (`LearningPathController`, `Fontend/src/features/learning-path`) and HSK curriculum.

## Next action

Execute **P01 — Cleanup of retired standalone practice modules** (remove standalone listening/speaking/reading/writing, handwriting, and SRS without breaking Flashcard/Saved Vocabulary or Lesson/QuestionBank).
