# Audit 7 kỹ năng ZhongWenHub

Ngày rà soát: 2026-12-19. Phạm vi là source tree tại `codex/machine-transfer-20261217`, HEAD `cd935880e417b3837fd642625d9e576ca8fce586`. Đây là static audit, không chạy app hay truy vấn DB.

## Baseline và giới hạn bằng chứng

- Remote `origin`: `https://github.com/nguyen2234/ZhongWenHub.git`; issue #61: https://github.com/nguyen2234/ZhongWenHub/issues/61.
- Working tree có rất nhiều thay đổi chưa commit, staged và unstaged, untracked và conflict `UU AGENTS.md`. Không checkout, reset, stash, sửa source hay ghi đè file hiện hữu. Ba báo cáo mới được thêm độc lập.
- HEAD hiện tại là một nhánh remote-tracking `origin/codex/machine-transfer-20261217`. Không fetch/pull trong audit này, do đó chưa thể chứng minh nhánh hiện tại là mới nhất trên GitHub. Không dùng `main` làm baseline duy nhất.
- Không có DB/runtime read-back, test run hoặc browser run. Mọi khả năng hoạt động thực tế được xếp UNVERIFIED nếu chỉ suy ra từ source.
- Cấp độ: PASS = bằng chứng đầy đủ cho tiêu chí; PARTIAL = thành phần có nhưng luồng chưa đủ; MISSING = không tìm thấy trong khảo sát; BLOCKED = không xác minh được vì điều kiện; UNVERIFIED = cần chạy thực.

## Ma trận 7 kỹ năng

| Kỹ năng | FE/route và dữ liệu | API/BE và persistence | Trạng thái / thiếu |
|---|---|---|---|
| Nghe hiểu | `Fontend/src/features/practice/PracticeCenter.tsx`, `PracticeSession.tsx`, `services/practice-question-bank.service.ts`, `data/mockPracticeData.ts`; lesson playback tại `features/lesson/audio-playback.ts` | `LessonPracticeController.cs`, `ExerciseEntity.cs`, `QuestionBankPracticeSessionEntity.cs`, lesson có `ListeningAudioUrl` | PARTIAL. Có khung practice, audio và entity session. Chưa xác nhận CMS tạo/duyệt/publish audio nghe, audio URL có dữ liệu hợp lệ, API submit trả điểm và persist history/profile khớp. Mock data tồn tại, không được coi là production content. |
| Phát âm và nói | `features/ai/services/speaking.service.ts`, AI live page và AI learning engine service; skill/profile UI trong `features/ai/components` | `AiSpeakingAttempt.cs`, `AILearningEngineController.cs`, `GeminiSpeechRecognitionService.cs`, AI conversation entities/services | PARTIAL/UNVERIFIED. Có backend speech/attempt và FE service. Working tree sửa các file chính này nên checkout khác biệt với HEAD, không thể kết luận phần unstaged/staged là đã tích hợp hoặc an toàn. Chưa xác minh quyền micro, MediaRecorder, upload, limits/consent/retention, provider thật, fallback lỗi/key thiếu, feedback evidence-grounded và profile update. |
| Phiên âm và thanh điệu | `practice/data/exerciseFormats.ts`, practice session, AI diagnostic có hiển thị `promptPinyin` | `GrammarPointEntity.cs` có Pinyin; `AiSpeakingAttempt.cs` chứa dữ liệu speaking | PARTIAL. Dữ liệu/kiểu Pinyin xuất hiện. Chưa chứng minh bộ câu hỏi chọn Pinyin/4 thanh có coverage, nội dung publish và grading deterministic qua API; chấm tone từ audio chưa xác minh. |
| Đọc hiểu | practice center/session, lesson/Hsk textbook services | `ExerciseEntity`, lesson practice/question bank; `ContentController` | PARTIAL. Hạ tầng lesson/exercise và content API chung tồn tại. Chưa có bằng chứng inventory nội dung reading được duyệt/publish theo HSK, liên kết lesson chính xác, hoặc end-to-end history. |
| Nhận diện và viết chữ Hán | practice/question formats; diagnostic có thể chứa Hanzi | `HanziCharacterEntity.cs`, `HanziLevelRequirementEntity.cs`, lesson/content entities | PARTIAL. Entity ký tự/cấp độ tồn tại. Chưa xác minh stroke-order asset/source, giao diện hướng dẫn nét, coverage theo HSK, publish/content manager và history. Auto stroke scoring chưa có bằng chứng. |
| Từ vựng | `features/vocabulary`; route Student trong router | `ContentController` có vocabulary endpoints và content service; vocabulary entities | PARTIAL. Module và API quản trị hiện diện. Smoke-test role flow và regression chưa chạy. |
| Ngữ pháp | `features/grammar`; practice format/service | `ContentController` có grammar endpoints; `GrammarPointEntity.cs` | PARTIAL. Module/API/entity hiện diện. Chưa kiểm chứng student learning flow và regression runtime. |

