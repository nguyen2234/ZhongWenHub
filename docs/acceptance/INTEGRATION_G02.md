# Integration acceptance — G02

## Codex Local checkpoint (2026-12-13)

- Fresh disposable `ZhongWenHub_MigrationVerify_*` Debug run, ordinary suite filter (`Category!=VietQrE2ESeed`): **140 passed, 16 failed, 0 skipped / 156**, elapsed **1:43**. This is implementation/QA progress, not acceptance. Failures still include missing HSK corpus/approval fixtures (e.g. hanzi 0/1,940; vocab 151/<300; curriculum 2/<35; grammar 2/<461), question-bank assertions requiring richer representative content, and environment-specific tests. No test assertion or content approval was weakened to obtain a pass.
- Harness defects fixed in this batch: isolated `MigrationVerify_*` names are now recognized through `DatabaseSafetyGuard` in the environment endpoint and three SQL test guards; the VietQR migration test accepts an authorized isolated anchor; RF07 locates its read-only preflight SQL by walking repository ancestors (works with `--artifacts-path`); T03 reflects the actual free-enrollment contract and checks duplicate prevention plus atomic class membership instead of expecting a manual approval on an auto-approved enrollment.
- Targeted RF07 and VietQR migration checks passed in the three-test filter. T03 first exposed that free enrollment failed to generate/lock the linked class schedule; the shared schedule-generation logic now runs for both free enrollment and manual approval. Re-run on the provisioned isolated suite DB passed **1/1** in 5 seconds, including duplicate enrollment rejection, active membership, and confirmed schedule.
- Remaining current failures include legacy curriculum publish-state expectations, missing representative vocabulary/question data, and VietQR verification requiring a known anchor where applicable. Full list is in the test output from the run; no clean-suite verdict is claimed. Release configuration was not used because the installed ImageSharp package requires a license; Debug was used without bypassing that requirement.
- Earlier baseline/current runs below are preserved as historical evidence; the checkpoint above is the newest run.

Baseline: 23 failures from local failures.txt. Current run: 118 passed, 5 failed, 0 skipped, 123 total on a disposable SQL Server database restored from the isolated demo database. The datasets differ; a current PASS does not prove the earlier empty-database fixture is fully representative.

