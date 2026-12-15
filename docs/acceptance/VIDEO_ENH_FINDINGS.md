# VIDEO-ENH Findings — Interactive Video Learning

## Audit record

- Branch: `integration/zhongwenhub-consolidated`
- Source baseline: `8594de6d73d75b2416dc93885390e0649413f023`
- Owner approved this batch after P06; it may proceed without another phase transition.
- Report first completed from source inspection; implementation and QA remain in progress.
- Test database: `ZhongWenHub_Test` on `DESKTOP-CFII6FK\SQLEXPRESS`.

## Findings

| ID | Status | Finding / remediation |
|---|---|---|
| VIDEO-F01 | FIXED IN SOURCE | No persisted interactive subtitle or per-student video progress model existed. Added subtitle segments and progress entities, EF mappings, uniqueness constraints, migration, and authenticated learning-data/progress endpoints. |
| VIDEO-F02 | IN PROGRESS | Student detail now requests persisted subtitle/progress data, synchronizes captions to uploaded and YouTube playback, allows seeking by caption, toggles Pinyin/translation, resumes player position, displays linked vocabulary IDs, and offers explicit completion. Runtime checks for both source types remain outstanding. |
| VIDEO-F03 | IN PROGRESS | Progress records are keyed by student/video and restricted to the authenticated student. Position and viewed time are distinct; completion is explicit and idempotent. Need controller tests, browser refresh/re-auth checks, and SQL read-back tied to browser-generated IDs. |
| VIDEO-F04 | FIXED IN SOURCE / UNVERIFIED | Video editor now includes load/add/edit/delete/save controls and structured JSON import, backed by manager-policy protected load/replace endpoints. Browser verification and edge-case tests remain outstanding. |
| VIDEO-F05 | OPEN | Vocabulary linkage stores an optional FK to existing vocabulary, but student display currently links by ID and does not render Hanzi/Pinyin/Vietnamese from the vocabulary repository. Manager association UI is outstanding. |
| VIDEO-F06 | OPEN | Timestamp columns are currently expressed in seconds, while the owner requires persisted milliseconds. Align the contract and migration before final acceptance. |
| VIDEO-F07 | BLOCKED FROM FINAL ACCEPTANCE | Dev received an unintended EF migration due design-time configuration using `appsettings.json`; details are recorded in the acceptance tracker. Test was subsequently migrated using an explicit `--connection` override and read back successfully. Do not attempt Dev rollback without owner direction. |

## API and schema added

- `GET /api/v1/videos/{videoId}/learning-data`: authenticated access to published-video subtitles and the caller's own progress.
- `PUT /api/v1/videos/{videoId}/progress`: authenticated upsert of playback position, viewed-time delta, and explicit completion.
- `PUT /api/v1/videos/manage/{videoId}/subtitles`: content-management-policy protected atomic replace of subtitle segments.
- `video_subtitle_segments`: video/order unique index and nullable FK to existing vocabularies.
- `video_learning_progress`: unique UserId/VideoId index.
- Migration: `20261212044151_AddInteractiveVideoLearning`.

## Verification at initial source audit (superseded by runtime update below)

- Test DB read-only precheck confirmed server/database and previous migration before applying the video migration.
- Explicit EF `--connection` applied only `20261212044151_AddInteractiveVideoLearning` to `ZhongWenHub_Test`.
- SQL read-back confirmed migration history, both tables, and unique indexes on Test.
- Backend API build: PASS.
- Backend UnitTests: 545/545 PASS.
- Frontend lint: completed with pre-existing warnings; frontend tests 615/615 PASS; TypeScript and production build PASS.
- At that audit point no browser or SQL workflow evidence had been collected; see the dated runtime results below for completed YouTube and role-separated coverage.

## Remaining work after runtime update

Local uploaded-video playback and broader browser/device coverage remain unverified. VIDEO-ENH is not a final pass.

## Runtime acceptance update — 2026-12-12

