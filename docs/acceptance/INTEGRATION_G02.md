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