| Baseline test | Current outcome |
| --- | --- |
| Hsk30DataAndSecurityIntegrationTests.GrammarPoints_QualityAudit_NoCodeInTitlesOrFormulas | Passed |
| Hsk1ImportIntegrationTests.ImportHsk1_FullWorkflow_MeetsAllAcceptanceCriteria | Passed |
| VietQrReconciliationE2ESeedTests.SeedReconciliationOrders_ForRealBackendPlaywrightRun | Failed |
| Hsk30DataAndSecurityIntegrationTests.Student_CannotAccessPublishedChildExerciseOfDraftLesson_And_LessonDetailReturnsCourseHskLevel | Passed |
| QuestionBankIntegrationTests.PracticeSession_DoesNotLeakAnswers_GradesServerSide_AndEnforcesXpIdempotency | Passed |
| QuestionBankIntegrationTests.Practice_RecommendationsAndTypeFilter_ReturnRealPublishedCountsAndStrictFormats | Passed |
| LearningIntegrationTests.CompleteLesson_WhenLegacyLes1AndCanonicalGuidCoexist_MergesWithoutDuplicateKeyFailure | Passed |
| Hsk30DataAndSecurityIntegrationTests.Vocabularies_QualityAudit_NoSurnameOrDebrisTraps | Failed |
| Hsk30DataAndSecurityIntegrationTests.Hanzi_DatabaseIntegrity_DifferentiatesUniqueCharactersFromLevelRequirements | Passed |
| VocabularyDeduplicationIntegrationTests.GetVocabularies_DistinctSenseHomographs_PreservedSeparately | Passed |
| LearningIntegrationTests.UserIsolation_ProgressDoesNotLeakBetweenStudents | Passed |
| Hsk30DataAndSecurityIntegrationTests.Curriculum_QualityAudit_LegacyLessonPreserved | Passed |
| QuestionBankIntegrationTests.PaginationAndQueryPerformance_MaintainsLowLatencyOver5500IsolatedRecords | Passed |
| Hsk30DataAndSecurityIntegrationTests.Hanzi_FullMetadata_HasPinyinSinoVietnameseRadicalAndStrokeCount | Passed |
| LearningIntegrationTests.UpdateLessonStepAndComplete_PersistsInDatabaseAndIsIdempotent | Passed |
| VocabularyDeduplicationIntegrationTests.GetVocabularies_MultiLessonWords_AppearOnceAndInEachLinkedLesson | Passed |
| Hsk2ReviewWorkflowIntegrationTests.Characters_QueryAndEditMetadata_ContentManagerAllowed_StudentForbidden | Passed |
| QuestionBankIntegrationTests.BulkAdministrativeApproval_PreservesDraftAndHumanReviewState_AndBlocksPublishAndStudentAccess | Failed |
| LearningIntegrationTests.LegacyProgressCompatibility_WithLes1AndGuid_HandlesBothGracefullyWithoutCrash | Passed |
| QuestionBankIntegrationTests.Phase2_PublishGate_AntiRepeat_Analytics_And_ReportQuestion_WorkEndToEnd | Passed |
| LearningIntegrationTests.ConcurrentProgressUpdates_HandlesParallelRequestsWithoutDeadlockOrDuplicateXp | Passed |
| VocabularyDeduplicationIntegrationTests.GetVocabularies_Hsk1_BaAppearsOnceWithLessonInfo | Passed |
| Hsk30DataAndSecurityIntegrationTests.Curriculum_FullStructure_IntegratesLessonsVocabulariesGrammarAndExercises | Passed |

Current failures:

- `SeedReconciliationOrders_ForRealBackendPlaywrightRun`: explicitly requires a unique `VIETQR_E2E_RUN_ID`; this is an E2E seeder, and no browser run was initiated.
- `Vocabularies_QualityAudit_NoSurnameOrDebrisTraps`: restored data includes 东方 with surname-related meaning. The audit currently scans archived as well as active entries; resolution requires deciding the intended dataset scope without hiding real defects.
- `BulkAdministrativeApproval_PreservesDraftAndHumanReviewState_AndBlocksPublishAndStudentAccess`: hard-coded snapshot expects zero unapproved items; restored fixture contains 11. The same test applies bulk changes, so isolation and expected counts require correction.
- `Chat_WithJwt_AndMissingGeminiApiKey_Returns503WithoutFakeAnswer`: nulling an environment variable does not necessarily remove configured provider credentials inherited by the restored database or host; request returned 200, not expected 503. Do not infer the credential value.
- `SupportLifecycle_Concurrency_Privacy_Attachments_KbTemplates_AndAi_WorkEndToEnd`: expects AI verification pending, but configured provider returned status OK. Fixture provider configuration needs deterministic isolation.

The initial empty fixture failed to seed after EnsureCreated because it attempted migrations again; the fixture fix and real HSK data restoration resolved many symptoms. Duplicate HSK import fixtures and the student progress isolation assertion were also corrected. TRX and original failure log remain local under .tmp/test-results.

## C01 execution update — 2026-12-10

