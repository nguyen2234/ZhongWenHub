# Context checkpoint

- Current: S05 Student Practice implemented / awaiting independent QA.
- Branch: codex/s05-student-practice
- Remote SHA: pending push verification
- Next: S06 Mock Exams.
- Verification: bun install --frozen-lockfile pass; bun run lint pass with existing warnings; bun run build pass with warnings; bun test src/tests 522 pass, 0 fail; git diff --check pass.
- Safety: frontend only, no backend/database writes, no merge, QA pending.
