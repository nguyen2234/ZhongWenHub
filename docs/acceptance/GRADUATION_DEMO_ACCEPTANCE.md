# ARCHIVED WORKFLOW SNAPSHOT — BROWSER BUSINESS ACCEPTANCE P00–P09 (2026-12-11)

> **Workflow superseded (2026-12-13):** This document remains the historical source of acceptance scope, business criteria, and recorded evidence. Its agent assignment, report-first/approval gates, phase waits, and execution sequence are archived and must not constrain Codex Local. Follow the concise active workflow in the repository-root `AGENTS.md`; retain and update relevant acceptance evidence here without duplicating reports.

**Lịch sử trạng thái tại 2026-12-12 — SUPERSEDED:** P04/P05/P06 và VIDEO-ENH status dưới đây phản ánh checkpoint cũ, không phải tiến độ hiện tại. Các yêu cầu nghiệp vụ, acceptance criteria và bằng chứng trong tài liệu vẫn có giá trị; chỉ cơ chế REPORT FIRST, phân công Antigravity/sub-agent, owner wait giữa phase và status tạm thời không còn là workflow điều khiển. Thực thi theo root `AGENTS.md`; cập nhật bằng chứng vào checkpoint hiện hữu.

## Phân công agent và bàn giao từng phase (từ P04 trở đi)

- **Codex (Lead Agent):** review và lập implementation plan; khởi tạo, phân công và điều phối Sub-agent; được phép đọc/chỉnh sửa source code, chạy terminal/build/test, khởi động FE/BE, kiểm thử Playwright/SQL trên DB cô lập, review độc lập kết quả Sub-agent, cập nhật báo cáo, commit/push và đóng nghiệm thu từng giai đoạn khi đủ acceptance criteria.
- **Sub-agent (Implementation Agent — ưu tiên `GPT-6 Luna` nếu khả dụng):** audit source (`REPORT FIRST`), sửa Frontend/Backend/test, chạy build/lint/test, kiểm thử browser/SQL và báo cáo kết quả cho Lead Agent; chỉ triển khai trong phạm vi Lead Agent giao.
- **Antigravity:** agent tùy chọn, không còn là agent triển khai độc quyền và không bắt buộc chuyển implementation plan sang Antigravity.
- **Quy trình 8 bước:** (1) Codex review và lập kế hoạch → (2) Sub-agent thực hiện `REPORT FIRST` → (3) Codex phê duyệt phạm vi triển khai theo yêu cầu đã được chủ dự án duyệt → (4) Sub-agent sửa source và kiểm thử → (5) Codex review độc lập → (6) Sub-agent xử lý blocker nếu có → (7) Codex cập nhật báo cáo, commit và push → (8) Đóng nghiệm thu khi đủ acceptance criteria. Không cần chủ dự án xác nhận từng thao tác triển khai thông thường trong phạm vi đã được duyệt; không chuyển sang phase tiếp theo khi chưa được chủ dự án cho phép. Giữ nguyên `D:\ZhongWenHub`, không tạo worktree/branch mới, không merge `main`, không commit secret/PII/`.tmp/`.

## Quy định mới — REPORT FIRST, FIX AFTER APPROVAL (2026-12-11)

Áp dụng ngay cho các case bổ sung P02 và toàn bộ P03–P09. REPORT FIRST thực hiện một lần; với phase đã có findings và được phê duyệt, tiếp tục remediation và QA trong cùng batch. Tách trạng thái phase thành IMPLEMENTATION/QA IN PROGRESS và FINAL ACCEPTANCE:
- A — Audit & findings: mở web thật, thực hiện từng nghiệp vụ, kiểm tra FE/BE/SQL, đọc source và tái hiện lỗi; được chuẩn bị tài khoản/fixture và dữ liệu QA hợp lệ trên DB Testing, viết script kiểm thử local và tài liệu. Trong phase chưa được phê duyệt, không sửa source ứng dụng, schema/migration, policy, cấu hình nghiệp vụ hoặc assertion để che lỗi. Khi findings đã tồn tại và batch đã được phê duyệt, chuyển sang remediation/QA ngay trong cùng lượt; không reset/revert thay đổi đang có. Chỉ commit/push báo cáo đã loại secret/PII, không stage source hoặc artifacts local.
- Báo cáo trước sửa: tạo/cập nhật docs/acceptance/Pxx_FINDINGS.md (một file mỗi phase, không tạo nhiều bản trùng), ghi HEAD/build/DB, phạm vi, từng case PASS/FAIL/BLOCKED/NOT RUN, các thao tác UI thực hiện, URL/heading, expected/actual, evidence local, SQL/API đối chiếu, nguyên nhân đã xác minh hoặc giả thuyết, lỗi theo ID và mức độ P0–P3, tác động, file/API/rule liên quan, phương án sửa tối thiểu, tác động phụ, migration nếu cần, regression cần chạy. Phân loại UI MISSING, lỗi nghiệp vụ, dữ liệu, môi trường, test harness, rule dư thừa và đề xuất KEEP/SIMPLIFY/REMOVE-LEGACY/NEED-DECISION; phân biệt lỗi thật với thiếu bằng chứng. Không chỉ liệt kê route, không suy diễn PASS. Ghi rõ case P02 còn thiếu, nếu audit bổ sung cùng P03 thì có ID và phần riêng.
- Gate phê duyệt: findings và phạm vi được chủ dự án phê duyệt là quyền thực hiện toàn bộ batch kỹ thuật. Không dừng chỉ vì thiếu test/spec/evidence; có thể tạo chúng và sửa lỗi trong phạm vi. Chỉ xin duyệt lại khi thay đổi nghiệp vụ lớn hoặc mở rộng phase.
- Remediation/QA: giữ nguyên chức năng và ràng buộc thiết yếu, browser retest, regression, cập nhật cùng báo cáo với kết quả trước/sau và commit/push. Chỉ chốt PASS nếu các case bắt buộc đủ bằng chứng; giữ verdict demo và full technical riêng. Chỉ báo BLOCKED sau khi đã thử các biện pháp hợp lý mà vẫn còn trở ngại thực sự ngoài quyền hạn/công cụ.

