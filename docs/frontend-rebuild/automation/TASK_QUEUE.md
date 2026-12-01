# Remaining roles task queue

| ID | Goal / routes | Starting files | Dependencies | Acceptance / checks | Status |
|---|---|---|---|---|---|
| C01 | HSK repository | AdminHskRepositoryPage and content modules | C00 | Preserve handlers/states | implemented / awaiting QA |
| C02 | Curriculum | AdminCurriculumPage and curriculum modules | C01 | Preserve readiness/CRUD | implemented / awaiting QA |
| C03 | Lesson editor | AdminLessonEditorPage and lesson modules | C02 | Preserve validation/save flows | implemented / awaiting QA |
| C04 | Grammar | AdminGrammarManagementPage and grammar modules | C03 | Preserve filters, CRUD, validation and services | implemented / awaiting QA |
| C05 | Question bank | question bank modules | C04 | Preserve question CRUD and validation | implemented / awaiting QA |
| C06 | Exams | exam modules | C05 | Preserve exam workflows | implemented / awaiting QA |
| C07 | Videos | video management modules | C06 | Preserve upload/status flows | implemented / awaiting QA |
| C08 | Moderation | moderation modules | C07 | Preserve review actions | implemented / awaiting QA |
| C09 | Issues | issue modules | C08 | Preserve triage workflows | implemented / awaiting QA |
| C10 | Audit and quality | audit/quality modules | C09 | Preserve metrics/history | implemented / awaiting QA |
| C11 | Content Manager integration checkpoint | route coverage and scoped checks | C10 | Implementation-side integration verification | implemented / awaiting QA |
| T00–T10 | Teacher workspace | teacher routes/modules | C11 | Sequential teacher rebuild | implemented / awaiting QA |
| S00–S03 | Student workspace | student routes/modules | T10 | Sequential student rebuild | implemented / awaiting QA |
| S04 | Student Grammar | grammar routes/modules | S03 | Preserve filters, examples, practice and audio | implemented / awaiting QA |
| S05 | Student Practice | practice routes/modules | S04 | Preserve exercise formats, filters and sessions | implemented / awaiting QA |
| S06 | Student Mock Exams | mock exam routes/modules | S05 | Preserve exam loading, timer, questions and results | implemented / awaiting QA |
| S07 | Student Games | games routes/modules | S06 | Preserve game interactions, timers, streaks and results | implemented / awaiting QA |
| S08 | Student Videos | video routes/modules | S07 | Preserve search, filters, playback and detail flows | implemented / awaiting QA |
| S09 | Student Classes & Packages | classes/package routes/modules | S08 | Preserve enrollment, calendar and package service flows | implemented / awaiting QA |
| S10 | Student Homework | homework routes/modules | S09 | Preserve filters, detail, runner, submission and results | implemented / awaiting QA |
| S11 | Student AI Tutor & Learning | AI routes/modules | S10 | Preserve tutor, generator, live, grading and analytics workflows | implemented / awaiting QA |
| S12 | Learning Results & Achievements | results, progress, leaderboard, achievements | S11 | Learning outcomes and recognition workspace | implemented / awaiting QA |
| S13 | Subscription, Support, Profile & Settings | student account routes | S12 | Student account and support workspace | implemented / awaiting QA |
| S14 | Student Integration Checkpoint | student role routes | S13 | Cross-route student regression checkpoint | implemented / awaiting QA |
| F01 | Shared auth | auth routes/modules | S14 | Login/register/recovery/onboarding visual layer and contracts | implemented / awaiting QA |
| G01 | Global integration | route coverage/shared visual files | F01 | Scoped integration checks, route audit and regression verification | implemented / awaiting QA |
