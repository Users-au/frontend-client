# Users.au Frontend Client — Development Notes

## Project Structure

```
src/
├── core/
│   ├── UsersauClient.ts   # Main OAuth client class
│   ├── pkce.ts            # PKCE helpers (Web Crypto API)
│   ├── storage.ts         # Token storage abstraction
│   └── types.ts           # Shared TypeScript types
├── vue/
│   ├── plugin.ts          # UsersauPlugin + useUsersau() composable
│   └── index.ts           # Vue entry point
├── react/
│   └── index.tsx          # UsersauProvider + useUsersau() hook
├── nextjs/
│   └── index.ts           # Next.js re-export with BFF docs
└── index.ts               # Core entry point

dist/                       # Built output (generated)
├── index.js / index.cjs
├── vue.js / vue.cjs
├── react.js / react.cjs
└── nextjs.js / nextjs.cjs
```

## Development

```bash
npm install
npm run build      # Build all bundles
npm run typecheck  # Type checking only
npm run dev        # Watch mode
```

## Publishing

Publishing to npm runs in GitHub Actions (`.github/workflows/publish.yml`)
with npm trusted publishing, so no npm token is stored anywhere:

1. Bump `version` in `package.json`, rebuild `dist`, update `CHANGELOG.md`
   and merge to `main`.
2. Create a GitHub release whose tag is `v` plus that version (for example
   `v2.4.0`). Publishing the release runs the workflow, which checks the tag
   against `package.json`, runs the tests and publishes with provenance.

To publish an existing tag again, run the workflow by hand
(**Actions → Publish to npm → Run workflow**) with the tag.

The trusted publisher on npmjs.com names this repository and `publish.yml`;
renaming the workflow file stops publishing until that setting is updated.
