# ZhongWenHub Workspace & Dual-Agent Contract

## 1. Báo cáo & Tạo file Markdown
- **KHÔNG tự động tạo file `.md` báo cáo / tổng kết sau mỗi nhiệm vụ** trong `docs/` hay thư mục gốc, trừ khi người dùng yêu cầu tường minh tạo tài liệu.
- Trình bày kết quả, phân tích và kiểm chứng trực tiếp trong nội dung trả lời chat.

## 2. Tối ưu Ngữ cảnh & Loại trừ Tìm kiếm
- Không quét hoặc đọc hàng loạt các thư mục build, tạm, backup và tài liệu lịch sử khi đang làm việc trên tính năng hiện tại:
  - `node_modules/`, `**/bin/`, `**/obj/`, `Fontend/dist/`, `resources/`, `backups/`, `*.bak`, `*.sql`
  - `Fontend/scratch/`, `Fontend/test-results/`, `Fontend/playwright-report/`, `test-results/`
  - `Fontend/screenshots/`, `Fontend/e2e/screenshots/`
  - `docs/hsk30/`, `scripts/hsk30/`, `data/hsk30/` (chỉ mở khi nhiệm vụ yêu cầu đối chiếu lịch sử HSK 3.0)
- Các file Backend lớn (`ContentService.cs`, `QuestionBankService.cs`, `AdminUserService.cs`, `LearningService.cs`, `ContentController.cs`): luôn tìm vị trí hàm trước và đọc theo `StartLine`/`EndLine` hẹp.
- Chú ý chính tả tên thư mục Frontend trong repo là `Fontend/` (không phải `Frontend/`).

## 3. An toàn Database & Kiểm chứng chuẩn
- **`ZhongWenHub_Dev`: chỉ đọc (Zero-Write).** Không bao giờ chạy integration test, Playwright E2E, auto-migration, seed dữ liệu, truncate, drop hoặc ghi dữ liệu phát triển/production lên `ZhongWenHub_Dev`.
- Integration test (`Backend/tests/ZhongWenHub.IntegrationTests`) và Playwright E2E chỉ được phép chạy trên `ZhongWenHub_Test`, `ZhongWenHub_FreshTest` hoặc disposable DB `ZhongWenHub_Clean_{GUID}`.
- Không commit/push khi chưa được người dùng xác nhận.
- Kiểm tra nhanh Frontend: `cd Fontend && bun run lint && bun test src/tests`
- Kiểm tra nhanh Backend:
  - Unit: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj`
  - Integration (isolated): `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj` (trên `ZhongWenHub_Test`)

## 4. Lightweight Dual-Agent Workflow (Antigravity + Codex CLI)
- **AntiGravity (Single Writer)**: Main Agent, Orchestrator, Implementation Developer, Test Executor, Progress Manager. Thực hiện toàn bộ code, sửa lỗi và chạy test.
- **Codex Local CLI (`gpt-6.1-sol`, `read-only` sandbox)**: Technical Advisor, Planner, Debugger và Independent Reviewer qua `scripts/agents/codex-plan.ps1` (`-Mode plan|debug`) và `scripts/agents/codex-review.ps1`. Không sửa mã nguồn; không dùng Codex MCP Server.
- **Cấu hình & Provider**: Dùng nguyên `~/.codex/config.toml` (API provider/key hiện có, không chuyển về ChatGPT quota). Reasoning mặc định `high`, nâng `xhigh` cho final review, security hoặc lỗi phức tạp.
- **MCP Global**: Tái sử dụng `serena`, `context7`, `microsoft-learn`, `playwright`, `chrome_devtools`; không cài đặt lại hay tạo MCP trùng lặp.
- **Tối ưu token & Vòng lặp**: Review theo nhóm chức năng hoặc cuối Phase (mặc định 1 vòng, tối đa 2 vòng nếu có finding nghiêm trọng); bao gồm staged, unstaged và untracked files thuộc phạm vi; không cắt cứng diff ở 60.000 ký tự.
- **An toàn tối thiểu**: `ZhongWenHub_Dev` luôn zero-write; không thao tác trên `Study_AI`; không tự commit/push/merge; không dùng mock data thay thế nghiệp vụ thật.


## 5. Scoped Codex Cloud frontend rebuild (redesign/vibe-coding only)
When user explicitly asks Codex Cloud to implement a rebuild feature ID, Codex Cloud is authorized as implementation writer for that feature only, notwithstanding the local CLI/Antigravity split above. Local Codex CLI and unrelated tasks retain existing rules. Do not delegate the requested Cloud implementation. Read docs/frontend-rebuild/REBUILD_ROADMAP.md (relevant feature row only), DESIGN_SYSTEM.md, REBUILD_PROGRESS.md and Fontend/.agents/skills/ui-ux/SKILL.md (just build it) with needed references. Admin first; one feature per task; create a fresh visual layer with deep burgundy, preserve business logic, API, routes, RBAC and other roles. No brief/wireframe approval unless user asks. Stop after feature implementation and lightweight handoff checks. Antigravity owns full local QA, browser verification, screenshots, backend/RBAC and regression checks; the user approves each feature before integration. Do not repeat full test suites in Cloud by default. Hand off on a separate codex/<feature>-<slug> branch when explicitly authorized; if PR creation is forbidden, provide the branch and commit SHA. Never merge before approval. User explicitly authorizes maintaining those three context documents; no extra report files. No automatic commit/push/merge. Database safety and other rules remain unchanged.
