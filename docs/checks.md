# Checks

What runs where, from a commit to a release. `npm run check` is the shared core, locally and in CI; CI adds the jobs of [CI](#ci) ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Where each check runs
    accDescr: A commit and a push run the Git hooks. A pull request runs, side by side, the CI jobs (each builds the site itself), CodeQL, the Renovate config check and the Vercel preview. The checks marked yes in the CI table are required to merge into main; CodeQL is not.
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

`npm run check` = audit, format, lint (Oxlint, Stylelint), tooling lint (actionlint, zizmor offline, shellcheck), knip, typecheck (browser code, then Node code, then the engine and the modules marked "Pure: no page" without the DOM's types, `tsconfig.world.json`), unit tests. The commands: [README](../README.md#commands).

The Redis store's tests need a real Redis behind SRH, the open-source stand-in for Upstash's REST API ([Upstash](https://upstash.com/docs/redis/sdks/ts/developing)): `npm run test:redis` runs them in Docker (`config/redis-test.yml`), and `npm run test:redis -- check` runs the whole check with them, as CI does. Locally, `npm run test` skips them, and counts them skipped.

## CI

| Workflow              | Job                            | Does                                                                                                                                                                                                            | Required on `main` |
| --------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `ci.yml`              | Format, typecheck, test, build | tool versions, gitleaks over the history, `npm run check` with Redis and SRH via Compose (pulled through `mirror.gcr.io`, Google's cache of Docker Hub), the code map up to date, zizmor online, build          | yes                |
| `ci.yml`              | Lighthouse                     | its own build with production headers, the preview's store filled with 60 fish (`PREVIEW_FISH`, [ADR 0055](adr/0055-lighthouse-measures-a-tank-with-fish.md)), against the scores of `config/lighthouserc.json` | yes                |
| `ci.yml`              | Browser tests (engine)         | Playwright in its image (browsers included, `scripts/playwright-image.ts`), on its own build: Chromium (desktop, Pixel), Firefox, WebKit, WebKit on iPhone                                                      | via the next one   |
| `ci.yml`              | Browser tests                  | green only when every engine passed                                                                                                                                                                             | yes                |
| `ci.yml`              | Visual                         | screenshots of each page, of the list at work, of the maker open and of your links, in Playwright's image, on its own build ([Visual tests](#visual-tests))                                                     | yes                |
| `codeql.yml`          | Analyze (language)             | extended security queries on TypeScript and workflows; also weekly                                                                                                                                              | no                 |
| `renovate-config.yml` | Renovate config                | validates `renovate.json` when a PR changes it                                                                                                                                                                  | yes                |
| Vercel                | Vercel                         | preview deployment of the PR, behind Vercel Authentication                                                                                                                                                      | yes                |
| `uptime.yml`          | Production answers             | on its schedule from `main`: the page answers and names Asciarium, `/api/health` up (`ok` or `moderation`), `/api/fish` lists the fish, a 404                                                                   | scheduled          |
| `uptime.yml`          | Nothing waits for moderation   | the same schedule: fails while `/api/health` says `moderation`, so an outage never hides behind it                                                                                                              | scheduled          |

## Tests

One row per test file, by area; the test names say the rest.

| File                                  | Guards                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `server/cookie.test.ts`               | the cookie: signature, attributes, key rotation, forgeries                                                                                                                     |
| `server/form-token.test.ts`           | the form token: shape, time window, forgeries                                                                                                                                  |
| `server/http.test.ts`                 | request checks: headers, Origin, body cap, UTF-8; answers                                                                                                                      |
| `server/instance-limit.test.ts`       | the count per network in one instance ([ADR 0020](adr/0020-command-budget-per-network.md)), new ones past it as one ([ADR 0023](adr/0023-unseen-networks-share-a-count.md))    |
| `server/limits.test.ts`               | limits per address and block, by hour and day                                                                                                                                  |
| `server/links.test.ts`                | the server's own refusals of a link: link shorteners, hosts and accounts that pass for the site's, the word list in what the page shows, reserved names allowed                |
| `server/network.test.ts`              | IPs cut to networks; daily hashes keep no IP                                                                                                                                   |
| `server/router.test.ts`               | routes, 404, 405 with `Allow`, misconfigured health, a fish by its number, a search                                                                                            |
| `server/routes/fish.test.ts`          | `GET` and `POST /api/fish`: list, create with links, refusals, lost answers (503 with the cookie); `GET /api/fish/{number}`: found, none, bad numbers                          |
| `server/routes/form-token.test.ts`    | `GET /api/form-token`: too fresh, then valid                                                                                                                                   |
| `server/routes/health.test.ts`        | `GET /api/health`: each status, the cache guard                                                                                                                                |
| `server/routes/me.test.ts`            | `GET` and `PATCH /api/me`: the four states, cookie renewal, link changes, refusals, per-fish limits, address and block                                                         |
| `server/routes/report.test.ts`        | `POST /api/report`: hiding, each refusal, the daily limit                                                                                                                      |
| `server/routes/search.test.ts`        | `GET /api/search/{kind}/{name}` ([ADR 0043](adr/0043-search-by-link.md)): results, cache, refused addresses, the day's searches                                                |
| `server/serve.test.ts`                | count before route, settings, 500 and 503                                                                                                                                      |
| `server/settings.test.ts`             | settings per environment, production's required keys                                                                                                                           |
| `server/store/memory.test.ts`         | the store contract (`server/store/contract.ts`) in memory                                                                                                                      |
| `server/store/redis.test.ts`          | the contract on Redis behind SRH; scripts, backup, REST errors                                                                                                                 |
| `server/store/backup.test.ts`         | a backup read for `import`; version 1 still reads; a name today's rules refuse still loads, named                                                                              |
| `server/words.test.ts`                | the word check: evasions, allowed words, known limits                                                                                                                          |
| `scripts/cursors.test.ts`             | `npm run media:cursors`: the committed cursors and `src/styles/cursors.css` match the drawings, nothing else in `public/cursors/`                                              |
| `scripts/moderate.test.ts`            | `npm run moderate`: each command, asked first; export, import                                                                                                                  |
| `shared/api.test.ts`                  | the store's wait pinned to `docs/api.md`                                                                                                                                       |
| `shared/fish.test.ts`                 | parts, drawing both ways, colours, untrusted input, links read back or dropped, a number as an address writes it                                                               |
| `shared/json.test.ts`                 | untrusted JSON: only an object gives fields                                                                                                                                    |
| `shared/links.test.ts`                | each kind of link ([ADR 0033](adr/0033-links-on-a-fish.md)): what is kept, what is refused, its address, what it shows                                                         |
| `shared/name.test.ts`                 | name rules ([ADR 0004](adr/0004-moderation.md)); page and server count alike                                                                                                   |
| `shared/search.test.ts`               | a search by link ([ADR 0043](adr/0043-search-by-link.md)): typed text read to one search and its address, and back                                                             |
| `shared/time.test.ts`                 | the end of a UTC hour or day                                                                                                                                                   |
| `src/core/deferred.test.ts`           | a promise settled from outside                                                                                                                                                 |
| `src/core/lang.test.ts`               | a page's address in the other language                                                                                                                                         |
| `src/i18n/dictionaries.test.ts`       | both dictionaries: placeholders, French spacing, the hint naming the button to feed as it reads, lookup                                                                        |
| `src/i18n/legal.test.ts`              | the legal page against the code: its numbers from `server/rules.ts` in both languages, the cookie's name, the storage keys                                                     |
| `src/tank/world/cast.test.ts`         | who swims: a linked fish, yours, the newest, swaps, arrivals, a fish found by its link; held and linked fish kept                                                              |
| `src/tank/card/card.test.ts`          | where a card goes, wide and on a phone                                                                                                                                         |
| `src/tank/attention.test.ts`          | the fish held and linked: the card clear of the name, measured again at a layout; a linked fish gone                                                                           |
| `src/tank/bounds.test.ts`             | the room the fish swim in: under a phone's words and lower, water kept whatever the words take, under the bar on a wide screen                                                 |
| `src/tank/client.test.ts`             | the API client: fish, yours and one by number (late too), search by link, reports, a new fish, its token, your links, timeouts                                                 |
| `src/tank/keep-loading.test.ts`       | the list asked again until it comes, slowly past the quick tries, never while hidden                                                                                           |
| `src/tank/list/list.test.ts`          | the list's order, type-ahead                                                                                                                                                   |
| `src/tank/draw/chroma.test.ts`        | each hue's chroma, up to where sRGB stops; its style sheet                                                                                                                     |
| `src/tank/maker/maker-fields.test.ts` | the maker's first fish, a colour for each part                                                                                                                                 |
| `src/tank/maker/maker-stage.test.ts`  | the maker's fish swimming on the spot, no frame asked for while held still                                                                                                     |
| `src/tank/own.test.ts`                | your fish gone: /api/me asked again; removed, or a fish a report finds gone, its card goes at once, held still too; hidden, its card says so; another of yours replaces it     |
| `src/tank/world/launch.test.ts`       | your fish let go from the maker: the way drawn and its ranges, the preview's swim off, its path and frames, the dive                                                           |
| `src/tank/world/descent.test.ts`      | the page arriving: camera and rush ranges, each fish's way in, schools, a linked fish first, never past a wall, then yours                                                     |
| `src/tank/world/exits.test.ts`        | the way a fish swapped out leaves, drawn: past a wall the likeliest, never for one too far from a wall, its ranges                                                             |
| `src/tank/world/sky.test.ts`          | the sky by the hour: light, sun and moon, the moon's phase, the weather and its pieces, fewer on a phone, rain slant                                                           |
| `src/tank/list/report.test.ts`        | reporting from the list: ask, send, outcome                                                                                                                                    |
| `src/tank/card/postcard.test.ts`      | a fish's picture: bubbles around the fish and its words, never the same twice; the file's name in ASCII                                                                        |
| `src/tank/world/sim/crumbs.test.ts`   | feeding: a pinch's crumbs, their fall and rest on the sand, each its own rest and fade, who goes for which                                                                     |
| `src/tank/world/sim/meals.test.ts`    | the fish fed: eating, hunger, a fish full slowing down, the status line's news                                                                                                 |
| `src/tank/card/fish-link.test.ts`     | a link to a fish: its address in each language, and the number read back from one, nothing else taken                                                                          |
| `src/tank/panes/hint.test.ts`         | the first visit's hint: when it shows, folds and is put away, feeding asked only with its button, storage blocked, focus                                                       |
| `src/tank/panes/pane.test.ts`         | one pane open, the words marked under it, focus, Escape (not a composition's), measured again as it grows                                                                      |
| `src/tank/draw/decor.test.ts`         | the surface's wave and each stalk, ray and speck of snow: drawn anew, moving within their ranges                                                                               |
| `src/tank/draw/descent-view.test.ts`  | the shooting star and the rain: either way, slant and start mirrored, within ranges, in sight on a phone                                                                       |
| `src/tank/draw/light.test.ts`         | the light field: lines, rings, glyphs, canvas size; waves drawn each visit; bit for bit the same as the whole-field version                                                    |
| `src/tank/loop.test.ts`               | the frames: one observer for the frames and the seabed, a hidden page, the pause read as it changes                                                                            |
| `src/tank/pointer.test.ts`            | which buttons of a mouse or pen make a ring; a press on the water looks away, one on a fish or the words presses nothing                                                       |
| `src/tank/screen.test.ts`             | the screen as the styles and the device see it: a phone on its side stays a phone, a tablet and a computer as before                                                           |
| `src/tank/draw/render.test.ts`        | your fish's name kept inside the tank; the body's wave, its lean and swing; a turn as drawn, facing round at its end                                                           |
| `src/tank/css-values.test.ts`         | the values the scripts and the CSS both hold, read from both: surface height, plane overhang, fish weight, rays, picture water                                                 |
| `src/tank/world/school.test.ts`       | the cast in the world: swaps, fades, fish coming and going, your fish's states, the first cast, a linked fish kept, a reported fish brought back marked, one fish yours        |
| `src/tank/maker/colours.test.ts`      | the maker's swatches: the middle of each colour's band, each named by its own; a colour drawn from any hue of a band                                                           |
| `src/tank/maker/tabs.test.ts`         | the keys that move between tabs                                                                                                                                                |
| `src/tank/words.test.ts`              | every sentence, both languages                                                                                                                                                 |
| `src/tank/world/chance.test.ts`       | the random: whole numbers, list draws and shuffles, ranges, each count as likely, the ends included                                                                            |
| `src/tank/world/sim/world.test.ts`    | the world: steps, a seed's path, a fish taken out, a resized tank                                                                                                              |
| `src/tank/world/sim/place.test.ts`    | a value kept in a range                                                                                                                                                        |
| `src/tank/world/sim/entering.test.ts` | a fish joining: the emptiest lane, clear of the others; your fish let in each way; a fall from the sky, a rise from the floor                                                  |
| `src/tank/world/sim/swim.test.ts`     | swimming: facing, walls, body beat, held, a tap's dash; each fish's own gaits, paths, tilt, mood, rare moves                                                                   |
| `src/tank/world/sim/turning.test.ts`  | half-turns: each style at a wall or in open water, held, the pause, a tap, a new size, the card's box                                                                          |
| `src/tank/world/sim/bubbles.test.ts`  | bubbles and their looks: rise and sway within ranges, vents that change no fish, the bar's foot, the cap                                                                       |
| `src/tank/world/sim/ripples.test.ts`  | ripples: the last `MAX_RIPPLES`, each for `RIPPLE_LIFE`                                                                                                                        |
| `src/tank/world/sim/leaving.test.ts`  | a fish leaving past a wall, up or down                                                                                                                                         |
| `src/tank/world/sim/seeds.test.ts`    | the world pinned frame by frame: a few seeds, every way in and out, taps, holds, pinches, a resize, the pause; one hash per seed                                               |
| `src/tank/world/turns.test.ts`        | each half-turn: no jump at its start or end, within its bounds and times, drawn anew, snap and leapfrog landings                                                               |
| `src/tank/world/personality.test.ts`  | a fish's personality: stable, fair shares of turns, gaits and paths, no two alike, settings in range, an appetite                                                              |
| `src/tank/seabed/grid.test.ts`        | the seabed's drawings: text, sizes, hues                                                                                                                                       |
| `src/tank/seabed/ground.test.ts`      | the seabed's sand: within its rows, of a drawn kind and height, levelled under what stands on it, what a stamp hides                                                           |
| `src/tank/seabed/pieces.test.ts`      | every piece of the seabed: a rectangle, within its bounds, many shapes from many seeds, the living ones tinted                                                                 |
| `src/tank/world/glyphs.test.ts`       | the decor's characters: every family and whole floors in the mono font's files                                                                                                 |
| `src/tank/seabed/pixels.test.ts`      | pixel figures' colours: hues within ranges, each degree as likely, every look different; depth, mirrored or cut poses, grid                                                    |
| `src/tank/seabed/figures.test.ts`     | the small creatures and things drawn from rules: one generator each, poses on their foot row, coloured, in bounds, closed outlines                                             |
| `src/tank/world/mix.test.ts`          | the visit's mix of ASCII and pixel art: shares in range, only the styles a thing may take, the floor's budget, mixed parts                                                     |
| `src/tank/seabed/motifs.test.ts`      | the seabed's pixel motifs: tones only, fitting a character's place, variants each, the star's arms, plumes, eyes                                                               |
| `src/tank/pixel-art/icons.test.ts`    | the pixel icons: drawings in the colour around them, the die's six faces                                                                                                       |
| `src/tank/pixel-art/cursors.test.ts`  | the tank's cursors: outlined, hot spot on the ink, no larger than a system cursor, a file per theme, none in forced colours                                                    |
| `src/tank/pixel-art/motifs.test.ts`   | the tank's own pixel motifs: a speck of snow, a bubble round and growing, as tall as its character at most, its sparks                                                         |
| `src/tank/seabed/twins.test.ts`       | the seabed's twins: motifs where their parts say, starfish arms and sponge tubes in their hue, tentacles mirrored, the anemone's core                                          |
| `src/tank/seabed/compose.test.ts`     | the seabed: one seed one floor, the budget, scenes apart, level sand, colours, twins before characters, a rare chest                                                           |
| `src/tank/seabed/life.test.ts`        | the seabed's motion: only what may move, held by the pause and out of sight, still under reduced motion, the crab's crossings                                                  |
| `src/ui/bar.test.ts`                  | a page from the back button takes the pause and theme; the language link keeps the address's query                                                                             |
| `src/ui/motion.test.ts`               | the stored pause, storage blocked                                                                                                                                              |
| `src/ui/parts.test.ts`                | a page's parts, each of its kind, or none                                                                                                                                      |
| `src/ui/storage.test.ts`              | blocked storage never throws                                                                                                                                                   |
| `tests/api.test.ts`                   | one function, the rewrite, routes as in `docs/api.md`                                                                                                                          |
| `tests/browser-floor.test.ts`         | no API newer than the browser floor in `src/` or `shared/` (`docs/architecture.md`)                                                                                            |
| `tests/comments.test.ts`              | every comment line within 120 columns, in tracked TypeScript, CSS and HTML (Prettier leaves comments as written)                                                               |
| `tests/docs.test.ts`                  | links, paths, scripts, tables match the repo; `docs/media/` holds only what a doc shows, under `MAX_BYTES`; pictures centred, width set, not upscaled, pairs at one height     |
| `tests/headers.test.ts`               | CSP and the head script's hash, headers, redirects, cache, `security.txt`                                                                                                      |
| `tests/imports.test.ts`               | relative imports name the `.ts` file; `src/tank/world/` imports only itself and `shared/`, its tests a listed few more                                                         |
| `tests/playwright-image.test.ts`      | CI's browser image matches `@playwright/test`                                                                                                                                  |
| `tests/tank-css.test.ts`              | `tank/motion-and-phone.css` last and alone with reduced motion and the phone; the joined parts pass `no-duplicate-selectors` and `no-descending-specificity`                   |
| `tests/themes.test.ts`                | each theme's block, its `--bg` and `--ink` as `src/ui/themes.ts` has them, its button and selector                                                                             |
| `tests/tokens.test.ts`                | every hue vivid in sRGB, ink, text, the marks on their pill and your fish's name on the water at WCAG AA; the canvas's monospace is `--font-mono`; `--ease-out` a cubic-bezier |
| `vite-plugins/api.test.ts`            | the local API, `vercel.json` headers                                                                                                                                           |
| `vite-plugins/head.test.ts`           | icons, font preloads, the head script                                                                                                                                          |
| `vite-plugins/pages.test.ts`          | pages per language, share tags, sitemap, robots                                                                                                                                |
| `e2e/smoke.spec.ts`                   | Trusted Types under the production headers, 404, sitemap, share images, icons, `security.txt`                                                                                  |
| `e2e/pages.spec.ts`                   | each home: words, links, language, themes, pause, no JS                                                                                                                        |
| `e2e/tank-decor.spec.ts`              | the decor drawn anew each visit, under text spacing; it moves; snow kept through a resize; theme, pause, larger text                                                           |
| `e2e/tank-seabed.spec.ts`             | the seabed in place: one seed one floor, a new width, still and resting, sand under every foot, forced colours, text spacing                                                   |
| `e2e/tank-fish.spec.ts`               | fish swim and fit: colours, depth, wave, half-turns; a phone on its side keeps a phone's few fish; empty and failed lists; a slow /api/me                                      |
| `e2e/tank-swap.spec.ts`               | fish coming and going: one leaves out past a wall or faded, another comes in, about as many swimming                                                                           |
| `e2e/tank-card.spec.ts`               | the card by mouse and touch, clear of your fish's name as the tank is laid out; gone once the fish is yours                                                                    |
| `e2e/tank-cursor.spec.ts`             | the tank's cursors in each theme: the water, a fish, feeding, the words; the files served; forced colours                                                                      |
| `e2e/tank-list.spec.ts`               | the list by keyboard, mouse and touch; the row the keyboard moves to kept in sight                                                                                             |
| `e2e/tank-report.spec.ts`             | reporting, your fish's states, short screens, the foot in sight beside a fish's links, a wheel past the rows to them                                                           |
| `e2e/tank-fish-link.spec.ts`          | a link to a fish: held with its card open, the list opening on it, Escape, a missing fish, a failed answer, a bad number, copied links                                         |
| `e2e/tank-search.spec.ts`             | a search by link: a fish found is brought in and held, the list closed; none, bad text, too many, failed; the list returns                                                     |
| `e2e/tank-download.spec.ts`           | a fish's picture from the list by keyboard and from the card by mouse and finger: file, size, theme and colours read back                                                      |
| `e2e/tank-feed.spec.ts`               | feeding: the button by mouse, finger and key, crumbs dropped, the status line, Escape, a pane, the pause, reduced motion                                                       |
| `e2e/tank-hint.spec.ts`               | the first visit's hint: shown once the fish are in, ticked by a fish looked at and food given, folded for good, focus, French                                                  |
| `e2e/tank-phone.spec.ts`              | a phone: the words' share of the screen, no fish behind them, a card for every fish touched, with every link too, a press on a pane's button under a field refused             |
| `e2e/tank-maker.spec.ts`              | making a fish: keyboard, mouse, one colour everywhere, refusals, short screens; each way into the water                                                                        |
| `e2e/tank-descent.spec.ts`            | the page arriving from above the water: the camera, the sky by the hour, fish one by one, a key or a link, never held still                                                    |
| `e2e/tank-links.spec.ts`              | a fish's links: card, list, maker, your links, refusals, links taken off by the owner; the maker's tabs                                                                        |
| `e2e/tank-still.spec.ts`              | reduced motion, from the start or mid-visit (the fish stop, then swim again), a list late under the pause, no JavaScript                                                       |
| `e2e/a11y.spec.ts`                    | axe-core WCAG 2.2 AA everywhere, the first visit's hint too; forced colours; 14 px text                                                                                        |
| `e2e/not-found.spec.ts`               | the 404 in each language                                                                                                                                                       |
| `e2e/legal.spec.ts`                   | the legal page in each language: from the footer and back, a row by keyboard, a French browser, no JavaScript                                                                  |
| `e2e/api.spec.ts`                     | each engine: a fish made, the cookie hidden from scripts                                                                                                                       |
| `e2e/visual.spec.ts`                  | screenshots against baselines ([Visual tests](#visual-tests))                                                                                                                  |
| `e2e/gallery.spec.ts`                 | not a test: floors from a few seeds into `gallery/`, to look at (`npm run gallery`)                                                                                            |
| `e2e/clips.spec.ts`                   | not a test: the docs' clips and the postcard, recorded into `docs/media/` (`npm run media:clips`)                                                                              |

Unit test helpers: `tests/fixtures.ts` (the fish every kind of test shares) and `src/tank/attention-fixture.ts` (your fish held in a world without a page, for `attention.test.ts` and `own.test.ts`) and `src/tank/screen-fixture.ts` (a made-up `matchMedia` that reads the window's size and pointer, for `screen.test.ts` and `light.test.ts`).

Browser test helpers: `desktopOnly` and `mobileOnly` (`e2e/fixtures.ts`), which also lands the page's arrival as it loads unless a test asks for `descent`, and puts the first visit's hint away unless a test asks for `hint`; `castSize` (how many fish the device shows, a phone's either way up), `useFixedDay`, `seedRandom`, `seedSequence` (a random the same on every run), `bootPaused` (a seeded tank whose clock is paused before the page loads: only the time a test runs moves it, the same frames and draws on every run, for a test that needs a fish in a given place), `WAY` (the draw that sends a made fish one way into the water), `settled` (a pane slid in), `countFrames`, `nextFrames` (a frame already asked for has run), `reach` (a fish once a pointer reaches it), `simWait` (a timeout in the tank's own seconds, at the slowest engine's speed: WebKit in CI runs the world at half speed or less), `QUIET` (how long to watch for what must not happen) (`e2e/tank.ts`): a pause is proved by no frame, not by a position; `answer`, `answerFound`, `answerMaking`, `answerSearch` (`e2e/answers.ts`): the API's answers.

## Visual tests

Full-page screenshots against the baselines committed in `e2e/visual.spec.ts-snapshots/` (`e2e/visual.spec.ts`). Pixels differ between machines (fonts, rendering), so the shots are taken only in Playwright's Docker image, the one the browser test jobs run in, pinned by digest in `scripts/playwright-image.ts`.

```mermaid
flowchart LR
    accTitle: How the visual tests run
    accDescr: npm run test:visual builds dist/, then scripts/visual.ts pulls Playwright's image, pinned in scripts/playwright-image.ts, and starts it with no network. The spec serves dist/ and answers the API itself, then compares each shot with its baseline. A match passes. A diff fails the run, and CI uploads the images; after an intended change, npm run test:visual:update rewrites the baselines, to look at and commit.
    run["npm run test:visual<br/>vite build"] --> docker["scripts/visual.ts<br/>Playwright's image<br/>no network"]
    docker --> spec["e2e/visual.spec.ts<br/>serves dist/, answers /api"]
    spec --> same["same as the baseline<br/>pass"]
    spec --> diff["a diff<br/>fails; CI uploads visual-diff"]
    diff --> update["an intended change?<br/>npm run test:visual:update<br/>look at the PNGs, commit them"]
```

| Shot          | Shows                                                                    | Languages       | Themes                       |
| ------------- | ------------------------------------------------------------------------ | --------------- | ---------------------------- |
| `home`        | the home as a first visit finds it, the hint under the words             | English, French | Midnight, Daylight           |
| `list`        | the list open on the next fish, its card, the question to report it      | English, French | Midnight, Daylight           |
| `search`      | the list open, a GitHub name searched, your fish found in its room       | English, French | Midnight, Daylight           |
| `maker`       | the maker open from its fixed draws, named Bulle                         | English, French | Midnight, Daylight           |
| `maker-links` | the maker named, on its links' tab, a GitHub name typed                  | English         | Midnight, Daylight           |
| `links`       | the pane of your links open, for a fish with two                         | English, French | Midnight, Daylight           |
| `legal`       | the legal page as it loads, every row closed                             | English, French | Midnight, Daylight           |
| `404`         | an unknown address                                                       | English         | Midnight, Daylight           |
| `no-js`       | the home without JavaScript: the decor alone, and the line that says why | English         | the system's, dark and light |

Each shot is taken wide and on a phone, with touch (`VIEWPORTS` in `e2e/visual.spec.ts`).

| Held still            | How                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| the fish              | a fixed seed over a frozen copy of the part lists: a new part moves no fish (`e2e/picture.ts`, shared with `npm run media:brand`) |
| the theme, the random | stored, and `Math.random` fixed, before the page's scripts (`e2e/picture.ts`)                                                     |
| motion                | reduced: nothing moves by itself                                                                                                  |
| the fish's ages       | the clock set to one day (`e2e/visual.spec.ts`)                                                                                   |
| the network           | none in the container: a page that reaches out fails                                                                              |

- Needs Docker; the first run downloads the image (about 1 GB, 2.6 GB unpacked). Windows (not tried yet): Docker Desktop on WSL 2 or Hyper-V ([install](https://docs.docker.com/desktop/setup/install/windows-install/)); with neither, run the visual and Redis tests on Linux, or leave them to CI.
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
| Browser tests (engine): `Executable doesn't exist at /ms-playwright/...`                                                 | the image tag in `scripts/playwright-image.ts` is not the installed `@playwright/test`                                | set the image to that version's tag and digest (`docker buildx imagetools inspect`). Renovate moves both together, but a `[SECURITY]` PR moves the package alone: add the image there by hand |
| Browser tests (engine) or Visual, step "Pull Playwright's image": `Could not pull`                                       | the registry stayed slow or down through every try (`scripts/playwright-image.ts` kills a stuck pull and tries again) | re-run the failed jobs: "Browser tests" runs again with them                                                                                                                                  |
| every commit fails with `sh: 0: Illegal option --`                                                                       | `husky` was run with an argument: it rewrote `core.hooksPath`                                                         | `npx husky` with no argument; delete the stray folder it made                                                                                                                                 |
| a hook stops with "mise is needed"                                                                                       | the Git client cannot find `mise` (an editor, Git for Windows)                                                        | install mise so a new terminal finds it ([mise](https://mise.jdx.dev/installing-mise.html)), then `mise run setup`                                                                            |
| a hook fails while it installs a tool                                                                                    | `mise.toml` names a version not installed yet (a Renovate bump), offline                                              | go online, or `mise install` once you are                                                                                                                                                     |
| `redis.test.ts`: "CI must test the Redis store"                                                                          | CI without the Redis variables                                                                                        | run them through `npm run test:redis`, which sets them, as CI does (`.github/workflows/ci.yml`)                                                                                               |
| `redis.test.ts`: "must be a local address"                                                                               | `ASCIARIUM_TEST_REDIS_URL` names another host: the tests empty the database they reach                                | point it at `localhost`, never at Upstash                                                                                                                                                     |
| `npm run test:redis`: port 8079 in use                                                                                   | another SRH or service holds it                                                                                       | stop it; `docker compose -f config/redis-test.yml down` clears a run that was cut short                                                                                                       |
| `npm run test:redis`: `Could not pull the Redis and SRH images`                                                          | Docker Hub refused or timed out through every try (its pull limits count per address, and CI runners share theirs)    | re-run later; CI pulls through Google's cache first (`.github/workflows/ci.yml`), so there it means the cache and Docker Hub both failed                                                      |
| `npm run check` fails at `npm audit`                                                                                     | the audit needs the npm registry                                                                                      | run it online; `npm run check:fast` runs the rest offline                                                                                                                                     |
| `Could not start Docker`                                                                                                 | Docker is not installed, or its daemon is stopped                                                                     | install Docker, or start it: `npm run test:visual` and `npm run test:redis` need it                                                                                                           |
| `npm run media:clips`: "ffmpeg is not on the PATH"                                                                       | ffmpeg is not installed, or not on the PATH                                                                           | install it ([ffmpeg.org](https://ffmpeg.org/download.html)), then run the command again: the GIFs need it                                                                                     |
| `npm run media:clips`: "Over … MB"                                                                                       | a clip grew too long or too wide for `MAX_BYTES` (`scripts/clips.ts`)                                                 | shorten or narrow it in `e2e/clips.spec.ts`, then record it again (`-- --grep <clip>`); `tests/docs.test.ts` fails on a heavy one                                                             |
| `docs.test.ts`: "heights … side by side", "… wide, its file …" or "… px in one row"                                      | a shot or clip changed size, or a width was set by hand                                                               | set the widths again from the files' sizes, pairs at one height (`CLAUDE.md`, the pictures rule)                                                                                              |
| Visual: shots differ after an intended UI change                                                                         | the baselines still show the old look                                                                                 | `npm run test:visual:update`, look at the new PNGs, commit them with the change                                                                                                               |
| CodeQL: "advanced configurations cannot be processed when the default setup is enabled"                                  | GitHub's default setup was turned on again                                                                            | turn it off (Settings → Code security): `codeql.yml` is the analysis                                                                                                                          |
| a PR into `main` waits for a check that never comes                                                                      | a job was renamed; the branch rule expects the old `name:`                                                            | update the required checks ([GitHub settings](operations.md#github-settings)), or restore the name                                                                                            |
| CI step "Secret scan" fails                                                                                              | a secret in a commit, on any branch                                                                                   | rotate the secret first; then add the fingerprint gitleaks prints to a `.gitleaksignore` file                                                                                                 |