- The Test DB preflight passed before browser work; manager and student used separate authenticated browser contexts. No Dev or production writes were made.
- The manager UI imported/saved millisecond subtitles, reloaded the editor and verified start/end, Chinese, Pinyin, Vietnamese and vocabulary association fields, edited and saved the end time, and confirmed Published state. The student library opened the exact fixture, loaded the persisted subtitle, used the real YouTube iframe controls and subtitle seeking, toggled Pinyin/translation, followed the linked vocabulary to its detail, and resumed after browser refresh and logout/re-login. Mark-complete persisted and stayed complete after refresh.
- SQL read-back for video `8D130501-15C0-4DD0-847D-04345830F81F` showed Published status, segment 1250–2410 ms with `你好`, `Nǐ hǎo`, `Xin chào`, and vocabulary FK `2872C539-0E38-4002-9C66-810F29AE9E4C`. Student `38D2FBF1-6CA2-4A95-B9C4-7D6CAD08F569` had a progress row with `IsCompleted=1` and viewed time recorded. A second fresh-fixture run on `E3114BE3-A84F-41E9-B4D8-31548B775FDB` read back `PositionSeconds=1.25`, `ViewedSeconds=2.5`, `IsCompleted=1` for the same student, confirming completion retained the resumed playback position.
- `bunx playwright test e2e/video-enh-real-workflow.spec.ts --project=desktop-1440 --workers=1` passed 1/1 on both the initial and fresh-fixture completed workflows. The run asserts real UI interactions and reload/re-login persistence; SQL read-back supplements those UI steps.
- Uploaded/local video playback was not exercised because the isolated DB has no suitable local media fixture and the content UI has no local upload path. Physical device/browser variations and other videos remain unverified. VIDEO-ENH is not a final pass.

## Uploaded HTML5 runtime remediation — 2026-12-12

- Added `Fontend/e2e/video-enh-uploaded-workflow.spec.ts`. On verified Testing runtime (`http://127.0.0.1:5000`, `ZhongWenHub_Test`) the browser-generated real WebM was uploaded through the Content Manager UI, configured, assigned persisted millisecond subtitles and a real published vocabulary FK, then opened and played by a separately authenticated Student. HTMLVideoElement `readyState`, duration, currentSrc and advancing currentTime were asserted. At 1.25 seconds the active Chinese subtitle matched; clicking it sought to 1.25 seconds. The flow refreshed, logged out/in, resumed, completed, repeated completion, checked student subtitle-write denial (403), invalid position rejection (400), and made concurrent progress writes (both 200).
- First runtime reproduction found a real React StrictMode setup/cleanup defect: the player effect removed `src` during development-mode replay and never restored it (`readyState=0`). `UploadedVideoPlayer` now reattaches the source when effect setup runs after cleanup. The complete uploaded flow then passed: `bunx playwright test e2e/video-enh-uploaded-workflow.spec.ts --project=desktop-1440` — 1/1.
- SQL read-back from `ZhongWenHub_Test` for browser-created VideoId `158E41F3-73C2-46C2-88FC-2D9976933533`, StudentId `38D2FBF1-6CA2-4A95-B9C4-7D6CAD08F569`: Published/Uploaded; subtitle 1250–2375 ms (`你好`, `Nǐ hǎo`, `Xin chào`) linked to vocabulary `2872C539-0E38-4002-9C66-810F29AE9E4C`; one progress row, `PositionSeconds=1.25`, `IsCompleted=1`. Existing earlier YouTube workflow and its read-back remain valid. Failed test retries left other QA fixtures in Test; no Test data was deleted.
- Student write authorization and invalid position were browser/API verified; second-user progress isolation, unpublished-video student denial, unauthenticated publishing, and direct invalid subtitle timestamp rejection were initially outstanding at this update. Concurrent two-request write was verified successful with Test runtime; uniqueness is also enforced by the migration index. Do not mark final acceptance.
- Database compatibility: Test contains both `20261212044151_AddInteractiveVideoLearning` and `20261212063624_UseMillisecondVideoSubtitles`; Development was previously read-only observed with the first migration and seconds-based `StartSeconds`/`EndSeconds` columns, while Test uses `StartMs`/`EndMs`. No Development changes were made in this run. Do not run the correction migration on Dev. For a separately approved synchronization: back up ZhongWenHub_Dev, select the explicit Development connection and `ASPNETCORE_ENVIRONMENT=Development`, set `ZH_ALLOW_DEVELOPMENT_MIGRATIONS=true`, verify server/database before execution, then run `dotnet ef database update 20261212063624_UseMillisecondVideoSubtitles --connection "<verified Dev connection>" --project Backend/src/Data/ZhongWenHub.Data.csproj --startup-project Backend/src/Api/ZhongWenHub.Api.csproj`; inspect converted values and history read-only afterward. The migration converts existing seconds before replacing columns; do not rerun or edit the already-applied initial migration.
- Implementation: complete for this uploaded playback defect. Automated uploaded runtime: verified. Physical device/browser matrix and owner review: pending. Final acceptance: OPEN.

