# Asciarium

Community ASCII aquarium for https://asciarium.nexlein.dev: every visitor adds one fish, everyone sees them swim. Vanilla TypeScript + Vite, Vercel Functions, Upstash Redis. EN + FR. Sister repo and model: Nexlein/Portfolio. Versions: `mise.toml` (Node, tools), `package.json` (packages).

## Start here (save tokens)

- `.claude/codemap.md`: every source file with purpose, exports, imports and "used by". Read it before searching. Configs: `docs/repo-map.md`.
- `README.md`: commands, status of each step, docs index. Decisions in `docs/adr/`.
- `docs/recipes.md`: small changes step by step (a fish part, a link, a seabed piece, a way in or out, a weather, a creature that passes by and what it says, a page, a theme), with the checks that fail until done.

## Rules

- Docs: diagrams (Mermaid with `accTitle` and `accDescr`), tables, lists and screenshots first; a few lines of prose at most. A change to a command, path, flow or setting updates its doc in the same commit. `tests/docs.test.ts` checks links, paths, file names, sections named in the code, scripts, indexes, diagrams, pictures and ADR shape.
- Pictures in the docs: an HTML `img` with a `width` and no `height`, in a `p` with `align="center"` (GitHub drops `style`); never wider than the file, icons (SVG) at their own size; side by side at one height, at most 830 px a row (`ROW_MAX`).
- Code rules (api/, Node imports, CSP, `textContent`): [docs/architecture.md](docs/architecture.md#rules). Trusted Types make `innerHTML` throw.
- Content: EN and FR together, in the same commit.
- Pages: words in `src/i18n/en.ts` and `fr.ts`, marked `{{key}}` in the templates and rendered per language at build time ([architecture](docs/architecture.md#pages-and-languages)). Editing the head script (`vite-plugins/head.ts`) means a new hash in `vercel.json`: `tests/headers.test.ts` prints it.
- Never store a raw IP; never log a fish's cookie or a secret. Secrets live in Vercel's settings, plus the owner's `.env.local` for his moderation script ([env vars](docs/operations.md#environment-variables)); never create accounts, link projects or set secrets: the owner does ([owner setup](docs/operations.md#owner-setup)).
- Respect `prefers-reduced-motion` and the visitor's pause; the page stays readable without JS.
- Oxlint bans `Array#sort` (use `toSorted`), shadowed names, inner functions that capture nothing, and two value imports or two `import type` of one module.
- Don't edit generated output: `dist/`, `test-results/`, `.claude/codemap.md`.
- Prettier: 4 spaces, 120 cols, single quotes, no trailing commas. Format touched files only.
- Comments stay within 120 columns too: Prettier leaves them as written, `tests/comments.test.ts` fails on a longer one.
- New dependency: ask the owner first, with a one-line reason.
- Never run `husky` with arguments (it rewrites `core.hooksPath` and breaks every commit).

## Done means

`npm run check` passes; `npm run test:e2e` for UI changes; the page checked in the browser for visual changes, and `npm run test:visual` (Docker): after an intended change, `test:visual:update`, the new shots looked at and committed.

## Git flow

- `main` = production (Vercel), `dev` = integration. Branch `feat/*`, `fix/*`, `chore/*` from `dev`, PR into `dev`; release `dev` → `main`, merge commits only (`docs/operations.md`).
- `main` requires checks by job `name:`: renaming a CI job blocks PRs into `main`.
- Conventional commits (`feat(tank): ...`). Pre-commit runs a secret scan, lint-staged, typecheck, tests, codemap; pre-push runs `npm run check:fast`. Never `--no-verify`.
- A new Git worktree needs `npm run prepare` once (`npm ci` and `mise run setup` run it too): `core.hooksPath` is the relative `.husky/_`, which `husky` makes in each worktree; without it the hooks silently do not run there.
