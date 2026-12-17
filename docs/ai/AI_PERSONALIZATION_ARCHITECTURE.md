# KIẾN TRÚC HỆ THỐNG CÁ NHÂN HÓA HỌC TẬP TÍCH HỢP TRÍ TUỆ NHÂN TẠO
**AI-Powered Personalized Learning & Competency Architecture (Phase 1)**

> **Tài liệu kiểm toán hiện trạng & Thiết kế kiến trúc nâng cấp**  
> **Dự án:** ZhongWenHub – Nền tảng học tiếng Trung trực tuyến tích hợp AI  
> **Tác giả:** Senior AI Engineer & ASP.NET Core Architect  
> **Ngày lập:** 14/11/2026  
> **Trạng thái tài liệu:** Sẵn sàng thẩm định kỹ thuật (Ready for Review)  
> **Nguyên tắc cốt lõi:** Dữ liệu thật trước (Real-Data First) · Tính giải thích được (Explainability) · Tính toán năng lực tất định (Deterministic Competency Analytics) · LLM làm gia sư sư phạm (LLM as Pedagogical Scaffolding).

## Kế hoạch triển khai A–Z: Cá nhân hóa tự động, có bằng chứng và đo hiệu quả

**Nhánh triển khai:** `codex/learner-personalization`\
**Mục tiêu sản phẩm:** Tự động nhận diện kiến thức/kỹ năng học sinh cần củng cố; chọn hoạt động đúng mục tiêu; cho học sinh thấy dữ liệu dẫn đến đề xuất; tự đo lại sau luyện tập. Học sinh không cần tự khai báo sức khỏe hay tự gắn nhãn điểm yếu để hệ thống hoạt động.

### Nguyên tắc bắt buộc

1. Lưu kết quả gốc; không xóa hoặc sửa câu trả lời để “điều chỉnh” mô hình.
2. Tách `observed outcome` (kết quả một lần làm), `estimated mastery` (ước lượng năng lực dài hạn), `session reliability` (độ tin cậy của phiên) và `recommendation reason` (lý do gợi ý).
3. Bất thường là tín hiệu thống kê, không phải kết luận học sinh mệt, gian lận, thiếu tập trung hay có vấn đề sức khỏe.
4. Một câu sai hoặc một phiên bất thường không được làm thay đổi mạnh ước lượng năng lực dài hạn. Khi thiếu dữ liệu, trả trạng thái “chưa đủ bằng chứng” và ưu tiên bài chẩn đoán ngắn.
5. Lý do định lượng được tạo từ dữ liệu server; LLM chỉ được diễn đạt lại các facts đã cung cấp, không được tạo số liệu hoặc tự quyết định điểm yếu.
6. Phân tích theo quyền sở hữu người học, chỉ thu telemetry cần thiết cho cải thiện học tập; không dùng camera, nhận diện cảm xúc hoặc suy luận sức khỏe.
7. Quy tắc có phiên bản, kiểm thử được, có thể giải thích và chạy an toàn khi AI provider ngừng hoạt động.

### Kiến trúc đích

`Câu trả lời được chấm ở server → LearningEvidence (mỗi câu) → SessionQualityAnalyzer → CompetencyEstimator (BKT/ước lượng hiệu chỉnh) → WeakConceptDetector → RecommendationPolicy → Targeted Practice → Post-practice reassessment → Student explanation & progress history`.

API trả cho mỗi insight: `conceptCode`, `skill`, `hskLevel`, `evidenceWindow`, `attemptCount`, `incorrectCount`, `accuracy`, `estimatedMastery`, `confidence`, `evidenceStatus (INSUFFICIENT|TENTATIVE|CONFIRMED)`, `sessionReliability`, `reasonCodes`, `recommendedAction`, `expectedSkill`, `modelVersion`, `generatedAt`. Tất cả facts và reason code được tạo xác định từ evidence đã lưu.

### Phát hiện chất lượng phiên và kết quả bất thường

- Thu thập từ client nhưng xác thực ở server: `startedAt/answeredAt` hoặc elapsed milliseconds, đúng/sai sau chấm server, bỏ qua, số lần đổi lựa chọn, số lần thử lại, gợi ý đã mở, question/concept/skill/HSK, exercise/session ID. Không gửi answer key hay tin kết quả chấm từ client.
- Chặn thời gian âm/vượt giới hạn và giá trị không hợp lý; telemetry thiếu hoặc không hỗ trợ thì đánh dấu `UNAVAILABLE`, không giả lập.
- Bắt đầu bằng rule dễ giải thích: accuracy lệch khỏi baseline cá nhân theo cửa sổ gần đây; nhiều câu trả lời nhanh bất thường; tỷ lệ bỏ câu cao; kết quả biến động lớn trong cùng khái niệm. Không loại phiên chỉ vì thấp điểm.
- Chỉ gắn `LOW_RELIABILITY`/`REVIEW_RECOMMENDED`; giữ nguyên raw evidence. Dùng down-weight có giới hạn cho mastery dài hạn, đồng thời vẫn hiển thị điểm buổi đó và có thể đề xuất bài xác nhận tương đương.
- Baseline cá nhân chỉ dùng khi có đủ số phiên/câu; nếu chưa có baseline dùng chuẩn an toàn theo bài và ghi rõ độ tin cậy thấp.

### Chẩn đoán, lựa chọn bài và giải thích cho học sinh

- Điểm yếu cần được lặp lại qua nhiều câu/phiên khác nhau. Ngưỡng khởi đầu đề nghị: tối thiểu 4 câu được chấm và ít nhất 2 lỗi để đưa vào danh sách tạm; trạng thái xác nhận cần tối thiểu 8 câu và tín hiệu ổn định qua ít nhất 2 phiên. Các ngưỡng phải cấu hình/version hóa và hiệu chỉnh bằng dữ liệu kiểm thử, không coi là chân lý thống kê.
- Gợi ý phải liên kết với đúng `conceptCode`/knowledge point, kỹ năng và HSK. Nếu kho chưa có bài phù hợp, không điều hướng tới bài tổng quát rồi tuyên bố đã xử lý điểm yếu; tạo bài chẩn đoán/xác nhận có nhãn rõ ràng hoặc báo chưa có nội dung.
- Thẻ học sinh hiển thị: “Vì sao bạn thấy đề xuất này?”, số câu/lượt sai, kỳ dữ liệu, mastery ước lượng, độ tin cậy, tín hiệu phiên bị giảm trọng số (nếu có), mục tiêu bài luyện và tiêu chí hệ thống sẽ dùng để đánh giá lại.
- Theo dõi kết quả sau luyện trên câu mới cùng knowledge point. Chỉ báo tiến bộ khi vượt ngưỡng bằng chứng; không dùng lặp lại cùng một câu làm bằng chứng độc lập.
- Phản hồi học sinh là tùy chọn bổ sung cho trải nghiệm, không phải điều kiện để tự động phát hiện bất thường hoặc bảo vệ hồ sơ năng lực.

### Lộ trình A–Z