## Final role-isolation and negative-case runtime update — 2026-12-12

- Extended `Fontend/e2e/video-enh-uploaded-workflow.spec.ts` and ran it successfully on both `desktop-1440` and `mobile-390` against the guarded `ZhongWenHub_Test` runtime. Each run creates its own browser-generated WebM fixture and uses Content Manager and two distinct Student accounts.
- Confirmed the second student starts without the first student's progress, creates their own position, and cannot alter the first student's completed progress. Confirmed unauthenticated learning-data read and publication change return 401, student publication change and subtitle write return 403, a malformed subtitle timestamp PUT returns 400 without replacing the saved subtitle, and the student receives 404 after the manager changes the video to Draft.
- Targeted browser commands: `bunx playwright test e2e/video-enh-uploaded-workflow.spec.ts --config=playwright.config.ts --project=desktop-1440 --workers=1` — 1/1; same command with `--project=mobile-390` — 1/1. No Dev or production writes. SQL rows are intentionally retained in Test; failed/prior QA fixtures were not deleted.
- At this update, the approved VIDEO-ENH scope had no XP requirement. The owner has now explicitly simplified the workflow: video completion records and confirms learning completion only; it must not award XP, create XP transactions, change XP balances, notify XP rewards, or trigger video-completion XP achievements/events. This is an approved business-scope decision, not a defect or missing feature. Source inspection found no video completion XP integration, XP DTO field, or XP reward message to remove; the global XP system and rewards for other learning activities remain intact. No historical XP transactions or student balances were changed.
- Regression coverage snapshots the authenticated student's `xpTotal`, completes the uploaded video in the UI, checks no XP reward notification, submits eight concurrent idempotent completion requests at the saved playback position, and checks stable completion time and unchanged `xpTotal`. Desktop and mobile uploaded-video browser runs passed. Read-only SQL after both runs recorded XP balance 320, 11 existing XP transactions, and 0 video-sourced transactions for the test Student; no historical XP rows or balances were changed.
- The Admin Usage reconciliation and diagnostic E2E added no video XP; read-only Test SQL confirms the video transaction count remains zero.
- Final browser interaction evidence is complete for upload/playback, subtitles, vocabulary link, per-user progress, completion, publication visibility and the listed negative cases. Owner review and broader physical-device/browser compatibility remain open. Development schema synchronization is a separate pending database operation; no Dev migration was run. Mark VIDEO-ENH runtime requirements VERIFIED, with final owner review still open.

## Uploaded video role authorization follow-up — 2026-12-13

