# ADR 0008: The portfolio's tooling and checks

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

The owner's portfolio (Nexlein/Portfolio) has settled tooling, each choice recorded in its own ADRs. Two repos with two ways of working would cost more than they give.

## Decision

Copy and adapt, not rewrite:

| Tool            | What                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------- |
| mise            | Node (major) and the hook tools (exact versions) in `mise.toml`                              |
| `npm run check` | the one list of checks, local and CI: audit, format, lint, tooling, dead code, types, tests  |
| Git hooks       | secret scan, lint-staged, types, tests, code map; Conventional Commits; `check:fast` on push |
| CI              | check and build, Lighthouse, browser tests on Chromium, Firefox and WebKit                   |
| CodeQL          | a workflow (tests left out); GitHub's default setup off                                      |
| Renovate        | weekly, into `dev`; minor and patch merge themselves                                         |
| Branches        | `feat/*`, `fix/*`, `chore/*` → `dev` → `main` (merge commits only)                           |
| Docs            | `docs/` with diagrams, tables, lists, screenshots; checked by `tests/docs.test.ts`           |

## Consequences

- A fix in one repo's tooling is worth checking in the other.
- [docs/checks.md](../checks.md) and [docs/operations.md](../operations.md) describe the setup.
