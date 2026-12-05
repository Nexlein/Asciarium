# Operations

Branches, releases, the owner's setup, settings on GitHub and Vercel, secrets, scheduled jobs, updates.

## Branches and release

`main` is production. `dev` is the integration branch ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Branches, release and deploy
    accDescr: Work branches and Renovate PRs merge into dev. A release PR merges dev into main with a merge commit once the required checks pass. A push to main deploys production on Vercel, once the project is linked.
    work["feat/*, fix/*, chore/*"] -- "PR" --> dev
    renovate["Renovate PRs, weekly"] -- "PR" --> dev
    dev -- "release PR, required checks,<br/>merge commit" --> main
    main -.-> prod["Vercel production<br/>aquarium.nexlein.dev<br/>(once linked)"]
```

| Branch                       | From  | Merges into         | Notes                                               |
| ---------------------------- | ----- | ------------------- | --------------------------------------------------- |
| `feat/*`, `fix/*`, `chore/*` | `dev` | `dev` (PR)          | a Vercel preview per PR, once the project is linked |
| `dev`                        |       | `main` (release PR) | not protected; CI runs on its PRs                   |
| `main`                       |       |                     | protected, deploys production                       |

Release:

1. Open a PR from `dev` into `main` ("Release: ...").
2. Wait for every required check.
3. Merge with a merge commit (squash and rebase are off).
4. Vercel deploys production from `main`.
5. Run the uptime workflow by hand (Actions → Uptime check → Run workflow).

The first release waits for the domain: `uptime.yml` runs from `main` every 6 hours and fails while `aquarium.nexlein.dev` does not answer.

| If                     | Do                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| The uptime check fails | open the failed run: it names the address that broke; check Vercel's deployment and logs        |
| A deploy is bad        | Vercel → Deployments → the last good one → Instant Rollback; then fix through `dev` and release |

## Owner setup

Done by the owner on each service; Claude prepares the repo side.

| Step | Where                                        | What                                                                                           | State                     |
| ---- | -------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------- |
| 1    | Vercel → Add New → Project                   | import `Nexlein/aquarium`; framework Vite, build `npm run build`, output `dist`, branch `main` | to do                     |
| 2    | Vercel → Project → Analytics, Speed Insights | leave both off ([ADR 0006](adr/0006-ip-hash-24-hours.md))                                      | to do                     |
| 3    | Vercel → Domains, then Porkbun → DNS         | add `aquarium.nexlein.dev`; at Porkbun a `CNAME` `aquarium` with the value Vercel shows        | to do                     |
| 4    | repo (Claude)                                | redirect the project's vercel.app address to the domain; require the "Vercel" check on `main`  | after step 1, 3           |
| 5    | Vercel → Storage → Upstash for Redis         | region Frankfurt (EU); connect to **Production only**                                          | before API step           |
| 6    | Vercel → Settings → Environment Variables    | the keys below, Production only, Sensitive                                                     | before API step           |
| 7    | Vercel → Firewall                            | one rate-limit rule on `/api/` per IP (Hobby allows one)                                       | before release of the API |
| 8    | github.com/settings/installations            | the Renovate (Mend) app can reach `Nexlein/aquarium`                                           | to check                  |

## Environment variables

Names in `.env.example`. Never in the repo, never in a preview ([ADR 0011](adr/0011-environments-and-local-api.md)).

| Name                                   | Used for                          | Set by                      | Environments |
| -------------------------------------- | --------------------------------- | --------------------------- | ------------ |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis over REST           | the Marketplace integration | Production   |
| `AQUARIUM_COOKIE_KEY`                  | signs the "my fish" cookie        | the owner                   | Production   |
| `AQUARIUM_FORM_KEY`                    | signs the form token              | the owner                   | Production   |
| `AQUARIUM_IP_KEY`                      | hashes IPs for limits and reports | the owner                   | Production   |

Generate each key with `openssl rand -base64 32`. Previews, local runs and tests use the in-memory store and fixed test keys.

## GitHub settings

| Setting                         | Value                                                                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Merge                           | merge commits only; branches kept after merge                                                                                                                    |
| `main` protection               | required: "Format, typecheck, test, build", "Lighthouse", "Browser tests", "Renovate config" ("Vercel" once linked); admins included; no force push, no deletion |
| Actions                         | every action pinned by commit SHA (required); workflow token read-only; fork PRs from first-time contributors wait for approval                                  |
| Secret scanning                 | on, with push protection; gitleaks in the hooks and in CI ([Checks](checks.md#ci))                                                                               |
| Private vulnerability reporting | on ([SECURITY.md](../SECURITY.md))                                                                                                                               |
| Dependabot                      | alerts and security updates on; version updates by Renovate                                                                                                      |
| Code scanning                   | `codeql.yml`; the default setup stays off                                                                                                                        |
| Issues                          | on; wiki and projects off                                                                                                                                        |

## Scheduled jobs

| Job          | When               | Where                          |
| ------------ | ------------------ | ------------------------------ |
| Uptime check | every 6 hours      | `.github/workflows/uptime.yml` |
| CodeQL       | Mondays, 04:30 UTC | `.github/workflows/codeql.yml` |
| Renovate     | Mondays            | `renovate.json`                |

GitHub stops scheduled workflows after 60 days without activity on a public repo; the Actions tab turns them back on ([GitHub docs](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow)).

## Updates

| What           | How                                                                                |
| -------------- | ---------------------------------------------------------------------------------- |
| npm packages   | Renovate: one PR for minor and patch (merges itself into `dev`), one per major     |
| GitHub Actions | Renovate, 7 days after a release, pinned by commit SHA                             |
| mise tools     | Renovate, 3 days after a release                                                   |
| Node           | `mise.toml` and `engines` take the major; a new major moves both and `@types/node` |

Renovate reads `renovate.json` from `main`: it starts after the first release.
