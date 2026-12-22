# ADR 0001: Vanilla TypeScript, Vite and Vercel Functions

- Status: Superseded by [ADR 0065](0065-a-picked-language-is-kept.md), partly: who is sent to the French page
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

One page: a tank of ASCII fish and a small form. A few API routes to list, add and report fish. The owner's portfolio (nexlein.dev) already runs vanilla TypeScript and Vite on Vercel.

## Decision

| Part      | Choice                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Page      | vanilla TypeScript and CSS, built by Vite; no framework                                                                                          |
| API       | Vercel Functions in `api/`: Web `Request` → `Response` handlers, Node, ES modules                                                                |
| Logic     | plain TypeScript outside `api/`, unit tested without Vercel                                                                                      |
| Hosting   | Vercel, Hobby plan, functions in Frankfurt (`fra1`), next to the database                                                                        |
| Languages | English at `/`, French at `/fr/`, both built as pages, as in the portfolio; a switch on each; a first visit from a French browser goes to `/fr/` |

## Consequences

- Same tools, rules and habits as the portfolio: one way of working across both repos.
- Every file in `api/` becomes a function: helpers and tests stay out of it.
- The fish arrive by `fetch` once the page loads; what shows without JavaScript: [ADR 0010](0010-accessibility-and-motion.md).
- The French redirect needs a small inline head script, so its hash joins the CSP ([ADR 0005](0005-strict-csp-no-third-party.md)).
- Revisit if the page grows into several views or needs real-time updates.
