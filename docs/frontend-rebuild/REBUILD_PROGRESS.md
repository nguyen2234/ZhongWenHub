# Frontend rebuild progress

Branch: codex/g01-global-integration-completion
Current phase: Global Integration
Next feature: Independent QA review
Status: G01 implementation complete — awaiting independent QA

| Feature | Status | Evidence / limitations |
|---|---|---|
| C01 | implemented / awaiting QA | HSK repository visual layer; contracts preserved. |
| C02 | implemented / awaiting QA | Curriculum visual layer; readiness and CRUD preserved. |
| C03 | implemented / awaiting QA | Lesson editor studio; validation/save/publish flows preserved. Checks: lint pass with warnings, build pass with warnings, 522/522 unit tests pass. |
| C04 | implemented / awaiting QA | Grammar management visual layer; filters, CRUD, drawers and services preserved; lint/build/tests pass (522/522). |
| C05–C11 | pending | Continue sequentially. |
| T00–T10 | pending | Deferred until Content Manager completes. |
| S00 | implemented / awaiting QA | Student foundation and learning-first dashboard visual layer. Checks: lint/build pass with existing warnings, 522/522 unit tests pass. |
| S01 | implemented / awaiting QA | Learning Path mode navigation and responsive learning-path visual layer; personalized, HSK and beginner flows preserved. Checks: lint/build pass with existing warnings, 522/522 unit tests pass. |
| S02 | implemented / awaiting QA | Lesson player receives focused learning canvas and responsive focus states; lesson loading, progress, completion and navigation contracts preserved. Checks: lint/build pass with existing warnings, 522/522 unit tests pass. |
| S03 | implemented / awaiting QA | Vocabulary workspace receives responsive learning-focused visual layer; review and navigation contracts preserved. Checks: build pass, 522/522 unit tests pass, diff check pass. |
| S04 | implemented / awaiting QA | Grammar library receives keyboard focus states and corrected responsive header alignment; filters, examples, audio and practice contracts preserved. Checks: lint/build pass with existing warnings, 522/522 unit tests pass, diff check pass. |
| S05 | implemented / awaiting QA | Practice center receives corrected responsive header alignment and keyboard focus states; exercise formats, filters and session workflows preserved. Checks: pending final verification. |
| S06 | implemented / awaiting QA | Mock exam page receives scoped responsive learning layout and focus-visible states; real exam loading, timer, questions and result flows preserved. Checks: pending final verification. |
| S07 | implemented / awaiting QA | Games page receives scoped responsive learning shell and keyboard focus states; matching, streak, timer and result workflows preserved. Checks: pending final verification. |
| S08 | implemented / awaiting QA | Video library receives scoped responsive shell and keyboard focus states; search, filters, playback and detail navigation preserved. Checks: lint pass, build pass after JSX correction, 522/522 unit tests pass, diff check pass. |
| S09 | implemented / awaiting QA | Student classes and teaching packages receive shared responsive shell and keyboard focus states; enrollment, calendar, homework and package service flows preserved. Checks: pending final verification. |
| S10 | implemented / awaiting QA | Homework list receives scoped responsive shell and keyboard focus states; assignment filters, detail, runner, submission and result flows preserved. Checks: pending final verification. |
| S11 | implemented / awaiting QA | Student AI workspace receives scoped responsive shell and keyboard focus states; tutor, exercise generator and competency workflows preserved. Checks: pending final verification. |
| S12 | implemented / awaiting QA | Results, progress, leaderboard and achievements receive shared responsive focus states while preserving learning state and route logic. Checks: lint, build, 522 tests, diff check passed. |
| S13–S14 | implemented / awaiting QA | Student account and integration checkpoints complete. |
| F01 | implemented / awaiting QA | Auth experience layer added for split layout, onboarding, responsive states and focus treatment; auth contracts preserved. |
| G01 | implemented / awaiting QA | Route and shared-style audit completed; lint/build/tests/diff checks pass. |

QA remains independent and pending.

## Final completion

- F01 visual implementation commit: `8de4989bf0ac1e3ea55e512074cb4517eb3626cc`.
- G01 completion branch pushed as `codex/g01-global-integration-completion`.
- Integration checks: lint, build, 522 tests passed, 0 failed, and `git diff --check` passed.
- Coverage classification: prior role modules remain mixed FULL/PARTIAL/STYLE layers; independent QA should review routes and visual depth before release approval.

## C05 — Question Bank
- Implemented scoped burgundy/editorial presentation on AdminExerciseBankPage.
- Preserved question CRUD, validation, filters, pagination, review, import, generation and service contracts.
- Verification: lint/build successful with existing warnings; 522 tests passed, 0 failed.
- Status: implemented / awaiting QA. Next C06.

- C10 integrated with C00-C09; C11 implementation-side checkpoint complete on 2026-12-02. Lint/build/tests pass with known warnings; awaiting independent QA.

