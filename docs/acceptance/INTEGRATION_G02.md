# Integration acceptance — G02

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
- C01 remains incomplete: obtain/build a sanitized, reproducible integration fixture from approved staging datasets, then resolve and rerun the 东方 audit and full suite. No commit or push was made because the acceptance region has not passed.
