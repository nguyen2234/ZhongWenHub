# ZhongWenHub — Nghiệm thu đồ án và Demo Readiness

## Mục tiêu và phạm vi
Nghiệm thu website học tiếng Trung theo tiêu chí bảo vệ đồ án trong thời gian ngắn: FE, BE, SQL, tích hợp liên vai trò, nghiệp vụ thật và trải nghiệm trình diễn. Không mở rộng tính năng hoặc áp dụng máy móc tiêu chuẩn vận hành thương mại. Mỗi lần chỉ thực hiện một mã QA bên dưới. Đây là kế hoạch nghiệm thu, không phải kết quả kiểm thử.

## Quy trình chung
- Workspace duy nhất D:\ZhongWenHub; không tạo worktree. Xác minh branch, HEAD, git status, cấu hình thực tế và AGENTS.md trước khi làm; không reset/merge/ghi đè thay đổi của người khác.
- Codex kiểm tra độc lập, lập findings và kế hoạch sửa; nếu AGENTS.md vẫn giới hạn Codex read-only thì giao Antigravity chạy test/thực hiện thay đổi, không lách quyền sandbox. Không tự sửa AGENTS.md, provider, quota hoặc cấu hình global.
- Đọc code theo phạm vi; không quét node_modules, bin, obj, dist, backup hoặc lịch sử không liên quan. Thư mục FE là Fontend/.
- Dùng dữ liệu thật từ API/SQL; không giả lập thành công, không hardcode kết quả. Nếu thiếu key/provider/SQL, đánh dấu BLOCKED hoặc PARTIAL, ghi rõ nguyên nhân.
- ZhongWenHub_Dev tuyệt đối zero-write. Chỉ test ghi dữ liệu trên ZhongWenHub_Test, ZhongWenHub_FreshTest hoặc ZhongWenHub_Clean_{GUID}; kiểm tra tên DB và môi trường trước mọi thao tác ghi, migration, seed, E2E. Không thao tác Study_AI. Không xuất secret hoặc dữ liệu cá nhân.
- Mặc định audit-only, không sửa source, không commit/push/merge ngoài yêu cầu được duyệt. Báo cáo trực tiếp trong chat; tài liệu này là ngoại lệ do người dùng yêu cầu lưu GitHub.
- Ưu tiên P0 (mất dữ liệu, lỗ hổng nghiêm trọng), P1 (luồng demo chính không chạy), P2 (gây chậm/vướng), P3 (cải thiện). Không biến thiếu tính năng ngoài phạm vi thành lỗi chặn đồ án.

## Các vùng nghiệm thu (thực hiện độc lập theo thứ tự)

| ID | Vùng | Kiểm tra bắt buộc |
| --- | --- | --- |
| QA00 | Môi trường & Git | Branch thực tế, dependency, FE/BE startup, API health, kết nối DB, cấu hình và dữ liệu demo; xác định phạm vi role/route hiện có. Kiểm tra AGENTS.md có quy tắc legacy mâu thuẫn phân công, giới hạn vòng lặp, quy trình quá nặng hay không. |
| QA01 | Frontend toàn hệ thống | Build, lint, unit test; routing, login redirect, API mapping, loading/error/empty state, form validation, console/network; desktop 1440, tablet 768, mobile 375. Không redesign; phân biệt lỗi giao diện và lỗi API. |
| QA02 | Backend toàn hệ thống | Build/unit tests; endpoint, DTO/validation, status code, auth/RBAC, ownership, exception handling, nghiệp vụ, transaction/idempotency, API tương thích FE. Chọn integration tests liên quan trên DB cô lập. |
| QA03 | SQL Server & EF Core | Xác minh DB thực tế chỉ đọc, migration history, pending model changes, schema, FK, unique, index, seed/reference data và quan hệ role; chạy migration/integration trên DB cô lập. Kiểm tra orphan/duplicate và backup/restore readiness; không ghi DB Dev. |
| QA04 | Admin | Dashboard, tài khoản, phân quyền, quản lý giáo viên, hỗ trợ, AI provider, ví/nạp tiền và quản lý gói nếu hiện có. Kiểm tra trạng thái tài khoản, quyền truy cập, tài chính và các bước trình diễn. Không giả định role Support riêng. |
| QA05 | Content Manager | HSK, giáo trình/chủ đề/bài học, từ vựng/ngữ pháp, question bank, đề thi, video, import, kiểm duyệt và publish theo chức năng thực tế. Xác minh học liệu đã publish xuất hiện đúng phía học viên. |
| QA06 | Teacher | Hồ sơ, lớp học, lịch, gói giảng dạy, đăng ký lớp, giao bài, chấm điểm, tiến độ và hỗ trợ theo chức năng thực tế; quyền sở hữu, lịch sử và liên kết học viên. |
| QA07 | Student | Đăng ký/đăng nhập, học HSK, học liệu, bài tập/thi, kết quả, tiến độ, AI hội thoại, gợi ý cá nhân hóa, lớp/gói học, ví/nạp tiền nếu có. Kiểm tra luồng chính bằng API/DB thật. |
| QA08 | AI & thanh toán | AI provider/key mask, routing, kết nối, timeout, lỗi có thể khôi phục, tiếng Trung; VietQR, cấu hình ngân hàng, trạng thái đơn, xác nhận nạp tiền, ledger/đối soát nếu có; không chuyển tiền thật hoặc dùng API có phí ngoài phép. Không bỏ idempotency, giới hạn chi phí hợp lý, xác nhận giao dịch hoặc kiểm tra số tiền. |
| QA09 | Rà soát quy tắc chặn demo | Rà AGENTS.md, middleware, authorization policy, validator, business rules, FE disabled/guards, DB constraints, config, feature flags và trạng thái workflow. Chứng minh từng blocker bằng code path và tái hiện; phân loại KEEP / SIMPLIFY / DEMO-ONLY / REMOVE-LEGACY / NEED-DECISION. |
| QA10 | E2E liên vai trò & nghiệm thu cuối | Admin quản lý tài khoản → Content publish → Student học/làm bài → Teacher giao/chấm bài → Student xem kết quả; AI/gói học/nạp tiền nếu đã triển khai. Kiểm tra các luồng thật trên DB cô lập, chạy regression, lập kịch bản demo 10–15 phút, ghi nhận blocker còn lại và verdict cuối. |

