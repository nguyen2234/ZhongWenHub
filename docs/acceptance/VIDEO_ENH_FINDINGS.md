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

## Verification so far

- Test DB read-only precheck confirmed server/database and previous migration before applying the video migration.
- Explicit EF `--connection` applied only `20261212044151_AddInteractiveVideoLearning` to `ZhongWenHub_Test`.
- SQL read-back confirmed migration history, both tables, and unique indexes on Test.
- Backend API build: PASS.
- Backend UnitTests: 545/545 PASS.
- Frontend lint: completed with pre-existing warnings; frontend tests 615/615 PASS; TypeScript and production build PASS.
- No browser workflow, manager UI CRUD/import, YouTube/uploaded playback acceptance, vocabulary UI, or student persistence/re-auth runtime evidence has been collected yet.

## Remaining work

Persist timestamps in milliseconds, render vocabulary details using the existing repository, add targeted backend/frontend tests, and execute the role-separated browser and SQL workflow using only `ZhongWenHub_Test`. VIDEO-ENH is not a final pass.
