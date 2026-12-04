# `@zephren/common-tcg`

Game-agnostic TCG types, domain utilities, CLI art scripts, 3D/2D card and booster pack rendering infrastructure, API client, account/auth UI, and reusable player/admin views.

## Subpath Exports

- `@zephren/common-tcg` — Core generic types, deck validation, pack rolling, and finish helpers (pure TypeScript; server-safe with zero React/Three.js/DOM/CSS imports).
- `@zephren/common-tcg/api` — `createTcgApiClient` factory, `TcgApiError`, and room session storage helpers.
- `@zephren/common-tcg/shaders` — Holo shader definitions (`HOLO_SHADERS`, `HOLO_SHADER_LIST`, `HOLO_MASK_OPTIONS`, `getHoloMaskUniformValue`).
- `@zephren/common-tcg/ui` — `TcgUiProvider`, `TcgAppProvider`, `AccountProvider`, 2D/3D card & pack renderers, filter engine, stats helpers, components, and reusable player/admin views.
- `@zephren/common-tcg/scripts` — Programmatic `optimizeCardArt` and `listMissingArt` helpers.
- `@zephren/common-tcg/styles.css` — Bundled component and view styles.

## CLI Binaries

- `tcg-optimize-art --cards-dir <path> [--width <px>] [--quality <1-100>] [--force]`
- `tcg-missing-art --cards-dir <path> [count|all]`

## Development & Publishing

```bash
bun run typecheck
bun run test
bun run build
bun publish
```
