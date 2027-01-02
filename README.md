# Asciarium

[![CI](https://github.com/Nexlein/Asciarium/actions/workflows/ci.yml/badge.svg)](https://github.com/Nexlein/Asciarium/actions/workflows/ci.yml)

A shared ASCII aquarium: every visitor adds one fish with a name, and everyone watches them swim. One fish per browser, names filtered, reports and the owner's moderation; no CAPTCHA, analytics or third party. Part of [nexlein.dev](https://nexlein.dev).

The tank is in production at **[asciarium.nexlein.dev](https://asciarium.nexlein.dev)**; its second version is being finished ([status](#status)).

## Quick start

Needs Git and [mise](https://mise.jdx.dev); Docker too for the visual and Redis tests (without it, CI runs them); ffmpeg for `npm run media:clips`.

```bash
mise run setup   # Node and the hook tools (mise.toml), npm packages, Git hooks, Chromium
npm run dev      # the dev server; its port is in vite.config.ts
```

The local tank starts empty and forgets its fish when the server stops. The first one made there is #0, drawn as [the owner's](docs/design/who-swims.md#the-owners-fish).

`git config core.hooksPath` should print `.husky/_`: the hooks are on. A new Git worktree needs `mise run setup` there too, or the hooks silently do not run ([Problems](docs/checks.md#problems)).

| Folder                      | Holds                                                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/`                      | the page, vanilla TypeScript and CSS built by Vite: the tank (`src/tank/`), the bar, the words in English and French |
| `api/`, `server/`           | one Vercel Function and the API behind it, on Upstash Redis in production ([API](docs/api.md))                       |
| `shared/`                   | what the page and the server agree on: the fish, the names, the links, the API's shapes                              |
| `e2e/`, `tests/`            | the browser and visual tests; the unit tests about the whole repo (the others sit next to their code)                |
| `docs/`                     | the docs below and the decisions (`docs/adr/`)                                                                       |
| `scripts/`, `vite-plugins/` | the repo's scripts and the build's plugins                                                                           |

How the parts fit together: the diagram in [Architecture](docs/architecture.md). Versions: Node and tools in [`mise.toml`](mise.toml), packages in [`package.json`](package.json). Every file: `.claude/codemap.md`.

<p align="center">
    <img src="docs/media/tank.gif" width="560" alt="The tank at night: ASCII fish of many colours swim and turn round over the sand and the kelp, under the word Asciarium, and the owner's fish, a skeleton with a gold crown, comes in as another leaves">
</p>

## Status

| Version | What                                                                                                                                                                                                                                                                                                                                                                                      | State                                                                    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| V1      | the API, its moderation and limits; the tank, making a fish, its links, downloading it, a link to it, finding one; feeding; the legal and 404 pages                                                                                                                                                                                                                                       | in production since 2026-12-23                                           |
| V2      | the owner's crowned fish; low poly, a third style beside characters and pixels, from the sky to the seabed; creatures that pass by and talk; fish with a mind of their own; the weather and the night sky at the surface, currents and plankton under it; new fish come in live; a page and a picture for each fish, shared or taken away as a picture, a sticker or text (ADR 0068-0088) | on `dev`; [what is left](docs/operations.md#the-v2-and-its-announcement) |

## Docs

| Page                                         | Read it to                                                                                                                                                                                                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md) | see the parts, the files, the pages and the security headers                                                                                                                                                                                                                                       |
| [docs/design/](docs/design/README.md)        | see [a fish](docs/design/fish.md), [the tank](docs/design/tank.md), [who swims](docs/design/who-swims.md), [the card and the list](docs/design/card-and-list.md), [what a visitor does](docs/design/visitor.md), [the buttons, the cursors and the brand images](docs/design/buttons-and-brand.md) |
| [docs/api.md](docs/api.md)                   | see each API route, its answers and its errors                                                                                                                                                                                                                                                     |
| [docs/recipes.md](docs/recipes.md)           | add a shape, a part, a link, a seabed piece, a way in or out, a weather, a creature that passes by, a page or a theme; retune a limit                                                                                                                                                              |
| [docs/checks.md](docs/checks.md)             | know what each hook, test and CI job checks                                                                                                                                                                                                                                                        |
| [docs/operations.md](docs/operations.md)     | release, GitHub and Vercel settings, scheduled jobs                                                                                                                                                                                                                                                |
| [docs/repo-map.md](docs/repo-map.md)         | find where something is configured                                                                                                                                                                                                                                                                 |
| [docs/adr/](docs/adr/README.md)              | learn why things are the way they are                                                                                                                                                                                                                                                              |
| [CLAUDE.md](CLAUDE.md)                       | rules for AI agents                                                                                                                                                                                                                                                                                |
| [SECURITY.md](SECURITY.md)                   | report a vulnerability                                                                                                                                                                                                                                                                             |

## Commands

<details>
<summary>Every npm script</summary>

| Command                 | Does                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`           | dev server, on its own port (`vite.config.ts`), apart from the portfolio's                                                |
| `npm run build`         | build to `dist/` (no typecheck: the hooks and CI run it)                                                                  |
| `npm run preview`       | serve `dist/` with the production page headers, on its own port (`vite.config.ts`)                                        |
| `npm run check`         | audit, format, lint, tooling lint, dead code, typecheck, unit tests                                                       |
| `npm run check:fast`    | the same without `npm audit`: what the pre-push hook runs                                                                 |
| `npm test`              | unit tests (Vitest)                                                                                                       |
| `npm run test:e2e`      | build, then browser tests (Playwright, Chromium locally)                                                                  |
| `npm run test:visual`   | build, then compare screenshots with the baselines, in Docker; `test:visual:update` rewrites those that differ            |
| `npm run test:redis`    | the Redis store's tests in Docker (Redis, SRH); `-- check` wraps the whole check, as in CI                                |
| `npm run gallery`       | build, then draw floors from a few seeds on a wide screen and a phone into `gallery/` (not tracked), to look at           |
| `npm run typecheck`     | `tsc` on the browser code, then on the Node code, then on the engine without the DOM (`tsconfig.world.json`)              |
| `npm run lint`          | Oxlint and Stylelint; `lint:fix` fixes what it can                                                                        |
| `npm run lint:tooling`  | workflows and actions (actionlint, zizmor), hooks (shellcheck)                                                            |
| `npm run format`        | Prettier on tracked files; `format:check` only reports                                                                    |
| `npm run knip`          | dead code and unused dependencies                                                                                         |
| `npm run audit`         | fail on high or critical advisories                                                                                       |
| `npm run codemap`       | refresh `.claude/codemap.md` (the pre-commit hook does it)                                                                |
| `npm run media:brand`   | build, then draw the share previews and the icons again (`scripts/brand-images.ts`); commit them                          |
| `npm run media:fish`    | build, then draw again what the server makes a fish's picture from (`scripts/fish-picture.ts`); commit them               |
| `npm run media:cursors` | draw the tank's cursors and their stylesheet again (`scripts/cursors.ts`); commit them                                    |
| `npm run media:clips`   | build, record the docs' clips, the postcards and the sticker into `docs/media/` (`scripts/clips.ts`, ffmpeg); commit them |
| `npm run moderate`      | the owner's moderation and the fish's backup, on production: [Operations](docs/operations.md#incidents-and-keys)          |

</details>

## License

All rights reserved. The code is public to read ([ADR 0009](docs/adr/0009-no-open-source-license.md)).

Except `server/words/ldnoobw.ts`: the word lists of [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), CC BY 4.0, attribution in the file; and the constellations of `src/tank/world/sky/star-atlas.ts`, from [d3-celestial](https://github.com/ofrohn/d3-celestial), BSD 3-Clause ([its text](public/constellations-LICENSE.txt)).
