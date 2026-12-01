# Remaining roles task queue

| ID | Goal / routes | Starting files | Dependencies | Acceptance / checks | Status |
|---|---|---|---|---|---|
| C01 | HSK repository `/management/content-manager/hsk-repository` | `Fontend/src/management/admin/content/pages/AdminHskRepositoryPage.tsx`, content components and service | C00 | Responsive repository UI preserving vocabulary, character, grammar, level tabs, import, drawers and real handlers; lint/build/diff check | in_progress |
| C02 | Curriculum `/management/content-manager/curriculum` | existing curriculum page/components | C01 | Rebuild curriculum workflow and states | pending |
| C03 | Lesson editor `/management/content-manager/curriculum/lessons/:lessonId/edit` | lesson editor page/components | C02 | Preserve editor validation and save flows | pending |
| C04–C10 | Grammar, question bank, exams, videos, moderation, issues, audit/quality | existing content-manager/admin content modules | prior C task | Sequential role completion | pending |
| T00–T10 | Teacher workspace | teacher routes/modules | C11 | Sequential teacher rebuild | pending |
| S00–S14 | Student workspace | student routes/modules | T10 | Sequential student rebuild | pending |
| F01 | Shared auth | auth routes/modules | S14 | Login/register/recovery/onboarding | pending |
| G01 | Global integration | route coverage/shared visual files | F01 | Scoped integration checks | pending |

Mini-prompt C01: Implement the HSK repository presentation from verified C00, read only its route/page/components/service and design references, preserve contracts/RBAC/actions, cover loading/empty/error/responsive states, run targeted checks, update progress/checkpoint, commit and push.