## QA09 — Tiêu chí đánh giá quy tắc chặn
Tìm các điều kiện không cần thiết cho mục tiêu báo cáo ngắn: chờ duyệt nhiều tầng, thời gian cooldown quá dài, dữ liệu bắt buộc không phục vụ nghiệp vụ, điều kiện publish/đăng ký quá cứng, bước setup lặp lại, phụ thuộc dịch vụ ngoài không có hướng phục hồi, trạng thái lỗi không cho thao tác lại, workflow agent/review legacy gây chậm. Đây là giả thuyết để xác minh, không phải danh sách lỗi đã tồn tại.

- KEEP: xác thực, RBAC/ownership, validation nghiệp vụ thiết yếu, chống SQL injection/XSS, bảo vệ secret, bảo toàn lịch sử và toàn vẹn dữ liệu, giao dịch/idempotency, giới hạn an toàn tài chính, guard DB test.
- SIMPLIFY: giảm bước dư thừa, mặc định hợp lý, thông báo lỗi rõ, cho phép retry đúng cách; giữ invariant nghiệp vụ.
- DEMO-ONLY: cấu hình môi trường riêng, dữ liệu/tài khoản demo có sẵn trên DB cô lập, kịch bản thao tác ngắn, các ngưỡng cấu hình hợp lý; không bypass quyền, không fake giao dịch/AI. Không bật chế độ demo mặc định cho production.
- REMOVE-LEGACY: chỉ đề xuất xóa rule đã lỗi thời/không còn được dùng khi có bằng chứng dependency và regression plan.
- NEED-DECISION: thay đổi chính sách có tác động bảo mật, dữ liệu, tài chính, phân quyền hoặc phạm vi sản phẩm; trình người dùng duyệt.

Với mỗi rule: ID, role/route, file:line, điều kiện kích hoạt, expected/actual, bằng chứng tái hiện, lý do tồn tại, ảnh hưởng demo, rủi ro nếu đổi, phân loại, đề xuất tối thiểu, test bảo vệ, mức ưu tiên. Phân biệt lỗi do cấu hình thiếu với lỗi code; không hạ chuẩn kiểm thử để lấy PASS.

## Lệnh tham khảo (xác minh script và môi trường trước khi chạy)
- FE: trong Fontend/: bun install (nếu cần), bun run lint, bun run build, bun test src/tests.
- BE: dotnet build theo solution thực tế; dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj.
- SQL integration: dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj trên DB cô lập; EF pending model changes với đúng project/startup project.
- Browser QA: API + FE thật, tài khoản role demo hợp lệ, E2E chỉ trên DB cô lập.

## Mẫu báo cáo cho mỗi vùng
- QA ID, branch/HEAD, phạm vi, môi trường/DB (không secret).
- Kết quả PASS / FAIL / PARTIAL / BLOCKED, lệnh và số test pass/fail/skip; bằng chứng browser/API/SQL khi có.
- Findings P0–P3, file:line, nguyên nhân, bước tái hiện, tác động demo.
- Danh sách quy tắc chặn (nếu có) và phân loại; đề xuất sửa tối thiểu, không sửa ngoài phạm vi.
- Điều chưa kiểm chứng, blocker môi trường, bước tiếp theo. Dừng sau QA ID hiện tại.

## Tiêu chí chốt
APPROVED FOR DEMO: các luồng demo chính chạy thật, không còn P0/P1 chưa xử lý, FE/BE build được, schema phù hợp, quyền và toàn vẹn dữ liệu được bảo toàn; P2/P3 có ghi nhận. APPROVED WITH CONDITIONS: có điều kiện cụ thể nhưng không phá luồng demo, phải ghi rõ phần chưa kiểm chứng. NOT READY: còn lỗi nghiêm trọng hoặc luồng chính không chạy. Không tuyên bố production-ready chỉ dựa trên nghiệm thu đồ án.

## Prompt ngắn dùng cho từng phiên Codex
Đọc AGENTS.md và docs/acceptance/GRADUATION_DEMO_ACCEPTANCE.md. Thực hiện duy nhất [QA ID] trên workspace chính, xác minh branch và phạm vi thật. Audit, kiểm chứng và báo cáo findings + rule chặn demo theo tài liệu; tuân thủ phân quyền agent và an toàn DB. Không tự sửa code, commit, push hoặc chuyển vùng. Dừng sau khi báo cáo.
