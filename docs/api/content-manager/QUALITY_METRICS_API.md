# QUALITY METRICS API CONTRACT (`CM04`)

- **Endpoint:** `GET /api/v1/content/quality-metrics`
- **Authorization:** `[Authorize(Policy = PolicyConstants.ContentManagementAccess)]` (`CONTENT_MANAGER` only; `ADMIN`/`TEACHER`/`STUDENT` -> `403`, Anonymous -> `401`).
- **Query Parameters (optional):**
  - `hskLevel` (`int?`, `1..6`)
  - `contentType` (`string?`: `ALL`, `COURSE`, `LESSON`, `VOCABULARY`, `GRAMMAR`, `EXERCISE`, `EXAM`)
  - `status` (`string?`: `ALL`, `DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `ARCHIVED`)
  - `from` / `to` (`DateTime?`, UTC)
- **Response (`200 OK`, `ContentQualityMetricsDto`):**
  - Counts: `totalCourses`, `totalLessons`, `totalVocabularies`, `totalGrammarPoints`, `totalExercises`, `totalExams`, `totalContentItems`
  - Status breakdown: `publishedCount`, `draftCount`, `pendingReviewCount`, `archivedCount`
  - Quality: `incompleteCount`, `missingRequiredFieldsCount`, `invalidAnswerExercisesCount`, `qualityPassRate` (`double?`, `null` if `totalContentItems == 0`), `qualityStatus` (`"NO_DATA"` | `"READY"`), `formulaDescription`
  - Escalated Support Issues: `escalatedIssuesOpenCount`, `escalatedIssuesOverdueCount`, `escalatedIssuesResolvedCount`, `avgIssueResolutionHours`
  - `hskDistribution[]`: `{ hskLevel, totalCount, publishedCount, verifiedPercent }`