## Code map trọng tâm

- Student routes: `Fontend/src/app/router/student.routes.tsx`, navigation `Fontend/src/config/student-navigation.config.ts`.
- Practice UI/data: `Fontend/src/features/practice/{PracticeCenter.tsx,PracticeSession.tsx,services/practice-question-bank.service.ts,data/mockPracticeData.ts}`.
- Practice APIs: `Backend/src/Api/Controllers/LessonPracticeController.cs`, `QuestionBankController.cs`, `LearningController.cs`.
- Content management API: `Backend/src/Api/Controllers/ContentController.cs`; cần đối chiếu FE management routes/services để phân định permission và publish workflow.
- Content/persistence: `Backend/src/Data/Entities/Content/{ExerciseEntity.cs,LessonEntity.cs,HanziCharacterEntity.cs,HanziLevelRequirementEntity.cs,QuestionBankPracticeSessionEntity.cs}`; `Backend/src/Data/Persistence/ApplicationDbContext.cs`.
- Voice: `Backend/src/Api/Controllers/AILearningEngineController.cs`, `Backend/src/Business/AILearning/Services/Speech/GeminiSpeechRecognitionService.cs`, `Backend/src/Data/Entities/AI/AiSpeakingAttempt.cs`, `LearningSkillStatistic.cs`; frontend `features/ai/services/speaking.service.ts`.
- Tests thấy trong source tree gồm `Fontend/src/tests/student-practice-flow.test.ts`, `lesson-practice-grading.test.ts`, `structured-practice-import.test.ts`, `sidebar-and-practice-formats.test.ts`; E2E `Fontend/e2e/hsk1-published-student-and-cms.spec.ts`. Chưa chạy.

## Lỗi, rủi ro và khoảng trống

1. Xung đột và thay đổi chưa commit khiến trạng thái làm việc không tương đương một commit sạch. Các file AI/speaking/audio cũng đang bị sửa. Cần tạo baseline review riêng từ commit đã chọn trước khi Antigravity triển khai.
2. Có `mockPracticeData.ts`, nên phải kiểm tra mọi nhánh fallback để ngăn mock trở thành trải nghiệm production hoặc tạo kết quả giả.
3. Các entity không tự chứng minh migration đã áp dụng, DB có dữ liệu, hay quan hệ được persist đúng. Không chạy SQL do chưa xác nhận DB target cô lập.
4. Speech pipeline có nhiều điều kiện hạ tầng và riêng tư. Không hiển thị điểm/nhận xét như đánh giá thực nếu provider thất bại hoặc chưa xử lý audio.
5. Chưa thể nêu nguyên nhân lỗi runtime cụ thể vì không chạy app/test và chưa kiểm tra đầy đủ line-level call graph. Đây là thiếu bằng chứng, không khẳng định không có triển khai.

## Kết luận

Không kỹ năng nào được đánh PASS end-to-end trong phạm vi audit này. Listening, Speaking, Pinyin, Reading, Hanzi có thành phần source nhưng cần hoàn tất/kiểm chứng tích hợp; Vocabulary và Grammar được giữ nguyên nghiệp vụ, ưu tiên regression smoke. Xem `SKILLS_7_IMPLEMENTATION_PLAN.md` để biết phase và cổng kiểm soát.
