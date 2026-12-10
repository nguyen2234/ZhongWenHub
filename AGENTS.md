# ZhongWenHub — Acceptance Workspace Rules

## Workspace and Git
- Work only in `D:\ZhongWenHub`; do not create worktrees or clones.
- Use the current feature/integration branch for changes. Do not merge into `main` unless the user explicitly asks.
- Preserve unrelated user changes. Commit and push completed acceptance regions when the region is verified.

## Acceptance sequence
- Execute one QA region at a time: QA00 environment, QA09 rules, QA01 frontend, QA02 backend, QA03 SQL, QA04 admin, QA05 content manager, QA06 teacher, QA07 student, QA08 AI/wallet/VietQR, QA10 cross-role E2E.
- For each region: audit, findings, decision, fix, test, regression, commit, push, then continue.
- Prefer practical, stable demo behavior. Remove obsolete blockers and unnecessary workflow friction after verifying dependencies. Do not use mock data or fake success responses.

## Database and security
- `ZhongWenHub_Dev` and production databases are zero-write during testing.
- Run migrations, seed, integration tests, and E2E only against isolated test/disposable databases such as `ZhongWenHub_Test`.
- Preserve authentication, authorization, transaction integrity, secrets, and API keys. Never commit `.env`, credentials, or secrets.

## Required checks
- Frontend: `cd Fontend && bun run lint && bun run build && bun test src/tests`.
- Backend: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj`.
- Run integration/E2E only with an explicitly isolated test database.

## Brand
- Keep ZhongWenHub Light & Friendly Burgundy identity: primary `#641C2B`, primary dark `#48121E`, secondary `#863447`, accent `#F7EDF0`, app background `#FAF9F7`, surface `#FFFFFF`, text `#292527`, muted `#777176`, border `#E8E2E4`.
- Do not use bright red `#E60012` as a brand color or large dark blue/black backgrounds.