| Giai đoạn | Phạm vi | Điều kiện hoàn tất |
|---|---|---|
| A. Quy ước evidence | Chuẩn hóa event/schema cho câu trả lời; taxonomy skill/concept/HSK và source; ownership | Mỗi flow được chấm server có test chứng minh event gắn đúng user/question/concept; unsupported flows được liệt kê |
| B. Telemetry câu hỏi | Thời gian, bỏ qua, retry, đổi lựa chọn, hint; validation và privacy | Unit/API tests biên; không thể giả mạo correctness; event thiếu không làm crash |
| C. Chất lượng phiên | Rule phiên bất thường với reason codes, reliability và version | Synthetic matrix cho bình thường/thấp điểm/đoán nhanh/bỏ nhiều; raw evidence giữ nguyên |
| D. Ước lượng bền vững | Baseline cá nhân, BKT/weighting giới hạn, minimum evidence và hiệu chỉnh | Single-session shock tests; mastery không nhảy quá ngưỡng; không đủ dữ liệu trả INSUFFICIENT |
| E. Điểm yếu theo knowledge point | Gom evidence theo stable concept; phân biệt TENTATIVE/CONFIRMED | SQL isolation/ownership; explanation counts khớp query read-back |
| F. Recommendation policy | Chọn bài thật theo concept, skill, HSK, due review, thời gian và reliability | Mọi gợi ý weak-skill có target mapping hợp lệ và reason codes; route UI mở đúng bài |
| G. Luyện bù thích ứng | Chọn độ khó và dạng bài; fallback nội dung minh bạch | Không có nội dung đúng mục tiêu thì không báo đã khắc phục; AI down vẫn có deterministic fallback hoặc trạng thái rõ |
| H. Giải thích học sinh | UI “vì sao yếu/vì sao gợi ý”, dữ liệu, độ tin cậy, giới hạn | Browser QA kiểm chứng cùng account UI↔API↔SQL; không có explanation không căn cứ |
| I. Đánh giá lại | Đo trên câu mới, cập nhật mastery và chuyển/giữ mục tiêu | End-to-end baseline → gợi ý → luyện → reassessment, có SQL read-back |
| J. Hiệu quả và vận hành | Cohort metrics, model/rule version, drift, latency, quota, audit | Dashboard không lộ dữ liệu chéo; offline evaluation và rollback/disable config |
| K. Acceptance & rollout | Migrations fresh/upgrade trên DB cô lập, FE/BE/browser/security, rollout theo flag | Tất cả tiêu chí P0/P1 pass; không migrate DB Dev/shared; có rollback plan và checkpoint |

### Thứ tự triển khai trong nhánh này

1. Siết tiêu chí điểm yếu đơn lẻ và trả confidence/evidence status (đang triển khai).
2. Hoàn thiện UI minh bạch theo DTO hiện tại, bổ sung test hợp đồng.
3. Kiểm kê các luồng được chấm server và event fields; chỉ thêm schema qua migration sau khi preflight/isolated DB được xác minh.
4. Bổ sung session quality analyzer và test synthetic.
5. Nối recommendation tới bài tập có đúng knowledge point và reassessment.
6. Tích hợp đầy đủ browser + guarded SQL read-back; cập nhật checkpoint hiện hữu.

**Trạng thái thực thi:** đang triển khai trên `codex/learner-personalization`; chưa hoàn tất đầy đủ A–Z.

**Checkpoint updated 2026-12-17:**
- Migrations `20261217075501_AddPracticeAttemptBehaviorTelemetry`, `20261217090245_AddLearnerBehaviorAndSessionSnapshots`, and `20261217092038_AddAnswerRevisionTelemetry` applied to a fresh, isolated `ZhongWenHub_MigrationVerify_*` database. SQL read-back verified seven behavior columns and `competency_session_snapshots`; the database was dropped after QA. `ZhongWenHub_Dev` was not modified.
- Browser E2E on the isolated app: 1/1 PASS. It verified evidence explanation, exact vocabulary and grammar targeting, completion and reassessment UI, missing-content fail-closed behavior (400), and cross-student attempt ownership (404).
- One browser rerun initially timed out at synthetic fixture login; the next run passed after the fixture account was confirmed in the isolated database. No shared or Dev data was involved.
- E2E changed an answer twice before submission. SQL read-back verified four graded attempts in one session, four response times, eight selection changes, and a persisted snapshot with 12 distinct concept observations (9 incorrect) for the completed session. The API returns snapshots filtered to the requested session for the reassessment panel.
- Attempt telemetry now records selection changes, answer revisions for text/cloze/token/matching interactions, hint opens, skips and elapsed time. Revision counts are stored; answer drafts are not. A skipped question remains in raw totals but is excluded from mastery evidence. A hint opened after an AI attempt updates the existing attempt idempotently.
- Competency snapshots update idempotently if read during and after a session; recent history is shown with the targeted reassessment and does not label one session as mastery.
- Focused verification: backend unit 31/31 PASS; SQL integration 3/3 PASS; frontend 17/17 PASS; TypeScript check PASS; browser 1/1 PASS; migration fresh apply and SQL schema read-back PASS.
- Remaining product work: server-trusted timing and calibration from representative learner data, expanded role/device acceptance, monitoring and rollout controls. No health, attention, or motivation cause is inferred from an unusual session; the system is not claimed as fully production-calibrated.

### Machine-transfer plan addendum — 2026-12-17

This section records the remaining seven-skill assessment work for continuation on another machine. The current working branch is `codex/learner-personalization`. Continue on this branch and preserve the existing working tree; do not reset, clean, stash, overwrite unrelated changes, or use the protected development database for writes.

#### Severity and priority

| Priority | Skill / issue | Severity and learner impact | Required completion evidence |
|---|---|---|---|
| P1 — high | Speaking scoring uses transcript match as the pass signal; acoustic tone/prosody is not measured. | Can reward intelligible words despite incorrect Mandarin tones, so the displayed score can overstate pronunciation ability. | Use a pronunciation assessment that supports `zh-CN`, return accuracy/fluency/prosody and confidence where supported, preserve raw audio/transcript facts, and label unsupported dimensions. Compare a representative Vietnamese-learner audio set with human ratings before calling the score calibrated. |
| P1 — high | Listening coverage exists in diagnostic content, but adaptive practice does not yet generate a dedicated listening path. | The seven-skill profile can show no listening evidence or over-rely on a few diagnostic items; recommendations cannot reliably remediate listening. | Add audio-backed listening items, server grading, explicit `listening` taxonomy, attempt persistence, targeted recommendation and browser/API/SQL read-back coverage. |
| P1 — high | Frontend `normalizeSkillCategory` currently falls back for `hanzi` and `pinyin` to `grammar`; AI fallback mapping also maps Hanzi `multiple-choice`/`VOCABULARY` prompts to vocabulary. | Incorrect labels contaminate skill totals and can drive the wrong recommendations. | Unify taxonomy across API, frontend types, question adaptation, persistence and analytics. Add contract tests proving Hanzi/Pinyin never become grammar/vocabulary accidentally. |
| P1 — high | Diagnostic assessment samples a small subset of a curated pool; speaking is not part of that test, and coverage varies by skill. | A learner can receive an apparently broad profile from sparse or absent evidence. | Show per-skill evidence status and assessment method; build a balanced blueprint with minimum scored items per skill, or retain `INSUFFICIENT` until evidence exists. Test deterministic coverage bounds. |
| P2 — medium | Hanzi fallback asks learners to select a character; it does not assess handwriting, stroke order or recall without options. | “Hanzi” mastery can be interpreted more broadly than the actual recognition task. | Split `hanzi-recognition` and `hanzi-writing` (or equivalent measured subskills); only claim writing when the learner produces a character and the server evaluates it with a defined rubric. |
| P2 — medium | Pinyin currently emphasizes selecting a pronunciation; speaking tone accuracy is not established by this task. | Recognition and production are conflated if the dashboard presents one combined score. | Keep pinyin recognition separate from spoken pronunciation/tone evidence; add audio production assessment before claiming tone mastery. |
| P2 — medium | Reading fallback may ask about a vocabulary item embedded in lesson text rather than assess passage comprehension broadly. | Reading evidence may partly reflect vocabulary knowledge. | Add passage-level questions with varied inference/detail tasks; record evidence type and avoid treating vocabulary-only prompts as full reading evidence. |
| P2 — medium | Adaptive AI generation currently focuses its slot planner on vocabulary, grammar, reading and pinyin; unsupported skills can be absent from adaptive plans. | The profile can identify a gap without offering an aligned adaptive intervention. | Add only skill-specific adaptive generators/fallbacks whose question type actually measures that skill; fail closed and explain when matching content is unavailable. |

#### Recommended implementation order

1. Fix the skill taxonomy/mapping contract first (P1); protect it with API/frontend tests.
2. Expand balanced diagnostic coverage and make insufficient evidence explicit (P1).
3. Add dedicated listening content and adaptive practice (P1).
4. Replace the speaking proxy with Mandarin pronunciation assessment and validate against human ratings (P1).
5. Separate Hanzi recognition from writing, and pinyin recognition from spoken tones (P2).
6. Expand passage-level reading tasks and expose evidence type/method (P2).
7. Complete per-skill browser acceptance, isolated-database SQL read-back, monitoring, cost limits and rollout controls.

