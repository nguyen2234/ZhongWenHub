# Rebuild design system

Status: A00 approved / integrated at 789b91f. Admin shell only. A08-PRE consolidates support requests into the Admin operations area; no separate Support portal or staff-management interface remains active.

## Decisions
- Brand and semantic tokens: scoped to `.admin-shell`. Deep burgundy `#642638` for the seal, active navigation and emphasis, ink `#251d20`, muted text `#71666a`, paper `#f7f4f2`, line `#e7deda`. CSS variables live in `Fontend/src/management/admin/shell/admin-shell.css`.
- Typography and spacing: Inter with Arial fallback. Navigation uses 13px labels and 42px targets. Header is 84px on desktop, 72px on narrow screens. Content padding is responsive from 18px to 34px.
- Layout and navigation: a pale fixed rail with grouped Admin navigation, monogram, portal exit and collapse control. Header identifies the current section and hosts the existing portal switcher, session name and logout. A drawer and scrim serve screens below 1024px. Escape dismisses the drawer and the body locks scrolling while open.
- Component locations: `Fontend/src/management/admin/shell/AdminShell.tsx` and `admin-shell.css`. Existing Admin navigation config, portal switcher, auth service and route guard stay the functional sources.
- Style scoping: `ManagementLayout` selects the new shell only on `/management/admin` paths. Other management roles retain their existing layout. Child pages retain their existing presentation until their individual rebuild tasks.
- Visual direction: restrained editorial console with warm white surfaces and a deep burgundy accent. Dark mode is outside A00.
- Screenshots: Antigravity reported successful local desktop, tablet and mobile verification; screenshots retained locally. See REBUILD_PROGRESS.md for QA status.
