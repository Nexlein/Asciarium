# Checks

What runs where, from a commit to a release. `npm run check` is the shared core, locally and in CI; CI adds the jobs of [CI](#ci) ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Where each check runs
    accDescr: A commit and a push run the Git hooks. A pull request runs, side by side, the CI jobs (each builds the site itself), CodeQL, the Renovate config check and the Vercel preview. Six checks are required to merge into main; CodeQL is not required.
    commit["git commit, git push"] --> hooks["Git hooks<br/>pre-commit, commit-msg<br/>pre-push: check:fast"]
    hooks --> pr["Pull request"]
    pr --> core["Format, typecheck, test, build"]
    pr --> lh["Lighthouse"]
    pr --> bt["Browser tests"]
    pr --> rc["Renovate config"]
    pr --> vercel["Vercel preview"]
    pr --> visual["Visual"]
    pr -.-> codeql["CodeQL<br/>(not required)"]
    core --> main["Required to merge into main"]
    lh --> main
    bt --> main
    rc --> main
    vercel --> main
    visual --> main
```

## Local

| Step                   | Runs                                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `.husky/in-mise.sh`    | sourced by pre-commit and pre-push: runs the hook again inside mise, so any Git client finds the tools                           |
| `.husky/pre-commit`    | `.husky/no-secrets.sh` → `lint-staged` → `npm run typecheck` → `npm run test` → `npm run codemap` (stages `.claude/codemap.md`)  |
| `.husky/no-secrets.sh` | blocks env files (`.env*` but `.env.example`, `.envrc`, mise's local files); gitleaks on staged changes (no gitleaks, no commit) |
| `.lintstagedrc`        | TS/JS: Oxlint fix + Prettier; CSS: Stylelint fix + Prettier; workflows: actionlint, zizmor; hooks: shellcheck; others: Prettier  |
| `.husky/commit-msg`    | first line must be a Conventional Commit                                                                                         |
| `.husky/pre-push`      | `npm run check:fast` (the check without `npm audit`), only when the push sends `HEAD`                                            |

`npm run check` = audit, format, lint (Oxlint, Stylelint), tooling lint (actionlint, zizmor offline, shellcheck), knip, typecheck (browser code, then Node code), unit tests. The commands: [README](../README.md#commands).

The Redis store's tests need a real Redis behind SRH, the open-source stand-in for Upstash's REST API ([Upstash](https://upstash.com/docs/redis/sdks/ts/developing)): `npm run test:redis` runs them in Docker (`config/redis-test.yml`), and `npm run test:redis -- check` runs the whole check with them, as CI does. Locally, `npm run test` skips them, and counts them skipped.

## CI

| Workflow              | Job                            | Does                                                                                                                                         | Required on `main` |
| --------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `ci.yml`              | Format, typecheck, test, build | tool versions, gitleaks over the history, `npm run check` with Redis and SRH via Compose, the code map up to date, zizmor online, build      | yes                |
| `ci.yml`              | Lighthouse                     | its own build with production headers, against the scores of `config/lighthouserc.json`                                                      | yes                |
| `ci.yml`              | Browser tests (engine)         | Playwright in its image (browsers included), on its own build: Chromium (desktop, Pixel), Firefox, WebKit (desktop, iPhone)                  | via the next one   |
| `ci.yml`              | Browser tests                  | green only when every engine passed                                                                                                          | yes                |
| `ci.yml`              | Visual                         | screenshots of each page, of the list at work and of the maker open, in Playwright's image, on its own build ([Visual tests](#visual-tests)) | yes                |
| `codeql.yml`          | Analyze (language)             | extended security queries on TypeScript and workflows; also weekly                                                                           | no                 |
| `renovate-config.yml` | Renovate config                | validates `renovate.json` when a PR changes it                                                                                               | yes                |
| Vercel                | Vercel                         | preview deployment of the PR, behind Vercel Authentication                                                                                   | yes                |
| `uptime.yml`          | Production answers             | every 6 hours from `main`: the page answers and names Asciarium, `/api/health` up (`ok` or `moderation`), `/api/fish` lists the fish, a 404  | scheduled          |
| `uptime.yml`          | Nothing waits for moderation   | the same schedule: fails while `/api/health` says `moderation`, so an outage never hides behind it                                           | scheduled          |

## Tests

One row per test file, by area; the test names say the rest.

| File                               | Guards                                                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/cookie.test.ts`            | the cookie: signature, attributes, key rotation, forgeries                                                                                                                                        |
| `server/form-token.test.ts`        | the form token: shape, time window, forgeries                                                                                                                                                     |
| `server/http.test.ts`              | request checks: headers, Origin, body cap, UTF-8; answers                                                                                                                                         |
| `server/instance-limit.test.ts`    | the count per network in one instance ([ADR 0020](adr/0020-command-budget-per-network.md), [ADR 0023](adr/0023-unseen-networks-share-a-count.md))                                                 |
| `server/limits.test.ts`            | limits per address and block, by hour and day                                                                                                                                                     |
| `server/network.test.ts`           | IPs cut to networks; daily hashes keep no IP                                                                                                                                                      |
| `server/router.test.ts`            | routes, 404, 405 with `Allow`, misconfigured health                                                                                                                                               |
| `server/routes/fish.test.ts`       | `GET` and `POST /api/fish`: list, create, refusals, lost answers                                                                                                                                  |
| `server/routes/form-token.test.ts` | `GET /api/form-token`: too fresh, then valid                                                                                                                                                      |
| `server/routes/health.test.ts`     | `GET /api/health`: each status, the cache guard                                                                                                                                                   |
| `server/routes/me.test.ts`         | `GET /api/me`: four states, cookie renewal                                                                                                                                                        |
| `server/routes/report.test.ts`     | `POST /api/report`: hiding, each refusal, the daily limit                                                                                                                                         |
| `server/serve.test.ts`             | count before route, settings, 500 and 503                                                                                                                                                         |
| `server/settings.test.ts`          | settings per environment, production's required keys                                                                                                                                              |
| `server/store/memory.test.ts`      | the store contract (`server/store/contract.ts`) in memory                                                                                                                                         |
| `server/store/redis.test.ts`       | the contract on Redis behind SRH; scripts, backup, REST errors                                                                                                                                    |
| `server/store/backup.test.ts`      | a backup read for `import`; version 1 still reads                                                                                                                                                 |
| `server/words.test.ts`             | the word check: evasions, allowed words, known limits                                                                                                                                             |
| `scripts/moderate.test.ts`         | `npm run moderate`: each command, asked first; export, import                                                                                                                                     |
| `shared/api.test.ts`               | API constants pinned to the ADRs that set them                                                                                                                                                    |
| `shared/fish.test.ts`              | parts, drawing both ways, colours, untrusted input                                                                                                                                                |
| `shared/json.test.ts`              | untrusted JSON: only an object gives fields                                                                                                                                                       |
| `shared/name.test.ts`              | name rules ([ADR 0004](adr/0004-moderation.md)); page and server count alike                                                                                                                      |
| `shared/time.test.ts`              | the end of a UTC hour or day                                                                                                                                                                      |
| `src/core/lang.test.ts`            | a page's address in the other language                                                                                                                                                            |
| `src/i18n/dictionaries.test.ts`    | both dictionaries: placeholders, French spacing, lookup                                                                                                                                           |
| `src/tank/cast.test.ts`            | who swims: yours, the newest, swaps, hidden                                                                                                                                                       |
| `src/tank/card.test.ts`            | where a card goes, wide and on a phone                                                                                                                                                            |
| `src/tank/data.test.ts`            | the API client: fish, yours, reports, a new fish, its token kept or refused, timeouts                                                                                                             |
| `src/tank/keep-loading.test.ts`    | the list asked again until it comes                                                                                                                                                               |
| `src/tank/list.test.ts`            | the list's order, type-ahead                                                                                                                                                                      |
| `src/tank/chroma.test.ts`          | each hue's chroma, up to where sRGB stops; its style sheet and the maker's hue track                                                                                                              |
| `src/tank/maker-fields.test.ts`    | the maker's first fish                                                                                                                                                                            |
| `src/tank/report.test.ts`          | reporting from the list: ask, send, outcome                                                                                                                                                       |
| `src/tank/pane.test.ts`            | one pane open, focus, Escape (not a composition's), measured again as it grows                                                                                                                    |
| `src/tank/decor.test.ts`           | the surface's wave: one length, ripples and spaces, drawn anew                                                                                                                                    |
| `src/tank/light.test.ts`           | the light field: lines, rings, glyphs, canvas size                                                                                                                                                |
| `src/tank/pointer.test.ts`         | which buttons of a mouse or pen make a ring                                                                                                                                                       |
| `src/tank/render.test.ts`          | your fish's name kept inside the tank; the body's wave, its lean and swing; a turn as drawn, facing round at its end                                                                              |
| `src/tank/school.test.ts`          | the cast in the world: swaps, fades, your fish's states                                                                                                                                           |
| `src/tank/words.test.ts`           | every sentence, both languages                                                                                                                                                                    |
| `src/tank/sim.test.ts`             | the world: steps, swimming, the body's beat, walls, half-turns, bubbles and the looks each draws, ripples; each fish's own swim: gaits, paths, tilt, mood, rare moves                             |
| `src/tank/turns.test.ts`           | each half-turn: no jump at its start or end, within its bounds and times, drawn anew each time                                                                                                    |
| `src/tank/personality.test.ts`     | a fish's personality: the same every time, each turn, gait and path for a fair share of fish, no two swimming alike, every setting in range                                                       |
| `src/tank/seabed/grid.test.ts`     | the seabed's drawings: text, sizes, hues                                                                                                                                                          |
| `src/tank/seabed/ground.test.ts`   | the seabed's sand: within its rows, of a drawn kind and height, levelled under what stands on it, what a stamp hides                                                                              |
| `src/tank/seabed/pieces.test.ts`   | every piece of the seabed: a rectangle, within its bounds, many shapes from many seeds, the living ones tinted                                                                                    |
| `src/tank/glyphs.test.ts`          | the decor's characters: every family and whole floors in the mono font's files                                                                                                                    |
| `src/tank/seabed/pixels.test.ts`   | the small creatures and things in pixel art: poses of one size on their foot row, every letter coloured, hues within their ranges, the bottle and pebbles drawn, ways, how deep a still one sinks |
| `src/tank/seabed/compose.test.ts`  | the seabed: one seed one floor, the budget, scenes apart, all on level sand, each creature in more than one colour, an anemone, a scene and what moves in the tank at every width and font        |
| `src/tank/seabed/life.test.ts`     | the seabed's motion: only what may move, held by the pause and out of sight, still under reduced motion, the crab's crossings, along the sand or over the rocks                                   |
| `src/ui/bar.test.ts`               | a page from the back button takes the pause and theme                                                                                                                                             |
| `src/ui/motion.test.ts`            | the stored pause, storage blocked                                                                                                                                                                 |
| `src/ui/storage.test.ts`           | blocked storage never throws                                                                                                                                                                      |
| `tests/api.test.ts`                | one function, the rewrite, routes as in `docs/api.md`                                                                                                                                             |
| `tests/docs.test.ts`               | the docs match the repo: links, paths, scripts, tables                                                                                                                                            |
| `tests/headers.test.ts`            | CSP and the head script's hash, headers, redirects, cache, `security.txt`                                                                                                                         |
| `tests/imports.test.ts`            | relative imports name the `.ts` file                                                                                                                                                              |
| `tests/playwright-image.test.ts`   | CI's browser image matches `@playwright/test`                                                                                                                                                     |
| `tests/themes.test.ts`             | each theme's block, button and selector                                                                                                                                                           |
| `tests/tokens.test.ts`             | every hue, as vivid as sRGB holds it, ink and text at WCAG AA; the canvas's monospace is `--font-mono`                                                                                            |
| `vite-plugins/api.test.ts`         | the local API, `vercel.json` headers                                                                                                                                                              |
| `vite-plugins/head.test.ts`        | icons, font preloads, the head script                                                                                                                                                             |
| `vite-plugins/pages.test.ts`       | pages per language, share tags, sitemap, robots                                                                                                                                                   |
| `e2e/smoke.spec.ts`                | Trusted Types under the production headers, 404, sitemap, share images, icons, `security.txt`                                                                                                     |
| `e2e/pages.spec.ts`                | each home: words, links, language, themes, pause, no JS                                                                                                                                           |
| `e2e/tank-decor.spec.ts`           | the decor drawn anew each visit, its stalks under text spacing; it moves; theme, pause (no jump after it), larger text, the tank laid out again as it grows                                       |
| `e2e/tank-seabed.spec.ts`          | the seabed in place, one seed one floor, a new width, still and resting, sand under every foot, forced colours, text spacing, no early bubble                                                     |
| `e2e/tank-fish.spec.ts`            | fish swim and fit, their colours, depth, wave and half-turns; empty and failed lists                                                                                                              |
| `e2e/tank-card.spec.ts`            | the card by mouse and touch; gone once the fish is yours                                                                                                                                          |
| `e2e/tank-list.spec.ts`            | the list by keyboard, mouse and touch                                                                                                                                                             |
| `e2e/tank-report.spec.ts`          | reporting, your fish's states, short screens                                                                                                                                                      |
| `e2e/tank-maker.spec.ts`           | making a fish: keyboard, mouse, refusals, short screens                                                                                                                                           |
| `e2e/tank-still.spec.ts`           | reduced motion, no JavaScript                                                                                                                                                                     |
| `e2e/a11y.spec.ts`                 | axe-core WCAG 2.2 AA everywhere; forced colours; 14 px text                                                                                                                                       |
| `e2e/not-found.spec.ts`            | the 404 in each language                                                                                                                                                                          |
| `e2e/api.spec.ts`                  | each engine: a fish made, the cookie hidden from scripts                                                                                                                                          |
| `e2e/visual.spec.ts`               | screenshots against baselines ([Visual tests](#visual-tests))                                                                                                                                     |
| `e2e/gallery.spec.ts`              | not a test: floors from a few seeds into `gallery/`, to look at (`npm run gallery`)                                                                                                               |

Browser test helpers: `desktopOnly` and `mobileOnly` (`e2e/fixtures.ts`); `useFixedDay`, `seedRandom`, `countFrames` (`e2e/tank.ts`): a pause is proved by no frame, not by a position.

## Visual tests

Full-page screenshots against the baselines committed in `e2e/visual.spec.ts-snapshots/` (`e2e/visual.spec.ts`). Pixels differ between machines (fonts, rendering), so the shots are taken only in Playwright's Docker image, the one the browser test jobs pin by digest in `ci.yml`.

```mermaid
flowchart LR
    accTitle: How the visual tests run
    accDescr: npm run test:visual builds dist/, then scripts/visual.ts starts Playwright's image, pinned in ci.yml, with no network. The spec serves dist/ and answers the API itself, then compares each shot with its baseline. A match passes. A diff fails the run, and CI uploads the images; after an intended change, npm run test:visual:update rewrites the baselines, to look at and commit.
    run["npm run test:visual<br/>vite build"] --> docker["scripts/visual.ts<br/>Playwright's image from ci.yml<br/>no network"]
    docker --> spec["e2e/visual.spec.ts<br/>serves dist/, answers /api"]
    spec --> same["same as the baseline<br/>pass"]
    spec --> diff["a diff<br/>fails; CI uploads visual-diff"]
    diff --> update["an intended change?<br/>npm run test:visual:update<br/>look at the PNGs, commit them"]
```

| Shot    | Shows                                                                    | Languages       | Themes                       |
| ------- | ------------------------------------------------------------------------ | --------------- | ---------------------------- |
| `home`  | the home as a first visit finds it                                       | English, French | Midnight, Daylight           |
| `list`  | the list open on the next fish, its card, the question to report it      | English, French | Midnight, Daylight           |
| `maker` | the maker open from its fixed draws, named Bulle                         | English, French | Midnight, Daylight           |
| `404`   | an unknown address                                                       | English         | Midnight, Daylight           |
| `no-js` | the home without JavaScript: the decor alone, and the line that says why | English         | the system's, dark and light |

Each shot is taken wide and on a phone, with touch (`VIEWPORTS` in `e2e/visual.spec.ts`).

| Held still            | How                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| the fish              | a fixed seed over a frozen copy of the part lists: a new part moves no fish (`e2e/picture.ts`, shared with `npm run media:brand`) |
| the theme, the random | stored, and `Math.random` fixed, before the page's scripts (`e2e/picture.ts`)                                                     |
| motion                | reduced: nothing moves by itself                                                                                                  |
| the fish's ages       | the clock set to one day (`e2e/visual.spec.ts`)                                                                                   |
| the network           | none in the container: a page that reaches out fails                                                                              |

- Needs Docker; the first run downloads the image (about 2.6 GB). Windows (not tried yet): Docker Desktop on WSL 2 or Hyper-V ([install](https://docs.docker.com/desktop/setup/install/windows-install/)); with neither, run the visual and Redis tests on Linux, or leave them to CI.
- The README and [Design](design.md) show some shots: the docs test fails on a link to a renamed one.
- Arguments go to Playwright: `npm run test:visual -- --grep list`. The visual project exists only under `scripts/visual.ts` (`VISUAL_TESTS` in `playwright.config.ts`).
- `visual-diff`, uploaded by the `Visual` job when it fails: expected, actual and diff images per shot, and the HTML report (`npx playwright show-report playwright-report`).

## Problems

| Symptom                                                                                                                  | Cause                                                                                                                 | Fix                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no-secrets: gitleaks not found`                                                                                         | mise tools missing                                                                                                    | `mise install`, in the repo                                                                                                                                                                   |
| hooks do not run                                                                                                         | `git config core.hooksPath` is not `.husky/_`, or this worktree has no `.husky/_` (`husky` makes it in each worktree) | `npm run prepare` in this worktree (runs `husky`, never with arguments); `npm ci` first in a worktree without `node_modules`, which runs it too                                               |
| Firefox or WebKit tests never run locally                                                                                | by design: local runs use Chromium                                                                                    | `npx playwright install firefox webkit`, then `CI=1 npx playwright test`                                                                                                                      |
| `http://localhost:4180 is already used`, `Port 4180 is in use`, or "Found another Vite preview process for this project" | a preview already runs: this repo's, another worktree's, or one left running (Vite allows one per project)            | stop it: the browser tests start their own on the fresh build (`playwright.config.ts`)                                                                                                        |
| Browser tests (engine): `Executable doesn't exist at /ms-playwright/...`                                                 | the image tag in `ci.yml` is not the installed `@playwright/test`                                                     | set the image to that version's tag and digest (`docker buildx imagetools inspect`). Renovate moves both together, but a `[SECURITY]` PR moves the package alone: add the image there by hand |
| every commit fails with `sh: 0: Illegal option --`                                                                       | `husky` was run with an argument: it rewrote `core.hooksPath`                                                         | `npx husky` with no argument; delete the stray folder it made                                                                                                                                 |
| a hook stops with "mise is needed"                                                                                       | the Git client cannot find `mise` (an editor, Git for Windows)                                                        | install mise so a new terminal finds it ([mise](https://mise.jdx.dev/installing-mise.html)), then `mise run setup`                                                                            |
| a hook fails while it installs a tool                                                                                    | `mise.toml` names a version not installed yet (a Renovate bump), offline                                              | go online, or `mise install` once you are                                                                                                                                                     |
| `redis.test.ts`: "CI must test the Redis store"                                                                          | CI without the Redis variables                                                                                        | run them through `npm run test:redis`, which sets them, as CI does (`.github/workflows/ci.yml`)                                                                                               |
| `redis.test.ts`: "must be a local address"                                                                               | `ASCIARIUM_TEST_REDIS_URL` names another host: the tests empty the database they reach                                | point it at `localhost`, never at Upstash                                                                                                                                                     |
| `npm run test:redis`: port 8079 in use                                                                                   | another SRH or service holds it                                                                                       | stop it; `docker compose -f config/redis-test.yml down` clears a run that was cut short                                                                                                       |
| `npm run check` fails at `npm audit`                                                                                     | the audit needs the npm registry                                                                                      | run it online; `npm run check:fast` runs the rest offline                                                                                                                                     |
| `Could not start Docker`                                                                                                 | Docker is not installed, or its daemon is stopped                                                                     | install Docker, or start it: `npm run test:visual` and `npm run test:redis` need it                                                                                                           |
| Visual: shots differ after an intended UI change                                                                         | the baselines still show the old look                                                                                 | `npm run test:visual:update`, look at the new PNGs, commit them with the change                                                                                                               |
| CodeQL: "advanced configurations cannot be processed when the default setup is enabled"                                  | GitHub's default setup was turned on again                                                                            | turn it off (Settings → Code security): `codeql.yml` is the analysis                                                                                                                          |
| a PR into `main` waits for a check that never comes                                                                      | a job was renamed; the branch rule expects the old `name:`                                                            | update the required checks ([GitHub settings](operations.md#github-settings)), or restore the name                                                                                            |
| CI step "Secret scan" fails                                                                                              | a secret in a commit, on any branch                                                                                   | rotate the secret first; then add the fingerprint gitleaks prints to a `.gitleaksignore` file                                                                                                 |
