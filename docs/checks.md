# Checks

What runs where, from a commit to a release. One list of checks for local and CI: `npm run check` ([ADR 0008](adr/0008-portfolio-tooling.md)).

```mermaid
flowchart LR
    accTitle: Where each check runs
    accDescr: A commit and a push run the Git hooks. A pull request runs the CI jobs, CodeQL, the Renovate config check and the Vercel preview. Pull requests into main must pass the required ones.
    commit["git commit, git push"] --> hooks["Git hooks<br/>pre-commit, commit-msg<br/>pre-push (npm run check:fast)"]
    hooks --> pr["Pull request"]
    pr --> ci["ci.yml<br/>Format, typecheck, test, build<br/>then Lighthouse, Browser tests"]
    pr --> codeql["codeql.yml"]
    pr --> rc["renovate-config.yml"]
    pr --> vercel["Vercel preview"]
    ci --> main["Required to merge into main"]
    rc --> main
    vercel --> main
```

## Local

| Step                   | Runs                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `.husky/in-mise.sh`    | sourced by pre-commit and pre-push: runs the hook again inside mise, so any Git client finds the tools                          |
| `.husky/pre-commit`    | `.husky/no-secrets.sh` → `lint-staged` → `npm run typecheck` → `npm run test` → `npm run codemap` (stages `.claude/codemap.md`) |
| `.husky/no-secrets.sh` | blocks `.env` files; gitleaks on staged changes (no gitleaks, no commit)                                                        |
| `.lintstagedrc`        | TS/JS: Oxlint fix + Prettier; CSS: Stylelint fix + Prettier; workflows: actionlint, zizmor; hooks: shellcheck; others: Prettier |
| `.husky/commit-msg`    | first line must be a Conventional Commit                                                                                        |
| `.husky/pre-push`      | `npm run check:fast` (the check without `npm audit`), only when the push sends `HEAD`                                           |

## `npm run check`

| Part                   | Tool                                     |
| ---------------------- | ---------------------------------------- |
| `npm run audit`        | `npm audit`, high and critical           |
| `npm run format:check` | Prettier on tracked files                |
| `npm run lint`         | Oxlint (type-aware), Stylelint           |
| `npm run lint:tooling` | actionlint, zizmor (offline), shellcheck |
| `npm run knip`         | dead code, unused files and dependencies |
| `npm run typecheck`    | `tsc`: browser code, then Node code      |
| `npm test`             | Vitest                                   |

## CI

| Workflow              | Job                            | Does                                                                        | Required on `main` |
| --------------------- | ------------------------------ | --------------------------------------------------------------------------- | ------------------ |
| `ci.yml`              | Format, typecheck, test, build | tool versions, `npm run check`, zizmor online, build to `dist/`             | yes                |
| `ci.yml`              | Lighthouse                     | `dist/` with production headers, median of 3: performance ≥ 85, others ≥ 95 | yes                |
| `ci.yml`              | Browser tests (engine)         | Playwright: Chromium (desktop, mobile), Firefox, WebKit                     | via the next one   |
| `ci.yml`              | Browser tests                  | green only when every engine passed                                         | yes                |
| `codeql.yml`          | Analyze                        | code scanning, TypeScript and workflows; also weekly                        | no                 |
| `renovate-config.yml` | Renovate config                | validates `renovate.json` when a PR changes it                              | yes                |
| Vercel                | Vercel                         | preview deployment of the PR                                                | yes, once linked   |
| `uptime.yml`          | Production answers             | every 6 hours: page, `/api/health`, 404                                     | scheduled          |

## Tests

| File                    | Checks                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `tests/docs.test.ts`    | links, anchors, paths, file names and scripts in the docs; indexes; diagram titles; ADR shape |
| `tests/headers.test.ts` | CSP and security headers in `vercel.json`, region, asset cache, no inline code in HTML        |
| `tests/health.test.ts`  | `GET /api/health`                                                                             |
| `e2e/smoke.spec.ts`     | the built page under the production CSP: no console error; unknown address → 404              |
