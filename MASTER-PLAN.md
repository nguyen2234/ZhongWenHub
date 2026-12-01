# ZhongWenHub Master Plan

Codex-first execution plan. The current task only establishes this plan and its runner. Full execution requires an explicit `START`.

## Phases

- P00 Full-stack audit and functionality matrix
- P01 Cleanup of retired standalone practice modules
- P02 Vocabulary and flashcards
- P03 Frontend, backend, SQL, authentication, authorization, validation and error handling stability
- P04 VIP subscriptions and entitlements
- P05 Teaching packages
- P06 Classrooms and assignments
- P07 Support reporting
- P08 Notifications
- P09 AI and practice integrations
- P10 Management and dashboards
- P11 UI and responsive behavior
- P12 Final acceptance and regression verification

Dependencies are sequential: P00 precedes all other phases, and P12 follows the completed implementation phases. Each phase requires scoped tests, an independent read-only review, evidence for acceptance criteria, and a checkpoint in `PROGRESS.md`.

## Stop conditions

Stop on an unverified database boundary, data-loss risk, repeated provider or quota failure, two unresolved review rounds, or a required product decision. Never write `ZhongWenHub_Dev`, commit, push or merge automatically.
