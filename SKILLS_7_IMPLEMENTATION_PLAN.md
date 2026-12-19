# Kế hoạch hoàn thiện 7 kỹ năng

Kế hoạch dựa trên static audit ngày 2026-12-19, checkout `codex/machine-transfer-20261217` HEAD `cd935880`. Không sửa source trong audit. Trước triển khai, giải quyết conflict `AGENTS.md`, xác định commit/branch baseline có thẩm quyền và tách phần thay đổi chưa commit hiện tại khỏi phạm vi Antigravity. Không tự checkout/reset thay đổi hiện tại.

## Nguyên tắc và kiến trúc đề xuất

Tận dụng `LessonPracticeController`, question bank, `ExerciseEntity`, lesson/audio hiện có và AI speaking pipeline. Dùng workflow publish và authorization hiện hành. Mở rộng tối thiểu theo feature thay vì tạo hệ thống skill song song. Bắt đầu từ API/service hiện hữu sau khi xác nhận hợp đồng và callers. Không thay đổi schema nếu entity/content model đủ dùng; nếu thiếu dữ liệu audio/history, đề xuất additive migration độc lập, backup/identity kiểm chứng và review trước. Kết quả chấm phải deterministic với câu hỏi đáp án chuẩn, hoặc phải ghi nguồn/phương pháp AI rõ ràng. Provider failure không sinh điểm giả.

## Phase gates

| Phase | Mục tiêu/thứ tự | Scope/file dự kiến (chỉ gợi ý) | Điều kiện PASS trước phase sau |
|---|---|---|---|
| P0 Baseline và inventory | Khóa baseline, rà soát routes/service/content/test/data trên branch sạch được duyệt. Không sửa feature | Tài liệu; đối chiếu `student.routes.tsx`, `ContentController`, `LessonPracticeController`, `QuestionBankController`, entities, migrations, test | Baseline commit/hash được ghi, status/AGENTS conflict hiểu rõ, DB target kiểm thử cô lập xác nhận, map endpoint và content mẫu không chứa dữ liệu thật. |
| P1 Nghe hiểu | Ưu tiên quick win, workflow CMS publish → student play/answer/submit/result/history | `features/practice/*`, lesson audio services, practice-question-bank service, content-manager audio editor/service nếu tồn tại; `LessonPracticeController`, content service, entities chỉ khi thiếu; focused tests | E2E role content manager tạo/duyệt/publish audio hợp lệ; student nghe, submit, chấm và mở history sau reload. Negative audio missing/unpublished và submit invalid. SQL read-back isolated nếu persist. |
| P2 Nói/phát âm tối thiểu | Micro consent → record → backend xử lý thật → feedback/history/competency | `features/ai/services/speaking.service.ts`, speaking/AI page; speech controller/service/provider config; `AiSpeakingAttempt`, statistic service khi cần | Browser permission/record/upload validated; provider configured cho test hoặc explicit unavailable state; feedback có evidence; attempt persist và competency update verified. Negative denied permission/provider failure/oversize. Không đạt thì dừng. |
| P3 Pinyin/thanh điệu | Câu hỏi chọn Pinyin và phân biệt 4 thanh, chấm xác định | `features/practice/*`, `exerciseFormats.ts`, import/content pipeline; exercise DTO/validator nếu cần | HSK-linked content, balanced tone coverage, deterministic answer key/grading, submit/history. Audio tone scoring nằm ngoài phase. |
| P4 Đọc hiểu | Tận dụng luồng exercise/lesson, bổ sung nội dung đọc được duyệt theo HSK | Content manager reading content, lesson mapping, student practice/listing; seed/import chỉ qua workflow kiểm duyệt | Published content lọc đúng HSK/lesson; unpublished không lộ; student complete/result/history; HSK sample audit và duplicate checks. |
| P5 Nhận diện/chữ Hán | Nhận diện ký tự và stroke-order guide từ nguồn có uyом | Hanzi feature/content view, `HanziCharacterEntity`, curated stroke assets/source metadata, tests | HSK coverage sample, attribution/source validation, guide load/fallback, answer feedback/history. Auto stroke grading không bắt buộc. |
| Regression cuối | Smoke vocab/grammar và các hệ thống bảo toàn | Test files và CI suites theo dependency | Unit/integration/E2E targeted + broader suite theo batch; report failures baseline vs change. Không bắt đầu phát hành nếu regression quan trọng fail. |

## Thứ tự thao tác cho mỗi phase

1. Antigravity đọc lại status, branch, HEAD và diff. Không ghi đè thay đổi người dùng.
2. Ghi contract hiện có, API consumers, roles và DB tables trước sửa.
3. Thực hiện thay đổi nhỏ nhất trong scope phase; schema/API shared change yêu cầu impact matrix và phê duyệt riêng.
4. Viết unit tests, isolated integration tests, rồi browser E2E cho happy path và negative path.
5. Xác minh bằng UI thực, API response và DB read-back cô lập. Chụp ảnh/log đã loại secret/PII.
6. Đối chiếu regression gate. Chỉ chuyển phase kế khi tiêu chí PASS đủ bằng chứng.

## Bất biến và regression

Không thay đổi Auth/RBAC/ownership, AI Tutor, HSK manager ngoài nội dung scope, ngân hàng câu hỏi/kiểm tra ngoài consumer đã xác nhận, learning progress, wallets/payments/SePay/VietQR, Course/Teacher APIs, shared design system và navigation không liên quan. Không dùng DB Dev/Prod/shared để test writes; identity DB phải xác minh trước mọi thao tác. Không log audio/PII/token. Audio/speech cần giới hạn mime, dung lượng, thời lượng, auth, consent, retention, quota, retry/idempotency và cleanup.

Regression tối thiểu: FE focused tests practice/lesson/audio; backend unit grading/content/speech; integration trên DB disposable xác minh persistence/authorization; E2E student và content manager; smoke Admin/Teacher và vocab/grammar; auth/RBAC, lesson/Hsk, AI Tutor, question bank/exams, progress, wallet/payment test suites liên quan. Chỉ báo PASS cho test thực sự chạy.

## Impact/risk/rollback

| Hạng mục | Tác động/rủi ro | Tương thích và rollback |
|---|---|---|
| Audio fields/storage | CMS publish, lesson playback, upload security/storage, student bandwidth | Giữ URL/schema cũ hoạt động; feature flag nếu khả thi; rollback FE/API trước, giữ additive data/migration. |
| Grading/history | Learning progress/analytics và session tables | Không đổi payload hiện hữu nếu không cần; additive endpoint/field; DB transaction; rollback code trước, migration rollback chỉ sau backup và kiểm tra dữ liệu. |
| Speech provider | Chi phí, latency, privacy, key/config, định dạng codec | Provider adapter giữ fallback unavailable rõ; quota/limits; disable feature/provider config rollback, lưu attempts hợp lệ. |
| HSK content | Xuất bản sai cấp, trùng lesson/question | Kiểm duyệt, import validation, isolated preview; unpublish content lỗi thay vì xóa dữ liệu thật. |
| Hanzi assets | Nguồn license/độ tin cậy, tải asset | Metadata nguồn, graceful missing-asset state; rollback asset reference/UI. |
| Shared service/API/schema | Có thể ảnh hưởng caller ngoài skill | Liệt kê toàn bộ consumers, compatibility test, additive contract; không triển khai nếu chưa có signoff. |

Ước lượng tương đối: P0 S, P1 M, P2 L, P3 M, P4 M, P5 M. Blocker chính là trạng thái baseline lẫn nhiều thay đổi đang có, data/content inventory, runtime DB chưa xác minh, và cấu hình/provider speech.
