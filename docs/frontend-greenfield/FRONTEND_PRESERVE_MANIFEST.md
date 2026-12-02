# Frontend Preserve Manifest

## Preserved (Business Logic, Infrastructure & Contracts)
- `Fontend/package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`
- `Fontend/src/core/api/*` (`http-client.ts`, API types)
- `Fontend/src/types/*` (`roles.ts`, `index.ts`)
- `Fontend/src/features/*/services/*`, `hooks/*`, `context/*`, `types/*`
- `Fontend/src/management/*/services/*`, `types/*`, `config/*`
- `Fontend/src/app/router/*` (`App.tsx`, `auth.routes.tsx`, `student.routes.tsx`, `management.routes.tsx`)
- `Fontend/src/tests/*` (522 unit tests; presentation-coupled tests noted for update)

## Replaced with Clean Greenfield Placeholders
- Legacy CSS (`*.css` in `features/`, `management/`, `layouts/`, `design-system/`)
- Legacy Page & Layout UIs (replaced with minimal `<GreenfieldPlaceholder />` components preserving route contracts)
