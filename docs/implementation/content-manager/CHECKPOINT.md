# CONTENT MANAGER FRONTEND — CHECKPOINT

- **Backend base:** `feature/content-manager-backend-v2` @ `fb4ad0b920fe138a746eb3641e87c4959605a14e` (verified remote HEAD; requested baseline is an ancestor).
- **Frontend branch:** `redesign/cloud-content-manager-v2`.
- **Current phase:** `CM08 — RBAC, Navigation & Self-Publishing UI` (COMPLETE).
- **Completed phases:** `CM08`.
- **CM08 delivery:** Content Manager routes require the exact `CONTENT_MANAGER` role; static navigation counts and fake create/restore moderation actions removed; publishing action now describes direct publication; Content Manager deep links resolve to Content Manager routes.
- **Checks:** frozen Bun install succeeded; lint completed with existing repository warnings; production build passed; 526 Bun tests passed (5,146 expectations); targeted Content Manager route separation tests passed.
- **Next phase:** `CM09 — Curriculum Management & Archive UI`.
- **Runtime integration:** not yet assessed; no live Backend QA has been performed.
- **Scope:** Frontend, Frontend tests, this checkpoint, and final QA handover only. No Backend or database changes.
