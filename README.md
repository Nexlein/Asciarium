# Asciarium

[![CI](https://github.com/Nexlein/Asciarium/actions/workflows/ci.yml/badge.svg)](https://github.com/Nexlein/Asciarium/actions/workflows/ci.yml)

A shared ASCII aquarium: every visitor adds one fish with a name, and everyone watches them swim. Part of [nexlein.dev](https://nexlein.dev).

**asciarium.nexlein.dev**: a placeholder page in production (`main`); the tank, with the fish, making yours and reports, runs on `dev` and goes live with the next release ([status](#status)).

![The tank at night: ASCII fish of many colours swim over the sand and the kelp, under the word Asciarium](e2e/visual.spec.ts-snapshots/home-en-midnight-wide.png)

```mermaid
flowchart LR
    accTitle: Asciarium in one picture
    accDescr: A visitor's browser loads the page from Vercel, then lists and adds fish through Vercel Functions, which keep them in Upstash Redis in the EU. On `dev`, the page loads the fish, makes the visitor's own and sends reports; production still serves the placeholder until the next release.
    visitor["Visitor"] --> page["Page<br/>vanilla TypeScript, Vite"]
    page -- "/api/*" --> functions["Vercel Functions<br/>Frankfurt"]
    functions --> redis[("Upstash Redis, EU")]
```

| What     | How                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page     | one page and a 404, vanilla TypeScript and CSS, built by Vite; English at `/`, French at `/fr/`                                                       |
| API      | one Vercel Function, `api/index.ts`, routes in `server/routes/` ([API](docs/api.md))                                                                  |
| Store    | Upstash Redis, EU, in production; a memory store everywhere else                                                                                      |
| Rules    | one fish per browser, numbered in order (#0 is the owner's); names filtered; reports and the owner's moderation; no CAPTCHA, analytics or third party |
| Checks   | Git hooks, `npm run check`, browser tests (Chromium locally; Firefox and WebKit too in CI), visual tests, Lighthouse, CodeQL                          |
| Versions | Node and tools: [`mise.toml`](mise.toml). Packages: [`package.json`](package.json)                                                                    |

## Status

The one place that says where the work stands.

| Step | What                                                                       | State               |
| ---- | -------------------------------------------------------------------------- | ------------------- |
| 0    | Tooling, CI, docs, placeholder page                                        | done, in production |
| 1a   | Shared contract: fish parts, colours, types, API shapes                    | done, on `dev`      |
| 1b   | API: fish, moderation, limits, cookie, local API                           | done, on `dev`      |
| 2    | The tank, the 404 page, docs screenshots, visual tests                     | done, on `dev`      |
| 3    | Making a fish in the page                                                  | done, on `dev`      |
| 4    | Audit, a pass on real phones, a screen reader and Windows, then production | later               |
| 5    | Link from the portfolio                                                    | later               |

## Quick start

Needs Git and [mise](https://mise.jdx.dev); Docker too for the visual and Redis tests (without it, CI runs them).

```bash
mise run setup   # Node and the hook tools (mise.toml), npm packages and Git hooks, Playwright's Chromium
npm run dev      # http://localhost:5180
```

`git config core.hooksPath` should print `.husky/_`: the hooks are on. A new Git worktree needs `mise run setup` there too, or the hooks silently do not run ([Problems](docs/checks.md#problems)).

## Commands

| Command                 | Does                                                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | dev server, port 5180 (the portfolio keeps 5173)                                                                 |
| `npm run build`         | build to `dist/` (no typecheck: the hooks and CI run it)                                                         |
| `npm run preview`       | serve `dist/` with the production page headers, port 4180                                                        |
| `npm run check`         | audit, format, lint, tooling lint, dead code, typecheck, unit tests                                              |
| `npm run check:fast`    | the same without `npm audit`: what the pre-push hook runs                                                        |
| `npm test`              | unit tests (Vitest)                                                                                              |
| `npm run test:e2e`      | build, then browser tests (Playwright, Chromium locally)                                                         |
| `npm run test:visual`   | build, then compare screenshots with the baselines, in Docker; `test:visual:update` rewrites those that differ   |
| `npm run test:redis`    | the Redis store's tests in Docker (Redis, SRH); `-- check` wraps the whole check, as in CI                       |
| `npm run gallery`       | build, then draw floors from a few seeds on a wide screen and a phone into `gallery/` (not tracked), to look at  |
| `npm run typecheck`     | `tsc` on the browser code, then on the Node code                                                                 |
| `npm run lint`          | Oxlint and Stylelint; `lint:fix` fixes what it can                                                               |
| `npm run lint:tooling`  | workflows and actions (actionlint, zizmor), hooks (shellcheck)                                                   |
| `npm run format`        | Prettier on tracked files; `format:check` only reports                                                           |
| `npm run knip`          | dead code and unused dependencies                                                                                |
| `npm run audit`         | fail on high or critical advisories                                                                              |
| `npm run codemap`       | refresh `.claude/codemap.md` (the pre-commit hook does it)                                                       |
| `npm run media:brand`   | build, then draw the share previews and the icons again (`scripts/brand-images.ts`); commit them                 |
| `npm run media:cursors` | draw the tank's cursors and their stylesheet again (`scripts/cursors.ts`); commit them                           |
| `npm run moderate`      | the owner's moderation and the fish's backup, on production: [Operations](docs/operations.md#incidents-and-keys) |

## Docs

| Page                                         | Read it to                                                   |
| -------------------------------------------- | ------------------------------------------------------------ |
| [docs/api.md](docs/api.md)                   | see each API route, its answers and its errors               |
| [docs/architecture.md](docs/architecture.md) | see the parts, the files and the security headers            |
| [docs/design.md](docs/design.md)             | see a fish's parts, both ways, and its colours               |
| [docs/checks.md](docs/checks.md)             | know what each hook, test and CI job checks                  |
| [docs/operations.md](docs/operations.md)     | release, GitHub and Vercel settings, scheduled jobs          |
| [docs/repo-map.md](docs/repo-map.md)         | find where something is configured                           |
| [docs/recipes.md](docs/recipes.md)           | add a fish part, a page, a string or a theme; retune a limit |
| [docs/adr/](docs/adr/README.md)              | learn why things are the way they are                        |
| [CLAUDE.md](CLAUDE.md)                       | rules for AI agents                                          |
| [SECURITY.md](SECURITY.md)                   | report a vulnerability                                       |

## License

All rights reserved. The code is public to read ([ADR 0009](docs/adr/0009-no-open-source-license.md)).

Except `server/words/ldnoobw.ts`: the word lists of [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), CC BY 4.0, attribution in the file.
