# ADR 0011: Production holds the only secrets; everywhere else runs the API on a memory store

- Status: Superseded by [ADR 0055](0055-lighthouse-measures-a-tank-with-fish.md), partly: Lighthouse's preview starts with fish
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

- The free plan allows one Upstash database, and the Marketplace connects a store to every environment by default.
- A preview builds any PR, Renovate's included: `npm ci` there runs third-party code next to whatever secrets the preview holds.
- `vite dev` and `vite preview` do not serve `api/`, so the page, the browser tests and Lighthouse would get 404s.

## Decision

| Environment                                                 | Store                                                                                                                                                | Secrets                                                                     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Production                                                  | Upstash Redis (EU)                                                                                                                                   | Vercel, Production only, type Secret ("Sensitive" before Vercel renamed it) |
| Preview deployments                                         | memory store                                                                                                                                         | none; fixed preview keys                                                    |
| `npm run dev`, `npm run preview`, browser tests, Lighthouse | memory store, served by a small Vite plugin (`vite-plugins/api.ts`) that runs `/api/*` through the same table as `api/index.ts` (`server/router.ts`) | fixed test keys                                                             |
| Unit tests                                                  | memory store                                                                                                                                         | fixed test keys                                                             |

- One store interface: Upstash over REST, or memory. The environment picks it, not the variables alone: with `VERCEL_ENV=production`, every required variable must be set (all but `ASCIARIUM_COOKIE_KEY_PREVIOUS`), or the API answers 500 and `/api/health` fails; so it does without `VERCEL_ENV` when one of the three keys is set (production with its system variables not exposed, `VERCEL` among them), rather than run production on the memory store; anywhere else, the memory store and fixed keys, even if Upstash variables reach a preview.
- Cookie: `__Host-fish` with `Secure` on every deployment; only the local plugin uses `fish` without `Secure` (WebKit refuses a `Secure` cookie on `http://localhost`, and `__Host-` requires `Secure`). The plugin passes that setting to the handlers; the request's `Host` header never decides it.
- The plugin also applies the `/api/(.*)` headers of `vercel.json`: `vite preview` applies only the `/(.*)` rule. It takes writes from the addresses Vite prints only, and the client's address from the connection, as Vercel does.

## Consequences

- No preview, PR or local run can read or write production data, or forge a production cookie.
- Every route is one function, `api/index.ts`, which `vercel.json` rewrites every address under `/api` to: a preview's routes share one instance's memory, so a fish made there shows in `/api/me` and the list. Fine to try the page, not to share: a second instance starts empty.
- Not a dynamic file, a name in brackets such as `[route].ts`: Vercel adds `?route=<segment>` to its URL and overwrites one the visitor sent. As is, every request to the list and health answers 400 (their guard refuses any query string); with that parameter stripped, a visitor's own `?route=` would get past the edge cache. Both seen on previews, 2026-12-05. The rewrite keeps the URL as sent.
- The Vite plugin is code of ours, with its own tests: no new dependency.
- The owner's moderation script holds the one production token outside Vercel ([ADR 0004](0004-moderation.md)).

## Errata

- 2026-12-19, Decision, the store's bullet: "on Vercel without `VERCEL_ENV` (system variables not exposed)" → "without `VERCEL_ENV` when one of the three keys is set": Vercel's docs tie `VERCEL` to that setting, as the sign that system variables are exposed ([Vercel](https://vercel.com/docs/environment-variables/system-environment-variables)), so a check on `VERCEL` cannot see it off. If Vercel still set `VERCEL_ENV` with the setting off, production would run as it should.
