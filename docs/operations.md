# Operations

Branches, releases, settings on GitHub and Vercel, scheduled jobs, updates.

## Branches and release

`main` is production. `dev` is the integration branch ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Branches, release and deploy
    accDescr: Work branches and Renovate PRs merge into dev. A release PR merges dev into main with a merge commit once the required checks pass. A push to main deploys production on Vercel.
    work["feat/*, fix/*, chore/*"] -- "PR" --> dev
    renovate["Renovate PRs, weekly"] -- "PR" --> dev
    dev -- "release PR, required checks,<br/>merge commit" --> main
    main --> prod["Vercel production<br/>aquarium.nexlein.dev"]
```

| Branch                       | From  | Merges into         | Notes                               |
| ---------------------------- | ----- | ------------------- | ----------------------------------- |
| `feat/*`, `fix/*`, `chore/*` | `dev` | `dev` (PR)          | Vercel builds a preview for each PR |
| `dev`                        |       | `main` (release PR) | not protected; CI runs on its PRs   |
| `main`                       |       |                     | protected, deploys production       |

Release:

1. Open a PR from `dev` into `main` ("Release: ...").
2. Wait for every required check.
3. Merge with a merge commit (squash and rebase are off).
4. Vercel deploys production from `main`.
5. Run the uptime workflow by hand (Actions → Uptime check → Run workflow).

## GitHub settings

| Setting                         | Value                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| Merge                           | merge commits only                                                                        |
| `main` protection               | required checks (see [Checks](checks.md#ci)), admins included, no force push, no deletion |
| Secret scanning                 | on, with push protection                                                                  |
| Private vulnerability reporting | on ([SECURITY.md](../SECURITY.md))                                                        |
| Dependabot                      | alerts and security updates on; version updates by Renovate                               |
| Code scanning                   | `codeql.yml`; the default setup stays off                                                 |
| Wiki, projects                  | off                                                                                       |

## Vercel

| Setting   | Value                                                           |
| --------- | --------------------------------------------------------------- |
| Project   | linked to `Nexlein/aquarium`, production branch `main`          |
| Framework | Vite; build `npm run build`, output `dist/`                     |
| Functions | `api/`, region `fra1` (`vercel.json`)                           |
| Domain    | `aquarium.nexlein.dev`: a `CNAME` at Porkbun, value from Vercel |

Done by the owner, never by Claude: linking the project, the DNS record, creating the Upstash database, the secrets.

## Scheduled jobs

| Job          | When               | Where                          |
| ------------ | ------------------ | ------------------------------ |
| Uptime check | every 6 hours      | `.github/workflows/uptime.yml` |
| CodeQL       | Mondays, 04:30 UTC | `.github/workflows/codeql.yml` |
| Renovate     | Mondays            | `renovate.json`                |

GitHub stops scheduled workflows after 60 days without activity on a public repo; the Actions tab turns them back on.

## Updates

| What           | How                                                                                |
| -------------- | ---------------------------------------------------------------------------------- |
| npm packages   | Renovate, one PR for minor and patch (merges itself), one per major                |
| GitHub Actions | Renovate, pinned by commit SHA                                                     |
| mise tools     | Renovate, 3 days after a release                                                   |
| Node           | `mise.toml` and `engines` take the major; a new major moves both and `@types/node` |