- Closed the learner-endpoint role gap: both `GET /api/v1/videos/{id}/learning-data` and `PUT /api/v1/videos/{id}/progress` require `StudentAccess`.
- Targeted browser run: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5181/ZhongWenHub/ bunx playwright test e2e/video-enh-uploaded-workflow.spec.ts --project=desktop-1440 --retries=0 --reporter=list` — **1/1 PASS (57.1s)**. Global setup verified API `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`; proxy port 5181 targeted API port 5019, never the shared API port 5000. Real UI upload/playback and student progress still pass; Teacher, Admin and Content Manager each receive 403 from both learner endpoints, while Student receives 200.
- SQL read-back on the same disposable DB confirmed the created uploaded video, progress completion and stored playback position. The test intentionally leaves the video Draft at its final negative visibility check; test artifacts remain confined to the disposable DB and local ignored upload fixture.
- This closes the targeted role regression only; broader VIDEO-ENH acceptance and SYS07 role audit remain open.

## Isolated mobile regression — 2026-12-13

- Reused the guarded UI/API processes at FE `http://127.0.0.1:5181/ZhongWenHub/` → API `5019`. Playwright preflight verified `Testing`, `isTestDatabase=true`, and disposable DB `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143` before writes.
- `bunx playwright test e2e/video-enh-uploaded-workflow.spec.ts --config=playwright.config.ts --project=mobile-390 --workers=1 --retries=0 --reporter=list` — **1/1 PASS (57.6s)**. This real mobile viewport run exercised manager upload and configuration, student HTML5 playback/seek/resume/completion, per-student progress isolation, and the spec's authorization/validation negatives.
- No production, Dev, or shared database was targeted; no paid provider or external delivery was used. Runtime/browser evidence is still not a migration Up/Down/reapply test. That SQL Server migration gate remains blocked because the explicitly authorized test connection anchor is unset; no connection was guessed and no database was changed for that gate.
- VIDEO-ENH / SYS08 remains **OPEN** pending guarded migration round-trip verification, remaining issue criteria, and physical-device/owner review.

## Video subtitle migration round trip — 2026-12-15

- Added `VideoSubtitleMigrationSqlServerTests`. It creates a uniquely named disposable database on the verified SQL Server, applies the seconds schema, inserts a synthetic subtitle with 1.25–2.375 seconds, upgrades to 1250–2375 ms, rolls back and reapplies. Read-back assertions verify the timing and video relationship after each transition.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/video-migration --filter "FullyQualifiedName~VideoSubtitleMigrationSqlServerTests" --verbosity quiet` passed **1/1** with `ZHONGWENHUB_TEST_SQLSERVER_CS` set to the isolated verification anchor. The test drops only its own newly created database.
- No Dev or shared database was migrated. Physical device review and Dev schema synchronization remain outside this result.

## YouTube transcript import — 2026-12-15

- Implementation `1c1bd1a8` adds a Content Manager import of existing Chinese YouTube captions and generated Pinyin into the interactive subtitle editor. The manager reviews, adds Vietnamese, and saves through the existing workflow. The student player uses the saved segments. Existing AI generation remains available.
- The API uses a stored, validated YouTube ID, bounded subprocess output, a 45-second timeout and two concurrent imports. Only videos with a duration of 1–7200 seconds are supported. Python dependencies and deployment configuration are documented in `Backend/README.md`. Availability depends on YouTube captions and network access.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --filter FullyQualifiedName~YouTubeTranscriptImportTests` — 7/7 PASS. `bun test src/tests/video-subtitle-time.test.ts` — 4/4 PASS. Frontend `bun test src/tests`, `bun run lint`, `bun run build` and API build passed, with existing warnings.
- On a verified disposable `ZhongWenHub_MigrationVerify_1c7c4784315244c780c0a63fa0a740ef` database, `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5198/ZhongWenHub/ bunx playwright test e2e/youtube-transcript-import.spec.ts --project=desktop-1440 --workers=1` — 1/1 PASS. Separate manager and student UI sessions imported, edited, saved, reloaded and sought captions. SQL read-back confirmed 199 segments, 199 Pinyin values and the edited Vietnamese text. The test requires synthetic credentials and fixture IDs supplied through environment variables.
- Full backend test run with `TEST_SQLSERVER_CONNECTION_STRING` explicitly set to the disposable database: 655 PASS, 2 FAIL in unrelated speaking and exercise tests requiring published learning fixtures absent from the fresh database. The two failures were reproduced separately. No assertions were changed.
- **Database safety incident:** An earlier full unit-test run omitted `TEST_SQLSERVER_CONNECTION_STRING` and used the tests' `ZhongWenHub_Test` fallback. SQL integration tests can write and remove prior practice attempts for fixed test users. The extent of any shared Test changes is unknown without a baseline. Owner review is required. No cleanup or repair was attempted on the shared database. Subsequent runs explicitly targeted the disposable database. No Dev or production writes were made.
- VIDEO-ENH / SYS08 remains OPEN for broader acceptance and owner review.
