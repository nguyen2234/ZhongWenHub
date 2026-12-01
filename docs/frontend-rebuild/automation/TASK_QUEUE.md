# Remaining roles task queue

| ID | Goal / routes | Starting files | Dependencies | Acceptance / checks | Status |
|---|---|---|---|---|---|
| C01 | HSK repository `/management/content-manager/hsk-repository` | AdminHskRepositoryPage and content components/service | C00 | Responsive repository preserving handlers and states | implemented / awaiting QA |
| C02 | Curriculum `/management/content-manager/curriculum` | AdminCurriculumPage and curriculum modules | C01 | Preserve curriculum and readiness workflows | implemented / awaiting QA |
| C03 | Lesson editor `/management/content-manager/curriculum/lessons/:lessonId/edit` | lesson editor modules | C02 | Preserve validation and save flows | pending |
| C04–C10 | Grammar, question bank, exams, videos, moderation, issues, audit/quality | content modules | prior C task | Sequential role completion | pending |
| T00–T10 | Teacher workspace | teacher routes/modules | C11 | Sequential teacher rebuild | pending |
| S00–S14 | Student workspace | student routes/modules | T10 | Sequential student rebuild | pending |
| F01 | Shared auth | auth routes/modules | S14 | Login/register/recovery/onboarding | pending |
| G01 | Global integration | route coverage/shared visual files | F01 | Scoped integration checks | pending |
| C11 | Content Manager integration checkpoint | route coverage and scoped checks | C10 | Implementation-side integration verification | pending |