- Isolated DB used: `ZhongWenHub_Clean_0123456789abcdef0123456789abcdef` on local SQLEXPRESS. No writes were made to `ZhongWenHub_Dev`. The only available backup was a direct `ZhongWenHub_Dev` backup; it was not restored because it may contain user data or provider credentials. The clean fixture seeded only 151 HSK1 vocabularies, 2 grammar points, and no representative question bank/HSK2–4 data.
- Targeted checks: VietQR seeder passed with unique `VIETQR_E2E_RUN_ID=C01TEST20261210`; Gemini missing-configuration endpoint passed (503 and no fake response using a deterministic test provider); Support lifecycle passed with the same deterministic unavailable-provider behavior; bulk approval passed after removing global nonzero-count assumptions and continuing to verify the newly created item's draft, administrative approval, human-review, publish-gate, and student-access state. The targeted bulk test is 1/1 PASS after the correction.
- HSK vocabulary quality audit remains unverified: it fails its dataset precondition (`expected at least 300`, found 151) before reaching the surname/debris assertions. The repository's HSK3 staging record for 东方 gives the sense “phương Đông”; this does not identify the failing archived row from the earlier restored fixture. No archived rows were excluded and no unsupported data repair was made.
- Full ordinary suite command: `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj -c Release --filter "Category!=VietQrE2ESeed"`. Result: 108 passed, 14 failed, 0 skipped, 122 total. Failures are consistent with missing restored demo data (HSK2–4/curriculum/hanzi/question bank), including the vocabulary audit; they do not establish a clean full integration pass. TRX: `Backend/tests/ZhongWenHub.IntegrationTests/TestResults/C01-full-integration.trx`.
- C01 remains incomplete: obtain/build a sanitized, reproducible integration fixture from approved staging datasets, then resolve and rerun the 东方 audit and full suite. The C01 implementation is recorded at commit `f5147ae`; it did not close C01 acceptance.

## C01.1 H01 execution — 2026-12-11

- Fetched `origin/integration/zhongwenhub-consolidated` and fast-forwarded the working branch from `f5147ae` to `c38c4c0` before this work. No worktree was created. The pre-existing `.tmp/` directory was left untouched.
- Source inspection: `data/hsk20/staging/hsk20_vocabulary_standard.json` contains 1,200 entries (HSK1 150, HSK2 150, HSK3 299, HSK4 601); `hsk20_grammar_standard.json` has 311 points; `hsk20_curriculum_mapping_70_lessons.json` maps 70 lessons. These are staging sources, not a complete H01 corpus. HSK30 files include review manifests and exercise/vocabulary staging, but the reviewed source manifests still require human sign-off. Existing import scripts in `scripts/hsk30` and `scripts/hsk20` target the fixed `ZhongWenHub_Test` database and are not a safe isolated bootstrap entry point as written. `scripts/hsk30/db_safety_guard.py` also explicitly permits only that fixed DB.
- `data` contains no tracked hanzi/character corpus file. The only question bank source found is `data/question-bank/inanskr_hsk4_normalized.json` (HSK4 only); it does not supply approved/published HSK1 practice questions. `data/hsk20/staging/pre_import_test_db_snapshot.json` is a historical database snapshot, not an authoritative staging source for reconstructing missing character metadata, publish state, or curriculum links, so it was not imported. No learning content was fabricated and no approval/review state was bypassed.
- Safe fixture change: `CustomWebApplicationFactory` now applies the real EF migration chain (`MigrateAsync`) before its existing integration authentication/demo fixture seed. The factory uses the test connection override and its database safety guard. Targeted command `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj -c Release --filter 'FullyQualifiedName~Hsk1ImportIntegrationTests.ImportHsk1_FullWorkflow_MeetsAllAcceptanceCriteria'` passed 1/1 on a disposable `ZhongWenHub_Clean_<GUID>` database. The database was dropped afterwards.
- Targeted 14-failure run used the same integration project with a filter for the 14 failing test names and a newly generated `ZhongWenHub_Clean_<GUID>` SQL Server database. Result: 0 passed, 14 failed, 0 skipped. Failures: `GetVocabularies_MultiLessonWords_AppearOnceAndInEachLinkedLesson` (empty result); `Curriculum_QualityAudit_LegacyLessonPreserved` (expected PUBLISHED, got DRAFT); `GetVocabularies_DistinctSenseHomographs_PreservedSeparately` (expected 2, got 0); `Curriculum_FullStructure_IntegratesLessonsVocabulariesGrammarAndExercises` (2 units vs minimum 35); `Phase2_PublishGate_AntiRepeat_Analytics_And_ReportQuestion_WorkEndToEnd` (assertion at line 511); `GrammarPoints_QualityAudit_NoCodeInTitlesOrFormulas` (2 vs minimum 461); `PracticeSession_DoesNotLeakAnswers_GradesServerSide_AndEnforcesXpIdempotency` (assertion at line 286); `Hanzi_DatabaseIntegrity_DifferentiatesUniqueCharactersFromLevelRequirements` (0 vs 1,940); `GetVocabularies_Hsk1_BaAppearsOnceWithLessonInfo` (empty result); `Practice_RecommendationsAndTypeFilter_ReturnRealPublishedCountsAndStrictFormats` (assertion at line 675); `Characters_QueryAndEditMetadata_ContentManagerAllowed_StudentForbidden` (no character row); `Vocabularies_QualityAudit_NoSurnameOrDebrisTraps` (151 vs minimum 300); `Hanzi_FullMetadata_HasPinyinSinoVietnameseRadicalAndStrokeCount` (0 vs 1,940); and `Pagination_Hsk1_TotalItemsMatchesUniqueIdsAcrossPages` (151 vs expected 150).
- Full ordinary integration command: `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj -c Release --filter 'Category!=VietQrE2ESeed' --logger 'console;verbosity=minimal'`, on a fresh disposable SQL Server DB. Result: 108 passed, 14 failed, 0 skipped, 122 total. The same 14 tests listed above failed. The DB was dropped afterwards. The isolated Hsk1 migration/workflow check passed separately as stated above; the VietQR E2E seeder remains a separate test and was not included in ordinary integration.
- H01 is **blocked by missing approved source content**, not accepted: this repository does not contain the 1,940-character metadata corpus required by the hanzi tests, and it lacks the HSK1–4 curriculum/exercise/question-bank sources and review state needed to meet the integration preconditions reproducibly. The available HSK20 dataset does not meet those counts, and the HSK30 manifests are not evidence of approval to publish or import their pending content. The clean fixture currently yields 151 HSK1 vocabularies and 2 grammar points; the 14 failures were not hidden by changing assertions. H01 bootstrap-twice/idempotency and full academic-corpus checks remain unverified. H02 was not executed because the active user instruction limited this run to H01.

