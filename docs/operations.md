# Operations

Branches, releases, incidents and keys, the owner's setup, settings on GitHub and Vercel, secrets, scheduled jobs, updates.

## Branches and release

`main` is production. `dev` is the integration branch ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Branches, release and deploy
    accDescr: Work branches and Renovate PRs merge into dev. A release PR merges dev into main with a merge commit once the required checks pass. A push to main deploys production on Vercel.
    work["feat/*, fix/*, chore/*"] -- "PR" --> dev
    renovate["Renovate PRs, weekly"] -- "PR" --> dev
    dev -- "release PR, required checks,<br/>merge commit" --> main
    main --> prod["Vercel production<br/>asciarium.nexlein.dev"]
```

| Branch                       | From  | Merges into         | Notes                                                 |
| ---------------------------- | ----- | ------------------- | ----------------------------------------------------- |
| `feat/*`, `fix/*`, `chore/*` | `dev` | `dev` (PR)          | a Vercel preview per PR, behind Vercel Authentication |
| `dev`                        |       | `main` (release PR) | not protected; CI runs on its PRs                     |
| `main`                       |       |                     | protected, deploys production                         |

Release:

1. Open a PR from `dev` into `main` ("Release: ...").
2. Wait for every required check.
3. Merge with a merge commit (squash and rebase are off).
4. Vercel deploys production from `main`.
5. Run the uptime workflow by hand (Actions → Uptime check → Run workflow).

## Incidents and keys

| If                                                                                                                 | Do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The uptime check fails                                                                                             | job "Production answers": open the failed run, it names the address or the page text that broke; check Vercel's deployment and logs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A deploy is bad                                                                                                    | [Instant Rollback](https://vercel.com/docs/instant-rollback) to the last good one (Hobby: one step back), with no check; it runs with its own, older variables. Vercel then stops sending new deploys to the domain: fix through `dev`, release, then promote the fixed deployment (dashboard, or `vercel promote <deployment>`)                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The cookie key must change                                                                                         | move its value to `ASCIARIUM_COOKIE_KEY_PREVIOUS`, set a new `ASCIARIUM_COOKIE_KEY`, redeploy; remove the previous one once a cookie's lifetime has passed ([ADR 0003](adr/0003-one-fish-per-browser-signed-cookie.md)), or at once after a leak (returning visitors then lose the link to their fish)                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The form or IP key must change                                                                                     | set a new value, redeploy: open forms fetch a new token, today's counters restart                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| The Upstash token leaked                                                                                           | Vercel → Storage → the database → Settings → Rotate Secrets: the integration writes the new values into the project's variables; copy the new token from the Upstash console into `.env.local`; redeploy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| The uptime check says moderation waits (job "Nothing waits for moderation" only)                                   | `npm run moderate -- list` shows each fish that waits, with its id; then `npm run moderate -- delete <id>...` or `restore <id>...`: several ids take one answer (the script asks before each change). It needs `.env.local` ([below](#environment-variables)). The edge keeps the health answer a few minutes: the alert comes that late, and clears as late after your change ([API](api.md#health))                                                                                                                                                                                                                                                                                                                                                               |
| The uptime check says `/api/health: {"status":"unavailable"}`                                                      | the API answers 503: Redis does not answer. In Vercel's logs, `ERR max requests limit exceeded` means the Free plan's 500K commands of the month are spent ([billing](https://upstash.com/docs/redis/overall/billing)); Upstash's way out is fewer commands or a paid plan ([limit](https://upstash.com/docs/redis/troubleshooting/max_requests_limit)): Vercel → Storage → the database → Change Configuration, billed ([ADR 0002](adr/0002-upstash-redis-over-rest.md)). Any other error: Upstash's status, then Vercel's                                                                                                                                                                                                                                         |
| The fish are lost, or the database is broken                                                                       | load the last export ([ADR 0017](adr/0017-backup-the-fish-only.md)) into an empty database, before visitors make fish: theirs would take numbers from #0 again and block the import. Either a new database, made as in step 5 of the [owner setup](#owner-setup) and connected to the project in place of the old one, then a redeploy so production reads its variables, and its REST URL and token in `.env.local`; or this one emptied with [`FLUSHDB`](https://upstash.com/docs/redis/commands/server/flushdb), which deletes everything for good. Then `npm run moderate -- import <file>`; if it is cut, run it again the same day with the same file: the fish already loaded stay as they are, the others follow, and a run whose answer was lost says done |
| A notice asks to remove a fish (a notice under the [DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj), Art. 16) | it names the fish by number or name: `npm run moderate -- find <number>...` shows a swimming fish with its id (`/api/fish` lists the latest only); a hidden one is in `list`; for a name alone, ask for the number shown next to it ([ADR 0012](adr/0012-fish-numbers.md)). Then `hide <id>` while you judge, `delete <id>` or `restore <id>`, and answer the sender                                                                                                                                                                                                                                                                                                                                                                                                |

## Owner setup

Done by the owner on each service; Claude prepares the repo side.

| Step | Where                                                                                                    | What                                                                                                                                                                                                                               | State                           |
| ---- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1    | Vercel → Add New → Project                                                                               | import `Nexlein/Asciarium`; framework Vite, build `npm run build`, output `dist`, branch `main`                                                                                                                                    | done                            |
| 2    | Vercel → Project → Analytics, Speed Insights                                                             | leave both off ([ADR 0006](adr/0006-ip-hash-24-hours.md))                                                                                                                                                                          | done                            |
| 3    | Vercel → Domains, then Porkbun → DNS                                                                     | add `asciarium.nexlein.dev`; at Porkbun a `CNAME` `asciarium` with the value Vercel shows                                                                                                                                          | done                            |
| 4    | repo (Claude)                                                                                            | redirect the project's vercel.app address to the domain; require the "Vercel" check on `main`                                                                                                                                      | done                            |
| 5    | Vercel → Storage → Upstash for Redis                                                                     | region Frankfurt (EU), Free plan; connect to **Production only**; Settings → Allowed Environments: Production only                                                                                                                 | done                            |
| 6    | Vercel → Settings → Environment Variables                                                                | the keys below, type Secret, Production only                                                                                                                                                                                       | done                            |
| 7    | Vercel → Firewall                                                                                        | one rate-limit rule on `/api/` per IP (Hobby allows one)                                                                                                                                                                           | before release of the API       |
| 8    | github.com/settings/installations → Mend Renovate → Configure                                            | add `Nexlein/Asciarium`; not before: with no `renovate.json` on `main`, Renovate opens an onboarding PR there                                                                                                                      | done                            |
| 9    | asciarium.nexlein.dev                                                                                    | make your fish before the site is linked anywhere: it is #0 ([ADR 0012](adr/0012-fish-numbers.md)). If a visitor got there first: `npm run moderate -- swap <your id> <their id>` (your id is in `/api/me`, theirs in `/api/fish`) | when the API reaches production |
| 10   | nexlein.dev's legal page (Portfolio [#182](https://github.com/Nexlein/Portfolio/pull/182), in its `dev`) | its Asciarium section ([legal.html#asciarium](https://nexlein.dev/legal.html#asciarium)) is live before the API goes public; Asciarium's footer links to it                                                                        | before release of the API       |
| 11   | your machine, with `.env.local`                                                                          | back up the fish: `npm run moderate -- export <file>`, a file outside the repo that each export replaces; after your fish #0, after each `delete`, and once a month ([ADR 0017](adr/0017-backup-the-fish-only.md))                 | when the API reaches production |

## Environment variables

Names in `.env.example`. Every value is a Vercel variable of type Secret: it cannot be read back once saved. Never in the repo, never in a preview ([ADR 0011](adr/0011-environments-and-local-api.md)).

| Name                                                 | Used for                                                      | Set by                              | Environments                              |
| ---------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------- | ----------------------------------------- |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN`               | Upstash Redis over REST                                       | the Marketplace integration         | Production                                |
| `ASCIARIUM_COOKIE_KEY`                               | signs the "my fish" cookie                                    | the owner                           | Production                                |
| `ASCIARIUM_FORM_KEY`                                 | signs the form token                                          | the owner                           | Production                                |
| `ASCIARIUM_IP_KEY`                                   | hashes IPs for limits and reports                             | the owner                           | Production                                |
| `ASCIARIUM_COOKIE_KEY_PREVIOUS`                      | the old cookie key, only while it rotates                     | the owner                           | Production                                |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` (copy)        | the owner's moderation script                                 | the owner, from the Upstash console | his machine: `.env.local`, ignored by Git |
| `KV_URL`, `REDIS_URL`, `KV_REST_API_READ_ONLY_TOKEN` | nothing: the integration sets them, the code never reads them | the Marketplace integration         | Production                                |

Generate each key with `openssl rand -base64 32`. Previews, local runs and tests use the in-memory store and fixed test keys; in Production, a missing required variable (all but `ASCIARIUM_COOKIE_KEY_PREVIOUS`) makes the API answer 500 ([ADR 0011](adr/0011-environments-and-local-api.md)).

## GitHub settings

| Setting                         | Value                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Merge                           | merge commits only; branches kept after merge                                                                                   |
| `main` protection               | required: the checks marked so in [Checks](checks.md#ci); admins included; no force push, no deletion                           |
| Actions                         | every action pinned by commit SHA (required); workflow token read-only; fork PRs from first-time contributors wait for approval |
| Secret scanning                 | on, with push protection; gitleaks in the hooks and in CI ([Checks](checks.md#ci))                                              |
| Private vulnerability reporting | on ([SECURITY.md](../SECURITY.md))                                                                                              |
| Dependabot                      | alerts on, read by Renovate; security updates off: their PRs target `main` and skip `dev`; version updates by Renovate          |
| Code scanning                   | `codeql.yml`; the default setup stays off                                                                                       |
| Issues                          | on; wiki and projects off                                                                                                       |

## Vercel settings

| Setting                   | Value                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Project                   | `asciarium`, team `nexlein-s-projects`; framework Vite, build `npm run build`, output `dist`, production branch `main`                   |
| Region, Node              | the region in `vercel.json`; the Node major in `package.json` `engines`                                                                  |
| Domains                   | `asciarium.nexlein.dev` (a `CNAME` at Porkbun); `asciarium.vercel.app` redirects there (308) in `vercel.json`                            |
| Deployment Protection     | Vercel Authentication on previews: a preview answers 302 to Vercel's login                                                               |
| Vercel Toolbar            | off, on previews and production: it injects scripts from another Vercel host, which the CSP blocks                                       |
| Analytics, Speed Insights | off ([ADR 0006](adr/0006-ip-hash-24-hours.md))                                                                                           |
| Storage                   | Upstash for Redis `asciarium`: Free plan, region `fra1`, eviction off, Production only ([ADR 0002](adr/0002-upstash-redis-over-rest.md)) |

## Scheduled jobs

| Job          | When               | Where                          |
| ------------ | ------------------ | ------------------------------ |
| Uptime check | every 6 hours      | `.github/workflows/uptime.yml` |
| CodeQL       | Mondays, 04:30 UTC | `.github/workflows/codeql.yml` |
| Renovate     | Mondays            | `renovate.json`                |

GitHub stops scheduled workflows after 60 days without activity on a public repo; the Actions tab turns them back on ([GitHub docs](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow)).

## Updates

| What              | How                                                                                                                                                                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm packages      | Renovate: one PR for minor and patch (merges itself into `dev`), one per major                                                                                                                                                                        |
| GitHub Actions    | Renovate, 7 days after a release, pinned by commit SHA                                                                                                                                                                                                |
| Security fixes    | Renovate, from GitHub's Dependabot alerts, at once into `dev`: no schedule, no release-age wait ([`vulnerabilityAlerts`](https://docs.renovatebot.com/configuration-options/#vulnerabilityalerts))                                                    |
| mise tools        | Renovate, 3 days after a release                                                                                                                                                                                                                      |
| Redis test images | Renovate, one PR for Redis and SRH (`config/redis-test.yml`), 7 days after a release; Redis held on 8.4, the newest Upstash speaks (`renovate.json`)                                                                                                  |
| Playwright        | Renovate, one PR for `@playwright/test` (pinned exactly in `package.json`) and the browser tests' image (`ci.yml`), merged once the package is 3 days old: the image carries that version's browsers; a new digest of the same tag waits for a review |
| Node              | `mise.toml` and `engines` take the major; a new major moves both and `@types/node`                                                                                                                                                                    |

Renovate reads `renovate.json` from `main`: it starts after the first release.
