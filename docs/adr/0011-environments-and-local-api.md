# ADR 0011: Production holds the only secrets; everywhere else runs the API on a memory store

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

- The free plan allows one Upstash database, and the Marketplace connects a store to every environment by default.
- A preview builds any PR, Renovate's included: `npm ci` there runs third-party code next to whatever secrets the preview holds.
- `vite dev` and `vite preview` do not serve `api/`, so the page, the browser tests and Lighthouse would get 404s.

## Decision

| Environment                                                 | Store                                                                                      | Secrets                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------- |
| Production                                                  | Upstash Redis (EU)                                                                         | Vercel, Production only, Sensitive |
| Preview deployments                                         | memory store                                                                               | none; fixed preview keys           |
| `npm run dev`, `npm run preview`, browser tests, Lighthouse | memory store, served by a small Vite plugin that routes `/api/*` to the handlers in `api/` | fixed test keys                    |
| Unit tests                                                  | memory store                                                                               | fixed test keys                    |

- One store interface: Upstash over REST, or memory; picked by whether the Upstash variables exist.
- The cookie drops `Secure` only for `http://localhost`, where WebKit would refuse it; never on any other host.

## Consequences

- No preview, PR or local run can read or write production data, or forge a production cookie.
- Preview fish live in one function instance's memory: fine to try the page, not to share.
- The Vite plugin is code of ours, with its own tests: no new dependency.