## SYS06 targeted follow-up — 2026-12-13

- On disposable SQL Server database `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`, targeted `Hsk1ImportIntegrationTests.ImportHsk1_FullWorkflow_MeetsAllAcceptanceCriteria` passed **1/1**. The workflow asserts the 300-row HSK1 import and idempotent re-import (zero additional inserts); it changes only HSK 3.0 import rows in this disposable database.
- This targeted import pass does not close SYS06/H01: approved complete academic source corpus and the remaining representative corpus acceptance checks are still missing, as detailed above.

## Targeted fixture isolation — 2026-12-15

- Bulk administrative approval previously operated on the entire shared fixture while deleting only its own question. The original test now runs in a newly created `ZhongWenHub_MigrationVerify_<guid>` database, with `DB_NAME()` verified and guarded teardown. Its approval, publication and student-access assertions remain in place.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/bulk-isolated --filter 'FullyQualifiedName~BulkAdministrativeApproval_PreservesDraftAndHumanReviewState_AndBlocksPublishAndStudentAccess' --verbosity quiet` passed 1/1.
- The original missing-provider chat and support lifecycle test methods also passed when invoked by a temporary probe on a separate guarded fresh database. The probe was removed after verification, so this was one probe result covering two method calls. Both original tests use `MissingConfigurationAIProvider`.
- Complete approved HSK corpus remains unavailable. The ordinary full integration suite was not rerun and SYS06 remains open. The historical 14 failures remain recorded above.