Do not describe all seven skills as fully functioning or calibrated until the evidence above is collected. Current implementation has the strongest end-to-end evidence for vocabulary and grammar; reading, listening, Hanzi and Pinyin are partial/narrow; speaking has an audio workflow but its present correctness signal is insufficient for a complete pronunciation assessment.

#### Small-project model/provider recommendation (evaluate before enabling)

- Keep deterministic server grading and BKT/rule-based mastery as the source of truth for scores and weak-skill facts. Use an LLM to explain evidence or generate draft items, not to invent grades.
- Reuse the existing Gemini integration for Vietnamese explanations and draft exercise generation. A current budget candidate to benchmark is `gemini-2.5-flash-lite` (official pricing lists $0.10/1M text input tokens and $0.40/1M output tokens on paid tier); compare its Chinese/Vietnamese output quality with the currently configured model before changing the model ID. Enforce JSON/schema validation, quotas, caching and answer-key checks. Free-tier content-use terms differ from paid-tier terms; do not send sensitive learner data without reviewing them.
- Use Google Cloud Speech-to-Text for Mandarin transcription/listening prototypes and Google Cloud Text-to-Speech for reference audio if those services meet audio-quality tests. Neither transcription confidence nor TTS output is a pronunciation score.
- For scripted Mandarin pronunciation feedback, run a cost/quality pilot with Azure Speech Pronunciation Assessment (`zh-CN` is listed as supported) against representative Vietnamese learners and human ratings. Check locale-specific phoneme/tone output and terms/data handling before procurement; use only if measured quality materially exceeds the current transcript-match proxy.
- Avoid purchasing several general-purpose LLM APIs for the same role. Keep one text LLM provider plus at most one dedicated speech-assessment provider for the capstone, with per-user budgets, timeouts and a feature-off fallback.

