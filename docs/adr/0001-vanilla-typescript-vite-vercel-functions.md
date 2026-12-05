# ADR 0001: Vanilla TypeScript, Vite and Vercel Functions

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

One page: a tank of ASCII fish and a small form. A few API routes to list, add and report fish. The owner's portfolio (nexlein.dev) already runs vanilla TypeScript and Vite on Vercel.

## Decision

| Part      | Choice                                                                    |
| --------- | ------------------------------------------------------------------------- |
| Page      | vanilla TypeScript and CSS, built by Vite; no framework                   |
| API       | Vercel Functions in `api/`: Web `Request` → `Response` handlers, Node     |
| Logic     | plain TypeScript outside `api/`, unit tested without Vercel               |
| Hosting   | Vercel, Hobby plan, functions in Frankfurt (`fra1`), next to the database |
| Languages | English and French, from the browser's language, with a switch            |

## Consequences

- Same tools, rules and habits as the portfolio: one way of working across both repos.
- Every file in `api/` becomes a function: helpers and tests stay out of it.
- No server rendering: the fish arrive by `fetch` once the page loads. Without JavaScript the page shows a still tank and says why.
- Revisit if the page grows into several views or needs real-time updates.
