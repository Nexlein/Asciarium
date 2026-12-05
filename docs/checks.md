# Checks

What runs where, from a commit to a release. `npm run check` is the shared core, the same locally and in CI; CI adds the secret scan over the history, zizmor online, the build, Lighthouse and the browser tests ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Where each check runs
    accDescr: A commit and a push run the Git hooks. A pull request runs the CI jobs, CodeQL, the Renovate config check and the Vercel preview. Five checks are required to merge into main; CodeQL is not required.
    commit["git commit, git push"] --> hooks["Git hooks<br/>pre-commit, commit-msg<br/>pre-push: check:fast"]
    hooks --> pr["Pull request"]
    pr --> core["Format, typecheck, test, build"]
    core --> lh["Lighthouse"]
    core --> bt["Browser tests"]
    pr --> rc["Renovate config"]
    pr --> vercel["Vercel preview"]
    pr -.-> codeql["CodeQL<br/>(not required)"]
    core --> main["Required to merge into main"]
    lh --> main
    bt --> main
    rc --> main
    vercel --> main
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

The Redis store's tests need a real Redis behind SRH, the open-source stand-in for Upstash's REST API ([Upstash](https://upstash.com/docs/redis/sdks/ts/developing)): CI always runs them; locally `npm run test` skips them, and `npm run test:redis` runs them in Docker (`config/redis-test.yml`).

## CI

| Workflow              | Job                            | Does                                                                                                           | Required on `main` |
| --------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------ |
| `ci.yml`              | Format, typecheck, test, build | tool versions, gitleaks over the history, `npm run check` with Redis and SRH as services, zizmor online, build | yes                |
| `ci.yml`              | Lighthouse                     | `dist/` with production headers, median of 3: performance ≥ 85, others ≥ 95                                    | yes                |
| `ci.yml`              | Browser tests (engine)         | Playwright: Chromium (desktop, mobile), Firefox, WebKit                                                        | via the next one   |
| `ci.yml`              | Browser tests                  | green only when every engine passed                                                                            | yes                |
| `codeql.yml`          | Analyze (language)             | extended security queries on TypeScript and workflows; also weekly                                             | no                 |
| `renovate-config.yml` | Renovate config                | validates `renovate.json` when a PR changes it                                                                 | yes                |
| Vercel                | Vercel                         | preview deployment of the PR, behind Vercel Authentication                                                     | yes                |
| `uptime.yml`          | Production answers             | every 6 hours from `main`: page, `/api/health`, 404                                                            | scheduled          |

Left out on purpose from the portfolio's CI: the CV PDF, the weekly rebuild. Visual tests and the docs screenshots come with the tank.

## Tests

| File                               | Checks                                                                                                                                                                                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/cookie.test.ts`            | the cookie: signature, attributes, the previous key while it rotates, every forged or changed cookie refused                                                                                                                                   |
| `server/form-token.test.ts`        | the form token: its shape, valid from 3 seconds to 30 minutes, forged or changed tokens refused                                                                                                                                                |
| `server/http.test.ts`              | answers and error statuses; query strings, Origin, content type, the body cap (declared, streamed, in bytes), JSON objects only                                                                                                                |
| `server/limits.test.ts`            | the limits of ADR 0007: per address and per block, by UTC hour and day; the tank counts only fish their network let through; reports per address; `Retry-After` to the end of the window; no part of the IP in a key                           |
| `server/network.test.ts`           | IPv4, IPv6 and mapped addresses cut to their networks; unreadable ones shared; only Vercel's header read; hashes keep no part of the IP and change each UTC day                                                                                |
| `server/routes/fish.test.ts`       | `GET` and `POST /api/fish`: the list and its edge cache; a new fish, its fields and its cookie; each refusal before Redis costs no store call; a browser with a fish, a removed one, a forged or lost cookie; a token once; the hourly limit   |
| `server/routes/form-token.test.ts` | `GET /api/form-token`: a token valid from 3 seconds, no cache, no store call                                                                                                                                                                   |
| `server/routes/health.test.ts`     | `GET /api/health`: `ok` kept 5 minutes at the edge, `moderation`, `unavailable`, `misconfigured` (variable names only in the log), a query string refused                                                                                      |
| `server/routes/me.test.ts`         | `GET /api/me`: the four states, no store call for a missing or forged cookie, the cookie renewed, and signed again while the key rotates                                                                                                       |
| `server/routes/report.test.ts`     | `POST /api/report`: 3 blocks hide a fish; a report again, an unknown fish, one's own fish; the network kept as hashes only; refusals before Redis cost no store call; a reporter whose fish does not swim; the daily limit                     |
| `server/serve.test.ts`             | a route gets the settings and the time; 500 when production lacks a setting (names only in the log), 503 when the store does not answer, 500 otherwise                                                                                         |
| `server/settings.test.ts`          | production needs Upstash and three keys of 32 bytes, and names what is missing; every other run gets the memory store and fixed keys; preview origins                                                                                          |
| `server/store/memory.test.ts`      | the store contract (`server/store/contract.ts`) on the memory store, and its expiry                                                                                                                                                            |
| `server/store/redis.test.ts`       | the same contract on Redis behind SRH (CI, `npm run test:redis`), what expires and when (each report on its own), the keys a fish uses, a removed fish; the REST calls, outages and spent quotas (503) and errors (500) with a stubbed `fetch` |
| `server/words.test.ts`             | the word check: listed and reserved words refused through leetspeak, separators, repeated letters and accents; short words only whole; innocent names swim; every list entry refused, every allowed word swims; fast                           |
| `shared/fish.test.ts`              | parts unique and turning round cleanly, the drawing both ways and its width, colours per part, untrusted parts and ids refused                                                                                                                 |
| `shared/name.test.ts`              | the name rules of ADR 0004: accepted scripts and characters, NFKC, apostrophes and hyphens, spaces, lengths, invisible and look-alike characters refused; over all of Unicode, every accepted name folds to ASCII                              |
| `tests/api.test.ts`                | every route of `docs/api.md` is a file in `api/` exporting exactly its methods; the files answer through the routes                                                                                                                            |
| `tests/docs.test.ts`               | links, anchors, paths, file names, scripts, indexes, diagram titles, ADR shape and references, CI job names, the API error table, the fish parts and counts in the design page                                                                 |
| `tests/headers.test.ts`            | CSP, Trusted Types, security headers, `/api` cache rule, region, vercel.app redirect, asset cache, no inline code in HTML                                                                                                                      |
| `tests/imports.test.ts`            | relative imports name the `.ts` file, never a `.js` one                                                                                                                                                                                        |
| `tests/tokens.test.ts`             | every theme sets the same inputs, the fish lightness and chroma included; every fish hue, 0 to 359, stays in sRGB and reads at WCAG AA, and so does ink; the light fallback repeats Daylight                                                   |
| `vite-plugins/api.test.ts`         | the local API: routes and methods, the `/api` headers of `vercel.json` under a route's own, a cookie without `Secure`, the address from the connection only, 404 and 405 as Vercel answers them, anything else passed on to Vite               |
| `e2e/smoke.spec.ts`                | the built page under the production CSP: no console error or CSP violation; `innerHTML` with a string throws (Trusted Types); unknown address → 404                                                                                            |
| `e2e/api.spec.ts`                  | in each engine, through `vite preview` and the local API: a page makes a fish, finds it again with the cookie, and page scripts never see the cookie                                                                                           |

## Problems

| Symptom                                                                                 | Cause                                                                                           | Fix                                                                                                                |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `no-secrets: gitleaks not found`                                                        | mise tools missing                                                                              | `mise install`, in the repo                                                                                        |
| hooks do not run                                                                        | `git config core.hooksPath` is not `.husky/_`                                                   | `npm install` (runs `husky`, never with arguments)                                                                 |
| Firefox or WebKit tests never run locally                                               | by design: local runs use Chromium                                                              | `npx playwright install firefox webkit`, then `CI=1 npx playwright test`                                           |
| `Port 4180 is in use`                                                                   | a preview of this repo is already running                                                       | stop it, or let Playwright reuse it (local runs only)                                                              |
| `e2e/api.spec.ts`: 429 `too-many`                                                       | a preview kept running between local runs counted more than 10 fish from your address this hour | stop it: the next run starts a fresh one, with an empty memory store                                               |
| Browser tests job slow on the Ubuntu mirror                                             | the runners' default apt mirror                                                                 | `.github/actions/browsers` switches mirrors; the timeout leaves room                                               |
| every commit fails with `sh: 0: Illegal option --`                                      | `husky` was run with an argument: it rewrote `core.hooksPath`                                   | `npx husky` with no argument; delete the stray folder it made                                                      |
| a hook stops with "mise is needed"                                                      | the Git client cannot find `mise` (an editor, Git for Windows)                                  | install mise so a new terminal finds it ([mise](https://mise.jdx.dev/installing-mise.html)), then `mise run setup` |
| a hook fails while it installs a tool                                                   | `mise.toml` names a version not installed yet (a Renovate bump), offline                        | go online, or `mise install` once you are                                                                          |
| `redis.test.ts`: "CI must test the Redis store"                                         | CI without the Redis variables                                                                  | the `check` job sets them, next to its services (`.github/workflows/ci.yml`)                                       |
| `redis.test.ts`: "must be a local address"                                              | `ASCIARIUM_TEST_REDIS_URL` names another host: the tests empty the database they reach          | point it at `localhost`, never at Upstash                                                                          |
| `npm run test:redis`: port 8079 in use                                                  | another SRH or service holds it                                                                 | stop it; `docker compose -f config/redis-test.yml down` clears a run that was cut short                            |
| `npm run check` fails at `npm audit`                                                    | the audit needs the npm registry                                                                | run it online; `npm run check:fast` runs the rest offline                                                          |
| "Found another Vite preview process for this project"                                   | Vite allows one `vite preview` per project; yours counts                                        | stop it, or keep it on port 4180: Playwright reuses it locally                                                     |
| CodeQL: "advanced configurations cannot be processed when the default setup is enabled" | GitHub's default setup was turned on again                                                      | turn it off (Settings → Code security): `codeql.yml` is the analysis                                               |
| a PR into `main` waits for a check that never comes                                     | a job was renamed; the branch rule expects the old `name:`                                      | update the required checks ([GitHub settings](operations.md#github-settings)), or restore the name                 |
| CI step "Secret scan" fails                                                             | a secret in a commit, on any branch                                                             | rotate the secret first; then add the fingerprint gitleaks prints to a `.gitleaksignore` file                      |
