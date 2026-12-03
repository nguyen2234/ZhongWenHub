# Content Manager Frontend QA Handover

**Branch:** `redesign/cloud-content-manager-v2`  
**Base:** `feature/content-manager-backend-v2` at `fb4ad0b920fe138a746eb3641e87c4959605a14e` (verified remote HEAD; included in branch ancestry)

## Scope delivered

- **CM08:** Content Manager role boundary, route/navigation separation, direct self-publishing behavior, removal of mock create/restore flows.
- **CM09:** curriculum archive, archive-safe content retention, explicit draft deletion, direct publication of ready lessons.
- **CM10:** real Quality Metrics API, filters and empty-state handling; deleted unused simulated version history/restore UI and audit route.
- **CM11:** documented Excel template, preview, duplicate strategy (SKIP/UPDATE), one-time confirmation, row errors/error workbook, import result, filtered and selected-ID export.
- **CM12:** regression fixes, scoped burgundy theme, queue loading/error/retry states, action error feedback, mobile header and dashboard action sizing.

## Verification

| Check | Result |
|---|---|
| Frozen dependency install | PASS — Bun 1.4.5, no lockfile changes |
| Lint | PASS — existing repository warnings remain |
| TypeScript + production build | PASS — existing chunk-size and ineffective dynamic import warnings remain |
| Bun test suite | PASS — 534 tests, 5,169 assertions |
| `git diff --check` | PASS |
| Chromium fixture smoke | Executed at 375, 768 and 1440 px for Content Manager routes; fixture-only, not a backend integration result |
| Live Backend integration | **BLOCKED / NOT VERIFIED** — backend endpoint at `127.0.0.1:5000` refused connection |

The browser fixtures are UI smoke data only. They do not establish that real Content Manager authorization, metrics mapping, workbook generation, import persistence, or export works against the backend. Horizontal tab/filter strips are intentionally scrollable; responsive screenshots were reviewed for the page viewport, not treated as failures for scrollable descendants.

## Antigravity runtime test cases

1. Sign in as a real `CONTENT_MANAGER`; verify Admin and Content Manager route/navigation separation and direct published-content transitions. Verify a non-CM receives the contractually correct 401/403 on CM-only endpoints.
2. Request Quality Metrics with no filters and with each supported filter; verify API shape, counts, percentages, empty state, loading, API error, and retry against real data.
3. For each supported Excel module: download template; preview a valid and invalid workbook; test both SKIP and UPDATE duplicates; confirm using the issued preview token once; repeat the token and verify rejection; inspect row errors and downloadable error workbook; export with filters and selected IDs.
4. Verify large workbook handling, multipart boundary, auth/CSRF behavior, and responsive interaction at 375/768/1440 using a real authenticated browser session.
5. Confirm archived curriculum remains stored, hard-delete conflicts preserve referenced data, and ready content publishes without an Admin review queue.

## Known warnings and limitations

- Lint reports pre-existing warnings in other Frontend modules; no lint errors.
- Build reports existing large bundle and ineffective dynamic import warnings.
- Real API/permission integration and browser flows backed by live data remain unverified because Cloud had no reachable backend.
- No Backend files, migrations, or database changes were made.