Pricing and model availability change; verify provider pricing and model lifecycle at implementation time. Relevant official pages: [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing), [Google Cloud Speech-to-Text pricing](https://cloud.google.com/speech-to-text/pricing), [Google Cloud Text-to-Speech pricing](https://cloud.google.com/text-to-speech/pricing), [Azure Speech language support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support), and [Azure pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment).

#### Prompt to continue on another machine

> Continue ZhongWenHub learner-personalization work on branch `codex/learner-personalization`. Read `AGENTS.md`, this file’s “Machine-transfer plan addendum — 2026-12-17”, and the latest git status before changing anything. Preserve all existing tracked and untracked work; do not reset, clean, stash, overwrite unrelated files, commit secrets/PII/QA artifacts, or write to `ZhongWenHub_Dev` or any shared database. First inspect the existing checkout and identify the current commit/branch and available services. Implement the remaining seven-skill work in the stated P1/P2 order: fix taxonomy (especially frontend Hanzi/Pinyin fallback to grammar and Hanzi AI fallback labeling), balanced diagnostic coverage with explicit insufficient evidence, listening-specific adaptive practice, and calibrated Mandarin speaking assessment. Then address Hanzi writing vs recognition, Pinyin recognition vs production, and passage-level reading. Keep server grading and deterministic BKT/rules authoritative; use LLMs only for validated content/explanations. Verify behavior with focused unit/API/UI checks and browser acceptance; any SQL writes/migrations must use a newly isolated disposable `ZhongWenHub_MigrationVerify_<32-hex-guid>` database and pass `DatabaseSafetyGuard`. Update this existing plan/checkpoint with exact commands and outcomes. Do not claim a skill works end to end without evidence from question generation through server grading, persistence, profile aggregation and UI. Continue independent work to completion; pause only for a genuine external blocker or material product choice.
---

## 1. TỔNG QUAN HIỆN TRẠNG MÃ NGUỒN (CURRENT SOURCE CODE BASELINE)

Qua quá trình kiểm toán toàn diện mã nguồn Backend ASP.NET Core (.NET 10), Frontend React/TypeScript và Cơ sở dữ liệu SQL Server (`ZhongWenHub_Dev`), hiện trạng các thành phần liên quan đến AI Personalization được phân định rõ ràng như sau:

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                  HIỆN TRẠNG KỸ THUẬT ZHONGWENHUB                                 │
├────────────────────────────────┬───────────────────────────────┬────────────────────────────────┤
│    DỮ LIỆU THẬT & API HOẠT ĐỘNG │    LƯU TRỮ TẠM / LOCALSTORAGE │       GIẢ LẬP (MOCK) / GAPS    │
├────────────────────────────────┼───────────────────────────────┼────────────────────────────────┤
│ • AI Conversation & Sessions   │ • Tiến độ chi tiết một số bài │ • AI Speaking Pronunciation    │
│   (SQL Server + Gemini API)    │   học tại PracticeCenter      │   Assessment (Mock timer 2.5s, │
│ • AI Generated Exercises       │   (zwh_learning_state_v1_...) │   hardcode điểm 88/100)        │
│   (Tạo từ DB Vocab/Grammar thật│ • Cache lịch sử ôn tập cục bộ │ • Trạng thái năng lực ban đầu  │
│ • AI Exercise Attempts         │   trên trình duyệt khi mạng   │   tự gán "HSK 1" mặc định,     │
│   (Chấm điểm & lưu DB)         │   chập chờn                   │   chưa có Diagnostic Test      │
│ • Learning Skill Statistics    │                               │ • Khuyến nghị đề xuất học tập  │
│   (Ghi nhận 6 kỹ năng cốt lõi) │                               │   chỉ dùng 4 quy tắc tĩnh,     │
│ • SRS SuperMemo SM-2           │                               │   chưa có Utility Function     │
│   (EF, Interval, NextReviewAt) │                               │ • Chưa có Knowledge Graph theo │
│ • Student Practice Attempts    │                               │   từng vi khái niệm (Topic)    │
│ • Daily Token Usage & Guard    │                               │                                │
└────────────────────────────────┴───────────────────────────────┴────────────────────────────────┘
```

### 1.1 Các thành phần đã chạy API thật và lưu trữ Cơ sở dữ liệu
1. **Dịch vụ AI Tutor & Gemini Integration:**
   - Mã nguồn: `Backend/src/Business/AITutor/AITutorService.cs`, `GeminiProvider.cs`, `ConfigurableAIProvider.cs`.
   - Kết nối trực tiếp mô hình Google Gemini `gemini-3-flash-preview` qua HTTPS API Key tại server.
   - Kiểm tra hạn mức tiêu thụ token hàng ngày (`AiUsageLog` - trần 60,000 tokens/ngày/học viên) và làm sạch câu hỏi (`PromptSanitizer`).
2. **Hệ thống Hội thoại Tình huống AI (AI Conversation Rooms):**
   - Mã nguồn: `Backend/src/Business/AILearning/AIConversationService.cs`, `AIConversationController.cs`.
   - Lưu trữ đầy đủ phiên hội thoại (`AiConversationSession`) và từng lượt tin nhắn (`AiMessage`), hỗ trợ sửa lỗi ngữ pháp và gợi ý câu thoại tự nhiên.
3. **Sinh bài tập thông minh từ nguồn chuẩn hóa (AI Exercise Generator):**
   - Mã nguồn: `Backend/src/Business/AILearning/AIExerciseService.cs`.
   - Đọc ngữ liệu từ DB (`VocabularyEntity`, `GrammarPointEntity`), yêu cầu Gemini sinh bài tập theo cấu trúc JSON nghiêm ngặt, lưu vào bảng `ai_generated_exercises` với cờ `OriginTag = "AI_GENERATED"`.
4. **Chấm điểm bài tập AI & Tái tính toán kỹ năng tức thì:**
   - Phương thức: `SubmitAttemptAsync` trong `AIExerciseService.cs`.
   - Chấm điểm đáp án của học sinh, lưu vào `ai_exercise_attempts` và kích hoạt ngay lập tức `AIErrorAnalysisService.RecomputeAndPersistSkillStatsAsync` để cập nhật bảng `learning_skill_statistics`.
5. **Thuật toán Lặp lại Ngắt quãng SRS (SuperMemo SM-2):**
   - Mã nguồn: `Backend/src/Business/Learning/LearningService.cs`.
   - Quản lý trạng thái từ vựng trong bảng `student_vocabulary_progresses`, tính toán độ khó $EF \in [1.3, 2.5]$, số ngày ngắt quãng $I$, và mốc thời gian ôn tập tiếp theo `NextReviewAt`.

### 1.2 Các thành phần còn phụ thuộc LocalStorage hoặc Mock
1. **Chấm điểm phát âm tiếng Trung (AI Speaking Assessment):**
   - File: `Fontend/src/features/skills/pages/SkillSpeakingPage.tsx`.
   - Hiện trạng: Giao diện thu âm qua Web Audio API hoạt động, nhưng backend chưa có dịch vụ Speech-to-Text (STT) và phân tích thanh điệu (Tones 1–4). Giao diện đang giả lập bộ đếm 2.5 giây và trả về điểm số `88/100` kèm nhận xét cố định.
   - Tại `AIErrorAnalysisService.cs`, hệ thống đã khai báo minh bạch: `HasAudioEvaluation = false`, `AudioEvaluationNote = "Chưa có dữ liệu âm thanh được chấm điểm; hệ thống không suy đoán lỗi phát âm."`
2. **Khởi tạo trình độ mặc định (Initial HSK Assumption):**
   - Khi học viên đăng ký mới, `ApplicationUser.CurrentHskLevel` được gán mặc định `"HSK 1"` trong DB và `StudentLearningProfile.SelectedHskLevel` gán `1`.
   - Hệ thống thiếu quy trình đánh giá năng lực ban đầu (Diagnostic Assessment), dẫn đến việc người học đã có trình độ HSK 3 hoặc 4 vẫn bị gợi ý bài học và từ vựng HSK 1 nếu không chủ động tự chỉnh tay trong cài đặt.
3. **Sự ngắt quãng giữa Bài tập SGK và Thống kê Kỹ năng:**
   - Khi học viên làm bài tập trong sách giáo khoa điện tử (`HskTextbookLessonPage.tsx`), kết quả được lưu vào `StudentPracticeAttempt` nhưng nhiều câu hỏi không có `KnowledgePointId` hoặc `TopicTitle` cụ thể, dẫn đến việc `AIErrorAnalysisService` phải gom vào nhóm "Kiến thức tổng hợp".

---

## 2. DANH MỤC FILE & API ĐÃ ĐƯỢC XÁC MINH (VERIFIED ASSETS CATALOG)

### 2.1 Backend Controllers & Endpoints

| HTTP Method | API Endpoint | Controller | Service đảm nhiệm | Thực thể Database liên quan | Trạng thái xác minh |
|---|---|---|---|---|---|
| `POST` | `/api/v1/ai-tutor/chat` | `AITutorController` | `AITutorService` | `ai_usage_logs` | **REAL DATA (Gemini)** |
| `GET` | `/api/v1/ai/conversations/scenarios` | `AILearningEngineController` | `AIConversationService` | `In-memory definitions` | **REAL DATA** |
| `POST` | `/api/v1/ai/conversations/start` | `AILearningEngineController` | `AIConversationService` | `ai_conversation_sessions` | **REAL DATA (SQL Server)** |
| `POST` | `/api/v1/ai/conversations/{id}/messages` | `AILearningEngineController` | `AIConversationService` | `ai_messages`, `ai_usage_logs` | **REAL DATA (Gemini + DB)** |
| `GET` | `/api/v1/ai/exercises` | `AILearningEngineController` | `AIExerciseService` | `ai_generated_exercises` | **REAL DATA (SQL Server)** |
| `POST` | `/api/v1/ai/exercises/generate` | `AILearningEngineController` | `AIExerciseService` | `vocabularies`, `grammar_points` | **REAL DATA (Gemini + DB)** |
| `POST` | `/api/v1/ai/exercises/{id}/attempts` | `AILearningEngineController` | `AIExerciseService` | `ai_exercise_attempts`, `learning_skill_statistics` | **REAL DATA (SQL Server)** |
| `GET` | `/api/v1/ai/error-analysis` | `AILearningEngineController` | `AIErrorAnalysisService` | `student_practice_attempts`, `learning_skill_statistics` | **REAL DATA (SQL Server)** |
| `GET` | `/api/v1/ai/recommendations` | `AILearningEngineController` | `PersonalizedLearningService` | `student_learning_profiles`, `student_vocabulary_progresses` | **REAL DATA (Rule + LLM)** |
| `POST` | `/api/v1/learning/me/practice-attempts` | `LearningController` | `LearningService` | `student_practice_attempts` | **REAL DATA (SQL Server)** |
| `POST` | `/api/v1/learning/me/vocabulary/reviews` | `LearningController` | `LearningService` | `student_vocabulary_progresses` | **REAL DATA (SM-2 Algorithm)** |

### 2.2 Frontend Services & Components

| File Frontend | Chức năng chính | Kết nối Backend / Logic | Trạng thái xác minh |
|---|---|---|---|
| `Fontend/src/features/ai/services/ai-learning-engine.service.ts` | Client HTTP gọi toàn bộ API AI Learning Engine | `httpClient` gọi `/api/v1/ai/*` kèm Bearer Token | **VERIFIED (Active)** |
| `Fontend/src/features/ai-analytics/pages/AIAnalyticsPage.tsx` | Màn hình hiển thị 6 kỹ năng và các điểm yếu | `aiLearningEngineService.getErrorAnalysis()` | **VERIFIED (Active)** |
| `Fontend/src/features/ai/student/pages/StudentAIWorkspacePage.tsx` | Không gian học tập AI & Lộ trình đề xuất | `aiLearningEngineService.getPersonalizedPlan()` | **VERIFIED (Active)** |
| `Fontend/src/features/ai/student/pages/AIExerciseGeneratorPage.tsx` | Bộ sinh đề bài tập AI theo điểm yếu | `aiLearningEngineService.generateAiExercises()` | **VERIFIED (Active)** |
| `Fontend/src/features/learning/services/learning-state.service.ts` | Quản lý state học tập, SRS, streak, tiến độ bài | Đồng bộ 2 chiều giữa `localStorage` và `LearningApiService` | **VERIFIED (Active)** |
| `Fontend/src/features/skills/pages/SkillSpeakingPage.tsx` | Trang luyện nói & phát âm | Ghi âm client, kết quả điểm 88 đang giả lập | **MOCK UI** |

---

## 3. TRUY VẾT LUỒNG DỮ LIỆU ĐẦU CUỐI (END-TO-END DATA FLOW TRACING)

```
[ BƯỚC 1: HỌC VIÊN LÀM BÀI TẬP ]
Học viên nộp đáp án tại Bài tập SGK, Question Bank hoặc Bài tập AI
       │
       ├──► (A) Bài tập SGK / Luyện tập thường:
       │    Frontend PracticeSession.tsx gọi recordPracticeAttempt()
       │    └──► POST /api/v1/learning/me/practice-attempts
       │         └──► Ghi bản ghi vào bảng [student_practice_attempts]
       │
       └──► (B) Bài tập AI (AI Generated Exercise):
            Frontend AIExerciseGeneratorPage.tsx gọi submitAiExerciseAttempt()
            └──► POST /api/v1/ai/exercises/{id}/attempts
                 └──► Ghi bản ghi vào bảng [ai_exercise_attempts]
                 └──► Gọi tức thì RecomputeAndPersistSkillStatsAsync()
       │
       ▼
[ BƯỚC 2: TỔNG HỢP & PHÂN TÍCH LỖI SAI (AIErrorAnalysisService) ]
Khi học viên mở màn hình AI Analytics hoặc khi sinh khuyến nghị học tập:
       ├── 1. Truy vấn hợp nhất: [student_practice_attempts] + [ai_exercise_attempts]
       ├── 2. Chuẩn hóa về 6 kỹ năng: vocabulary, grammar, hanzi, pinyin, reading, listening
       ├── 3. Tính toán độ chính xác: Accuracy% = (Correct / Total) * 100
       ├── 4. Lọc điểm yếu (WeakPoints): Các chủ đề có Incorrect > 0 & (Accuracy < 75% HOẶC Incorrect >= 2)
       └── 5. Ghi đè chỉ số kỹ năng mới nhất vào bảng [learning_skill_statistics]
       │
       ▼
[ BƯỚC 3: ĐỘNG CƠ ĐỀ XUẤT HỌC TẬP (PersonalizedLearningService) ]
Tổng hợp đa nguồn dữ liệu để sinh lộ trình:
       ├── Nguồn 1: Đọc [student_vocabulary_progresses] ──► Đếm từ đến hạn SRS (NextReviewAt <= UtcNow)
       ├── Nguồn 2: Đọc kết quả từ BƯỚC 2             ──► Lấy điểm yếu trầm trọng nhất (Top Weak Point)
       ├── Nguồn 3: Đọc [student_lesson_progresses]    ──► Kiểm tra bài học đang dang dở (IN_PROGRESS)
       └── Nguồn 4: Đọc [student_daily_activities]      ──► Đánh giá thời gian học 7 ngày qua & Streak
       │
       ▼
[ BƯỚC 4: SINH GIẢI THÍCH SƯ PHẠM QUA LLM (Tùy chọn explain = true) ]
Hệ thống gom tóm tắt số liệu thật gửi lên Gemini API (gemini-3-flash-preview):
       ├── Prompt chứa: Cấp HSK, số từ SRS đến hạn, % chính xác tổng quan, danh sách đề xuất
       ├── Gemini trả về JSON: {"explanationVi": "...", "focusTipVi": "..."}
       └── Ghi nhật ký token vào bảng [ai_usage_logs]
       │
       ▼
[ BƯỚC 5: HIỂN THỊ LÊN GIAO DIỆN HỌC VIÊN ]
Học viên nhận được 4 thẻ hành động rõ ràng:
       ├── Thẻ 1: Ôn tập N từ SRS đến hạn ──────► Chuyển tới /srs-review
       ├── Thẻ 2: Củng cố điểm yếu ngữ pháp ────► Chuyển tới /ai-exercises?source=WEAKNESS
       ├── Thẻ 3: Học tiếp bài học dở dang ─────► Chuyển tới /lesson?id=...
       └── Thẻ 4: Luyện phản xạ hội thoại AI ───► Chuyển tới /conversation
```

---

## 4. THIẾT KẾ HỒ SƠ NĂNG LỰC ĐA CHIỀU (MULTI-DIMENSIONAL COMPETENCY PROFILE)

### 4.1 Giải quyết bài toán "Không tự gán HSK 1 là trình độ thực tế"
Hiện tại hệ thống tự động gán `HSK 1` cho người dùng mới khi đăng ký. Để khắc phục:
1. **Bổ sung trạng thái đánh giá năng lực ban đầu (`CompetencyAssessmentStatus`):**
   - `NOT_ASSESSED`: Học viên mới đăng ký, chưa trải qua khảo sát hoặc bài kiểm tra năng lực.
   - `DIAGNOSTIC_PENDING`: Đang thực hiện bài kiểm tra phân loại đầu vào.
   - `DIAGNOSTIC_COMPLETED`: Đã hoàn thành bài kiểm tra phân loại; năng lực được định vị chính xác từ dữ liệu kiểm tra.
   - `SELF_DECLARED`: Học viên chủ động tự chọn cấp độ bắt đầu (bỏ qua bài test).
   - `CONTINUOUS_CALIBRATED`: Năng lực được cập nhật liên tục qua lịch sử học tập thực tế.
2. **Quy trình Kiểm tra Phân loại Thích ứng (Diagnostic Placement Test):**
   - Bài kiểm tra ngắn gọn gồm 15–20 câu hỏi trắc nghiệm/nghe hiểu đa tầng (Multi-stage adaptive testing).
   - Bắt đầu ở độ khó HSK 2:
     - Nếu trả lời đúng $\ge 80\%$ ➔ nhảy lên cụm câu hỏi HSK 3–4.
     - Nếu trả lời đúng $< 50\%$ ➔ chuyển xuống cụm câu hỏi HSK 1.
   - Kết quả trả về điểm năng lực khởi điểm thực tế (ví dụ: `HSK 3 - Emerging`), không ép học viên học lại từ đầu nếu đã có nền tảng.

### 4.2 Cấu trúc Hồ sơ Năng lực (Competency Breakdown)
Hồ sơ năng lực được biểu diễn dưới dạng cây phân cấp (Hierarchical Competency Graph):

```
HỒ SƠ NĂNG LỰC HỌC VIÊN (Student Competency Profile)
├── 1. KỸ NĂNG VĨ MÔ (Macro-Skills) [0.0 - 100.0%]
│    ├── Listening (Nghe hiểu)
│    ├── Speaking (Nói & Ngữ điệu)
│    ├── Reading (Đọc hiểu đoạn văn)
│    ├── Writing (Viết câu & Hanzi)
│    ├── Grammar (Ngữ pháp & Cấu trúc câu)
│    └── Vocabulary (Vốn từ vựng & Nhận diện)
│
├── 2. CHỦ ĐỀ HSK & ĐIỂM KIẾN THỨC VI MÔ (Micro-Concept Nodes)
│    ├── [HSK1-GR-01] Câu chữ 是 (Phán đoán) ──────────► Mastery: 92% (MASTERED)
│    ├── [HSK1-GR-05] Câu hỏi dùng 吗 (Nghi vấn) ──────► Mastery: 88% (MASTERED)
│    ├── [HSK2-GR-08] Câu chữ 比 (So sánh) ────────────► Mastery: 64% (EMERGING)
│    ├── [HSK3-GR-12] Câu chữ 把 (Xử lý đối tượng) ────► Mastery: 38% (NOVICE - CRITICAL WEAKNESS)
│    └── [HSK3-GR-15] Bổ ngữ kết quả (好, 完, 见, 懂) ──► Mastery: 45% (NOVICE)
│
└── 3. MỨC ĐỘ THÀNH THẠO PHÂN TẦNG (Mastery Tiers)
     ├── NOVICE (0% - 49%): Hay nhầm lẫn, cần hướng dẫn chi tiết và bài tập có giàn giáo (Scaffolding).
     ├── EMERGING (50% - 74%): Đã hiểu khái niệm cơ bản nhưng dễ sai ở các biến thể phủ định/nghi vấn.
     ├── COMPETENT (75% - 89%): Sử dụng chính xác trong ngữ cảnh tiêu chuẩn, phản xạ tốt.
     └── MASTERED (90% - 100%): Sử dụng nhuần nhuyễn, hoàn thành bài tập không cần gợi ý, duy trì qua SRS.
```

### 4.3 Công thức tính Mức độ Thành thạo (Bayesian Knowledge Tracing Rút gọn)
Thay vì sử dụng tỷ lệ đúng sai đơn giản $Correct / Total$ (vốn dễ bị nhiễu khi số lượng câu hỏi ít), hệ thống áp dụng mô hình cập nhật xác suất thành thạo sau mỗi lượt làm bài:

$$P(L_{t}) = P(L_{t-1} \mid \text{Observation}) + (1 - P(L_{t-1} \mid \text{Observation})) \cdot P(T)$$

Trong đó:
- $P(L_t)$: Xác suất học viên đã thực sự làm chủ kiến thức tại thời điểm $t$.
- $P(T)$: Xác suất chuyển đổi từ chưa hiểu sang hiểu sau một lượt học (mặc định $0.15$).
- Khi học viên trả lời đúng:
  $$P(L_{t-1} \mid \text{Correct}) = \frac{P(L_{t-1}) \cdot (1 - P(S))}{P(L_{t-1}) \cdot (1 - P(S)) + (1 - P(L_{t-1})) \cdot P(G)}$$
  *(với $P(S) = 0.1$ là xác suất sơ suất/trượt tay, $P(G) = 0.25$ là xác suất đoán mò đúng trong trắc nghiệm 4 đáp án)*.
- Khi học viên trả lời sai:
  $$P(L_{t-1} \mid \text{Incorrect}) = \frac{P(L_{t-1}) \cdot P(S)}{P(L_{t-1}) \cdot P(S) + (1 - P(L_{t-1})) \cdot (1 - P(G))}$$

*Ý nghĩa:* Một học viên đã thành thạo $90\%$ nếu lỡ làm sai 1 câu do sơ suất sẽ không bị tụt điểm nghiêm trọng về $0\%$, và một học viên mới làm đúng 1 câu ngẫu nhiên sẽ không bị coi là đã nắm vững $100\%$.

---

## 5. THIẾT KẾ ĐỘNG CƠ ĐỀ XUẤT GIẢI THÍCH ĐƯỢC (EXPLAINABLE RECOMMENDATION ENGINE)

### 5.1 Hàm Đánh giá Tiện ích Đa nhân tố (Multi-Factor Utility Function)
Động cơ đề xuất không sử dụng danh sách tĩnh cố định mà chấm điểm từng ứng viên học tập (Bài học mới, Bài ôn SRS, Bài tập củng cố điểm yếu, Phiên hội thoại) theo hàm tiện ích:

$$\text{Utility}(Candidate) = w_{\text{srs}} \cdot U_{\text{srs}} + w_{\text{weak}} \cdot U_{\text{weak}} + w_{\text{prog}} \cdot U_{\text{prog}} + w_{\text{goal}} \cdot U_{\text{goal}}$$

Các thành phần tiện ích thành phần ($U \in [0, 1]$):
1. **$U_{\text{srs}}$ (Độ khẩn cấp lặp lại ngắt quãng):**
   $$U_{\text{srs}} = \min\left(1.0, \frac{\text{DueSrsWordsCount}}{15}\right) \times \left(1 + \frac{\text{DaysOverdue}}{3}\right)$$
   *Ưu tiên cao nhất khi học viên có từ vựng chạm ngưỡng quên.*
2. **$U_{\text{weak}}$ (Mức độ nghiêm trọng của lỗ hổng kiến thức):**
   $$U_{\text{weak}} = (1.0 - \text{MasteryScore}) \times \frac{\text{ErrorCount}}{\text{TotalAttempts}} \times \text{ConceptPrerequisiteWeight}$$
   *Tập trung vào các điểm ngữ pháp nền tảng mà học viên đang làm sai liên tiếp.*
3. **$U_{\text{prog}}$ (Tính liên tục của mạch học):**
   Đạt $1.0$ nếu là bài học đang học dở (`IN_PROGRESS`); đạt $0.7$ nếu là bài học kế tiếp trong lộ trình HSK chuẩn; đạt $0.3$ nếu là bài học nhảy cóc.
4. **$U_{\text{goal}}$ (Tương thích với thời gian biểu học tập hôm nay):**
   Nếu học viên chỉ có 10 phút rảnh rỗi hôm nay, hệ thống ưu tiên Flashcards SRS hoặc 1 bài tập AI ngắn thay vì mở cả bài đọc dài 45 phút.

Hệ số trọng số mặc định: $w_{\text{srs}} = 0.35$, $w_{\text{weak}} = 0.30$, $w_{\text{prog}} = 0.20$, $w_{\text{goal}} = 0.15$ (Tổng bằng $1.0$).

### 5.2 Mô hình Dữ liệu Giải thích Minh bạch (Explainable Contract)
Mỗi đề xuất gửi về Frontend bắt buộc chứa 4 trường dữ liệu giải thích:
- `TriggerReasonVi`: Căn cứ dữ liệu kích hoạt (VD: *"Có 8 từ vựng đã đến hạn ôn tập sau 3 ngày theo thuật toán SuperMemo SM-2"*).
- `PedagogicalGoalVi`: Mục tiêu sư phạm (VD: *"Củng cố phản xạ nhận diện chữ Hán trước khi học cấu trúc câu nâng cao của Bài 5"*).
- `EvidenceData`: Dữ liệu số liệu minh chứng (VD: `{ "errorCount": 3, "lastScore": 40, "srsIntervalDays": 3 }`).
- `EstimatedMinutes`: Thời gian cần thiết ước tính (VD: `8 phút`).

---

## 6. MÔ HÌNH TÍCH HỢP TRÍ TUỆ NHÂN TẠO (LLM INTEGRATION STRATEGY)

### 6.1 Nguyên tắc Phân định Ranh giới (Separation of Concerns)

> [!IMPORTANT]
> **Nguyên tắc "Deterministic Analytics, Generative Scaffolding":**
> 1. **MÁY TÍNH TOÁN & CHẤM ĐIỂM (Deterministic Engine):** Toàn bộ việc chấm trắc nghiệm, tính toán độ thành thạo BKT, xếp hạng ưu tiên đề xuất và cấp chứng nhận hoàn thành bài học do mã nguồn C# và SQL Server thực thi 100%. Tuyệt đối không dùng LLM để chấm điểm đúng/sai hay tính toán điểm năng lực.
> 2. **LLM ĐÓNG VAI TRÒ GIA SƯ (Pedagogical Scaffolding):** LLM chỉ được kích hoạt cho 2 tác vụ:
>    - **Phân tích nguyên nhân lỗi sai (Diagnostic Error Explanation):** Chỉ ra tại sao người học chọn đáp án sai (ví dụ: nhầm lẫn giữa chữ "买" - mua và "卖" - bán; hoặc nhầm trật tự từ tiếng Việt khi dùng trợ từ kết cấu "的").
>    - **Sinh đề bài tập cá nhân hóa (Targeted Exercise Generation):** Tạo câu hỏi mới xoay quanh đúng ngữ cảnh và từ vựng mà học viên vừa làm sai, lấy ngữ liệu từ cơ sở dữ liệu đã thẩm định.

### 6.2 Luồng Phân tích Lỗi sai Chuyên sâu (Distractor Analysis Prompt)
Khi học sinh trả lời sai, hệ thống cung cấp phản hồi có cấu trúc theo chuẩn JSON:

```json
{
  "isCorrect": false,
  "misconceptionCategory": "WORD_ORDER_TRANSFER",
  "rootCauseVi": "Học viên bị ảnh hưởng bởi ngữ pháp tiếng Việt (đặt thời gian sau hành động).",
  "explanationVi": "Trong tiếng Trung, trạng từ chỉ thời gian '昨天' (hôm qua) bắt buộc phải đứng trước động từ '去' hoặc đứng đầu câu, không được đặt ở cuối câu như tiếng Việt.",
  "correctSentenceZh": "我昨天去超市了。",
  "pinyin": "Wǒ zuótiān qù chāoshì le.",
  "followUpMicroTask": {
    "type": "sentence-order",
    "promptVi": "Sắp xếp lại câu đúng trật tự thời gian:",
    "words": ["去", "他们", "明天", "北京"]
  }
}
```

---

## 7. THIẾT KẾ CƠ SỞ DỮ LIỆU & ENTITY MODELS (SQL SERVER)

Tuân thủ nguyên tắc **Zero-Write & Không gây xung đột Schema**: Không sửa đổi hoặc xóa các bảng hiện có (`student_learning_profiles`, `learning_skill_statistics`, `student_practice_attempts`, `ai_generated_exercises`). Thiết kế 3 bảng mới độc lập phục vụ Phase 1:

```
┌──────────────────────────────────────┐       ┌──────────────────────────────────────┐
│       student_learning_profiles      │       │     student_competency_nodes         │
├──────────────────────────────────────┤       ├──────────────────────────────────────┤
│ PK  Id                  (Guid)       │       │ PK  Id                  (Guid)       │
│ FK  UserId              (Guid)       │◄──┐   │ FK  UserId              (Guid)       │
│     AssessmentStatus    (nvarchar)   │   │   │     ConceptCode         (nvarchar)   │
│     EstimatedHskLevel   (int)        │   │   │     SkillCategory       (nvarchar)   │
│     SelectedHskLevel    (int)        │   └───┼──   HskLevel            (int)        │
│     TargetDailyMinutes  (int)        │       │     MasteryProbability  (float)      │
│     UpdatedAt           (datetime2)  │       │     MasteryTier         (nvarchar)   │
└──────────────────────────────────────┘       │     TotalAttempts       (int)        │
                                               │     LastAssessedAt      (datetime2)  │
                                               └──────────────────────────────────────┘
┌──────────────────────────────────────┐       ┌──────────────────────────────────────┐
│    student_diagnostic_assessments    │       │   learning_recommendation_histories  │
├──────────────────────────────────────┤       ├──────────────────────────────────────┤
│ PK  Id                  (Guid)       │       │ PK  Id                  (Guid)       │
│ FK  UserId              (Guid)       │◄──┐   │ FK  UserId              (Guid)       │
│     AssessedHskLevel    (int)        │   │   │     RecommendationCategory (nvarchar)│
│     ConfidenceScore     (float)      │   │   │     TargetId            (nvarchar)   │
│     SkillBreakdownJson  (nvarchar)   │   └───┼──   UtilityScore        (float)      │
│     StartedAt           (datetime2)  │       │     TriggerReasonVi     (nvarchar)   │
│     CompletedAt         (datetime2)  │       │     UserAction          (nvarchar)   │
└──────────────────────────────────────┘       │     GeneratedAt         (datetime2)  │
                                               └──────────────────────────────────────┘
```

### 7.1 Entity C# Models Đề xuất

#### 1. `StudentCompetencyNode.cs` (Bảng `student_competency_nodes`)
Lưu trữ mức độ thành thạo của học viên theo từng vi khái niệm / chủ đề ngữ pháp:
```csharp
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Learning;

[Table("student_competency_nodes")]
public class StudentCompetencyNode : BaseEntity
{
    [Required]
    public Guid UserId { get; set; }

    [Required]
    [MaxLength(64)]
    public string ConceptCode { get; set; } = string.Empty; // Ví dụ: "HSK2-GR-BA", "HSK1-VOC-GREETING"

    [Required]
    [MaxLength(32)]
    public string SkillCategory { get; set; } = "grammar"; // vocabulary, grammar, reading, listening, hanzi, pinyin

    public int HskLevel { get; set; } = 1;

    public double MasteryProbability { get; set; } = 0.1; // P(L) theo Bayesian Knowledge Tracing [0.0 - 1.0]

    [Required]
    [MaxLength(20)]
    public string MasteryTier { get; set; } = "NOVICE"; // NOVICE, EMERGING, COMPETENT, MASTERED

    public int TotalAttempts { get; set; } = 0;
    public int CorrectAttempts { get; set; } = 0;

    public DateTime LastAssessedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(UserId))]
    public virtual ApplicationUser? User { get; set; }
}
```

#### 2. `StudentDiagnosticAssessment.cs` (Bảng `student_diagnostic_assessments`)
Lưu kết quả các bài kiểm tra phân loại năng lực đầu vào:
```csharp
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Learning;

[Table("student_diagnostic_assessments")]
public class StudentDiagnosticAssessment : BaseEntity
{
    [Required]
    public Guid UserId { get; set; }

    public int AssessedHskLevel { get; set; } = 1; // 1 đến 6
    public double ConfidenceScore { get; set; } = 0.85; // Độ tin cậy của thuật toán phân loại [0.0 - 1.0]

    public int TotalQuestions { get; set; } = 15;
    public int CorrectQuestions { get; set; } = 0;

    [MaxLength(4000)]
    public string? SkillBreakdownJson { get; set; } // Điểm số từng kỹ năng dạng JSON

    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }

    [ForeignKey(nameof(UserId))]
    public virtual ApplicationUser? User { get; set; }
}
```

#### 3. `LearningRecommendationHistory.cs` (Bảng `learning_recommendation_histories`)
Lưu vết các đề xuất hệ thống đã sinh ra để làm cơ sở tối ưu hóa trọng số (Feedback Loop):
```csharp
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Learning;

[Table("learning_recommendation_histories")]
public class LearningRecommendationHistory : BaseEntity
{
    [Required]
    public Guid UserId { get; set; }

    [Required]
    [MaxLength(32)]
    public string RecommendationCategory { get; set; } = string.Empty; // srs-due, weak-skill, resume-lesson, ai-conversation

    [Required]
    [MaxLength(128)]
    public string TargetId { get; set; } = string.Empty; // ID bài học, từ vựng hoặc điểm ngữ pháp

    public double UtilityScore { get; set; } = 0.0;

    [Required]
    [MaxLength(500)]
    public string TriggerReasonVi { get; set; } = string.Empty;

    [MaxLength(20)]
    public string UserAction { get; set; } = "PENDING"; // PENDING, ACCEPTED, DISMISSED, COMPLETED

    public DateTime GeneratedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ActionTakenAt { get; set; }

    [ForeignKey(nameof(UserId))]
    public virtual ApplicationUser? User { get; set; }
}
```

---

## 8. THIẾT KẾ ĐẶC TẢ GIAO DIỆN LẬP TRÌNH (API CONTRACTS & DTOS)

### 8.1 API 1: Lấy Hồ sơ Năng lực Chi tiết Học viên
- **Endpoint:** `GET /api/v1/ai/competency-profile`
- **Quyền truy cập:** `StudentAccess` (JWT Bearer Token)
- **Response Model (`CompetencyProfileDto`):**
```json
{
  "userId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "assessmentStatus": "DIAGNOSTIC_COMPLETED",
  "estimatedHskLevel": 2,
  "confidenceScore": 0.88,
  "overallMasteryPercent": 68.5,
  "macroSkills": [
    {
      "category": "vocabulary",
      "labelVi": "Từ vựng (Vocabulary)",
      "masteryPercent": 75.2,
      "tier": "COMPETENT",
      "wordsLearnedCount": 240,
      "wordsDueSrsCount": 12
    },
    {
      "category": "grammar",
      "labelVi": "Ngữ pháp (Grammar)",
      "masteryPercent": 54.0,
      "tier": "EMERGING",
      "weakestConcepts": ["Câu chữ 把", "Bổ ngữ kết quả"]
    }
  ],
  "topWeakConcepts": [
    {
      "conceptCode": "HSK2-GR-BA",
      "titleVi": "Cấu trúc câu chữ 把",
      "hskLevel": 2,
      "masteryProbability": 0.38,
      "tier": "NOVICE",
      "mistakeCount": 4,
      "recommendedActionRoute": "/ai-exercises?concept=HSK2-GR-BA"
    }
  ],
  "lastEvaluatedAt": "2026-11-14T20:30:00Z"
}
```

### 8.2 API 2: Bắt đầu Bài Kiểm tra Năng lực Phân loại Đầu vào
- **Endpoint:** `POST /api/v1/ai/diagnostic/start`
- **Response Model (`DiagnosticSessionDto`):**
```json
{
  "diagnosticId": "a1b2c3d4-0000-0000-0000-000000000001",
  "totalStages": 3,
  "initialHskLevel": 2,
  "questions": [
    {
      "questionId": "diag-q-01",
      "stage": 1,
      "hskLevel": 2,
      "skillCategory": "grammar",
      "promptZh": "这本书你______完了吗？",
      "promptPinyin": "Zhè běn shū nǐ ______ wán le ma?",
      "options": ["看", "听", "吃", "走"],
      "explanationVi": "Câu kiểm tra bổ ngữ kết quả 看完 (đọc xong)."
    }
  ]
}
```

### 8.3 API 3: Nộp Bài Kiểm tra Năng lực & Cập nhật Hồ sơ Khởi điểm
- **Endpoint:** `POST /api/v1/ai/diagnostic/submit`
- **Request Body (`SubmitDiagnosticDto`):**
```json
{
  "diagnosticId": "a1b2c3d4-0000-0000-0000-000000000001",
  "answers": [
    { "questionId": "diag-q-01", "selectedIndex": 0, "timeSpentSeconds": 14 }
  ]
}
```
- **Response Model (`DiagnosticResultDto`):**
```json
{
  "diagnosticId": "a1b2c3d4-0000-0000-0000-000000000001",
  "recommendedHskLevel": 2,
  "confidenceScore": 0.91,
  "summaryVi": "Bạn đã nắm vững kiến thức HSK 1 và đạt mức độ Khởi động (Emerging) ở HSK 2. Hệ thống đã tùy chỉnh giáo trình và thẻ từ vựng bắt đầu từ HSK 2 Bài 1.",
  "recommendedStartLessonId": "les-hsk2-01",
  "calibratedAt": "2026-11-14T20:35:00Z"
}
```

### 8.4 API 4: Đề xuất Lộ trình Cá nhân hóa V2 (Explainable Recommendations)
- **Endpoint:** `GET /api/v1/ai/recommendations/v2`
- **Query Params:** `?availableMinutes=20&explain=true`
- **Response Model (`ExplainablePersonalizedPlanDto`):**
```json
{
  "currentHskLevel": 2,
  "dailyGoalMinutes": 20,
  "streakDays": 4,
  "topPriorityAction": {
    "id": "rec-srs-01",
    "category": "srs-due",
    "title": "Ôn tập 12 thẻ từ vựng SRS đến hạn",
    "utilityScore": 0.89,
    "triggerReasonVi": "12 từ vựng đã chạm ngưỡng quên theo chu kỳ SuperMemo SM-2.",
    "pedagogicalGoalVi": "Khôi phục trí nhớ dài hạn trước khi nạp thêm ngữ pháp mới.",
    "evidenceData": { "dueCount": 12, "oldestDaysOverdue": 2 },
    "estimatedMinutes": 6,
    "destinationRoute": "/srs-review"
  },
  "secondaryActions": [
    {
      "id": "rec-weak-02",
      "category": "weak-skill",
      "title": "Củng cố Cấu trúc câu chữ 把",
      "utilityScore": 0.82,
      "triggerReasonVi": "Tỷ lệ trả lời sai đạt 62% trong 5 lần làm bài gần nhất.",
      "pedagogicalGoalVi": "Sửa lỗi nhầm lẫn trật tự từ giữa tân ngữ và động từ.",
      "evidenceData": { "errorCount": 4, "accuracyPercent": 38.0 },
      "estimatedMinutes": 10,
      "destinationRoute": "/ai-exercises?concept=HSK2-GR-BA"
    }
  ],
  "aiCoachingExplanationVi": "Chào bạn, hôm nay bạn có 20 phút. Trọng tâm quan trọng nhất là giải quyết 12 thẻ từ vựng đang có nguy cơ quên trong 6 phút, sau đó luyện 1 bài tập củng cố câu chữ 把 để khắc phục triệt để lỗi sai hôm qua.",
  "generatedAt": "2026-11-14T20:40:00Z"
}
```

---

## 9. KẾ HOẠCH TRIỂN KHAI THEO TỪNG GIAI ĐOẠN (PHASED ROADMAP)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              LỘ TRÌNH TRIỂN KHAI PHASE 1                               │
├────────────────────┬────────────────────┬────────────────────┬────────────────────────┤
│ GIAI ĐOẠN 1A       │ GIAI ĐOẠN 1B       │ GIAI ĐOẠN 1C       │ GIAI ĐOẠN 1D           │
│ (Tuần 1: Ngày 1-4) │ (Tuần 1: Ngày 5-8) │ (Tuần 2: Ngày 9-13)│ (Tuần 2: Ngày 14-17)   │
├────────────────────┼────────────────────┼────────────────────┼────────────────────────┤
│ • Entity & Schema  │ • Bài test phân    │ • Tích hợp LLM     │ • Vòng phản hồi đề xuất│
│   Competency Nodes │   loại Diagnostic  │   phân tích lỗi    │   (Feedback Loop &     │
│ • Thuật toán BKT   │   Placement Test   │   (Distractor      │   Utility Weight       │
│   tính Mastery %   │ • Xóa bỏ tự gán    │   Rationale)       │   Tuning)              │
│ • Động cơ đề xuất  │   HSK 1 mặc định   │ • Sinh đề bài tập  │ • Hoàn thiện Dashboard │
│   Utility Function │ • Màn hình định vị │   AI theo đúng biến│   Học tập Thích ứng    │
│   đa nhân tố       │   trình độ đầu vào │   thể lỗi sai      │   trên Frontend        │
└────────────────────┴────────────────────┴────────────────────┴────────────────────────┘
```

### Chi tiết các gói công việc:
1. **Giai đoạn 1A: Nền tảng Hồ sơ Năng lực & Động cơ Đề xuất Đa nhân tố**
   - Tạo Migration an toàn cho 3 bảng: `student_competency_nodes`, `student_diagnostic_assessments`, `learning_recommendation_histories`.
   - Triển khai `CompetencyProfileService.cs` với thuật toán cập nhật Bayesian Knowledge Tracing.
   - Viết `ExplainableRecommendationEngine.cs` tính điểm Utility Score.
2. **Giai đoạn 1B: Đánh giá Phân loại Đầu vào (Diagnostic Assessment)**
   - Xây dựng ngân hàng 40 câu hỏi phân loại HSK 1–4 chuẩn mực.
   - Thêm trạng thái `NOT_ASSESSED` cho học viên mới; hiển thị banner gợi ý làm bài test 10 phút.
   - Tự động điều chỉnh lộ trình học theo kết quả bài test phân loại.
3. **Giai đoạn 1C: Tích hợp LLM Phân tích Lỗi sai Chuyên sâu & Giàn giáo Sư phạm**
   - Viết Prompt chuyên biệt phân tích nguyên nhân nhầm lẫn tâm lý học ngôn ngữ (L1 Transfer Errors).
   - Nối bài tập sai vào bộ sinh bài tập AI mục tiêu (`/ai-exercises?source=WEAKNESS`).
4. **Giai đoạn 1D: Tối ưu hóa & Hoàn thiện Trải nghiệm Học viên**
   - Cung cấp API ghi nhận phản hồi đề xuất (`POST /recommendations/{id}/feedback`).
   - Tối ưu hóa thời gian sinh đề xuất dưới $500\text{ms}$ thông qua Memory Cache cho Competency Nodes.
   - Viết bộ kiểm thử hồi quy toàn diện.

---

## 10. MA TRẬN TEST CASES & TIÊU CHÍ NGHIỆM THU (ACCEPTANCE CRITERIA)

| Mã Test | Phân hệ | Mục tiêu kiểm thử | Đầu vào giả định | Kết quả kỳ vọng (Expected Output) |
|---|---|---|---|---|
| **TC-AI-01** | Assessment | Học viên mới đăng ký không bị ép gán HSK 1 thực tế | Đăng ký tài khoản mới thành công | Trạng thái `AssessmentStatus == "NOT_ASSESSED"`. Hệ thống hiển thị tùy chọn làm bài test phân loại hoặc tự chọn trình độ. |
| **TC-AI-02** | Diagnostic | Phân loại chính xác trình độ học viên có kiến thức HSK 2 | Hoàn thành bài test phân loại với 13/15 câu đúng | Cấp độ định vị trả về `HSK 2`, `ConfidenceScore >= 0.85`, giáo trình tự động chuyển sang HSK 2 Bài 1. |
| **TC-AI-03** | BKT Mastery | Xác suất thành thạo không biến động đột ngột do 1 câu sai | Học viên có Mastery 90% trả lời sai 1 câu do sơ suất | Điểm thành thạo cập nhật giảm về khoảng 80–82%, không bị rơi về 0% (khắc phục nhược điểm của tỷ lệ đúng sai thô). |
| **TC-AI-04** | Engine | Đề xuất SRS luôn được ưu tiên khi có từ vựng đến hạn | Có 15 từ vựng `NextReviewAt <= UtcNow` | Đề xuất vị trí số 1 là Ôn tập SRS với $U_{\text{srs}} \ge 0.85$, ActionLabel = "Ôn tập SRS ngay". |
| **TC-AI-05** | Engine | Đề xuất bài học dở dang khi không có từ SRS quá hạn | 0 từ SRS đến hạn, có bài học HSK 2 Bài 3 trạng thái `IN_PROGRESS` | Đề xuất ưu tiên là tiếp tục bài học đang dở, giải thích rõ duy trì mạch kiến thức. |
| **TC-AI-06** | Explainability| Toàn bộ đề xuất trả về bắt buộc có lý do minh bạch | Gọi `GET /api/v1/ai/recommendations/v2` | 100% các đề xuất có `TriggerReasonVi` và `PedagogicalGoalVi` không rỗng, không chứa placeholder vô nghĩa. |
| **TC-AI-07** | LLM Safety | LLM giải thích lỗi sai không làm thay đổi điểm số gốc | Nộp bài tập trắc nghiệm sai đáp án | Điểm kiểm tra tính toán bởi C# ($0$ điểm câu đó), LLM chỉ cung cấp đoạn văn giải thích lý do sai không can thiệp logic chấm. |
| **TC-AI-08** | Performance | Thời gian phản hồi của đề xuất không gọi LLM | Gọi API đề xuất chuẩn (explain = false) | Độ trễ phản hồi (Response Latency) $\le 350\text{ms}$. |
