# CONTENT MANAGER FRONTEND — CHECKPOINT

- **Backend base:** `feature/content-manager-backend-v2` @ `fb4ad0b920fe138a746eb3641e87c4959605a14e` (verified remote HEAD; requested baseline is an ancestor).
- **Frontend branch:** `redesign/cloud-content-manager-v2`.
- **Current phase:** `CM11 — Excel Import/Export UI` (COMPLETE).
- **Completed phases:** `CM08`, `CM09`, `CM10`, `CM11`.
- **CM08 delivery:** Content Manager routes require the exact `CONTENT_MANAGER` role; static navigation counts and fake create/restore moderation actions removed; publishing action now describes direct publication; Content Manager deep links resolve to Content Manager routes.
- **Checks:** frozen Bun install succeeded; lint completed with existing repository warnings; production build passed; 526 Bun tests passed (5,146 expectations); targeted Content Manager route separation tests passed.
- **CM09 delivery:** Curriculum archive calls the preserve-data endpoint; draft hard-delete calls the explicit DELETE contract and surfaces conflict guidance; ready lessons publish directly via `/status` without an Admin review step.
- **CM09 checks:** frozen Bun install succeeded; lint completed with repository warnings; production build passed; 527 Bun tests passed (5,150 expectations); curriculum archive/delete contract tests passed.
- **CM10 delivery:** Quality Metrics page and dashboard now use `/content/quality-metrics` data and filters; fake version history, restore UI, seed data and audit route removed after consumer checks; moderation display uses real update timestamps.
- **CM10 checks:** frozen Bun install succeeded; lint completed with repository warnings; production build passed; 529 Bun tests passed (5,153 expectations); quality metrics service contract tests passed.
- **CM11 delivery:** Shared Content Manager-only Excel actions support template download, .xlsx dry-run preview, SKIP/UPDATE strategy, preview rows/errors, error workbook download, one-time confirmation, result summary, and filtered or selected-ID export across the documented modules. Shared HTTP client now returns binary responses while preserving trusted-origin auth and leaving multipart boundary generation to fetch.
- **CM11 checks:** frozen Bun install succeeded; lint completed with repository warnings; production build passed; 533 Bun tests passed (5,168 expectations); Excel flow tests cover binary handling, multipart boundary, template/preview/confirm and GET/POST exports.
- **Next phase:** `CM12 — Frontend Regression & Responsive QA`.
- **Runtime integration:** not yet assessed; no live Backend QA has been performed.
- **Scope:** Frontend, Frontend tests, this checkpoint, and final QA handover only. No Backend or database changes.
