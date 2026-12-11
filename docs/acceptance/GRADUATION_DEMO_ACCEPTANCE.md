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
