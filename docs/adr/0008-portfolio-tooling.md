# ADR 0008: The portfolio's tooling and checks

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

The owner's portfolio ([Nexlein/Portfolio](https://github.com/Nexlein/Portfolio)) has settled tooling, each choice recorded in its own ADRs: [mise](https://github.com/Nexlein/Portfolio/blob/main/docs/adr/0015-exact-tool-versions-hooks-in-mise.md), [`npm run check`](https://github.com/Nexlein/Portfolio/blob/main/docs/adr/0014-npm-run-check.md), [Renovate into `dev`](https://github.com/Nexlein/Portfolio/blob/main/docs/adr/0016-renovate-automerge-into-dev.md), [CodeQL as a workflow](https://github.com/Nexlein/Portfolio/blob/main/docs/adr/0017-codeql-advanced-setup.md). Two repos with two ways of working would cost more than they give.

## Decision

Copy the portfolio's tooling, adapt it, keep both in step. Where the aquarium differs:

| Point             | Aquarium                                                                       | Why                                             |
| ----------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- |
| CI jobs           | no CV PDF, no weekly rebuild                                                   | nothing to print, nothing time-based to build   |
| Secret scan       | gitleaks over the history in CI too                                            | the site will hold secrets                      |
| CodeQL            | extended security queries                                                      | the page shows text visitors type               |
| Renovate          | GitHub Actions wait 7 days; runtime packages grouped too                       | a hijacked action tag is usually caught by then |
| TypeScript (Node) | `nodenext` for `api/`, `server/`, `shared/`, `scripts/`, `tests/`, the configs | Vercel runs the functions as Node ES modules    |
| Ports             | 5180 dev, 4180 preview                                                         | both repos can run at once                      |

## Consequences

- A fix in one repo's tooling is worth checking in the other.
- [docs/checks.md](../checks.md) and [docs/operations.md](../operations.md) describe the setup.
