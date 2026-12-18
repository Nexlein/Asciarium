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

### First release of the tank

`main` still serves the placeholder page. Before its release PR is merged:

1. The firewall rule is on ([step 7](#owner-setup)).
2. The legal page is Asciarium's own (`/legal.html`, [ADR 0044](adr/0044-asciarium-s-own-legal-page.md)), and its texts are signed off (step 11).
3. The Upstash variables are of type Secret (step 13, [variables](#environment-variables)).
4. On a preview of `dev` (signed in to Vercel: previews are protected), `/api/` answers carry no `access-control-allow-origin`: Vercel adds one to static files ([ADR 0007](adr/0007-no-captcha.md)).
5. Step 4 of the [status](../README.md#status) is done: the audit, and a pass on real phones, a screen reader and Windows.
6. `.env.local` is on your machine (step 9): the first export needs it (step 12), and so does `npm run moderate` if a visitor makes #0 first (step 10).
7. The database got a request in the last 30 days: until production reads it, nothing does, and Upstash deletes a free database idle that long ([FAQ](https://upstash.com/docs/redis/help/faq), [ADR 0002](adr/0002-upstash-redis-over-rest.md)). Upstash console → the database → CLI: running `DBSIZE` there is such a request, whatever it answers (0 until the release).
8. The legal page says what [ADR 0054](adr/0054-a-young-fish-s-report-reaches-the-owner.md) changed: a report from a fish under a day old puts the reported fish in front of you, and counts on the network's report limits. Words in `legal` (`src/i18n/en.ts`, `fr.ts`), signed off by you.

Once it is in production:

1. Make fish #0 (step 10).
2. The first export (step 12).
3. The same `access-control-allow-origin` check on production ([ADR 0007](adr/0007-no-captcha.md)).
4. The sitemap in Search Console (step 14), then the Portfolio's link (step 15).
5. Launch week: the uptime check runs every hour (`schedule` in `.github/workflows/uptime.yml`), so a fish that waits for you mails you within the hour. A week after the launch post, set it back to every 6 hours (`'23 */6 * * *'`) in a PR into `dev`: it acts once released, scheduled workflows run from `main`. Hourly runs cost nothing: standard GitHub-hosted runners are free in public repositories ([GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).
6. Launch week: [watch Vercel's usage](#watch-vercels-usage) once a day.

## Incidents and keys

| If                                                                                                                 | Do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The uptime check fails                                                                                             | job "Production answers": open the failed run, it names the address or the page text that broke; check Vercel's deployment and logs: Hobby keeps runtime logs one hour ([logs](https://vercel.com/docs/logs/runtime)), so read them at once, or run the check by hand and open them while it fails                                                                                                                                                                                                                                                                                                                                    |
| Vercel's usage climbs, or the site answers `503 DEPLOYMENT_PAUSED`                                                 | [watch Vercel's usage](#watch-vercels-usage); against a flood, Firewall → Attack Mode, or block the addresses (10 on Hobby): what the firewall blocks counts toward no CDN request ([WAF usage](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing#free-features-usage))                                                                                                                                                                                                                                                                                                                                            |
| A deploy is bad                                                                                                    | [Instant Rollback](https://vercel.com/docs/instant-rollback) to the last good one (Hobby: one step back), with no check; it runs with its own, older variables. Vercel then stops sending new deploys to the domain: fix through `dev`, release, then promote the fixed deployment (dashboard, or `vercel promote <deployment>`)                                                                                                                                                                                                                                                                                                      |
| The cookie key must change                                                                                         | set the old value (from your password manager: Vercel cannot show it) as `ASCIARIUM_COOKIE_KEY_PREVIOUS`, a new `ASCIARIUM_COOKIE_KEY`, redeploy; remove the previous one once a cookie's lifetime has passed ([ADR 0003](adr/0003-one-fish-per-browser-signed-cookie.md)). Old value lost, or after a leak: the new key alone, and returning visitors lose the link to their fish                                                                                                                                                                                                                                                    |
| The form or IP key must change                                                                                     | set a new value, redeploy: open forms fetch a new token, today's counters restart                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The Upstash token leaked                                                                                           | [rotate it](#rotate-the-upstash-token)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The uptime check says moderation waits (job "Nothing waits for moderation" only)                                   | `npm run moderate -- list` shows each fish that waits, with its id, and under it the fish that reported it in the last 24 hours (number, name, state, id): fish that report good ones again and again go with `hide` or `delete`. A swimming fish with none was reported by fish under a day old ([ADR 0054](adr/0054-a-young-fish-s-report-reaches-the-owner.md)). Then `npm run moderate -- delete <id>...` or `restore <id>...`: several ids take one answer (the script asks before each change). It needs `.env.local` ([below](#environment-variables)). The alert comes, and clears, a few minutes late ([API](api.md#health)) |
| The uptime check says `/api/health: {"status":"unavailable"}`                                                      | the API answers 503: Redis does not answer. In Vercel's logs, `ERR max requests limit exceeded` means the Free plan's 500K commands of the month are spent ([billing](https://upstash.com/docs/redis/overall/billing)); Upstash's way out is fewer commands or a paid plan ([limit](https://upstash.com/docs/redis/troubleshooting/max_requests_limit)): Vercel → Storage → the database → Change Configuration, billed ([ADR 0002](adr/0002-upstash-redis-over-rest.md)). Any other error: Upstash's status, then Vercel's                                                                                                           |
| The uptime check says `/api/health: {"status":"full"}`                                                             | Upstash refuses writes: the database reached its plan's data size, 256 MB on Free ([pricing](https://upstash.com/docs/redis/overall/pricing)). New fish, reports and links answer 503; the list still shows. Upstash console → the database: its data size. The way out is a paid plan (Vercel → Storage → the database → Change Configuration, billed: your decision) or fewer fish. Health says it for a day after the last refused write it saw ([ADR 0053](adr/0053-signs-the-store-outgrows-its-plan.md))                                                                                                                        |
| The monthly export says more than 20,000 swimming                                                                  | the search reads every swimming fish each time ([ADR 0043](adr/0043-search-by-link.md)): add the index by link before the next month ([ADR 0053](adr/0053-signs-the-store-outgrows-its-plan.md))                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| The fish are lost, or the database is broken                                                                       | [restore them](#restore-the-fish)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| A notice asks to remove a fish (a notice under the [DSA](https://eur-lex.europa.eu/eli/reg/2022/2065/oj), Art. 16) | it names the fish by number or name: `npm run moderate -- find <number>...` shows a swimming fish with its id (`/api/fish` lists the latest only), and `hide` and `delete` take its number too; a hidden one is in `list`; for a name alone, ask for the number shown next to it ([ADR 0012](adr/0012-fish-numbers.md)). Then `hide <id>` while you judge, `delete <id>` or `restore <id>`, and answer the sender. A notice about a fish's link only: `unlink <id>` takes its links off for good (its visitor can no longer change them) and leaves it swimming ([ADR 0033](adr/0033-links-on-a-fish.md))                             |
| A wave of spam fish: many new fish with one name or one link, or the list full of them                             | [pause new fish, clean up, reopen](#a-wave-of-spam-fish)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A visitor asks for their data ([GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) Art. 15)                      | [check it is theirs, then answer](#a-visitors-request-about-their-data), within one month                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| A visitor asks to erase their fish ([GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) Art. 17)                 | [check it is theirs, then delete](#a-visitors-request-about-their-data), within one month                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

### A wave of spam fish

The tank takes `LIMITS.tankPerDay` new fish a UTC day (`server/rules.ts`); a few networks can fill the visible list in hours, and the cap then closes the tank to everyone until midnight UTC ([ADR 0015](adr/0015-one-fish-per-browser-limits-only-against-scripts.md)).

1. Pause new fish: Vercel → the project → Firewall → ⋯ → Configure → Add New… → Rule. Name it "Pause new fish"; If Method Equals `POST` AND Request Path Equals `/api/fish`; Then Deny. Save Rule, then Review Changes → Publish. It acts at once, with no redeploy; Hobby allows 3 custom rules ([custom rules](https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules), [conditions](https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration), [limits](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing#firewall-limits)). The rest of the tank works; a visitor who sends a fish gets Vercel's 403, which the page reads as "the tank takes no more new fish today" ([API](api.md#making-a-fish)). Denied requests count toward no CDN request ([deny](https://vercel.com/docs/vercel-firewall/firewall-concepts#deny)).
2. Find the wave: the list shows the latest fish with their numbers; `npm run moderate -- find 140-239` shows each fish of a range with its id (100 numbers a range at most).
3. Clean up: `npm run moderate -- hide 140-239` while you judge, or `delete 140-239`; each fish is shown before the one question, and a real fish inside the range can go back with `restore <id>`. Then `npm run moderate -- export <file>` ([step 12](#owner-setup)).
4. Reopen the day, if the wave reached the cap: Upstash console → the database → CLI: `DEL limit:tank:<YYYY-MM-DD>`, today's UTC date ([DEL](https://upstash.com/docs/redis/commands/generic/del)). A function instance that already met the full cap keeps refusing until midnight UTC: redeploy production (Deployments → ⋯ on the current one → Redeploy, [Vercel](https://vercel.com/docs/deployments/managing-deployments#redeploy-a-project)), so new instances serve it.
5. Remove the pause: Firewall → ⋯ → Configure → the rule → delete or disable it, then Review Changes → Publish ([custom rules](https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules#custom-rule-configuration)). Keep it while the wave goes on: the networks' limits still let each one make fish again the next hour.

### A visitor's request about their data

A fish's number is public, and so are the latest ids (`/api/fish`): check that the request comes from the fish's maker before you send or delete anything ([GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) Art. 12(6)). Answer within one month; for a hard case, two months more if you tell them why within the first (Art. 12(3)).

1. Proof, by the fish's state:
    - swimming: give them a code, such as `check-4821`, to set as its GitHub link (Your links on the page, Vos liens in French). `npm run moderate -- find <number>` then shows `https://github.com/check-4821`;
    - swimming, its links taken off (`unlink`), a day old or more: first `npm run moderate -- restore <id of #0>` (`find 0` gives it), so earlier reports of your fish cannot add up with this one. Name a UTC day. That day, they open `https://asciarium.nexlein.dev/?fish=0`, choose Report in the list, then Report again. Before the day ends, Upstash console → the database → CLI: `HGETALL reports:<id of #0>:by` lists the ids of the fish that reported it in the last 24 hours, each followed by its time in milliseconds (`node -e "console.log(new Date(<time>).toISOString())"` reads it, in UTC): theirs must be there, with a time after your first `restore`. An older time means they had reported #0 already: it proves nothing, and that day's report answered `already`. Then wait until that entry is gone, 24 hours after its time, and name a new day. Then `restore <id of #0>` again, so this report no longer counts toward hiding your fish. Meanwhile #0 hides only if two other networks report it too, and `restore` puts it back. A fish under a day old leaves no trace there ([ADR 0054](adr/0054-a-young-fish-s-report-reaches-the-owner.md)): wait a day;
    - hidden: its maker can neither report nor change links, so nothing proves it is theirs. Refuse, and say why: you cannot identify them (Art. 11(2), Art. 12(2)). You may still delete the fish as moderation.
2. Access (Art. 15): send what `find` (or `list`, for a hidden fish) shows: number, name, drawing, state, id, links; and when it was made: `createdAt` in `/api/fish/<number>` for a swimming fish, in your last export for a hidden one. Nothing else is tied to the fish but, for a day at most, the reports it made and its count of link changes; network codes are keyed hashes kept a day at most, which name no fish ([ADR 0006](adr/0006-ip-hash-24-hours.md)). Link the [legal page](https://asciarium.nexlein.dev/legal.html) for the purposes, the recipients, how long each thing is kept and the right to complain (Art. 15(1)).
3. Erasure (Art. 17): `npm run moderate -- delete <id>`, then `export <file>` at once, so the backup no longer holds it ([ADR 0017](adr/0017-backup-the-fish-only.md)). Tell them what stays:
    - its number and id on a removal record, which also keeps `unlinked` if you took its links off; the number stays taken;
    - for a day at most: its reports on other fish, and its count of link changes (`limit:links:fish:<day>:<id>`, `server/limits.ts`);
    - in the edge's copy of the list: about a minute, up to a day while the store fails (`LIST_CACHE` in `server/rules.ts`);
    - their cookie, which names a deleted fish: that browser makes no new fish while it lasts.

### Watch Vercel's usage

Decided on 2026-12-18: the tank stays on Hobby, which includes the first 1,000,000 CDN requests and 1,000,000 function invocations, 4 hours of Active CPU and 360 GB-hrs of Provisioned Memory ([Hobby](https://vercel.com/docs/plans/hobby), [functions](https://vercel.com/docs/functions/usage-and-pricing)). A first visit makes about 12 CDN requests, so about 80K first visits fill it; the Portfolio shares the count if it is on the same team. Past an included limit, Vercel can pause the team, every project in it, and a paused Hobby team does not resume on its own ([fair use](https://vercel.com/docs/limits/fair-use-guidelines)).

1. When: once a day in launch week, then once a week.
2. Where: Vercel dashboard, team `nexlein-s-projects` → Usage in the sidebar. On Hobby it shows a chart per metric; the caret opens one full page ([CDN usage](https://vercel.com/docs/manage-cdn-usage#managing-cdn-requests)). Read CDN Requests, Function Invocations, Active CPU and Provisioned Memory.
3. At 70% of any of them (700,000 CDN requests or function invocations, 2.8 CPU-hours of Active CPU, 252 GB-hrs of Provisioned Memory): decide whether to move to Pro, billed: $20 a developer seat a month; Settings → Billing → Upgrade ([Hobby](https://vercel.com/docs/plans/hobby#upgrading-to-pro)). Against bots rather than visitors, the firewall first: what it blocks counts nothing.
4. Paused anyway: production answers `503 DEPLOYMENT_PAUSED`, and the uptime check fails. Hobby usually waits 30 days, and nothing resumes it on its own ([DEPLOYMENT_PAUSED](https://vercel.com/docs/errors/DEPLOYMENT_PAUSED)). Your decision: wait, or ask [Vercel Support](https://vercel.com/help), or move to Pro. A paused Hobby team cannot start a Pro trial: Vercel's way out is a new Pro team with a card, and the projects transferred to it ([functions](https://vercel.com/docs/functions/usage-and-pricing#what-happens-when-a-hobby-team-exceeds-its-fluid-compute-allowance)). Then, where the banner offers it, Resume Project on each paused project's overview, and check the production address a few minutes later.

### Rotate the Upstash token

1. Vercel → Integrations → Upstash → Installed Products → the database → Settings → Secure This Resource → Rotate Secrets: the integration writes the new values into the project's variables ([Vercel](https://vercel.com/docs/environment-variables/rotating-secrets#rotating-credentials-for-integrations)). No Rotate Secrets there: Log into provider, reset the token in the Upstash console; the new values reach Vercel the same way.
2. Redeploy at once: the old token may stop working right away, and a deployment keeps the values it was built with.
3. Copy the new token from the Upstash console into `.env.local`.

### Restore the fish

Load the last export ([ADR 0017](adr/0017-backup-the-fish-only.md)) into an empty database, before visitors make fish: theirs would take numbers from #0 again and block the import.

1. Get an empty database, one of two ways:
    - a new one, made as in steps 5 and 13 of the [owner setup](#owner-setup) and connected to the project in place of the old one; redeploy, so production reads its variables; its REST URL and token into `.env.local` (step 9);
    - this one, emptied with [`FLUSHDB`](https://upstash.com/docs/redis/commands/server/flushdb) (Upstash console → the database → CLI tab): it deletes everything for good.
2. Run `npm run moderate -- import <file>`. Before it asks, it names each fish whose name today's name rules would refuse or change, as each export does ([ADR 0052](adr/0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md)): they load as they are; delete any you would not keep afterwards (`npm run moderate -- delete <id>`).
3. If it stops partway, run it again with the same file before `LOADED_TTL_S` (`server/store/store.ts`) has passed since the first run: the fish already loaded stay as they are, the others follow, and a run whose answer was lost says done.
4. Past that, it says the database holds fish: `FLUSHDB`, then import again. Fish made since are lost.

To rehearse, load an export into the local stand-in the Redis tests use, in a terminal of its own:

1. `docker compose -f config/redis-test.yml up -d --wait`, then a few seconds for SRH to start.
2. Point the script at it: `export KV_REST_API_URL=http://localhost:8079 KV_REST_API_TOKEN=test-token` (PowerShell: `$env:KV_REST_API_URL='http://localhost:8079'; $env:KV_REST_API_TOKEN='test-token'`). Variables set in the shell win over `.env.local`, which must still exist.
3. `npm run moderate -- import <file>`, then `npm run moderate -- find 0`: your fish is back.
4. `docker compose -f config/redis-test.yml down`, and close that terminal: a later run there would read the stand-in.

## Owner setup

Done by the owner on each service; Claude prepares the repo side.

| Step | Where                                                                                     | What                                                                                                                                                                                                                                                                                                     | State                           |
| ---- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1    | Vercel → Add New → Project                                                                | import `Nexlein/Asciarium` as in [Vercel settings](#vercel-settings)                                                                                                                                                                                                                                     | done                            |
| 2    | Vercel → Project → Analytics, Speed Insights                                              | leave both off ([ADR 0006](adr/0006-ip-hash-24-hours.md))                                                                                                                                                                                                                                                | done                            |
| 3    | Vercel → Domains, then Porkbun → DNS                                                      | add `asciarium.nexlein.dev`; at Porkbun a `CNAME` `asciarium` with the value Vercel shows                                                                                                                                                                                                                | done                            |
| 4    | repo (Claude)                                                                             | redirect the project's vercel.app address to the domain; require the "Vercel" check on `main`                                                                                                                                                                                                            | done                            |
| 5    | Vercel → Storage → Upstash for Redis                                                      | region Frankfurt (EU), Free plan; connect to **Production only**; Settings → Allowed Environments: Production only                                                                                                                                                                                       | done                            |
| 6    | Vercel → Settings → Environment Variables                                                 | the keys below, type Secret, Production only; generate each, save it in your password manager first (Vercel cannot show it again), then paste it                                                                                                                                                         | done                            |
| 7    | Vercel → Firewall                                                                         | one rate-limit rule (Hobby allows one): requests whose path starts with `/api/`, keyed by IP, a fixed window of 10 minutes, 100 requests, then 429 ([ADR 0020](adr/0020-command-budget-per-network.md))                                                                                                  | before release of the API       |
| 8    | github.com/settings/installations → Mend Renovate → Configure                             | add `Nexlein/Asciarium`, once `renovate.json` is on `main`                                                                                                                                                                                                                                               | done                            |
| 9    | your machine, repo root                                                                   | create `.env.local` (ignored by Git) with `KV_REST_API_URL=` and `KV_REST_API_TOKEN=` and the values from the database's page in the Upstash console (names in `.env.example`); then `npm run moderate` runs from the repo root. Every moderation, export and restore row needs it                       | before step 10                  |
| 10   | asciarium.nexlein.dev                                                                     | make your fish before the site is linked anywhere: it is #0 ([ADR 0012](adr/0012-fish-numbers.md)). If a visitor got there first: `npm run moderate -- swap <your id> <their id>` (your id is in `/api/me`, theirs in `/api/fish`)                                                                       | when the API reaches production |
| 11   | Asciarium's legal page (`legal.html`, [ADR 0044](adr/0044-asciarium-s-own-legal-page.md)) | its English and French texts (`legal` in `src/i18n/en.ts`, `fr.ts`) signed off on 2026-12-14; the footer of every other page links to it. The portfolio's Asciarium section gives way to a link to it in Portfolio [#199](https://github.com/Nexlein/Portfolio/pull/199), which ships after this release | done                            |
| 12   | your machine, with `.env.local`                                                           | back up the fish: `npm run moderate -- export <file>`, a file outside the repo that each export replaces; after your fish #0, after each `delete`, and once a month ([ADR 0017](adr/0017-backup-the-fish-only.md))                                                                                       | when the API reaches production |
| 13   | Vercel → Storage → the database                                                           | its variables as Secret: [the steps](#integration-variables-as-secret)                                                                                                                                                                                                                                   | before release of the API       |
| 14   | Google Search Console, the `nexlein.dev` Domain property                                  | it covers every subdomain ([Google](https://support.google.com/webmasters/answer/34592)): Sitemaps → add `https://asciarium.nexlein.dev/sitemap.xml`                                                                                                                                                     | after release of the tank       |
| 15   | nexlein.dev (Portfolio repo)                                                              | a link to asciarium.nexlein.dev, once your fish #0 swims (step 10)                                                                                                                                                                                                                                       | after release of the tank       |

## Environment variables

Names in `.env.example`. Never in the repo, never in a preview ([ADR 0011](adr/0011-environments-and-local-api.md)). A Vercel variable of type Secret cannot be read back once saved ([Vercel](https://vercel.com/docs/environment-variables/sensitive-environment-variables)).

| Name                                                 | Used for                                                      | Set by                              | Environments                              | Type                 |
| ---------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------- | ----------------------------------------- | -------------------- |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN`               | Upstash Redis over REST                                       | the Marketplace integration         | Production                                | Secret after step 13 |
| `ASCIARIUM_COOKIE_KEY`                               | signs the "my fish" cookie                                    | the owner                           | Production                                | Secret               |
| `ASCIARIUM_FORM_KEY`                                 | signs the form token                                          | the owner                           | Production                                | Secret               |
| `ASCIARIUM_IP_KEY`                                   | hashes IPs for limits and reports                             | the owner                           | Production                                | Secret               |
| `ASCIARIUM_COOKIE_KEY_PREVIOUS`                      | the old cookie key, only while it rotates                     | the owner                           | Production                                | Secret               |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` (copy)        | the owner's moderation script                                 | the owner, from the Upstash console | his machine: `.env.local`, ignored by Git | a file               |
| `KV_URL`, `REDIS_URL`, `KV_REST_API_READ_ONLY_TOKEN` | nothing: the integration sets them, the code never reads them | the Marketplace integration         | Production                                | Secret after step 13 |

Generate each key with `openssl rand -base64 32`. Previews, local runs and tests use the in-memory store and fixed test keys; in Production, a missing required variable (all but `ASCIARIUM_COOKIE_KEY_PREVIOUS`) makes the API answer 500 ([ADR 0011](adr/0011-environments-and-local-api.md)).

### Integration variables as Secret

The variables list cannot make the integration's variables Secret ([Vercel](https://vercel.com/docs/environment-variables/sensitive-environment-variables#sensitive-environment-variables-for-integrations)). Step 13 of the [owner setup](#owner-setup):

1. Vercel → Storage → the database: disconnect it from the project.
2. Rotate its secrets ([step 1 of the rotation](#rotate-the-upstash-token)), so the values that could be read stop working.
3. Connect it to the project again: Production only, then Sensitive in the advanced options (a connection that includes Development cannot have it).
4. Redeploy, and copy the new token from the Upstash console into `.env.local`.

## GitHub settings

| Setting                         | Value                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Merge                           | merge commits only; head branches deleted after merge                                                                           |
| `main` protection               | required: the checks marked so in [Checks](checks.md#ci); admins included; no force push, no deletion                           |
| Actions                         | every action pinned by commit SHA (required); workflow token read-only; fork PRs from first-time contributors wait for approval |
| Secret scanning                 | on, with push protection; gitleaks in the hooks and in CI ([Checks](checks.md#ci))                                              |
| Private vulnerability reporting | on ([SECURITY.md](../SECURITY.md))                                                                                              |
| Dependabot                      | alerts on, read by Renovate; security updates off: their PRs target `main` and skip `dev`; version updates by Renovate          |
| Code scanning                   | `codeql.yml`; the default setup stays off                                                                                       |
| Issues                          | on; wiki and projects off                                                                                                       |

## Vercel settings

| Setting                   | Value                                                                                                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project                   | `asciarium`, team `nexlein-s-projects`; framework Vite, build `npm run build`, output `dist`, production branch `main`                                                                                    |
| Region, Node              | the region in `vercel.json`; the Node major in `package.json` `engines`                                                                                                                                   |
| Domains                   | `asciarium.nexlein.dev` (a `CNAME` at Porkbun); `asciarium.vercel.app` redirects there (308) in `vercel.json`                                                                                             |
| Deployment Protection     | Vercel Authentication on previews: a preview answers 302 to Vercel's login                                                                                                                                |
| Vercel Toolbar            | off, on previews and production: it injects scripts from another Vercel host, which the CSP blocks                                                                                                        |
| Analytics, Speed Insights | off ([ADR 0006](adr/0006-ip-hash-24-hours.md))                                                                                                                                                            |
| Storage                   | Upstash for Redis `asciarium`: Free plan, region `fra1`, eviction off, daily backup off ([ADR 0017](adr/0017-backup-the-fish-only.md)), Production only ([ADR 0002](adr/0002-upstash-redis-over-rest.md)) |

## Scheduled jobs

| Job          | When, set in                                 |
| ------------ | -------------------------------------------- |
| Uptime check | `schedule` in `.github/workflows/uptime.yml` |
| CodeQL       | `schedule` in `.github/workflows/codeql.yml` |
| Renovate     | `schedule` in `renovate.json`                |

GitHub stops scheduled workflows after 60 days without activity on a public repo; the Actions tab turns them back on ([GitHub docs](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow)).

## Renewals

| What                                      | When                                                                                                | How                                                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `public/.well-known/security.txt` Expires | `2027-12-01` ([RFC 9116](https://www.rfc-editor.org/rfc/rfc9116#section-2.5.5): under a year ahead) | move `Expires:` to just under a year ahead before that date; a stale file counts as no file to those who read it |

## Updates

| What              | How                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm packages      | Renovate: one PR for minor and patch (merges itself into `dev`), one per major                                                                                                                                                                                       |
| GitHub Actions    | Renovate, once a release is old enough (`minimumReleaseAge`, per rule in `renovate.json`), pinned by commit SHA                                                                                                                                                      |
| Security fixes    | Renovate, from GitHub's Dependabot alerts, at once into `dev`: no schedule, no release-age wait ([`vulnerabilityAlerts`](https://docs.renovatebot.com/configuration-options/#vulnerabilityalerts))                                                                   |
| mise tools        | Renovate, once a release is old enough                                                                                                                                                                                                                               |
| Redis test images | Renovate, one PR for Redis and SRH (`config/redis-test.yml`), once a release is old enough; Redis held on the newest version Upstash speaks (the rule in `renovate.json`)                                                                                            |
| Playwright        | Renovate, one PR for `@playwright/test` (pinned exactly in `package.json`) and Playwright's image (`scripts/playwright-image.ts`), merged once the package is old enough: the image carries that version's browsers; a new digest of the same tag waits for a review |
| Node              | `mise.toml` and `engines` take the major; a new major moves both and `@types/node`                                                                                                                                                                                   |

Renovate reads `renovate.json` from `main`, the default branch: a change to it acts once released ([Renovate](https://docs.renovatebot.com/configuration-options/#locations-for-configuration-filenames)).
