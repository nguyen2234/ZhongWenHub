# Antigravity handoff — 7 kỹ năng

Bạn được giao triển khai từng phase sau khi người dùng chọn baseline và duyệt phase. Đây là handoff từ static audit, không phải xác nhận runtime. Audit checkout là `codex/machine-transfer-20261217` tại `cd935880`; working tree khi audit có thay đổi rộng và conflict `AGENTS.md`. Không giả định trạng thái này là clean hoặc mới nhất. Đọc status/diff/HEAD trước mọi hành động và không ghi đè thay đổi có sẵn.

## Prompt dùng cho từng phase

> Chỉ triển khai **[P# / tên phase]** trong `SKILLS_7_IMPLEMENTATION_PLAN.md`. Đọc audit, issue #61, branch/HEAD/status, diff và instructions trước. Chỉ sửa file nằm trong scope của phase, cùng focused tests cần thiết. Không sửa/xóa dữ liệu thật, không dùng DB Dev/Prod/shared cho writes. Mọi integration test ghi DB phải dùng database disposable cô lập và xác minh identity trước. Không đổi API/schema/shared service ngoài impact matrix được duyệt. Không làm suy yếu auth, RBAC, ownership, validation, quota, transaction, audit hoặc privacy. Không mock luồng cần chứng minh là thật. Nếu provider/dữ liệu không khả dụng, báo rõ trạng thái unavailable. Chạy unit → isolated integration → browser E2E theo checklist, ghi command và kết quả đúng thực tế. Thu thập UI/API/DB evidence đã loại secret/PII. Kết thúc bằng diff review, files changed, risks, rollback và verdict PASS/FAIL/UNVERIFIED. Dừng sau phase này, không bắt đầu phase tiếp nếu gate chưa PASS.

## File/module cấm chạm nếu không được duyệt impact

Authentication/RBAC/ownership; AI Tutor; payments/wallet/VietQR/SePay; HSK/course/teacher flows không thuộc skill; question bank/exam contracts; shared API/client, shared design system/navigation; migrations/schema. Danh sách là bảo toàn chức năng, không phải file map tuyệt đối vì audit chưa xác minh hết dependency. Trước thay đổi shared module hãy lập consumer matrix và xin duyệt.

## Phase và cổng nghiệm thu

- P0 chỉ inventory/baseline, không code. Nêu commit được chọn, unresolved diff/conflict, endpoint/data/test map, DB disposable identity. Không đạt thì dừng.
- P1 Listening: CMS role tạo, review/publish bài nghe với asset hợp lệ; student role chỉ thấy published content, phát audio, trả lời, submit; backend chấm và session/history persist; reload vẫn xem được. Negative cases gồm unpublished/missing audio, request không hợp lệ và unauthorized access. Chạy focused FE, BE unit, isolated SQL integration, browser E2E.
- P2 Speaking: permission consent, record thật trên browser hỗ trợ, validate size/type/duration, upload authenticated, provider speech thật nếu cấu hình; trả feedback có căn cứ, persist attempt/history và update competency. Negative permission denied, provider timeout/missing key, invalid/oversize audio. Không báo điểm giả. Chạy adapter/service unit, isolated integration, browser E2E và privacy/retention check. Chỉ sang P3 khi mọi gate PASS.
- P3 Pinyin/tone: câu hỏi chọn Pinyin và phân biệt đủ bốn thanh, đáp án/grading deterministic, HSK/content publication, history. Không thêm AI speech tone scoring trong phase. Có cases đúng/sai/edge, FE/BE/isolated DB/E2E.
- P4 Reading: dùng content workflow và exercise hiện có, nội dung HSK được duyệt, mapping lesson/HSK, publish gating, student result/history. Kiểm tra unpublished, HSK filter, duplicate/import validation.
- P5 Hanzi: nhận diện và stroke-order guide từ nguồn tin cậy có metadata; graceful missing asset; HSK/content gating và history. Không yêu cầu auto stroke grading.

Mỗi phase phải có ít nhất một happy path và một negative path; bằng chứng UI không thay thế API/DB evidence. Test chưa chạy là UNVERIFIED. Fail baseline không gán cho patch nếu chưa đối chiếu.

## Quy trình phase gate và rollback

Không bắt đầu phase kế tiếp nếu phase hiện tại thiếu evidence hoặc regression fail. Báo cáo PASS chỉ sau khi UI, response BE và isolated DB read-back thống nhất. Nếu lỗi, dừng phase, xác định phạm vi, rollback code theo commit riêng hoặc tắt feature flag; không xóa dữ liệu. Migration chỉ additive/reversible, có backup được xác minh và kế hoạch rollback riêng. Không merge/push/publish production trong handoff này nếu chưa được giao rõ.

## Regression bắt buộc trước khi đóng

Smoke Admin/Content Manager/Teacher/Student role; login/RBAC/ownership; HSK và lesson; AI Tutor; question bank/exams; progress; vocabulary/grammar; wallet/payment; targeted audio/practice/speech tests. Dùng browser thực khi có thể. Integration/E2E ghi dữ liệu chỉ vào DB cô lập. Ghi rõ suite nào không chạy và lý do.
