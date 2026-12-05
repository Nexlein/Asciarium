# Aquarium

[![CI](https://github.com/Nexlein/aquarium/actions/workflows/ci.yml/badge.svg)](https://github.com/Nexlein/aquarium/actions/workflows/ci.yml)

A shared ASCII aquarium: every visitor adds one fish with a name, and everyone watches them swim. Part of [nexlein.dev](https://nexlein.dev).

**[aquarium.nexlein.dev](https://aquarium.nexlein.dev)**

```mermaid
flowchart LR
    accTitle: The aquarium in one picture
    accDescr: A visitor's browser loads the page from Vercel, then lists and adds fish through Vercel Functions, which keep them in Upstash Redis in the EU.
    visitor["Visitor"] --> page["Page<br/>vanilla TypeScript, Vite"]
    page -- "/api/*" --> functions["Vercel Functions<br/>Frankfurt"]
    functions --> redis[("Upstash Redis<br/>EU")]
```

| What     | How                                                                                     |
| -------- | --------------------------------------------------------------------------------------- |
| Page     | one page, vanilla TypeScript and CSS, built by Vite; English and French                 |
| API      | Vercel Functions in `api/`                                                              |
| Store    | Upstash Redis, EU                                                                       |
| Rules    | one fish per browser; names filtered; reports; no CAPTCHA, no analytics, no third party |
| Checks   | Git hooks, `npm run check`, browser tests on three engines, Lighthouse, CodeQL          |
| Versions | Node and tools: [`mise.toml`](mise.toml). Packages: [`package.json`](package.json)      |

## Status

| Step | What                                  | State     |
| ---- | ------------------------------------- | --------- |
| 0    | Tooling, CI, docs, placeholder page   | in review |
| 1    | API: fish, moderation, limits, cookie | next      |
| 2    | The tank                              | next      |
| 3    | Making a fish                         | later     |
| 4    | Audit and production                  | later     |
| 5    | Link from the portfolio               | later     |

## Quick start

Needs Git and [mise](https://mise.jdx.dev).

```bash
mise run setup   # Node and the hook tools (mise.toml), npm packages and Git hooks, Playwright's Chromium
npm run dev      # http://localhost:5173
```

`git config core.hooksPath` should print `.husky/_`: the hooks are on. They run inside mise, so any Git client finds their tools.

## Commands

| Command                | Does                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev`          | dev server, port 5173                                                                              |
| `npm run build`        | `tsc`, then build to `dist/`                                                                       |
| `npm run preview`      | serve `dist/` with the production headers, port 4173                                               |
| `npm run check`        | every CI check that needs no build: audit, format, lint, tooling, dead code, typecheck, unit tests |
| `npm run check:fast`   | the same without `npm audit`: what the pre-push hook runs                                          |
| `npm test`             | unit tests (Vitest)                                                                                |
| `npm run test:e2e`     | build, then browser tests (Playwright)                                                             |
| `npm run typecheck`    | `tsc` on the browser code, then on the Node code                                                   |
| `npm run lint`         | Oxlint and Stylelint; `lint:fix` fixes what it can                                                 |
| `npm run lint:tooling` | workflows and actions (actionlint, zizmor), hooks (shellcheck)                                     |
| `npm run format`       | Prettier on tracked files; `format:check` only reports                                             |
| `npm run knip`         | dead code and unused dependencies                                                                  |
| `npm run audit`        | fail on high or critical advisories                                                                |
| `npm run codemap`      | refresh `.claude/codemap.md` (the pre-commit hook does it)                                         |

## Docs

| Page                                         | Read it to                                          |
| -------------------------------------------- | --------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md) | see the parts, the files and the security headers   |
| [docs/checks.md](docs/checks.md)             | know what each hook, test and CI job checks         |
| [docs/operations.md](docs/operations.md)     | release, GitHub and Vercel settings, scheduled jobs |
| [docs/repo-map.md](docs/repo-map.md)         | find where something is configured                  |
| [docs/adr/](docs/adr/README.md)              | learn why things are the way they are               |
| [CLAUDE.md](CLAUDE.md)                       | rules for AI agents                                 |
| [SECURITY.md](SECURITY.md)                   | report a vulnerability                              |

## License

All rights reserved. The code is public to read ([ADR 0009](docs/adr/0009-no-open-source-license.md)).