## Baseline và phạm vi
- Workspace duy nhất: D:\ZhongWenHub. Branch: integration/zhongwenhub-consolidated. Source baseline: 5c092d9b3307dbb96191264a545e9a8f51ffdbd8. Merge 143b33a, competency 132ca06, fix fixture 7ea0192, AI Provider V2 3c633e8/5c092d9. Đã khôi phục Burgundy #641C2B và Student V2.
- Theo báo cáo Anti: FE lint/build PASS, 618/618 FE tests, 543/543 BE unit; SQL VietQR migration/concurrency 3/3 trước đó; 46 route smoke PASS, Gemini thật qua Student chat 200 và lưu key sau restart; VietQR bank config/create top-up/cancel đã chạy. Đây là baseline báo cáo, không tự suy diễn tất cả nghiệp vụ PASS; chưa xác minh lại test local.
- Kiểm tra router ở HEAD: Student dùng /learning-path, /vocabulary, /grammar, /practice, /classes, /homework, /learning-results, /wallet, /packages, /support...; Admin có /support-requests, /vip-plans, /teaching-packages. Một số URL trong báo cáo 46 route (/learn/*, admin/operations, admin/support) không khớp router khai báo; management wildcard có Navigate về dashboard. Bắt buộc kiểm tra URL cuối + heading/component đúng, không đánh dấu PASS chỉ vì không 404. Kiểm kê route thật, sidebar, menu tài khoản, link chi tiết/modal và quyền theo source hiện tại; không thêm route chỉ để đạt checklist.
- H01 corpus audit trước merge: 108/122 ordinary integration, 14 fail, 0 skip, E2E seed riêng. Sau merge mẫu số có thể đổi, chưa có full integration mới. Không coi 14 lỗi đã sửa; P00 kiểm kê nguồn/DB hợp lệ và precondition, P09 đánh giá lại khả năng chạy suite. Không nạp dữ liệu bịa, không hạ assertion, không nhập backup Dev có PII/secret. Tách dữ liệu QA nghiệp vụ có nhãn (được tạo qua UI để thử chức năng) khỏi corpus HSK chính thức đã duyệt.
- Mục tiêu: demo đồ án 10–15 phút, nghiệp vụ thật; không thiết kế lại, không mở rộng tính năng ngoài phạm vi. Trạng thái tất cả phase mới: NOT RUN, không chuyển các kết quả smoke thành PASS nghiệp vụ.

## Quy trình bắt buộc cho MỌI phase — browser như người thật
1. Kiểm tra git status/HEAD/remote, AGENTS.md, tiến trình FE/BE, health, môi trường Testing và DB_NAME thực tế trước mọi ghi. Giữ .tmp và local changes. Dùng đúng build mới nhất; khi sửa BE phải restart hợp lệ và xác minh lại. Nếu policy chặn khởi động, báo đúng blocker/lệnh cho người dùng chạy, không lách policy, không dùng server cũ làm bằng chứng.
2. Mở website thật bằng Chromium/Playwright/browser khả dụng, giao diện headed nếu được phép. Mỗi role dùng browser context riêng; đăng nhập qua form, điều hướng từ sidebar/menu/nút/đường dẫn thực tế. Kiểm tra URL cuối, heading, nội dung và role đúng, tránh redirect giả PASS. Được tự động hóa click/type/select/upload/confirm bằng Playwright; không thay thao tác UI bằng gọi API trực tiếp, SQL update, mock network, fake success, localStorage token inject hoặc force-enable nút. API/SQL chỉ dùng để chuẩn bị fixture cần thiết, kiểm tra negative security không có UI, đối chiếu read-back và kiểm thử kỹ thuật bổ trợ. Nếu UI không có chức năng, ghi UI MISSING hoặc BLOCKED, không gắn PASS bằng API.
3. Với mọi chức năng hiện hữu trong nhóm: mở màn hình → thao tác thực tế → quan sát loading/validation/confirm/thông báo → kiểm tra dữ liệu được lưu sau refresh/đăng nhập lại → đối chiếu API/SQL bằng ID liên quan khi phù hợp. Kiểm thử cả thành công, dữ liệu không hợp lệ, hủy thao tác, rỗng, lỗi quyền, gửi trùng/nhấn liên tiếp nếu có rủi ro. Không điền raw credential vào báo cáo, không log token/API key/PII. Không đánh đồng smoke route với chức năng.
4. Tự chuẩn bị tài khoản QA riêng cho 4 role và ít nhất hai Student/Teacher để kiểm tra ownership, dùng Identity UserManager/RoleManager hoặc seed quản trị nội bộ trên DB cô lập nếu cần. Dữ liệu nghiệp vụ có prefix QA/run-id và không liên quan người thật; tạo bằng UI khi chức năng đó đang được test. Chỉ seed precondition không nằm trong phạm vi thao tác, không seed sẵn kết quả cần chứng minh. Không chấp nhận điều khoản pháp lý thay người dùng thật; test public register chỉ dùng môi trường và nội dung thử nghiệm được phép. Giữ dữ liệu có ID nối tiếp giữa phase, không xóa trước phase phụ thuộc; dọn đúng dữ liệu QA khi xong, không phá cấu hình AI/ngân hàng đang hoạt động.
5. Kiểm tra console/page errors, network status, loading/empty/error, thông báo tiếng Việt, không lộ lỗi nội bộ; kiểm tra layout 1440/768/375 đối với màn hình có thay đổi hoặc thao tác quan trọng. Phân biệt HTTP 429 dự kiến do rate limit và lỗi bất thường, tôn trọng Retry-After/giãn nhịp, không vô hiệu hóa rate limit để PASS.
6. Trong mỗi phase rà rule chặn: KEEP (cần thiết), SIMPLIFY (dư thừa), DEMO-ONLY (chỉ cấu hình Testing), REMOVE-LEGACY, NEED-DECISION. Ghi rule, vị trí FE/BE/SQL, bước tái hiện, tác động, quyết định. Ghi nhận lỗi P0/P1 và friction P2 ảnh hưởng demo trong báo cáo trước sửa; chỉ sửa sau khi được duyệt theo quy định REPORT FIRST; giữ RBAC/ownership, auth, dữ liệu, publish integrity, bảo mật secret, quota/cost guard, idempotency, audit và tài chính. Không xóa nghiệp vụ chỉ để test xanh. Với thay đổi có ảnh hưởng tài chính/quyền/dữ liệu, thêm negative regression.
7. Sau sửa: chạy lại đúng thao tác browser bị lỗi + các luồng bị ảnh hưởng, targeted FE/BE/SQL tests, lint/build nếu sửa FE, BE build/unit nếu sửa BE, migration fresh/upgrade/pending nếu sửa schema. Không chạy full suite thiếu corpus lặp lại vô ích. Không bỏ/xóa/skip/hạ assertion để lấy PASS. Không gửi email thật/chi tiền/gọi provider trả phí ngoài phép.
8. Evidence mỗi case: ID Pxx-yy, role, precondition và ID dữ liệu QA, thao tác click/form thật, URL cuối + heading, kết quả mong đợi/thực tế, HTTP/API/SQL đối chiếu (đã loại secret), ảnh/trace local, HEAD, PASS/FAIL/BLOCKED/NOT APPLICABLE (có lý do). Lưu artifacts trong .tmp/acceptance/<run-id>/Pxx ngoài Git; không commit credentials, ảnh nhạy cảm, log token hoặc DB backup. Cập nhật đúng bảng tiến độ trong file này, báo cáo ngắn trong chat. Chỉ PASS khi mọi case bắt buộc có bằng chứng; nếu một case thiếu ghi PARTIAL/FAIL/BLOCKED, không lấp bằng tổng route.
9. Commit/push thay đổi thực tế đã kiểm chứng và bản ghi kết quả phase (nếu có kết quả mới). Kiểm tra HEAD local/remote và git diff --check. Không tạo commit rỗng, không force push, không merge main, không worktree/clone mới, không ghi ZhongWenHub_Dev hay production. Không tự ý dùng DB chứa dữ liệu thật. Nếu phase bị chặn, ghi điều kiện, thực hiện các case độc lập trong phase, báo rõ phần nào phase sau có thể tiến hành; không loop. Kết thúc phase, báo case counts và phase tiếp theo, không tự nhảy phase chưa giao.

## Yêu cầu bổ sung bắt buộc — P00-F03 / P00-06: Single-role portal (2026-12-11)

Người dùng yêu cầu mỗi tài khoản chỉ sử dụng cổng của vai trò được cấp; không có chuyển role/chuyển cổng, kể cả Admin. Đây là yêu cầu chính thức thay thế mọi chỉ dẫn cũ cho phép portal switching. Thực hiện ngay trong P00 cùng lỗi landing Teacher/Content Manager, không đợi P01.
- ADMIN → /management/admin/dashboard; CONTENT_MANAGER → /management/content-manager/dashboard; TEACHER → /management/teacher/dashboard; STUDENT → /dashboard. Login, refresh, mở tab mới, session restore, logo/home, redirect sau logout/login và deep link phải nhất quán với role do BE xác thực. Deep link chỉ được giữ nếu thuộc đúng cổng và quyền hiện hành; URL ngoài cổng đưa về dashboard đúng role hoặc 403 rõ ràng, không redirect loop. Auth/public/shared routes hợp lệ giữ nguyên.
- Rà toàn bộ FE: PortalSwitcher (StudentLayout đã xác nhận sử dụng), layout/header/sidebar/account dropdown, profile/settings, navigation config, route guards, LoginPage, AuthContext, role helpers, legacy redirects, mobile menu. Xóa toàn bộ nút/link/chức năng chuyển role/cổng, label và code/CSS/test chỉ phục vụ switcher khi không còn dùng. Không xóa chức năng quản lý user/role hợp lệ của Admin, không xóa hồ sơ/cài đặt/logout, không redesign Burgundy.
- Backend/JWT/claims là nguồn role có thẩm quyền; không tin role do client chọn, không cấp quyền qua localStorage/query/header. Một tài khoản một role nghiệp vụ; rà tài khoản đa role hiện có, dùng role chính duy nhất được BE xác thực nếu contract rõ; nếu mơ hồ, fail closed và báo cần Admin chuẩn hóa, không tự xóa role/dữ liệu thật. Tạo tài khoản QA riêng theo role; Admin quản lý role của người dùng vẫn được phép qua luồng có quyền, audit và validation một role nghiệp vụ. Không để tự nâng quyền. Không bổ sung impersonation.
- Kiểm tra BE authorization policies/controller và ownership theo từng cổng: role khác không gọi được API riêng của cổng dù FE đã ẩn menu (401/403 phù hợp). Không blanket-deny các API dùng chung hoặc các API mà Admin cần để quản lý người dùng, học liệu, lớp, tài chính trong cổng Admin theo nghiệp vụ hợp lệ. Chỉ sửa policy thực sự bị sai; không phá luồng liên vai trò.
- Browser QA thật: login riêng 4 tài khoản, URL/heading/menu đúng; xác minh không có chuyển cổng ở desktop/mobile; thử 12 cặp truy cập chéo có hướng (4 role × 3 cổng khác), deep link trực tiếp, refresh/back, login sau URL sai, logout rồi login tài khoản khác, truy cập chi tiết thuộc người khác. Kiểm tra không flash nội dung cấm, không render cổng sai, không lộ dữ liệu. Bổ sung test FE route guards/login/menus và BE negative authorization/ownership. Chuyển ngữ cảnh khi nghiệm thu liên vai trò bằng logout/login hoặc browser context riêng, không dùng nút chuyển role.
- P00 gate bổ sung: cả bốn role login đúng cổng, không còn switcher, toàn bộ kiểm tra truy cập chéo được xác minh; ghi kết quả/case evidence và sửa regression. Không coi kiểm tra menu đơn thuần là đủ bảo mật. Không ghi Dev, không tạo worktree, không hard-code credentials, commit/push bản sửa sau kiểm thử.

## P00 — Environment & QA data
- P00-01: fetch/fast-forward an toàn, xác minh source, Vite root đúng Fontend, FE/BE build đang phục vụ, màu Burgundy, Student Dashboard V2. Xác minh URL thật bằng browser, health và DB_NAME/isTestDatabase. Tái sử dụng server đúng build; không tạo tiến trình trùng.
- P00-02: kiểm kê toàn bộ router, navigation, action/form/modal/chi tiết, xác định URL cuối/heading và chức năng theo phase; bao gồm các mục không nằm trong 46 smoke routes. Đánh dấu route legacy/redirect/ẩn có lý do.
- P00-03: chuẩn bị tài khoản 4 role, Student/Teacher thứ hai, lớp/đối tượng QA cần thiết, dữ liệu hợp lệ tối thiểu cho các phase; login bằng form từng role, logout, kiểm tra UI quyền. Không tạo trước kết quả nghiệp vụ P01–P08.
- P00-04: inventory học liệu active/published HSK, grammar, hanzi, question bank, đề thi/video và dữ liệu lịch/lớp; phân biệt staging, QA, official; ghi precondition thiếu cho H01 và phase sau, không bắt buộc corpus đầy đủ để test nghiệp vụ đại diện.
- P00-05: xác minh cấu hình AI/VietQR đã có (chỉ masked/status, không ghi đè key), ngân hàng thử nghiệm và kế hoạch QA sandbox; xác minh cơ chế test account, reset dữ liệu và giữ run ID.
- P00-06: thực hiện Single-role portal theo yêu cầu bổ sung ở trên, xóa chuyển cổng và kiểm tra FE/BE authorization chéo.
- Gate: đúng build/DB, login 4 role đúng cổng, không switcher, kiểm tra chặn truy cập chéo, ma trận chức năng và dữ liệu đủ cho case ưu tiên; blocker được ghi riêng.

## P01 — Auth, quản lý tài khoản, hồ sơ, quyền
- P01-01: public register Student trên môi trường test nếu phù hợp; email/password validation, trùng email, login sai/đúng, logout, refresh session, Remember Me nếu hiện hữu, onboarding. Reset/forgot/change password qua kênh mail test được phép; không gửi mail ra ngoài. Nếu không có mail sandbox, ghi BLOCKED.
- P01-02: Admin dashboard → users: tìm kiếm/lọc/phân trang, tạo/sửa hồ sơ/tài khoản, khóa/mở khóa và thử login, xem chi tiết, role assignment bằng UI được phép; tạo Teacher/Content Manager QA, kiểm tra quyền hiển thị. Không xóa tài khoản thật.
- P01-03: teachers/roles: quản lý trạng thái, chi tiết, phân quyền thực tế, hủy thay đổi; kiểm tra Student/Teacher không truy cập Admin/CM và dữ liệu người khác. Dùng API negative checks bổ trợ cho endpoint không có UI.
- P01-04: profile/settings của Student và Teacher: cập nhật dữ liệu, avatar file QA hợp lệ, mật khẩu nếu có, reload; kiểm tra validation, điều hướng và phiên.
- Gate: tài khoản/role tạo, cập nhật, login, trạng thái, quyền và read-back đúng; không nới auth. Chuẩn bị IDs dùng cho phase sau.

## P02 — Học liệu & xuất bản (Content Manager → Student)
- P02-01: CM dashboard, HSK repository: lọc cấp HSK, từ vựng/hanzi/metadata, tạo/chỉnh sửa QA record theo nghiệp vụ, validate duplicate/bắt buộc, tìm kiếm/pagination, import preview/validation/cancel/commit file test hợp lệ nếu chức năng có. Không coi học liệu QA là corpus chuẩn.
- P02-02: curriculum → chương/chủ đề/bài học/editor, grammar, exercise: tạo draft hoặc clone nội dung hợp lệ, chỉnh sửa, sắp xếp/liên kết, lưu và mở lại; sửa validation dư thừa khi có bằng chứng. Kiểm tra trạng thái xuất bản và quyền.
- P02-03: question bank, exams, video: tạo/chỉnh sửa câu hỏi và đáp án, lọc, review/bulk approval, publish đúng contract, preview đề thi/video, upload asset test nếu hỗ trợ. Không dùng AI tạo corpus giả, không bypass review; negative test không lộ đáp án trước khi nộp.
- P02-04: moderation/quality metrics/issues: duyệt/từ chối/trả lại, kiểm tra draft không xuất hiện với Student; publish bằng role có quyền trong test, Student đăng nhập mở đúng bài/đề/video đã công bố qua menu; archive/unpublish nếu hợp lệ và kiểm tra dữ liệu liên quan.
- Gate: ít nhất một chuỗi tạo/chỉnh sửa → duyệt → publish → Student truy cập thành công; test từng chức năng còn lại theo inventory, ghi corpus audit riêng. Lưu ID bài/câu hỏi/đề cho P03/P05.

## P03 — Tự học, luyện tập, kết quả (Student)
- P03-01: dashboard → lộ trình cá nhân/giáo trình HSK → bài học/focus; mở bài đã publish, học từng bước, nghe âm thanh nếu có, quiz đúng/sai, hoàn thành, refresh/relogin tiếp tục đúng bước; XP/progress không cộng trùng.
- P03-02: vocabulary: chọn HSK, tìm kiếm, chi tiết, flashcard, ôn tập/SRS/bookmark nếu hiện hữu; grammar: xem cấu trúc/ví dụ, luyện tập; kiểm tra dữ liệu lưu và bộ lọc.
- P03-03: practice → chọn dạng/cấp độ, tạo session, trả lời/nộp, feedback, kết quả, làm lại; mock-exams → bắt đầu, thời gian, nộp, xem điểm; games/video: thao tác học thật theo chức năng có. Không thay nộp bài bằng SQL.
- P03-04: progress, learning-results, achievements, leaderboard, dashboard: đối chiếu cùng tài khoản/ID, điểm/XP/tiến độ thực, reload; Student B không thấy kết quả riêng Student A. Kiểm tra empty state hợp lệ và các rule chặn học tập.
- Gate: hoàn tất một bài học + phiên luyện tập + bài thi đại diện qua UI nếu đủ dữ liệu, kết quả bền vững; ghi rõ chức năng bị thiếu học liệu, không claim full HSK audit.

## P04 — Lớp học, học viên, lịch và điểm danh (Teacher ↔ Student)
- P04-01: Teacher dashboard → classes: tạo lớp QA, sửa, xem chi tiết, tìm kiếm/filter; thêm/ghi danh Student qua UI; ngăn duplicate, xác minh Student thấy đúng lớp. Teacher B không đọc/sửa lớp không thuộc mình.
- P04-02: students/detail: xem hồ sơ học viên, tiến độ theo lớp, filter; lịch/calendar: tạo/sửa buổi học, kiểm tra ngày giờ và xung đột thực tế, Student thấy lịch tương ứng.
- P04-03: điểm danh theo lớp/buổi nếu có, lưu present/absent, sửa và reload; kiểm tra dữ liệu trong DB. Chuẩn bị lớp có học viên và buổi học cho P05.
- P04-04: tạo lớp QA rỗng riêng, thử xóa bằng UI; đối chiếu yêu cầu hiện hành và FK. Nếu lớp có bài tập liên quan, kiểm tra chặn và thông báo rõ nguyên nhân; nếu lớp rỗng đủ điều kiện xóa, dọn dữ liệu phụ thuộc an toàn. Không xóa lớp P05 hoặc lịch sử người thật; nếu contract không rõ ghi NEED-DECISION.
- Gate: tạo lớp → ghi danh → Student thấy lớp/lịch → điểm danh đúng; không chỉ dashboard render.

## P05 — Giáo trình giảng dạy, giao/nộp/chấm bài (Teacher ↔ Student)
- P05-01: Teacher curricula/lessons: tạo/chỉnh sửa bài giảng hoặc chọn học liệu P02, gắn lớp, lưu, preview/publish nếu có; kiểm tra ownership và nội dung.
- P05-02: assignments: tạo bài cho lớp P04, chọn câu hỏi/nội dung, đặt hạn, lưu draft, publish/giao bài, hủy/chỉnh sửa khi hợp lệ; Student đúng lớp nhận bài, Student khác không thấy.
- P05-03: Student homework → detail → run: nhập/trả lời, lưu nháp nếu có, nộp bài, refresh/relogin, kiểm tra trạng thái nộp đúng, tránh duplicate; xử lý hạn và dữ liệu không hợp lệ đúng contract.
- P05-04: Teacher grading: mở bài nộp thật của Student, xem đáp án, chấm/nhận xét, lưu nháp rồi công bố, xác nhận/hủy đúng; Student mở kết quả, xem điểm/nhận xét, thống kê cập nhật. Kiểm tra học viên không thấy điểm chưa công bố; đối chiếu attempt/grade/assignment IDs.
- Gate: chuỗi giao bài → nộp → chấm → công bố → Student xem kết quả hoàn chỉnh bằng UI. Không thay các bước này bằng seed/API.

## P06 — AI & cá nhân hóa (Admin ↔ Student ↔ Teacher)
- P06-01: Admin AI V2: mở cấu hình đang hoạt động, advanced mặc định thu gọn, chọn provider/model, masked key, test/lưu hợp lệ với cấu hình test được phép. Không thay key đang dùng hoặc cố tình gửi key sang endpoint khác; regression key sai/endpoint mismatch bằng test có sẵn hoặc cấu hình sandbox riêng, giữ nguyên active config. Kiểm tra trạng thái và Usage; tái sử dụng bằng chứng Gemini thật 5c092d9 cho API, cần UI thao tác mới cho flow.
- P06-02: Student AI Tutor/chat, conversation/live, luyện nói: mở UI, gửi một yêu cầu thật khi key/quota và quyền chi phí cho phép, xem phản hồi/lịch sử, retry/error/cancel; kiểm tra mic permission, phát âm/thanh âm nếu khả dụng. Không phát sinh nhiều request trả phí, không gọi AI thật khi chưa được phép; ghi BLOCKED nếu thiết bị/key thiếu.
- P06-03: diagnostic, AI exercise/grading, personalized path, competency profile/radar, AI analytics: thao tác với bài/tiến độ P03/P05, kiểm tra dữ liệu thật và trạng thái chưa đánh giá; không fake mastery hoặc fake AI response. Teacher analytics/AI hỗ trợ chỉ thấy lớp mình.
- P06-04: đối chiếu Usage/RBAC/limit; daily limit và fail-safe bằng test cô lập, ghi giới hạn hiện tại (đếm lượt thành công theo UTC, không phải cap độc lập tuyệt đối khi concurrency). Không dùng Mock thay cho kết nối thật.
- Gate: luồng Admin → Student AI UI, kết quả/usage có bằng chứng, chức năng phụ thuộc provider/thiết bị ghi riêng; không redesign AI V2 đã chốt.

## P07 — Wallet, VietQR, VIP và gói dạy học (Admin ↔ Student ↔ Teacher)
- P07-01: Admin wallet/payments → bank config thử nghiệm → xem tài khoản, ledger, bộ lọc, số dư đầu kỳ; Student wallet xem balance/history. Dùng ngân hàng/đơn riêng QA, không chuyển tiền thật, không lấy dữ liệu giao dịch thật.
- P07-02: Student nhập số tiền hợp lệ/sai, tạo top-up, mở QR và nội dung/chuyển khoản, báo chuyển bằng dữ liệu giao dịch sandbox rõ ràng; Admin mở đúng đơn QA, kiểm tra số tiền/reference, xác nhận trong sandbox được phép; Student refresh thấy balance/ledger đúng một lần. Nếu UI không có cơ chế test đối soát được phép, ghi BLOCKED, chạy SQL/API test bổ trợ riêng; không tự tạo bằng chứng ngân hàng thật, không mô tả sandbox là settlement thật.
- P07-03: hủy đơn PENDING, hết hạn với fixture/clock test cô lập (không đổi đồng hồ máy), lý do hủy/hết hạn, tạo lại, từ chối/hoàn tiền/đơn trùng theo trạng thái thực, sai amount/reference, ownership, double click/concurrency. Kiểm chứng ledger và balance bảo toàn, không xác nhận đơn hủy trái phép; không hoàn tiền thật.
- P07-04: Admin VIP plans → cấu hình gói QA → Student subscription xem/chọn/mua bằng ví hoặc VietQR sandbox → quyền lợi và hết hạn; Teacher packages → tạo/publish gói → Student đăng ký → Teacher duyệt/từ chối → lịch/lớp/doanh thu đúng contract, Admin quản lý gói; đối chiếu order/enrollment IDs và quyền sở hữu. Không tự cấp VIP bằng SQL để chứng minh mua thành công.
- Gate: mỗi flow top-up, cancel/expiry, VIP, gói giảng dạy, ledger/revenue có bằng chứng UI và read-back; settlement ngân hàng thật ngoài scope đồ án, ghi NOT TESTED rõ. Rà trùng navigation payments/Wallet.

## P08 — Hỗ trợ, thông báo, vận hành liên vai trò
- P08-01: Student tạo ticket/support/report lỗi học liệu với ID P02/P03, attachment QA hợp lệ nếu có; Admin support-requests xem, phản hồi/đổi trạng thái/đóng; CM issues xử lý lỗi học liệu, Student xem trạng thái. Không gửi email thật; SMTP test/sandbox hoặc ghi BLOCKED. Không tái tạo portal Support độc lập.
- P08-02: Teacher support, notifications của Student/Teacher, trạng thái đã đọc, thông báo bài tập/điểm/lớp nếu được hỗ trợ; liên kết đúng trang, không lộ dữ liệu user khác.
- P08-03: Admin settings/vận hành, dashboard/quality metrics, filters/search/pagination, update cấu hình QA không nhạy cảm nếu có; xác minh các chỉ số theo dữ liệu tạo ở phase trước, hoàn nguyên cấu hình. Kiểm tra route detail và các menu/tác vụ thực tế chưa có trong inventory; bổ sung case cùng phase liên quan.
- Gate: ticket/report → xử lý → trạng thái cập nhật, thông báo/setting đúng; ghi rõ chức năng không có UI/không khả dụng, không báo PASS bằng API.

## P09 — Full journey, final regression, bảo vệ đồ án
- P09-01: dùng browser context 4 role và dữ liệu QA mới có run ID: Admin tạo tài khoản → CM tạo/duyệt/publish → Student tự học/luyện tập → Teacher tạo lớp/ghi danh/giao bài → Student nộp → Teacher chấm/công bố → Student xem kết quả → AI Tutor → VietQR sandbox nếu đã xác minh → support. Bắt buộc ghi chuỗi IDs liên kết, kiểm tra reload, role boundaries, DB read-back. Không dùng dữ liệu kết quả seed sẵn.
- P09-02: tập dượt DEMO_SCRIPT.md 10–15 phút bằng trình duyệt như bảo vệ thật, ghi thời lượng thực tế, chỉnh kịch bản nếu khác thực tế; không bỏ qua bước lỗi mà không ghi.
- P09-03: final FE lint/build/full tests, BE build/unit, SQL targeted migration fresh/upgrade/pending và concurrency nếu liên quan, integration trên fixture hợp lệ nếu có. Nếu corpus chưa đủ, ghi preflight thực tế và full technical blocker; không lặp DB thiếu corpus hoặc coi suite lọc là full suite. Audit dependency, warnings, runtime. Kiểm tra git status/remote, không commit artifacts/secret.
- P09-04: bảng coverage tất cả chức năng theo inventory P00; tổng case PASS/FAIL/BLOCKED/NOT APPLICABLE theo phase, severity, bằng chứng và residual risks. Không tính route smoke vào business case pass. Demo Readiness chỉ APPROVED khi mọi luồng demo bắt buộc đã thực hiện, không P0/P1; APPROVED WITH CONDITIONS khi giới hạn không phá demo, công khai và người dùng chấp thuận. Nếu thiếu luồng chính hoặc chưa có UI evidence: NOT READY. Full Technical Acceptance giữ NOT READY/BLOCKED nếu H01/full integration/audit chưa đạt; không tuyên bố production-ready. Báo cả hai verdict.

## Bảng tiến độ hiện hành (Codex cập nhật sau mỗi phase)
| Phase | Trạng thái | PASS/FAIL/BLOCKED/N/A | Commit/evidence | Blocker/next |
|---|---|---|---|---|
| P00 Environment | PASS | PASS: P00-01..P00-06 (4-role form login, 12/12 cross-role redirects, refresh/deep-link, logout→switch, desktop 1440 / mobile 375 no-switcher, BE 401/403 negative auth, DB isolation & inventory, AI/VietQR masked status). | FE `615/615` (`oxlint` 0 errors, `vite build` PASS); BE UnitTests `543/543`. DB `ZhongWenHub_Test` (`isTestDatabase=true`, `Testing`, `.\SQLEXPRESS`): 0 multi-role users (`ADMIN`: 6, `CONTENT_MANAGER`: 10, `TEACHER`: 8, `STUDENT`: 16); corpus: `lessons_published` 7/9, `vocabularies` 18, `grammar_points` 3, `exercises` 4, `exams_published` 1/1, `teaching_packages_open` 2 (`hanzi_characters` 0, `learning_videos` 0, `teaching_classes_active` 0). AI config: `Gemini` (`gemini-3-flash-preview`, `CONNECTED`, `****XqZA`); VietQR: `MB Bank` configured. Evidence: `.tmp/acceptance/20261211/P00/`. | Gate P00 đạt. Chuyển sang P01 Auth & Accounts (lưu ý `hanzi_characters=0`, `learning_videos=0` cho P02/P03). |
| P01 Auth & Accounts | PASS | PASS: P01-01..P01-04 (21/21 Playwright cases: register validation, duplicate email, public Student register, session refresh, invalid/valid login, forgot-password UI; Admin search, create Teacher via UI, lock/unlock login enforcement, edit phone & persist; single-role enforcement 400 on multi-role, SecurityStamp JWT revocation 401 after role change, 403 self-demote block, Admin Teachers & Roles pages; Student & Teacher profile/avatar upload & persist). | FE `615/615` (`oxlint` 0 errors, `vite build` PASS); BE UnitTests `543/543`. Connected `TeacherSettingsPage` (`/management/teacher/settings`) to `authService.updateProfile`, `uploadAvatar`, and `changePassword`. Evidence: `.tmp/acceptance/20261211/P01/`. | Gate P01 đạt. Sẵn sàng chuyển sang P02 Content & Publish. |
| P02 Content & Publish | PASS | PASS: P02-01..P02-04 (13/13 Playwright cases: CM Dashboard `401s=0`; HSK Repo create/edit/publish QA vocab `测ug`, tabs & Excel `.xlsx` import validation; Grammar create & persist; Curriculum course selection & Lesson Editor `/curriculum/lessons/aaaaaaaa-1111-1111-1111-111111111111/edit`; Question Bank create & persist; Exam create `QA-UGLU6`, preview & persist; YouTube + PDF transcript Video create & persist; Moderation tabs; Student access to `/vocabulary`, `/learning-path`, `/mock-exams`, `/videos`). | FE `615/615` (`oxlint` 0 errors, `vite build` PASS); BE UnitTests `543/543`. Fixes: `http-client.ts` loopback HTTP in prod/preview build, `user.service.ts`/`teacher.service.ts` constructor auto-sync, `learning-state.service.ts`/`LearningStateContext.tsx` token & role guard, `AdminExerciseBankPage.tsx` lesson edit URL, `AdminCreateExerciseModal.tsx` PromptHanzi/PromptVietnamese validation. SQL verified in `ZhongWenHub_Test`. Evidence: `.tmp/acceptance/20261211/P02/`. | Gate P02 đạt (QA học liệu giữ lại cho P03/P05). Sẵn sàng chuyển sang P03 Self-learning. |
| P03 Self-learning | P03-C CLOSURE PASS — READY FOR CODEX APPROVAL | PASS P03-C + Closure (CL-01..CL-03): FE `615/615` (`oxlint` 0 errors, `vite build` PASS), BE UnitTests `544/544`, Targeted SQL Integration `9/9` PASS, Playwright `12/12` PASS trên `ZhongWenHub_Test`. Baseline `0785d6d`, remediation `dc78f2f` (10 file), closure batch (6 file). | Remediation `dc78f2f` (10 file) + Closure (`LessonDetailDrawer.tsx`, `AdminCurriculumPage.tsx`, `curriculum.types.ts`, `LessonPublicationWorkflowTests.cs`, `P03_FINDINGS.md`, `GRADUATION_DEMO_ACCEPTANCE.md`). Báo cáo: `docs/acceptance/P03_FINDINGS.md`. Evidence: `.tmp/acceptance/20261211/P03/`. | P03-C CLOSURE PASS — READY FOR CODEX APPROVAL (không ghi Dev; dừng trước P04). |
| P04 Classes & Attendance | FINAL PASS — APPROVED SCOPE | Dedicated desktop Playwright: **9/9 PASS** on guarded `ZhongWenHub_Test`. Teacher A creates/edits class, enrolls Student (duplicate prevented), confirms dated schedule; Student views class/schedule after refresh; Teacher records/edits attendance and refreshes; outsider is excluded; active-class archive is rejected; eligible empty class archives and persists; Teacher B cannot read/update/enroll/schedule/confirm/record attendance/archive Teacher A's real class, and denied requests leave member/schedule/attendance counts unchanged. SQL read-back confirms one enrollment, seven sessions, one final `LATE` attendance row, and persisted eligible archive state. Targeted BE tests 35/35 and targeted SQL integration 5/5. | `P04_FINDINGS.md`; dedicated P04 Playwright | Closed for approved P04 scope; historical preservation and relational integrity additionally covered by service and SQL integration tests |
| P05 Teaching, Homework & Grading | IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED | Guarded disposable DB; dedicated desktop Chromium: **5/5 PASS** for Teacher assignment publication → Student submission → Teacher grade draft/publication → Student result after reauthentication; SQL read-back reconciled the UI-created assignment/submission/grade. Teacher B ownership, outsider Student and idempotent duplicate submission verified. Late submission rejection/no-write verified by backend unit test. FE lint/build pass, 617/617 FE tests; 551/551 BE unit tests. Commit `531207d`. | P05_FINDINGS.md; `Fontend/e2e/p05-teaching-homework-acceptance.spec.ts` | Explicit repeat grade-publication and grade/statistics behavior, plus remaining P05 cases per #52 |
| P06 AI & Competency | PARTIAL RUNTIME QA COMPLETE — REMAINDER OPEN | Prior real Gemini voice evidence retained (3 turns, STT/LLM/TTS/audio/history/usage); isolated diagnostic UI; Admin Usage API-to-panel agreement and read-only SQL reconciliation: 29 requests, 25 successful, 4 failed, 1,592 ms average, 14,869 tokens; microphone-denial fallback check (no audio upload). | P06_FINDINGS.md | Not final pass; physical mic, voice failure/ownership/cleanup, exercise/path/competency/teacher analytics, quota/fail-safe remain open |
| VIDEO-ENH Interactive Video Learning | RUNTIME REQUIREMENTS VERIFIED — OWNER REVIEW OPEN | YouTube workflow retained; uploaded HTML5 manager/student workflow passed on desktop and mobile, including real playback/seek, vocabulary, resume/re-login, completion, two-student progress isolation, publication visibility, auth/validation negatives and eight concurrent idempotent completion requests. Owner explicitly removed video-completion XP rewards from approved scope; regression checks assert unchanged XP and no XP notification. Test SQL read-back: Student XP 320 unchanged, 11 historical transactions unchanged, 0 video-sourced transactions. | VIDEO_ENH_FINDINGS.md | Automated runtime requirements verified; owner review and broader physical-device/browser compatibility remain open. Development schema synchronization remains a separate pending operation |
| P07 Wallet & Payments | IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED | Real VietQR reconciliation browser suite: desktop **5/5** and mobile **5/5** on separate run-scoped students in guarded disposable `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`; all decisions executed through Admin UI. SQL read-back verified each run's confirmed, cancelled, refunded and duplicate-reference outcomes; confirmed/refunded bank and refund references persisted. UI-created package enrollments are `APPROVED` exactly once per order/student. Frontend lint/build passed; FE unit tests initially found a stale contract conflict, removed the conflicting enrollment-review UI/API exposure and reran **617/617 PASS**. BE UnitTests **551/551 PASS**. | `P07_FINDINGS.md`; `Fontend/e2e/vietqr-payment-e2e.spec.ts`; issue #54 | Wallet top-up/ledger, expiry, wrong amount, concurrency/double-confirm, VIP entitlement lifecycle, paid-course checkout/last-seat/refund, teacher revenue/Admin report full acceptance remain to verify; settlement stays NOT RUN. |
| P08 Support & Operations | IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED | P08 partial: desktop **4/4** and mobile **4/4** Playwright pass on guarded disposable `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`; Student creates via UI, receives and reads notification, Admin closes, Student sees persisted `CLOSED`; Teacher creates/reads a ticket and is denied Admin route. SQL read-back confirms Student `CLOSED` + `ClosedAt`, notification `IsRead=1` + `ReadAt`, and Teacher `NEW` with `RequesterRole=TEACHER`. No email or external response sent. | `Fontend/e2e/support-workspace-acceptance.spec.ts`; `P08_FINDINGS.md`; issue #55 | CM issue handling/attachments/email sandbox, Teacher-to-Teacher privacy and notification, deep-link behavior, Admin metrics and safe settings remain open |
| P09 Final Journey | BLOCKED / NOT READY | P09-01/P09-02: BLOCKED (fresh isolated `ZhongWenHub_MigrationVerify_7dd7197c8fe546bd8dba5eac43aa740b` has 0 seeded users/corpus because `Program.cs` skips seeding in `Testing` env → 401 on `admin@gmail.com`). P09-03: FE `oxlint` 0 errors (198 warnings), FE `tsc -b && vite build` PASS, FE `bun test src/tests` **647/647 PASS**; BE `ZhongWenHub.UnitTests` **637/647 PASS** (10 `AIPhase4SqlServerIntegrationTests` fail-closed with `DB_SAFETY_VIOLATION` when no test SQL env var is set); 51/51 EF Core migrations applied cleanly to fresh disposable DB. | HEAD `5bc588f6` (2026-12-16); `Fontend/e2e/p09-final-acceptance.spec.ts` | **Demo Readiness: NOT READY**; **Full Technical Acceptance: NOT READY** (P05, P06, P07, P08, VIDEO-ENH remain partial/open; P09-01/02 blocked on isolated DB seeding). |

**Prompt hiện hành (2026-12-13):** Continue the owner-authorized SYS/KH issue batch from current branch; keep each phase open until its full criteria are evidenced. Preserve P05, P06 and VIDEO-ENH evidence; P08 is partial and P07/P09 remain open.

### Owner directive execution note (2026-12-12)

- P04 is RESUMED — IMPLEMENTATION/QA IN PROGRESS; P05 is APPROVED — NEXT PRIORITY. P06 and VIDEO-ENH remain DEFERRED — PARTIALLY VERIFIED.
- P06 source implementation is complete for this batch: MediaRecorder audio submission, protected Admin provider routing for Gemini STT/TTS, generated response audio, validation, and focused persistence coverage. Runtime acceptance remains pending: no live API/UI server, provider credential/model verification, physical microphone turns, Admin UI/Usage reconciliation, or full role workflows were available.
- VIDEO-ENH source implementation is complete: interactive subtitle/progress APIs and schema, manager subtitle editor/import, vocabulary rendering, and millisecond timestamps. Browser CRUD/playback/resume/completion and related SQL read-back remain unverified; see `VIDEO_ENH_FINDINGS.md`.
- Database safety incident: the first `dotnet ef database update` used design-time factory defaults from `Backend/src/Api/appsettings.json`, which point to `ZhongWenHub_Dev`. Read-only inspection confirmed migration history through `20261212044151_AddInteractiveVideoLearning` and the two new video tables in Dev. No rollback was attempted. Subsequent Test migration used an explicit connection string after a read-only Test precheck; SQL read-back confirmed the migration and unique indexes in `ZhongWenHub_Test`. The unexpected Dev schema change must be reviewed before any Dev deployment or cleanup.
- Checks run: FE lint completed (pre-existing warnings), FE tests 617/617, FE TypeScript/build pass; Backend API build pass; Backend unit tests 547/547. These are technical regression checks, not phase acceptance.
- Dev received only the documented unintended initial video schema migration; no rollback or cleanup was performed. The design-time factory is now guarded, and the corrective millisecond migration was applied only to verified ZhongWenHub_Test. Do not claim Dev is unchanged. Read-only source/history review found no operations in these migrations against existing tables; full data-level comparison is unavailable.

---

# LỊCH SỬ NGHIỆM THU — CHỈ THAM KHẢO
Các hướng dẫn và prompt cũ bên dưới đã được thay thế bởi P00–P09 ở đầu file. Giữ để đối chiếu kết quả lịch sử, không thực thi lại theo thứ tự cũ.

# NHIỆM VỤ HIỆN HÀNH — H03 (2026-12-11)

**Chỉ thực hiện H03 — Browser QA, E2E và nghiệm thu đồ án. H02 đã hoàn thành theo báo cáo; H01 vẫn BLOCKED vì thiếu corpus học liệu được duyệt.** Phần này thay thế các chỉ dẫn thực hiện cũ bên dưới; không lặp lại H01/H02 nếu không phát hiện regression. Codex có toàn quyền quyết định kỹ thuật, sửa FE/BE/SQL/test, commit/push từng phần có thay đổi thực tế.

## H03 Browser QA — kết quả kiểm tra 2026-12-11
- Workspace/branch/HEAD: `D:\ZhongWenHub`, `integration/zhongwenhub-consolidated`, `8013dbf`. Backend đang chạy sẵn (PID 7276) và frontend (Vite PID 32972); không khởi chạy backend mới. API runtime xác nhận `Testing`, `ZhongWenHub_Test`, `isTestDatabase=true`, health `Healthy/Connected`, version `1.0.0`; cấu hình VietQR Testing là MB Bank (tài khoản cấu hình thử nghiệm). Không ghi Dev.
- Đã provision 4 tài khoản kiểm thử qua Identity `UserManager`/`RoleManager`, hash mật khẩu theo Identity, gán đúng role và đăng nhập lần lượt Admin, Content Manager, Teacher, Student trên browser. Không lưu email/mật khẩu trong acceptance log.
- Admin: dashboard, danh sách role/user, quản lý thanh toán, hỗ trợ và AI management mở được. Cấu hình AI không có provider/key. Student gọi AI thật nhận thông báo bảo trì `503` kèm khả năng thử lại; Gemini/provider thật chưa xác minh.
- Content Manager: mở HSK/question bank và duyệt hàng loạt 4 câu hỏi HSK1 có sẵn; UI báo `4/4`, trạng thái APPROVED hiển thị lại. Không coi corpus HSK đầy đủ hoặc dữ liệu có dấu hiệu fixture tổng hợp cũ là đã audit/được duyệt.
- Teacher: đăng nhập và dashboard mở được, nhưng tài khoản mới không có lớp, học viên hoặc bài nộp. Vì vậy điểm danh, giao bài, chấm/công bố điểm và chuỗi liên vai trò chưa chạy được.
- Student: dashboard và bài HSK1 đã publish mở được; tương tác quiz cho phản hồi chấm đúng/sai. Đã tạo hai đơn VietQR rồi chủ động hủy khi chưa chuyển tiền; UI báo trạng thái hủy. Không có chuyển khoản/settlement nên không xác nhận số dư được quyết toán. Ticket hỗ trợ kiểm thử tạo được và Admin đóng thành công.
- Không chạy `Fontend/e2e/vietqr-payment-e2e.spec.ts`: spec hiện dùng tài khoản hard-code và tự xác nhận/hoàn tiền đơn bằng mã tham chiếu tự tạo; kết quả đó không chứng minh giao dịch ngân hàng đã đối soát. Không gửi email phản hồi hỗ trợ.
- Regression chạy trên source HEAD nêu trên: `bun run lint` PASS (còn lint warnings); `bun run build` PASS (cảnh báo asset ảnh chưa resolve lúc build, chunk lớn và dynamic import không tách chunk); `bun test src/tests` PASS 526/526, 0 fail; targeted VietQR/support/question-bank/AI FE tests PASS 23/23; `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore` PASS 436/436, 0 skip (2 nullable compiler warnings).
- Kết luận: **Demo Readiness: NOT READY** — chuỗi Teacher→Student và demo 10–15 phút chưa hoàn diễn tiến thật; AI Gemini và VietQR settlement thật chưa xác minh. **Full Technical Acceptance: BLOCKED** — H01 còn thiếu corpus được duyệt; không chạy full integration trong DB thiếu học liệu và không tuyên bố 14 lỗi integration lịch sử đã giải quyết. Không phát hiện regression FE/BE qua các bộ test đã chạy. Chưa phát sinh sửa source nên commit/push chỉ có ý nghĩa nếu lưu bản ghi acceptance này; không có thay đổi ứng dụng để phát hành.

## Baseline đã đối chiếu
- GitHub HEAD trước cập nhật tài liệu: 5a0750b8c0afd02691ea7dc26d003c31331c6e00 (Complete VietQR cancellation and expiry lifecycle).
- Diff xác nhận API cancel, quyền StudentAccess, service lifecycle, ExpiresAt, migration 20261211020309_AddVietQrOrderExpiry backfill PENDING 30 phút, snapshot, FE dialog/subscription/service và tests. Đơn PENDING tự hết hạn được chuyển CANCELLED kèm ghi chú; kiểm tra UI hiển thị đúng lý do, không nhầm hủy chủ động và hết hạn. Không suy diễn mọi luồng browser/race đã PASS.
- Theo báo cáo H02: VietQR unit 7/7, BE unit 436/436, SQL migration upgrade 1/1, SQL concurrency 2/2, FE VietQR 4/4, lint/build PASS, EF không pending model changes. Các con số chưa được chạy lại bởi người giao nhiệm vụ. H01 full ordinary integration gần nhất 108/122, 14 fail, 0 skip; E2E seeder riêng. Không coi H02 PASS thành nghiệm thu toàn hệ thống.

## H03.1 — Chuẩn bị đúng môi trường
- Đồng bộ branch an toàn tại D:\ZhongWenHub, bảo toàn .tmp và mọi local changes. Đọc AGENTS.md và DEMO_SCRIPT.md. Kiểm tra phiên bản backend/frontend thực chạy tương ứng source HEAD, health, cấu hình Testing/demo, DB_NAME và DB guard trước mọi thao tác ghi. Dùng lại DB demo cô lập có học liệu hợp lệ nếu có; không dùng DB Dev để demo test.
- Backend cũ từng bị policy chặn khởi chạy tiến trình thứ hai. Nếu vẫn vậy, không lách policy, không retry vô ích; yêu cầu người dùng dừng server cũ trong terminal của họ và restart đúng project/profile/DB đã xác minh, cung cấp lệnh phù hợp không in secret. Không tự dừng process ngoài quyền. Nếu browser chưa khả thi, thực hiện API/SQL/FE regression và chuẩn bị dữ liệu/kịch bản độc lập, ghi BLOCKED chính xác.
- Cấu hình ngân hàng thử nghiệm hợp lệ trong DB cô lập, tài khoản 4 role hợp lệ, dữ liệu học liệu đã duyệt sẵn có. Không dùng tiền thật, không bypass publish hoặc auth, không commit credentials/PII.

## H03.2 — Browser QA từng role
Thực hiện Admin → Content Manager → Teacher → Student, một role một lần. Dùng browser thật (Playwright/Chromium), kiểm tra console/network, HTTP status, API và SQL read-back, desktop 1440 và các màn hình chính 768/375. Tận dụng bằng chứng còn hiệu lực, không redesign, không mở rộng scope.
- Admin: dashboard, tài khoản, phân quyền, hỗ trợ, AI config, ví, cấu hình VietQR, đối soát và lịch sử; xác minh quyền truy cập.
- Content Manager: HSK, học liệu hợp lệ hiện có, bài học/từ vựng/ngữ pháp/question bank, import/duyệt/publish theo contract. Không yêu cầu full corpus để chạy các luồng đại diện, nhưng không gọi corpus audit PASS.
- Teacher: lớp, lịch, ghi danh (cc8f6b1), chặn trùng, điểm danh, giao bài, chấm và công bố, gói học và doanh thu nếu hiện có. Kiểm tra lịch sử khi xóa/archiving theo contract.
- Student: đăng nhập, học bài đã publish, bài tập, tiến độ, kết quả, lớp/gói, VIP, ví và nạp tiền. AI: kiểm tra phản hồi thật chỉ khi có key và quyền chi phí; nếu thiếu key, xác minh lỗi/retry rõ, ghi riêng BLOCKED provider thật.
- Rà từng nút/form/rule chặn demo có bằng chứng, phân loại KEEP/SIMPLIFY/DEMO-ONLY/REMOVE-LEGACY/NEED-DECISION. Sửa validation/thao tác dư thừa tối thiểu; giữ auth, RBAC/ownership, publish integrity, quota thiết yếu và an toàn tài chính. Test regression sau sửa.

## H03.3 — VietQR browser/E2E
- Chạy seeder với VIETQR_E2E_RUN_ID duy nhất và cùng ID cho Playwright, DB demo cô lập và backend đúng build. Không coi seeder PASS là E2E PASS.
- Student tạo nạp ví, QR/nội dung/số tiền, báo chuyển/chờ xác minh, Admin xác nhận sau đối soát bằng dữ liệu thử nghiệm rõ ràng; kiểm tra số dư/ledger đúng một lần, lịch sử hiển thị đúng. Không chuyển tiền thật hoặc giả nhận tiền thật.
- Kiểm tra hủy, tự hết hạn, mở đơn mới, quyền sở hữu, lỗi số tiền sai, trạng thái đã báo chuyển, không cho hủy/xác nhận trái phép. Kiểm tra lý do hết hạn dù status CANCELLED, refresh UI/state sau thao tác. Test race cancel/expire vs report/confirm trên SQL nếu chưa có bằng chứng trực tiếp, không thay đổi số dư/ledger khi hủy/hết hạn. VIP/gói học không regression.

## H03.4 — E2E liên vai trò và thực hành demo
- Admin chuẩn bị tài khoản → Content Manager publish bài học/bài tập → Student học/làm bài → Teacher ghi danh/giao bài/chấm/công bố → Student xem kết quả. Kiểm chứng dữ liệu xuyên suốt UI/API/SQL; dữ liệu demo đã duyệt, không giả học liệu hoặc response.
- Thực hành docs/acceptance/DEMO_SCRIPT.md 10–15 phút, kiểm tra tất cả thao tác chính, sửa kịch bản hiện có nếu khác thực tế. Lưu screenshot/TRX/log local ngoài Git, ghi đường dẫn và HEAD.
- Nếu thiếu học liệu ảnh hưởng luồng chính, ghi P1/blocker thật; không che bằng cách thu hẹp âm thầm phạm vi. Không cần chạy lại H01 khi chưa có nguồn mới.

## H03.5 — Regression và hai verdict riêng
- Chạy FE lint/build/full tests, BE build/full unit, targeted SQL/API các luồng bị tác động, EF pending/fresh/upgrade nếu có thay đổi schema, audit dependency và kiểm tra runtime patch. Ghi số pass/fail/skip, HEAD và cảnh báo. Full integration 108/122 là kết quả lịch sử chưa đạt; không chạy lại cùng fixture thiếu chỉ để lặp số liệu, không xóa/skip/hạ assertion hoặc đổi denominator để tuyên bố PASS. Nếu có nguồn học liệu mới hợp lệ, ghi nhận và đề xuất tiếp tục H01 riêng.
- Demo readiness: chỉ đề xuất APPROVED WITH CONDITIONS khi luồng demo chính đã chạy thật, không còn P0/P1 ảnh hưởng demo, phần corpus/provider chưa xác minh được công khai và người dùng chấp thuận giới hạn. Nếu browser/E2E chính chưa chạy hoặc lỗi P0/P1 còn tồn tại, NOT READY. Full technical acceptance: NOT READY đến khi H01 và full integration/audit đạt. Không tuyên bố production-ready.
- Thực hiện H03.1–H03.5 tuần tự; sửa trực tiếp, test, commit/push phần có thay đổi thực tế, báo cáo ngắn theo role/luồng, bằng chứng, blocker, verdict. Không chỉ xác nhận rồi dừng. Không tạo worktree, ghi ZhongWenHub_Dev, merge main, commit rỗng, force push, commit .tmp/secrets/PII hoặc lách policy.

**Prompt hiện tại:** Đồng bộ branch, đọc NHIỆM VỤ HIỆN HÀNH ở đầu tài liệu, chỉ thực hiện H03. H01 tạm BLOCKED, H02 đã hoàn thành theo báo cáo. Thực thi Browser QA từng role, VietQR E2E, E2E liên vai trò, kịch bản demo, regression và hai verdict riêng; trực tiếp sửa/test/commit/push.

---

# NHIỆM VỤ HIỆN HÀNH — 2026-12-11

**Chỉ thực hiện H02 trước; H03 sau khi H02 kết thúc. H01 tạm BLOCKED, không lặp lại khi chưa có dữ liệu mới.** Phần này là chỉ dẫn ưu tiên cao nhất của tài liệu; các handoff phía dưới là lịch sử hoặc chi tiết tham khảo. Codex được toàn quyền quyết định kỹ thuật, sửa FE/BE/SQL/test, commit/push từng phần thực tế trong phạm vi đã giao.

## Baseline đã đối chiếu
- Remote source HEAD trước cập nhật tài liệu: 845edf1e0a91549275a82ab7eb496718ba001923. Diff xác nhận factory dùng MigrateAsync thay EnsureCreatedAsync, báo cáo INTEGRATION_G02.md được cập nhật.
- Theo báo cáo H01: HSK1 migration/workflow 1/1 PASS; targeted 14 lỗi 0 PASS/14 FAIL; ordinary suite 108/122, 14 fail, 0 skip; E2E seeder riêng. FE 525/525 và BE 434/434 là kết quả trước đó, cần regression cuối. Verdict NOT READY.
- H01 BLOCKED vì nguồn tracked không đủ corpus đã duyệt: 0/1940 hanzi, 2/461 grammar, 2/35 units, 151/<300 vocab audit; thiếu HSK1 published question bank. Nguồn HSK20 staging 1200 vocab, 311 grammar, mapping 70 lessons không chứng minh đủ HSK30. HSK30 manifests cần sign-off. Script import hiện trỏ fixed Test DB; không nới guard tùy tiện. Không coi 14 lỗi đều do dữ liệu: 151 vs 150 HSK1 pagination, DRAFT vs PUBLISHED legacy lesson và các assertion khác cần điều tra khi dataset phù hợp.
- Không dùng backup Dev chứa PII/credentials, không bịa học liệu, không bypass duyệt, không hạ assertion. Khi có nguồn mới được phép hoặc export chỉ học liệu đã duyệt đã loại dữ liệu nhạy cảm, tiếp tục H01 và full audit. Có thể inventory Dev chỉ đọc nếu cần, không ghi Dev.

## H02 — Nhiệm vụ thực hiện ngay
1. Đồng bộ branch an toàn, giữ .tmp và local changes, đọc AGENTS.md. Không chạy lại H01, không chạy full suite trên dataset thiếu chỉ để lấy cùng kết quả.
2. Hoàn thiện/kiểm chứng VietQR cancel/expiry, ownership/RBAC, sai số tiền, trạng thái chờ xác minh, race cancel/expire vs confirm, idempotency, số dư/ledger đúng một lần và không thay đổi khi hủy/hết hạn/từ chối. Kiểm tra luồng VIP/gói học không regression. Reuse service/UI hiện có; không mở rộng tính năng. SQL/API tests dùng fixture nghiệp vụ riêng, không phụ thuộc corpus HSK. Không tiền thật, không giả nhận tiền.
3. Kiểm chứng fresh migration và upgrade từ schema cũ có dữ liệu lớp, điểm danh, ví và ledger đại diện trên DB cô lập; đối chiếu FK/delete behavior, dữ liệu trước/sau, index, migration history và pending model changes. Không sửa history giả hoặc xóa dữ liệu.
4. Targeted FE/BE/SQL tests và regression liên quan; báo số pass/fail/skip, bằng chứng, commit và blocker. Commit/push thay đổi thực tế. Nếu browser bị policy chặn, vẫn làm phần code/SQL/API; không lách policy.
5. Dừng sau H02 và báo cáo rõ nhiệm vụ tiếp theo H03. Không chỉ xác nhận yêu cầu hoặc đọc tài liệu rồi dừng.

## H03 — Sau H02 (phiên tiếp theo)
- Browser QA trên backend build mới đúng DB demo cô lập; nếu policy chặn restart, người dùng tự restart server hợp lệ, Codex xác minh health/build/DB_NAME. Chạy 4 role và E2E liên vai trò, VietQR seeder/run ID khớp browser, thực hành DEMO_SCRIPT.md. Gemini thật thiếu key ghi riêng. Rà rule chặn demo có bằng chứng, không gỡ auth/RBAC/ownership/publish integrity/quota thiết yếu/an toàn tài chính.
- Tách báo cáo hai phạm vi: demo readiness (luồng demo thực tế với học liệu hợp lệ hiện có, FE/BE/SQL và E2E) và full technical acceptance (corpus/fixture đầy đủ, tất cả integration/audit). Chạy regression cuối, giữ nguyên tất cả test failures đã ghi nhận; không skip/xóa/đổi denominator để che. Full technical acceptance vẫn NOT READY nếu H01 chưa đạt. Chỉ đề xuất APPROVED WITH CONDITIONS cho phạm vi demo nếu các luồng demo đã được kiểm chứng, không còn P0/P1 ảnh hưởng demo, và phần corpus chưa kiểm chứng được công khai, người dùng chấp thuận giới hạn; không tự đổi tiêu chí nghiệm thu toàn diện hoặc gọi là PASS toàn hệ thống.
- Không tạo worktree, không ghi ZhongWenHub_Dev, không merge main, không commit rỗng, không in secrets, không vượt policy, không giả lập thành công. Không tạo hàng loạt tài liệu.

**Prompt hiện tại:** Đồng bộ nhánh, đọc NHIỆM VỤ HIỆN HÀNH ở đầu file này, chỉ thực hiện H02. H01 đang BLOCKED nguồn học liệu, không lặp lại. Trực tiếp sửa, kiểm thử và commit/push phần VietQR/migration upgrade, báo kết quả mới.

---

# ZhongWenHub — Nghiệm thu đồ án và Demo Readiness

## Mục tiêu và phạm vi
Nghiệm thu website học tiếng Trung theo tiêu chí bảo vệ đồ án trong thời gian ngắn: FE, BE, SQL, tích hợp liên vai trò, nghiệp vụ thật và trải nghiệm trình diễn. Không mở rộng tính năng hoặc áp dụng máy móc tiêu chuẩn vận hành thương mại. Mỗi lần chỉ thực hiện một mã QA bên dưới. Đây là kế hoạch nghiệm thu, không phải kết quả kiểm thử.

## Quy trình chung
- Workspace duy nhất D:\ZhongWenHub; không tạo worktree. Xác minh branch, HEAD, git status, cấu hình thực tế và AGENTS.md trước khi làm; không reset/merge/ghi đè thay đổi của người khác.
- Codex là agent trực tiếp nghiệm thu, toàn quyền quyết định kỹ thuật và sửa FE/BE/SQL/test/cấu hình dự án theo nhiệm vụ người dùng đã giao. Được cập nhật quy tắc dự án lỗi thời khi cần; không lách sandbox, không đổi provider hoặc cấu hình global.
- Đọc code theo phạm vi; không quét node_modules, bin, obj, dist, backup hoặc lịch sử không liên quan. Thư mục FE là Fontend/.
- Dùng dữ liệu thật từ API/SQL; không giả lập thành công, không hardcode kết quả. Nếu thiếu key/provider/SQL, đánh dấu BLOCKED hoặc PARTIAL, ghi rõ nguyên nhân.
- ZhongWenHub_Dev tuyệt đối zero-write. Chỉ test ghi dữ liệu trên ZhongWenHub_Test, ZhongWenHub_FreshTest hoặc ZhongWenHub_Clean_{GUID}; kiểm tra tên DB và môi trường trước mọi thao tác ghi, migration, seed, E2E. Không thao tác Study_AI. Không xuất secret hoặc dữ liệu cá nhân.
- Thực hiện audit → fix → targeted tests → regression → commit/push thay đổi thực tế lên nhánh tích hợp. Không merge main, không force push, không tạo commit rỗng. Không cần chờ duyệt quyết định kỹ thuật thông thường. Báo cáo trực tiếp trong chat; không tạo nhiều tài liệu.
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
- Điều chưa kiểm chứng, blocker môi trường, bước tiếp theo. Chuyển sang vùng tiếp theo theo kế hoạch tiếp tục ở cuối tài liệu; nếu có blocker, ghi nhận và tiếp tục vùng độc lập.

## Tiêu chí chốt
APPROVED FOR DEMO: các luồng demo chính chạy thật, không còn P0/P1 chưa xử lý, FE/BE build được, schema phù hợp, quyền và toàn vẹn dữ liệu được bảo toàn; P2/P3 có ghi nhận. APPROVED WITH CONDITIONS: có điều kiện cụ thể nhưng không phá luồng demo, phải ghi rõ phần chưa kiểm chứng. NOT READY: còn lỗi nghiêm trọng hoặc luồng chính không chạy. Không tuyên bố production-ready chỉ dựa trên nghiệm thu đồ án.

## Prompt ngắn dùng cho từng phiên Codex
Đọc AGENTS.md và phần kế hoạch tiếp tục nghiệm thu ở cuối tài liệu này. Thực hiện từng nhiệm vụ theo thứ tự ưu tiên, tự quyết định, trực tiếp sửa, kiểm thử, commit/push và chuyển vùng; không chỉ audit rồi dừng. Tuân thủ an toàn DB, Git và bảo mật.


---

# KẾ HOẠCH TIẾP TỤC NGHIỆM THU — 2026-12-10
Phần này là handoff hiện hành, ưu tiên hơn trình tự QA ban đầu và các chỉ dẫn audit-only cũ. Không khởi động lại QA00–QA10. Codex được người dùng trao toàn quyền quyết định kỹ thuật trong phạm vi đồ án, sửa trực tiếp, kiểm thử, commit và push từng phần có thay đổi thực tế.

## Mốc đã đối chiếu
- Repository nguyen2234/ZhongWenHub, branch integration/zhongwenhub-consolidated.
- Remote HEAD trước khi ghi handoff: c9b4ce12f485021f4b6d1251cb15e3dd54ed4fe4, "Align EF snapshot with existing migration schema". Đã xác minh diff: ApplicationDbContext đổi Attendance -> TeachingClass từ Cascade sang NoAction, snapshot bổ sung các trường/index wallet. Không coi đây là thay đổi chưa commit nữa.
- Các mốc báo cáo: 4690f0d fixture, f6be83f Learning/HSK, 2c5dd75 VietQR backend, 88fdbdd và 69b3ccb sửa test host/SQL cascade. So sánh 4690f0d...c9b4ce12 xác nhận 15 commit phía trước, có VietQR controller/service/DTO/entity, migrations và tests. Thay đổi FE trong khoảng so sánh chỉ có Fontend/e2e/vietqr-payment-e2e.spec.ts; chưa đủ bằng chứng UI VietQR hiện có hoặc hoạt động.
- Phát hiện qua diff: 20261115170022_AddAiPersonalizationPhase3And4 và 20261119091411_AddTeacherAssignmentAndAttendanceEntities (cả Designer) bị sửa. Phải kiểm tra schema nâng cấp DB đã áp dụng bản cũ, không chỉ DB mới. Có file runtime avatar được thêm: Backend/src/Api/wwwroot/uploads/avatars/ebe22344aa004f0fb00e65731c475fc6/d0aa4ab824e040349dd8a31fe495b1f4.png. Xác định nguồn gốc và loại khỏi tracking nếu là artifact test; không xóa ảnh người dùng thật hoặc rewrite Git history.

## Baseline kiểm thử do Codex báo cáo (chưa chạy lại từ GitHub)
| Vùng | Kết quả gần nhất | Trạng thái |
| --- | --- | --- |
| R01 môi trường | EF 10 tool/runtime hoạt động | PASS |
| QA01 FE | lint/build và 522/522 tests ở mốc trước tích hợp | PASS lịch sử; regression cuối cần chạy lại |
| QA02 BE | 433/433 unit tests | PASS theo báo cáo |
| R02 SQL/integration | 98 pass, 23 fail / 121; Learning/HSK 19/19 và import HSK1 1/1 ở lần targeted trước | PARTIAL |
| R03 VietQR | migration 1/1, concurrency PASS, payment unit 4/4 ở lần trước; EF không còn pending model changes | PARTIAL; UI và upgrade chưa chứng minh |
| R03 Gemini | thiếu API key; provider test đã chạy, chưa gọi provider thật | BLOCKED cấu hình |
| Dependency | cảnh báo High Microsoft.Bcl.Cryptography theo báo cáo; chưa xác định advisory/phiên bản | OPEN |
| R04–R07 | chưa có browser QA thực tế, E2E liên vai trò hoặc full regression đạt | PENDING |
Verdict hiện tại: NOT READY. Không suy diễn test targeted thành full suite PASS.

## Nhiệm vụ ưu tiên mới (từng phần, không lặp vô ích)
### N00 — Đồng bộ và chuẩn bị môi trường demo (P1)
- git fetch origin, kiểm tra status/branch/HEAD và bảo toàn mọi local change; đồng bộ fast-forward hoặc xử lý divergence có kiểm soát; không reset, force push hay tạo worktree.
- Đọc AGENTS.md và handoff này. Xác minh c9b4ce12 hoặc commit kế tiếp là ancestor; không làm lại phần đã đạt nếu không có regression.
- Chuẩn bị DB demo cô lập ZhongWenHub_Clean_{GUID} hợp lệ với guard; dùng dữ liệu HSK hiện có, seed chính thống hoặc restore bản sao được phép, chỉ đọc Dev, ưu tiên loại dữ liệu cá nhân/secrets khỏi bản sao demo. Chuẩn bị bốn role và dữ liệu demo đủ, không cấp quyền sai; tách DB browser demo khỏi DB integration để không nhiễm dữ liệu.
- Khởi động FE/BE trên cấu hình test/demo; xác minh DB_NAME, health, login và API thật. Không để thiếu Gemini/QR chặn luồng độc lập.

### N01 — R04/R05 Browser QA + quy tắc chặn (P1, bắt đầu sớm)
- Thứ tự Admin -> Content Manager -> Teacher -> Student; mỗi role audit, thao tác thật, sửa lỗi, kiểm thử rồi chuyển role. Dùng Playwright/Chromium nếu có, kiểm tra console, network, HTTP status, DB read-back. Desktop 1440; mobile 375/tablet 768 cho các màn hình chính.
- Admin: users, roles, support, AI config, ví và gói học. Content: HSK, curriculum, lesson, vocab/grammar/question bank, import/publish. Teacher: lớp, lịch, điểm danh, thành viên, giao/chấm bài. Student: học HSK, làm bài, kết quả, tiến độ, AI, lớp/gói, ví. Xác minh chức năng thực tế, không giả định menu chưa có.
- Với mỗi blocker ghi file:line, điều kiện, tái hiện, ảnh hưởng demo, KEEP/SIMPLIFY/DEMO-ONLY/REMOVE-LEGACY/NEED-DECISION. Chủ động sửa validation/điều kiện dư thừa, trạng thái không retry, bước duyệt rườm rà nếu có bằng chứng. Không gỡ auth, RBAC/ownership, publish integrity, quota/cost protection thiết yếu, transaction/idempotency hoặc DB safety. Không hạ chuẩn chỉ để demo. Không redesign/mở rộng scope.
- Nếu một luồng vướng dữ liệu/SQL thì ghi blocker và thử các luồng độc lập; không dừng toàn bộ. Không fake API hoặc ghi DB Dev.

### N02 — R02 đóng 23 integration failures + migration upgrade (P1)
- Thu TRX/log chi tiết từ lần chạy gần nhất; nếu không có thì baseline một lần trên DB sạch. Lập danh sách từng test và nhóm nguyên nhân thật; không giả định mọi lỗi đều do fixture.
- Nhóm HSK/hanzi/grammar/question bank, lesson/progress, tài khoản/role, import duplicate, legacy contract, VietQR; chạy targeted tests sau từng sửa. Fixture xác định, tái chạy được, không phụ thuộc thứ tự hoặc trạng thái DB dùng lại. Chỉ chỉnh assertion legacy khi có bằng chứng contract đã đổi đúng yêu cầu, kèm test bảo vệ nghiệp vụ.
- Đối chiếu lịch sử migrations đã sửa với schema DB đã áp dụng phiên bản cũ. Nếu cần tạo corrective migration tiến về trước thay vì tiếp tục sửa lịch sử; bảo toàn dữ liệu và điểm danh, không sửa migration history giả. Test fresh install và upgrade từ schema cũ trên hai DB cô lập; kiểm tra FK thực tế sys.foreign_keys, deletion behavior, wallet fields/indexes, EF pending changes, dữ liệu trước/sau. Không suppress warning.
- Chỉ chạy full integration sau khi các nhóm đã được xử lý. Không xóa/skip test để đạt PASS. Không chạy E2E seeder thiếu run ID như test thông thường; xác định cơ chế opt-in riêng và chứng minh chạy thành công khi được cấu hình.

### N03 — R03 hoàn thiện VietQR FE/BE/SQL và AI (P1)
- Đối chiếu nhánh feat/simple-vietqr-payment và nhánh hiện tại, ưu tiên reuse có chọn lọc. Kiểm tra UI student nạp tiền/QR/trạng thái/lịch sử và admin cấu hình ngân hàng/xác nhận/đối soát; bổ sung phần còn thiếu, giữ design system và API contract.
- Kiểm tra route/DI, số tiền, nội dung chuyển khoản, hết hạn/hủy, cập nhật ledger/số dư, idempotency, concurrent confirmation, RBAC và audit. Cấu hình nhận tiền chỉ trong DB cô lập, không dùng tài khoản ngân hàng thật ngoài phép. Không chuyển tiền thật để test phần mềm, không tuyên bố đã xác minh giao dịch ngân hàng. Chạy payment unit/migration/concurrency và Playwright VietQR bằng run ID hợp lệ; verify SQL trước/sau.
- Gemini: dùng config hợp lệ đã được người dùng cấp nếu có, kiểm tra phản hồi tiếng Trung tối thiểu trong phạm vi chi phí được phép. Nếu thiếu key, chứng minh UI lỗi/retry an toàn và ghi BLOCKED provider thật; test provider không thay thế nghiệm thu thật.

### N04 — Dependency security và vệ sinh repository (P1; làm sớm nếu cảnh báo High ảnh hưởng runtime)
- Xác minh Microsoft.Bcl.Cryptography và các advisory bằng dotnet list package --vulnerable --include-transitive (hoặc cú pháp SDK tương ứng), NuGet advisory và version thực tế; kiểm tra FE audit bằng công cụ package manager phù hợp. Nâng cấp bản vá tương thích, chạy targeted regression; không tắt cảnh báo. Ghi mức độ/khả năng ảnh hưởng nếu chưa thể vá.
- Kiểm tra ảnh avatar runtime nói trên, uploads/test artifacts, secrets tracked; nếu artifact test thì untrack đúng file, bổ sung ignore thích hợp và không xóa dữ liệu thật. Không in secret hoặc commit thông tin cá nhân.

### N05 — R06 E2E liên vai trò (P1)
- Admin quản lý tài khoản → Content publish bài học và bài tập → Student học/làm bài → Teacher giao/chấm bài → Student xem kết quả. Dùng tài khoản bốn role và dữ liệu hợp lệ trên DB demo cô lập, xác minh DB/API/UI sau mỗi bước.
- Thêm VietQR và Gemini theo khả năng cấu hình, ghi rõ phần nào blocked. Chuẩn bị kịch bản trình diễn 10–15 phút, tài khoản và dữ liệu sẵn sàng; lưu bằng chứng browser/test logs ngoài tracked runtime uploads.

### N06 — R07 Final regression và chốt
- FE lint/build/full tests; BE build/full unit/full integration; EF pending/fresh/upgrade; browser/E2E. Ghi số pass/fail/skip thực tế và commit tương ứng. Không dùng baseline cũ thay kết quả cuối.
- APPROVED FOR DEMO chỉ khi luồng chính chạy thật, không còn P0/P1 ảnh hưởng demo, migration và integration đạt yêu cầu. APPROVED WITH CONDITIONS nếu chỉ còn phụ thuộc cấu hình không phá luồng chính, ghi rõ giới hạn. NOT READY nếu còn lỗi nghiêm trọng hoặc chưa có bằng chứng luồng chính. Không nhận production-ready.
- Commit/push từng phần có thay đổi thực, chỉ staging file đúng phạm vi. Báo cáo chat ngắn: nhiệm vụ, commit, test, blocker, bước tiếp theo. Không commit rỗng. Không tạo hàng loạt báo cáo.

## Cách vận hành
Thứ tự ưu tiên N00 → N01 → N02 → N03 → N04 → N05 → N06, có thể xử lý dependency High hoặc blocker prerequisite sớm hơn nếu cần; luôn chỉ sửa một vùng tại một thời điểm. Nếu blocker không thể giải quyết, đánh dấu rõ và tiếp tục vùng không phụ thuộc. Không chờ người dùng duyệt kỹ thuật thông thường, nhưng không được vượt an toàn DB, sandbox, bảo mật, chi phí hoặc thực hiện thanh toán thật. Không dừng ở báo cáo phát hiện nếu còn việc khả thi. Không tạo worktree, không ghi ZhongWenHub_Dev, không merge main.


---

# HANDOFF TIẾP TỤC — 2026-12-10 21:23 ICT
Phần này thay thế thứ tự thực hiện N00–N06 ở trên cho các phiên tiếp theo. Giữ toàn bộ nguyên tắc an toàn. Không chạy lại từ đầu. Codex được toàn quyền quyết định kỹ thuật và thực hiện trực tiếp từng phần.

## Baseline
- Remote HEAD trước commit tài liệu: a7fba6a6fbe08b887b06e4b9c92c3179717d3273 (Restore VietQR payment and review interfaces). Đã xác minh GitHub: 7 commit ahead, 0 behind so với aac9d3b; có migration 20261210141051_AlignLegacyCascadeRules, dependency changes, PaymentOrderDialog/service, AdminVietQrPaymentsPage, TeacherVietQrRevenuePage, SubscriptionPage, routes/navigation và test FE. Không suy diễn file có mặt thành browser PASS.
- Theo báo cáo Codex: DB demo và integration cô lập đã tạo, không ghi Dev; browser bước đầu 4 role; fresh/upgrade mô phỏng migration PASS, EF pending changes không còn; NuGet/Bun audit không còn advisory package, runtime .NET còn cần vá; VietQR VIP create/report/admin confirm bằng mã thử nghiệm, không giao dịch thật; backend chưa hỗ trợ nạp ví VietQR. FE 525/525, BE unit 433/433, VietQR migration 1/1. Full integration gần nhất có số liệu 98 pass/23 fail trên DB sạch; kết quả targeted mới hơn chưa thay thế baseline. Gemini thiếu API key. .playwright-cli/ untracked.
- Verdict NOT READY. Các số liệu do Codex báo cáo, chưa chạy lại từ GitHub.

## F01 — Đóng Browser QA và quy tắc chặn (N01, ưu tiên trước)
- Đồng bộ Git an toàn, kiểm tra branch/HEAD và giữ local changes, đọc AGENTS.md. Dùng lại DB demo cô lập đã chuẩn bị; xác minh health và DB_NAME trước khi ghi. Không tạo lại môi trường vô ích.
- Hoàn thành từng role theo thứ tự Admin → Content Manager → Teacher → Student. Tận dụng bằng chứng đã có, chỉ kiểm tra lại phần chưa đạt hoặc bị ảnh hưởng. Các thao tác chính: tài khoản/RBAC, publish học liệu HSK, lesson/exercise, quản lý lớp/điểm danh, giao/chấm bài, student học và xem kết quả, ví/VIP/gói học.
- Sửa trực tiếp lỗi FE/API/SQL và các validation, bước phê duyệt, trạng thái legacy thực sự gây vướng demo; có bằng chứng tái hiện, test bảo vệ và phân loại theo kế hoạch QA09. Không gỡ auth, RBAC, ownership, tính toàn vẹn dữ liệu, transaction/idempotency, bảo vệ quota/chi phí. Không redesign. Kiểm chứng bằng browser và API/SQL, lưu artifact ngoài tracking.
- Kết thúc từng role bằng kết quả thực tế và phần còn thiếu; commit/push thay đổi có thực.

## F02 — Đóng full integration và migration upgrade (N02)
- Tìm TRX/log của 23 failures; nếu không còn, chạy baseline một lần trên DB test sạch với fixture/seed chính thống, không dựa vào DB dùng chung đã nhiễm dữ liệu. Xác định đúng lỗi còn lại, nhóm theo nguyên nhân. Dùng dữ liệu học liệu nguồn thật, fixture xác định và tái lập được; không copy dữ liệu cá nhân/secrets không cần thiết.
- Sửa từng nhóm, chạy targeted tests; không skip, xóa, nới assertion chỉ để PASS. Test legacy được sửa nếu contract thay đổi có bằng chứng. Tách E2E seeder opt-in đúng cách, chạy riêng và báo cáo rõ; không che lỗi test thường.
- Kiểm chứng nâng cấp từ schema trước thay đổi với dữ liệu điểm danh, lớp, ví và giao dịch đại diện hợp lệ trên DB cô lập. So sánh dữ liệu trước/sau, FK/delete behavior, số dư, ledger, index, migration history; test fresh install và EF pending changes. Tận dụng migration corrective hiện có; không sửa migration history giả.
- Chạy full integration một lần khi các nhóm đã xử lý, ghi tổng thực tế pass/fail/skip, không lấy 98/121 hay kết quả targeted làm PASS cuối.

## F03 — Hoàn thiện nạp ví VietQR và các luồng đã có (N03)
- Đối chiếu source/API/SQL hiện tại và feat/simple-vietqr-payment trước khi viết. Nạp ví đã nằm trong phạm vi người dùng giao từ trước; bổ sung tối thiểu backend nếu thực sự thiếu, tận dụng payment order/service và ledger đã có, không xây hệ thống thanh toán mới hoặc mở rộng ngoài phạm vi. Nếu chưa có UI nạp ví, tích hợp theo design hiện hành.
- Student tạo yêu cầu nạp với số tiền hợp lệ và idempotency, nhận QR và nội dung chuyển khoản, báo đã chuyển/chờ xác minh, xem trạng thái/lịch sử; Admin có quyền xác nhận hoặc từ chối có audit dựa trên thông tin đối soát. Chỉ cộng số dư/ledger trong transaction khi xác nhận hợp lệ, không tự xác nhận từ thao tác báo chuyển của Student, không cộng hai lần khi retry/concurrency. Kiểm tra ownership, expiry/cancel, số tiền sai, trùng tham chiếu. Không dùng QR hoặc mã giao dịch thử để tuyên bố đã nhận tiền thật.
- Kiểm tra lại VIP, gói học/Teacher revenue và các chức năng thanh toán đã có theo hợp đồng thực tế; không giả định chức năng chưa triển khai. Test FE/BE/SQL + browser trên DB cô lập. Không chuyển tiền thật. Nếu tính năng bị chặn bởi yêu cầu nghiệp vụ chưa xác định, ghi rõ và tiếp tục phần độc lập.
- Gemini: xác minh UI lỗi an toàn/retry khi thiếu key; nếu có key được cấp và chi phí được phép thì smoke test provider thật. Không commit key, không giả lập thành công, không dùng thiếu key làm blocker toàn hệ thống.

## F04 — Đóng bảo mật và vệ sinh (N04)
- Xác minh package audit đã sạch ở HEAD mới. Kiểm tra runtime .NET thực tế, advisory và phiên bản đã vá bằng nguồn Microsoft/NuGet chính thức; cập nhật patch tương thích nếu có quyền và không ảnh hưởng ứng dụng khác. Nếu cần admin hoặc cài đặt hệ thống, ghi hướng dẫn chính xác và tiếp tục, không tự nâng quyền.
- Kiểm tra .playwright-cli/ và runtime uploads: giữ bằng chứng ngoài Git, ignore phù hợp nếu cần, không xóa dữ liệu thật; không commit secret, dữ liệu cá nhân, test artifact. Xác minh file avatar runtime đã nêu ở handoff trước.

## F05 — E2E liên vai trò và kịch bản demo (N05)
- Trên DB demo cô lập: Admin quản lý tài khoản → Content publish bài học/bài tập → Student học/làm bài → Teacher giao/chấm bài → Student xem kết quả. Kiểm chứng dữ liệu liên tục UI/API/SQL. Chạy VietQR sandbox flow riêng, AI thật nếu có cấu hình.
- Chuẩn bị kịch bản 10–15 phút theo dữ liệu hiện có, tài khoản demo hợp lệ, đường dẫn thao tác và phương án fallback trung thực khi thiếu dịch vụ ngoài. Không dùng mock để che lỗi.

## F06 — Final regression và verdict (N06)
- Chạy FE lint/build/full tests, BE build/full unit/full integration, EF pending/fresh/upgrade, E2E và browser regression. Ghi kết quả theo HEAD mới, số pass/fail/skip. Chốt APPROVED FOR DEMO khi các luồng chính hoạt động thật, không còn P0/P1 ảnh hưởng demo và kiểm thử bắt buộc đạt; APPROVED WITH CONDITIONS chỉ khi phần thiếu không phá luồng chính và được nêu minh bạch; nếu không NOT READY. Không nhận production-ready.
- Thực hiện F01→F06 từng phần, tự chọn xử lý prerequisite hoặc blocker bảo mật sớm hơn nếu cần, không dừng toàn bộ vì một phần blocked. Không hỏi quyết định kỹ thuật thông thường. Không tạo worktree, không ghi ZhongWenHub_Dev, không merge main, không force push, không commit rỗng. Commit/push từng thay đổi thực tế đã được kiểm chứng; báo cáo chat ngắn gọn. Không tạo hàng loạt tài liệu.

Prompt: Đồng bộ nhánh hiện tại, đọc AGENTS.md và HANDOFF TIẾP TỤC mới nhất trong tài liệu này. Tự chủ thực hiện F01–F06, sửa lỗi, kiểm thử, commit/push từng phần; không nghiệm thu lại từ đầu, không dừng chỉ vì một blocker độc lập.


---

# HANDOFF CẬP NHẬT — 2026-12-10 21:53 ICT
Tiếp tục F01–F06 từ mốc dưới đây, không nghiệm thu lại từ đầu. Ưu tiên hoàn thành các công việc độc lập với tiến trình browser đang bị chặn.

## Baseline đã đối chiếu
- Remote HEAD trước cập nhật tài liệu: cc8f6b19c522aeba97c5ac69201dd6679add8137. So sánh 81dc37c...HEAD: 2 commit ahead, 0 behind. 221dac1 bỏ qua artifact Playwright; cc8f6b1 thêm EF execution strategy bao quanh transaction ghi danh và TeacherEnrollmentRetryTests.cs. Test mới kiểm tra ghi danh khi bật retry và chặn ghi danh trùng; không chứng minh đã mô phỏng lỗi transient/replay thực tế.
- Theo báo cáo Codex: FE lint/build PASS (còn warnings), 525/525 FE tests, 433/433 BE unit, 1/1 SQL enrollment regression. NuGet không còn advisory package; runtime .NET 10.0.14/10.0.15 còn cần cập nhật bản vá phù hợp, xác minh nguồn Microsoft trước cài đặt. Không coi số liệu cũ 98/121 integration là kết quả hiện tại.
- Browser vẫn dùng backend cũ. Bộ xét duyệt trả "blocked by policy" khi khởi chạy backend thứ hai. Chưa xác minh browser bản sửa. .tmp/test-results/failures.txt là danh sách 23 lỗi baseline cũ trên máy local, không commit artifact hoặc dữ liệu nhạy cảm.
- VietQR nạp ví chưa hoàn tất; full integration, E2E liên vai trò và final regression chưa đạt; Gemini thật thiếu API key. Verdict NOT READY.

## G01 — Xử lý điều kiện Browser QA (F01/F05)
- Không thử lách policy, đổi cách gọi lệnh để vượt từ chối, tự nâng quyền hoặc tắt cơ chế xét duyệt. Không tiếp tục browser trên backend cũ rồi ghi PASS cho mã mới.
- Xác định PID/port, phiên bản build và DB target bằng thao tác đọc được phép. Nếu người dùng đang chạy server, giao rõ một bước thủ công: dừng backend demo cũ bằng Ctrl+C ở terminal của họ, khởi động lại đúng project và cấu hình demo/Testing đã xác minh, dùng DB cô lập, không dùng Dev; nếu cần đưa lệnh chính xác theo cấu hình repo đã kiểm tra, không in connection string/secret. Chỉ yêu cầu thao tác này khi cần browser. Không tự dừng tiến trình không thuộc quyền quản lý.
- Sau khi server được khởi động hợp lệ, xác minh health, DB_NAME và bản build tương ứng HEAD; kiểm tra lại Teacher enrollment và các luồng browser còn thiếu. Nếu vẫn bị chặn, ghi BLOCKED và tiếp tục G02–G04 ngay.

## G02 — Đóng integration (F02, làm ngay nếu G01 blocked)
- Đọc .tmp/test-results/failures.txt tại workspace, giữ nguyên file; dùng log/TRX tương ứng nếu có. Lập ma trận từng test, lỗi gốc, nhóm sửa, targeted test, trạng thái. Baseline 23 lỗi chỉ là đầu vào, không giả định số còn lại. Nếu log không đủ, chạy full suite một lần trên DB cô lập đúng fixture để lấy danh sách mới.
- Sửa nhóm HSK/hanzi/grammar/question bank, lesson/progress, auth/role fixture, import duplicate và contract legacy dựa trên bằng chứng. Fixture độc lập, deterministic; dùng nguồn học liệu thật. Không xóa/skip test hoặc hạ assertion để che lỗi.
- Kiểm tra upgrade migration có dữ liệu điểm danh, lớp, ví/ledger, FK và số dư; fresh install và EF pending changes. Không sửa lịch sử migration để che mismatch.
- Rà transaction ghi danh cc8f6b1 về replay/idempotency và trạng thái DbContext khi retry; bổ sung targeted test nếu có rủi ro thực tế, không làm lại test đã đạt vô ích.
- Chạy full integration sau khi xử lý từng nhóm; lưu TRX local, báo số pass/fail/skip và lý do rõ ràng.

## G03 — Hoàn thiện nạp ví VietQR (F03)
- Đối chiếu API/service/entity và nhánh feat/simple-vietqr-payment, triển khai tối thiểu phần còn thiếu theo yêu cầu đồ án. Không mở rộng sản phẩm thanh toán.
- Student tạo đơn nạp, nhận QR, báo chuyển, xem trạng thái/lịch sử; Admin xác nhận dựa trên đối soát, cộng số dư và ghi ledger đúng một lần trong transaction. Kiểm tra sai số tiền, ownership, idempotency, concurrency, expiry/cancel và audit. Không dùng tiền thật, không tự xác nhận từ Student, không fake thành công.
- Chạy unit/integration/SQL trên DB cô lập trước; browser khi G01 được giải quyết. Gemini thật vẫn là blocker cấu hình riêng, không cản các phần khác.

## G04 — Bảo mật và chuẩn bị demo (F04/F05)
- Xác minh runtime patch chính thức, nếu việc cập nhật hệ thống cần quyền hoặc bị policy từ chối thì ghi hướng dẫn cho người dùng, không lách quyền. Không tắt audit. Giữ .tmp và Playwright artifacts ngoài tracking; không xóa file local của người dùng.
- Chuẩn bị kịch bản demo 10–15 phút theo bốn role và dữ liệu đã có; xác định rule chặn thực tế, đơn giản hóa hợp lệ và giữ bảo mật/RBAC/dữ liệu/tài chính. Không cần đợi browser để soạn kịch bản và chuẩn bị test data.
- Khi G01 sẵn sàng, chạy E2E liên vai trò thật, xác minh UI/API/SQL và lưu bằng chứng ngoài Git.

## G05 — Final regression (F06)
- FE lint/build/full tests, BE build/unit/full integration, migration fresh/upgrade/pending, browser/E2E. Chốt theo bằng chứng HEAD cuối, không tuyên bố PASS khi còn blocker chính. Ghi APPROVED FOR DEMO / APPROVED WITH CONDITIONS / NOT READY đúng tiêu chí đã nêu.
- Thực hiện G01 một lần để xác định điều kiện; nếu blocked chuyển G02 rồi G03, G04, G05 phần khả thi. Quay lại browser khi người dùng đã khởi động đúng backend hợp lệ. Không chờ hoặc lặp retry vô ích. Commit/push từng sửa thực tế lên branch hiện tại; không commit rỗng, không tạo worktree, không merge main, không ghi ZhongWenHub_Dev, không giả lập kết quả. Báo cáo ngắn theo nhiệm vụ, test, commit, blocker và bước tiếp theo.


---

# FINAL CLOSURE HANDOFF — 2026-12-10 22:30 ICT
Đây là nhiệm vụ tiếp theo thay cho việc lặp G01–G05. Chỉ tập trung phần chưa đạt. Codex được toàn quyền quyết định kỹ thuật, trực tiếp sửa và kiểm thử trong phạm vi đã giao, commit/push từng phần, không cần hỏi quyết định thông thường. Giữ nguyên an toàn DB/Git/bảo mật và không vượt policy.

## Baseline đã đối chiếu
- GitHub HEAD trước cập nhật tài liệu: 25b8eeaea30d63fccbc5abdbe1e61e663a79e6c3. So với 8fcd7f2: 7 commit ahead, 0 behind. Commit ea79d74bded25ff4822484458015fe3d57eebb5d bổ sung wallet top-up VietQR đối soát thủ công, DTO/service, test SQL/unit và UI subscription/admin. Đã xác minh file trên GitHub; chưa tự chạy test.
- Đọc docs/acceptance/INTEGRATION_G02.md và DEMO_SCRIPT.md: full suite trên DB disposable restore từ demo: 118 pass, 5 fail, 0 skip / 123. 20/23 baseline test pass trên dataset mới; không suy diễn mọi lỗi fixture DB trống đã được sửa tận gốc.
- Theo Codex: FE lint/build PASS (warnings), 525/525 tests; BE 434/434 unit; SQL 4 yêu cầu xác nhận nạp tiền đồng thời chỉ cộng một lần. Nạp ví đã triển khai, hủy/hết hạn chưa hoàn tất kiểm thử. Gemini thật chưa có cấu hình xác minh. Backend browser cũ, việc khởi chạy backend thứ hai bị policy từ chối. Migration upgrade với dữ liệu đầy đủ, browser/E2E và final regression còn thiếu. Verdict NOT READY.
- Đọc ma trận G02 và kịch bản 10–15 phút đã có, không tạo lại tài liệu trùng lặp.

## C01 — Đóng đúng năm integration failures (làm ngay, không phụ thuộc browser)
1. VietQrReconciliationE2ESeedTests.SeedReconciliationOrders_ForRealBackendPlaywrightRun: xác định đây là tác vụ seed cho E2E có run ID riêng. Tách entry point/trait hoặc project theo mục đích thật, cấu hình lệnh suite thông thường và lệnh E2E riêng minh bạch; chạy seeder thật với VIETQR_E2E_RUN_ID duy nhất trên DB cô lập khi được phép. Không che lỗi bằng skip/xóa test, không tuyên bố đã chạy E2E nếu chưa chạy.
2. Hsk30DataAndSecurityIntegrationTests.Vocabularies_QualityAudit_NoSurnameOrDebrisTraps: tìm toàn bộ record 东方 liên quan, trạng thái active/archive, source dữ liệu và nghĩa. Sửa dữ liệu thực sự sai bằng nguồn có căn cứ và cơ chế tái lập/repair có kiểm thử trên DB cô lập; xác định rõ hợp đồng audit active/archive, không loại record sai chỉ để PASS. Không ghi Dev.
3. QuestionBankIntegrationTests.BulkAdministrativeApproval_PreservesDraftAndHumanReviewState_AndBlocksPublishAndStudentAccess: loại phụ thuộc số liệu zero toàn DB khi fixture restore có 11 unapproved; dùng record test riêng và assertion delta/trạng thái theo phạm vi, kiểm tra draft/human review/publish gate và quyền Student. Không nới invariant.
4. Chat_WithJwt_AndMissingGeminiApiKey_Returns503WithoutFakeAnswer: cô lập tất cả nguồn cấu hình provider (DB, environment, user secrets, host overrides), không chỉ null một biến. Test missing key phải chứng minh 503 và không có câu trả lời giả/không phát sinh request trả phí. Không in hoặc sao chép key; không xóa cấu hình Dev/global.
5. SupportLifecycle_Concurrency_Privacy_Attachments_KbTemplates_AndAi_WorkEndToEnd: cấu hình trạng thái provider deterministic trong test host, kiểm tra pending và các trạng thái được contract yêu cầu; giữ privacy/concurrency/attachment/KB assertions. Không gọi provider thật ngoài phép.

Chạy targeted tests từng nhóm trên DB cô lập. Sau khi xử lý, chạy full integration suite và báo đúng số test của suite thường + E2E seeder riêng nếu đã tách, đối chiếu đủ 123 baseline (cộng test mới nếu có). Không đổi mẫu số để che failure. Kiểm tra fixture có thể tái lập từ DB mới + nguồn học liệu chính thống, không chỉ restore DB chứa trạng thái có sẵn. Cập nhật INTEGRATION_G02.md hiện có với kết quả và bằng chứng, không thêm tài liệu dư.

## C02 — Đóng VietQR và migration upgrade
- Hoàn thiện trạng thái hủy/hết hạn của wallet top-up, race cancel/expire vs confirm, ownership/RBAC, đối soát đúng số tiền, ledger/số dư không đổi khi hủy/hết hạn/từ chối, chống duplicate/retry, audit. Giữ luồng VIP và gói học đang có. Test unit/API/SQL; chỉ dùng dữ liệu thử nghiệm, không chuyển khoản thật hoặc tự xác nhận từ Student.
- Kiểm chứng upgrade migration từ schema cũ có dữ liệu đại diện lớp/điểm danh/ví/ledger, so sánh trước/sau, FK/index, số dư và lịch sử; fresh install và EF pending changes. Không sửa migration history giả, không ghi Dev.
- Kiểm tra dependency audit và runtime patch đã xác minh chính thức. Nếu update hệ thống cần quyền người dùng, báo hướng dẫn riêng; không vượt policy.
- Không mở rộng thêm tính năng ngoài scope.

## C03 — Browser/E2E trên đúng backend (điều kiện người dùng)
- Nếu backend vẫn cũ, không khởi động tiến trình thứ hai bị policy chặn, không lách hoặc thử lại lặp vô ích. Người dùng dừng backend demo cũ tại terminal của họ bằng Ctrl+C và khởi động lại đúng project/profile Testing, đúng DB demo cô lập và JWT hợp lệ theo cấu hình repo. Codex cung cấp lệnh chính xác nếu cần sau khi xác minh cấu hình thực tế, không in secret.
- Sau khi server hợp lệ, xác minh health, bản build và DB_NAME rồi kiểm tra Teacher enrollment cc8f6b1, Student top-up/QR/report/admin confirm/cancel/expiry, VIP/gói học và các luồng 4 role còn thiếu. Browser QA + API/SQL read-back; không dùng backend cũ làm bằng chứng HEAD mới.
- Chạy VietQR E2E seeder có run ID và Playwright tương ứng, giữ artifacts local. E2E Admin quản lý tài khoản → Content publish → Student học/làm bài → Teacher giao/chấm → Student xem kết quả, đối chiếu dữ liệu. Thực hành DEMO_SCRIPT.md 10–15 phút và cập nhật script nếu khác thực tế.
- Rà điều kiện chặn trong các luồng thực tế; đơn giản hóa rule thừa có bằng chứng, giữ auth/RBAC/ownership, publish integrity, quota/cost guard và transaction. Gemini thiếu key thì kiểm tra lỗi/retry an toàn và ghi BLOCKED provider thật; không giả lập thành công.

## C04 — Final regression và verdict
- Sau sửa chạy FE lint/build/full tests, BE build/unit/full integration, migration fresh/upgrade/pending, security audit, E2E và browser trên đúng HEAD. Chỉ ghi PASS khi có bằng chứng; ghi rõ warnings, số tests, commit và môi trường. Không gọi dịch vụ thật có phí ngoài phép.
- APPROVED FOR DEMO khi luồng chính chạy thật, không còn P0/P1 ảnh hưởng demo và các gate bắt buộc đạt; APPROVED WITH CONDITIONS chỉ với phần cấu hình chưa xác minh không phá luồng chính; nếu chưa có browser/E2E hoặc còn lỗi nghiêm trọng, NOT READY.
- Làm C01 → C02 ngay; nếu C03 bị policy chặn, hoàn tất mọi phần C04 không phụ thuộc browser và ghi đúng phần chưa nghiệm thu. Sau khi người dùng restart hợp lệ, tiếp tục C03 và regression bị ảnh hưởng. Không lặp lại phần đã có bằng chứng không bị thay đổi. Không tạo worktree, không ghi ZhongWenHub_Dev, không merge main, không force push, không commit rỗng, không commit .tmp/ hoặc dữ liệu nhạy cảm. Commit/push từng phần thực tế, báo cáo ngắn.

Prompt: Đồng bộ branch hiện tại, đọc FINAL CLOSURE HANDOFF mới nhất và INTEGRATION_G02.md, tự chủ hoàn tất C01–C04. Ưu tiên năm lỗi integration và VietQR cancel/expiry/upgrade; browser chỉ khi backend đúng build và DB cô lập được khởi động hợp lệ. Không nghiệm thu lại từ đầu.

## P06 + VIDEO-ENH final remediation update — 2026-12-12

- P04/P05 remain deferred. P06 and VIDEO-ENH remain open for final acceptance; see their reports for evidence and owner checklist.
- Runtime used the Testing profile: API `http://127.0.0.1:5000`, Vite `http://127.0.0.1:5173/ZhongWenHub/`, SQL Server `.\SQLEXPRESS`, database `ZhongWenHub_Test`. E2E preflight returned `Testing`, `isTestDatabase=true`. API and FE were restarted after the full backend unit run and are healthy. Database safety guard regression exists in `DatabaseSafetyGuardTests` (`AssertSafeForDesignTimeMigration` only allows Test without explicit Dev authorization); no migration or Development write was performed in this run.
- Uploaded HTML5 playback StrictMode defect fixed. The role-separated uploaded workflow now passes on desktop and mobile, covering two-student progress isolation, subtitles, vocabulary link, completion, draft visibility, and authentication/authorization/validation negatives. P06 diagnostic submission and Admin AI Usage observation passed 1/1 on the isolated runtime; SQL read-back and remaining P06 gaps are recorded in the phase findings. Targeted Student AI Tutor fixture-based retry/session regression passed 3/3; existing real Gemini voice evidence remains separately recorded in P06 findings.
- For project-owner testing, from `D:\ZhongWenHub`: start API with `$env:ASPNETCORE_ENVIRONMENT='Testing'; dotnet run --no-build --launch-profile Testing --project Backend/src/Api/ZhongWenHub.Api.csproj`; start FE in another shell with `cd Fontend; bun run dev -- --host 127.0.0.1`. URLs: `http://127.0.0.1:5173/ZhongWenHub/` and API `http://127.0.0.1:5000`. Verify `/api/v1/system/database-environment` reports `Testing` / `ZhongWenHub_Test` before any test writes. Student paths: **AI Live 1:1** from the AI Live navigation; **Video Learning** `/ZhongWenHub/videos`. Admin AI provider configuration: `/ZhongWenHub/management/admin/ai-management` (Admin role). Do not run migrations for the owner walkthrough; Test already contains both interactive-video migrations. Development remains on the earlier seconds-based columns pending separate owner-approved migration synchronization.
- Short manual checklist: (1) sign in as Student, allow microphone, complete/stop three AI Live turns, end and reload the session; (2) play then stop backend audio and start the next recording; (3) as Content Manager, upload a valid local video, import fractional-second captions and link an existing published vocabulary item; (4) as Student, play, seek, verify caption/Pinyin/meaning, refresh and re-login, then complete; (5) verify Admin provider status/Usage. Automated upload workflow now covers items 3–4; physical microphone and remaining P06 workflows are still pending. No passwords or provider keys are included here.


---

# C01.1 — FIXTURE REPRODUCIBILITY & FINAL CLOSURE
Mốc tiếp tục: f5147aecd10a44e3c6a888394aed77a7dd7ae83a (đã xác minh trên GitHub). Không quay lại nghiệm thu từ đầu. Người dùng trao quyền trực tiếp sửa, kiểm thử, commit/push từng phần trong phạm vi đồ án.

## Baseline
- INTEGRATION_G02.md ghi 118/123 trên bản restore có học liệu; lần C01 mới trên DB sạch 108 pass/14 fail/0 skip/122 ordinary tests, VietQrE2ESeed tách riêng và targeted PASS. Hai dataset khác nhau, không suy diễn 9 regression mới hoặc tất cả lỗi đều do dữ liệu.
- Targeted bulk approval, VietQR seeder, Gemini missing configuration và Support lifecycle PASS theo báo cáo. Diff xác nhận AI tests thay IAIProvider bằng MissingConfigurationAIProvider; đây là kiểm tra xử lý lỗi API, không xác minh cấu hình provider thực. Bổ sung test cấu hình DI/provider thật với credential rỗng cô lập và transport kiểm thử không gọi mạng nếu chưa có, không in key/đổi global. Không coi provider test là Gemini thật.
- DB sạch chỉ có 151 vocab HSK1, 2 grammar points và thiếu HSK2–4/hanzi/curriculum/question bank. Audit vocab chưa vượt tiền điều kiện >=300; lỗi 东方 trên dataset restore cũ chưa được xác định. Không loại archived, không hạ ngưỡng, không dùng backup Dev chứa dữ liệu người dùng hoặc credentials. Báo cáo cuối INTEGRATION_G02.md nói chưa commit/push nhưng commit f5147ae đã tồn tại; sửa ghi nhận khi cập nhật kết quả.

## H01 — Fixture sạch, tái lập (C01.1)
- Đọc 14 failure/TRX local và các precondition chính xác, kiểm tra inventory tracked data/hsk30, data/hsk20, scripts/hsk30, bootstrap/import hiện có và các nguồn học liệu được phép. Chỉ mở phạm vi cần thiết. Không tạo lại hàng nghìn record bằng tay hoặc tự sinh nội dung học liệu giả nhằm vượt audit.
- Xây một entry point test-only có guard, nhận DB cô lập hợp lệ, chạy migration thật rồi seed/import từ nguồn staging chính thống có trong repo hoặc nguồn học liệu được phép; không trỏ script cố định vào DB Dev, không copy credentials/PII, không sửa migration history giả. Tận dụng script hiện hữu, sửa tối thiểu tham số/guard nếu cần; không nới guard.
- Tách reference corpus HSK1–4, hanzi, grammar, curriculum/lesson/exercise và question bank theo yêu cầu thực của test; dùng fixture nghiệp vụ riêng có ID xác định cho các test CRUD/performance, không giả mạo corpus học liệu. Nếu nguồn dữ liệu thiếu thật, chỉ ra chính xác dataset/file/điều kiện và cách bổ sung hợp lệ; không tạo dữ liệu bịa hoặc âm thầm đổi scope.
- Kiểm tra manifest/count, liên kết FK, metadata, duplicate, trạng thái publish/archive, và idempotency của quy trình seed. Chạy bootstrap trên DB mới và chạy lại seed để chứng minh không nhân đôi. Test không phụ thuộc thứ tự, không dùng lại trạng thái từ lần chạy trước.
- Chạy targeted 14 failures theo nhóm sau khi fixture đạt preflight, xác minh 东方 trên dữ liệu có thật (bao gồm archived theo contract hiện tại), không sửa audit để che sai. Chạy full ordinary suite một lần trên DB cô lập mới đã bootstrap; ghi mẫu số chính xác và E2E seeder riêng. Không skip/xóa/hạ assertion để lấy PASS. Nếu thiếu dataset thật, ghi blocker và tiếp tục H02 ngay.
- Cập nhật INTEGRATION_G02.md (không tạo báo cáo mới) với lệnh tái lập, nguồn, số liệu, danh sách từng lỗi, phần chưa kiểm chứng; commit/push code và fixture an toàn, không commit DB backup hoặc TRX/secret.

## H02 — C02 VietQR hủy/hết hạn và migration upgrade
Không chờ H01 PASS nếu thiếu nguồn học liệu. Hoàn thành cancel/expiry, race confirm, ownership, ledger/số dư, audit, test SQL độc lập. Kiểm tra upgrade có dữ liệu lớp/điểm danh/ví/ledger đại diện, EF pending changes, fresh/upgrade. Thực hiện phần C02 của handoff trước; không mở rộng chức năng.

## H03 — C03 Browser/E2E và C04 Final
Người dùng cần restart backend demo cũ theo cấu hình Testing và DB cô lập nếu policy vẫn chặn Codex. Không lách policy. Khi backend đúng build/DB, chạy Browser QA và E2E liên vai trò, VietQR E2E run ID khớp seeder, thực hành DEMO_SCRIPT.md. Gemini thật thiếu key ghi riêng. Chạy final regression và verdict trung thực theo C04. Nếu browser chưa sẵn sàng, làm các phần độc lập trước; không dừng toàn bộ. Không tạo worktree, ghi DB Dev, merge main, commit rỗng hoặc giả lập thành công.

## SYS09 basic acceptance — 2026-12-15

- Guarded Testing runtime: fresh disposable SQL Server database, API 5043, frontend 5203. Synthetic role accounts and mock AI only. No live payment, email or paid provider calls.
- The browser journey linked free enrollment to the same class, lesson, assignment, student submission, teacher grading and student re-login/result. SQL joined the class, package, enrollment, student and published 100/100 grade. Content Manager approval was exercised; class/package fixture setup used API. Admin creation of Teacher B and AI/support were separate cases.
- Targeted Playwright results were P08 free enrollment 1/1, Admin creates Teacher B 1/1, P05 preparation 4/4 and continuous journey 1/1 after fixing a class-name selector collision, AI/support 2/2, and responsive 1/1 at 1920/1440/1366/768/390/375 widths. The responsive check exposed and fixed the AI button transition covering navigation.
- Demo readiness is conditional on the prepared test data. A single uninterrupted Admin-to-wallet/VIP journey and independent HSK publication were not demonstrated. Automated durations do not measure the 10–15 minute owner demo.
- Full technical acceptance remains open. The full QA01–42 matrix, complete FE/BE suites, approved HSK corpus, physical devices and live providers were not verified in this basic pass.

### Auth regression follow-up

- Focused auth/admin unit tests passed 10/10. A guarded SQL integration test passed 1/1 for the four single-role logins, role-based endpoint access, and rejection of old access/refresh tokens after locking or changing a role. Password reset used a fake sender in unit tests.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/auth-session-revocation --filter 'FullyQualifiedName~AuthSessionRevocationIsolationTests' --verbosity quiet` passed with the MigrationVerify anchor and Mock provider configuration. The test created and removed its own database.

### P02 question review follow-up

- Creating or editing a question can no longer publish it directly. Editing clears the previous review and requires a fresh academic approval before publication. The editor saves an existing published question as a draft when edited.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/content-regression --filter 'FullyQualifiedName~CreateAndEdit_CannotPublishWithoutFreshReview|FullyQualifiedName~Phase2_PublishGate_AntiRepeat_Analytics_And_ReportQuestion_WorkEndToEnd' --nologo` passed 2/2 on a guarded disposable SQL database. The anti-repeat test now supplies 16 synthetic questions for two disjoint eight-question sessions.
- The basic browser check covered management create, edit, review and publish. Student API responses omitted answers, CMS writes were denied and another student's session returned 404. The student exercise screen was not independently verified. The browser used the build before the final publish gate change, which was covered by the integration tests. The isolated database was removed and its absence verified by SQL read-back.
- `bun run lint src/management/admin/content/components/AdminExerciseDetailDrawer.tsx` exited 0 with one existing React set-state-in-effect warning.

### P02 student practice follow-up

- On the final gate build, Content Manager created, edited, reviewed and published a synthetic HSK 2 question. Student filtered practice by HSK 2 and reading, answered in the UI, submitted and saw 100%. The API returned 1/1, CMS writes returned 403 and a different student's session returned 404.
- The local browser script `node .tmp/content-basic/browser.cjs` completed the management steps. After correcting a selector, the Student portion passed separately with `QA_STUDENT_ONLY` set to the synthetic question ID. The script is a local QA artifact. The guarded database was removed and SQL confirmed zero remaining owned databases.

### SYS09 wallet and VIP follow-up

- Edge at 1440×900 completed the sandbox wallet flow with one synthetic student. A 300,000 top-up moved the balance from 150,000 to 450,000 after a synthetic bank webhook. Buying Premium for 199,000 in the UI left 251,000 and Premium remained active after reload. A webhook without the key returned 401 and replay did not add credit again.
- SQL read-back confirmed MATCHED/CONFIRMED, one SePay row, one VIETQR_TOPUP ledger entry, one VIETQR_VIP_PAYMENT entry and active Premium. No live provider or actual funds were used. The test host used a non-network client and disabled polling.
- `dotnet build .tmp/sys09-finance-host/Sandbox.csproj --artifacts-path .tmp/artifacts/sys09-finance --nologo -v quiet` passed, and `node .tmp/sys09-finance-ui.cjs` passed. These harness files remain local QA artifacts. The owned database was removed through the safety guard and SQL verified its absence. Both test ports were stopped.

### P03 SRS session follow-up

- Repeated SRS completion previously awarded XP again. Each review session now sends a stable ID, with a new ID when starting again. The API requires `sessionId`, validates ratings and rejects invalid counts. Duplicate completion returns the existing state without adding XP or daily activity.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/p03-srs --filter 'FullyQualifiedName~SrsSessionIsolationTests'` passed 1/1 on guarded SQL, including six concurrent requests and separate students. SQL confirmed one reward per session.
- `bun test src/tests/connected-learning.test.ts --test-name-pattern 'awards XP idempotently for SRS session completion'` passed 1/1, and `bunx tsc --noEmit -p tsconfig.app.json` passed. Browser smoke covered login, opening vocabulary, flipping and rating cards, completion and a new review session. The isolated database was removed and both test ports stopped.

### SYS09 HSK publication follow-up

- The vocabulary editor previously saved PUBLISHED through the update endpoint, leaving the review audit fields empty. It now saves the changes for review and calls the existing review endpoint when publication is requested.
- `node .tmp/content-basic/hsk-browser.cjs` passed with synthetic content on an isolated guarded database. Content Manager created a draft and published another item. Student saw the published detail and could not access the draft. SQL confirmed the reviewer and review timestamp on the published item. The database and test services were removed.
- `bun run lint src/management/admin/content/pages/AdminHskRepositoryPage.tsx` exited 0 with one existing set-state-in-effect warning. This verifies vocabulary publication, and the approved HSK corpus still needs academic review.

### Class review, checkout, video and learning navigation follow-up — 2026-12-15

- Class review now follows the overview menu and has searchable, responsive status views. Each student class has its own card. Checkout shows the wallet balance and one payment action. Sufficient funds require confirmation. Insufficient funds open an editable top-up amount and a QR order. Successful top-up returns to confirmation.
- Video details now use the YouTube player API for timed learning subtitles and enable native CC when no learning subtitles exist. The local development database contained three published videos and no learning subtitle rows. Native CC depends on the video. No unverified transcript was imported.
- The learning path and companion now generate `/lesson?id=...`. Legacy focus links redirect to the same route. The development database contained the published lesson referenced in the screenshot. The competency profile reloads when its view mounts again.
- Read-only inspection of the screenshot account in the verified development database found no qualifying practice, AI exercise, audio speaking or vocabulary progress records. The radar therefore has no measured points. Some games and lesson completions record XP or session totals without per-question evidence. Legacy practice writes can fail without notifying the learner. Secure per-question grading and persistence for those paths remains open.
- `bun run build` and 15 focused frontend tests passed. `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/checkout-video-unit --filter 'FullyQualifiedName~VietQrPaymentServiceTests' --nologo -v quiet` passed 24/24. The Phase 4 focused unit and guarded SQL route test passed 10/10 using the same project with `--artifacts-path .tmp/artifacts/lesson-route-unit` and the filter `FullyQualifiedName~AIPhase4SqlServerIntegrationTests.GenerateLearningPath_PartitionsRealLessonsIntoMilestones_AndCreatesDailyPlan|FullyQualifiedName~AIPhase4LearningPathUnitTests`.
- `node .tmp/unified-classes-qa/run-playwright.cjs` with `QA_SPEC` set to the class review and checkout, video subtitle, or lesson and competency navigation specs passed 3/3 on an isolated database. Checkout used synthetic bank configuration and wallet adjustment. The video test used a simulated YouTube player and subtitle data. No live payment or live YouTube playback was verified.

### Unified class workflow — 2026-12-15

- Teachers create and submit a class from Lớp học. Content Manager approval opens registration and creates or updates its single linked teaching class. Students browse Đang mở and Của tôi. Old package links redirect to the class workspace. Existing classes remain available.
- Teachers configure the weekly schedule and confirm dated sessions in the class workspace. Linked class details are edited through review before enrollment. Direct standalone class creation and manual enrollment bypasses are disabled for the new workflow. Existing payment and wallet processing remains in use. No schema migration or deletion was needed.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/unified-class-integration --filter 'FullyQualifiedName~UnifiedClassFlowTests' --nologo -v quiet` passed 2/2 on guarded disposable SQL. Free and paid enrollment, synthetic VietQR webhook, wallet ledger, replay protection and linked class identity were checked.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/unified-class-unit --filter 'FullyQualifiedName~TeachingPackageServiceTests|FullyQualifiedName~TeacherClassServiceTests|FullyQualifiedName~TeacherBackendV2RegressionTests' --nologo -v quiet` passed 43/43.
- `bun test src/tests/fe-13-2-sticky-sidebars.test.ts src/tests/learner-workspace-upgrade.test.ts` passed 15/15 from Fontend. `bun run build` and app TypeScript checks passed. The new `unified-class-flow.spec.ts` passed 1/1 with separate teacher, reviewer and student browser contexts. SQL read-back found one linked class, an approved enrollment, active membership and dated sessions. Browser tests used the isolated Testing API and synthetic accounts. No live payments were made.
- The updated P04 and P08 schedule browser cases passed 10/10. P08 enrollment notification passed 1/1 and the final-release homework journey passed 1/1. The local isolated harness ran `node .tmp/unified-classes-qa/run-playwright.cjs` with `QA_SPEC` set to the selected spec or spec group and `QA_GREP` set to `4\. End-to-End Teaching Package Approval` for the homework case. The new unified flow used the same command with both variables unset. The full release suite was not run.

### Lesson and vocabulary evidence — 2026-12-15

- Published lesson choices and vocabulary challenges record server-graded answers. Retrying the same lesson attempt does not duplicate evidence. Public lesson-linked choice responses hide answer keys until grading. New self-reported legacy attempts remain in history and are excluded from competency and weakness calculations.
- dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/legacy-evidence --filter 'FullyQualifiedName~LegacyPracticeEvidenceTests|FullyQualifiedName~CompetencyProfileServiceTests|FullyQualifiedName~LessonPracticeGradingTests' --nologo -v quiet passed 10/10.
- dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/competency-evidence-sql --filter 'FullyQualifiedName~LessonPracticeEvidenceSqlTests' --nologo -v quiet passed 1/1 with a guarded disposable SQL database. Concurrent retries produced one row and only the owner received the evaluation.
- From Fontend, bun test src/tests/lesson-practice-grading.test.ts passed 2/2, and bun run build passed. The guarded Playwright vocabulary UI test passed 1/1. A separate local browser run on synthetic data verified hidden public keys, incorrect and correct lesson answers, six challenge answers and an increase of eight evaluations in the profile. The temporary QA database was removed and its absence verified in SQL.
- Only supported choice questions contribute new lesson evidence. Other exercise types remain self-practice. Historical unmarked attempts cannot be reliably distinguished from graded records. The full release suite and live providers were not tested.

### Local system check and vocabulary layout — 2026-12-15

- Removed the single-item secondary bar from the vocabulary page. Restored the Admin role permissions link and excluded the legacy lesson-focus redirect from the floating tutor. Corrected MP4 signature handling for video uploads.
- The first run found 6 frontend failures and 2 video-related backend failures. Updated navigation and quiz regression expectations for the previously unified class workflow and current grading. Added coverage for MP4 audio and video, the legacy route and the two affected browser screens.
- From Fontend, bun test src/tests passed 635/635, bun run build passed and bun run lint exited 0 with 195 warnings. Build warnings include a large chunk and an ineffective dynamic import.
- dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/system-audit-unit --no-build --no-restore --filter 'Category!=Integration&FullyQualifiedName!~SqlServer&FullyQualifiedName!~AIPhase5SpeakingTests' --nologo -v minimal passed 596/596. SQL integration tests were excluded because some legacy tests default to a shared database.
- Guarded Playwright vocabulary-page-ui and admin-role-navigation-ui checks each passed 1/1 using synthetic accounts and a disposable Testing database. The owned database was removed and its absence verified in SQL. The running Development API was read-only throughout.
- Remaining review items include React lint warnings, bundle size, and the ImageSharp release-license warning. Full SQL integration and live provider acceptance were not run.

### Practice session layout and format feasibility — 2026-12-15

- Moved previous/next controls below the exercise in normal document flow. The previous button remains visible and disabled on the first question. Aligned the session header with the exercise and simplified progress and mobile spacing.
- From Fontend, `bun run build` passed. `bunx playwright test --config playwright.layout.local.config.ts e2e/practice-session-layout.spec.ts --reporter=line --output ../.tmp/core-functional-check-20261215/layout-results` passed 2/2 on desktop and mobile using installed Edge and a temporary local configuration. The guarded disposable SQL database was removed and its absence verified.
- Read-only review found existing rendering and grading support for matching, listening fill, listening order and reading cloze. Published specialized content is still needed. The listening fill editor must align its payload with backend blank validation. Reading cloze is disabled by the availability flag. Local audio needs transcript and usage-rights review before reuse. No exercise format was enabled in this batch.

### Structured practice content — 2026-12-15

- Added matching, listening fill, listening order and reading cloze support in the question bank. The bundled HSK 1–4 set contains 80 draft questions, 20 per format, and 20 synthetic Mandarin WAV files shared by the listening formats. Source references and audio hashes are recorded in the manifest.
- Content managers can load the bundle from the question-bank import dialog, validate it and import drafts. Review and publication remain separate. Source rights and synthetic pronunciation require review before publication. Lesson-editor persistence for cloze is outside this question-bank batch.
- `npm.cmd test --prefix scripts/practice-content` passed 3/3. `node scripts/practice-content/generate.mjs --check` verified 80 questions and 20 WAV hashes. From Fontend, `bun test src/tests/structured-practice-import.test.ts src/tests/sidebar-and-practice-formats.test.ts` passed 9/9 and `bun run build` passed.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/structured-practice-unit --filter 'FullyQualifiedName~StructuredPracticeValidationTests|FullyQualifiedName~QuestionValidationHelperTests' --nologo -v quiet` passed 13/13.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/practice-bundle-sql --filter 'FullyQualifiedName~GeneratedPracticeContentSqlTests' --nologo -v quiet` passed 1/1 with a guarded disposable SQL anchor. It verified authorization, dry-run, 80 imports, deduplication, review, publication, grading and SQL readback.
- Guarded Playwright `e2e/structured-practice-content.spec.ts` passed 10/10 on desktop and mobile using installed Edge and a temporary local configuration. Published fixture mode verified all four formats and audio responses. The QA database was removed and its absence checked in SQL. No shared database was modified.
- Initial QA exposed adjacent blank markers and a duplicated audio base path. The generator was corrected and the checks rerun. An initial UI fixture setup used the bundle's dry-run flag and was corrected before browser acceptance.

### Video subtitle drafts and lesson navigation — 2026-12-15

- Content managers can request a Gemini draft for a saved public YouTube video, up to 15 minutes using the saved duration. The draft contains timed Chinese, pinyin and Vietnamese text. Review and explicitly save it in the subtitle editor. Uploaded videos are not supported by this integration.
- The endpoint requires content-management access and checks AI budgets and configured daily limits. Gemini is routed through the configured AI Conversation profile. No live provider request was made during acceptance, so live model access, cost and transcription accuracy remain unverified.
- Stabilized the AI context cleanup callback to prevent repeated React updates. Lesson navigation now uses published curriculum IDs and resets the actual student scroll pane when switching lessons.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/subtitle-review-final --filter 'FullyQualifiedName~VideoSubtitleGenerationTests' --nologo -v minimal` passed 10/10 with fake HTTP. From Fontend, `bun test src/tests/published-lesson-navigation.test.ts src/tests/fe-6-textbook-scrollspy.test.ts` passed 9/9 and `bun run build` passed.
- Guarded Edge acceptance via `node .tmp/subtitle-navigation-qa/run.cjs` passed 1/1 for next, previous, scroll reset and sidebar navigation. `node .tmp/subtitle-navigation-qa/ai-rerun.cjs` verified 401 for anonymous access, 403 for a student, and a fake draft without automatic subtitle persistence. Separate browser QA also verified editing, saving and reloading a fake draft. The disposable Testing database was removed and its absence verified. No shared database was modified.

### Video subtitle access and practice availability — 2026-12-15

- Added a visible subtitle action to each video row. Saving a new video opens its subtitle manager. The AI draft remains subject to explicit review and save. Provider errors now distinguish access, model/video and rate-limit failures.
- The running Development API on port 5000 used an older DLL without the generation route. The shared Development database remained read-only and its background workers were left undisturbed. Rebuild and restart the API through the authorized deployment workflow to activate the route. Gemini configuration was present and its protected key readable; live provider access remains unverified.
- Edge browser QA passed 1/1 with a fake Gemini service and guarded disposable Testing SQL. It covered opening the row action, generating, editing, saving, reloading and opening subtitles after creating a video. The QA host stopped and SQL confirmed the disposable database was removed.
- Practice availability now reports the reason and counts by HSK. The admin editor and import dialog clarify structured content review. The bundled 80 questions remain drafts until reviewed and published in the target environment.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/video-api-review --filter 'FullyQualifiedName~VideoSubtitleGenerationTests' --nologo -v minimal` passed 14/14 with fake HTTP. The guarded `GeneratedPracticeContentSqlTests` integration run with artifacts at `.tmp/artifacts/practice-availability-sql` passed 1/1 on disposable SQL, covering import, review, publication, counts and grading.
- From Fontend, `bun test src/tests/structured-practice-import.test.ts src/tests/sidebar-and-practice-formats.test.ts` passed 10/10 and `bun run build` passed. No live AI request or shared database write was made.
