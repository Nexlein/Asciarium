# Architecture

One page, a few Vercel Functions, one Redis database ([ADR 0001](adr/0001-vanilla-typescript-vite-vercel-functions.md), [ADR 0002](adr/0002-upstash-redis-over-rest.md)). Dashed: planned, not built yet ([README](../README.md#status)).

```mermaid
flowchart LR
    accTitle: How the aquarium is served
    accDescr: The browser loads the page from Vercel's CDN, with the security headers of vercel.json, and calls the functions under /api. Planned: the functions call a server folder, which talks to Upstash Redis in the EU over HTTPS.
    browser["Browser<br/>index.html, src/"] -- "page, CSS, JS" --> cdn["Vercel CDN<br/>dist/ + vercel.json headers"]
    browser -- "fetch /api/*" --> functions["Vercel Functions, fra1<br/>api/"]
    functions -.-> server["server/<br/>(planned)"]
    server -.-> redis[("Upstash Redis, EU<br/>(planned)")]
```

## Parts

| Part      | Where                | Now                    | Planned                                                                                      |
| --------- | -------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| Page      | `index.html`, `src/` | placeholder            | the tank, the fish maker; English at `/`, French at `/fr/`                                   |
| Styles    | `src/styles/`        | the portfolio's tokens | Midnight and Daylight, a theme switch, a pause                                               |
| Functions | `api/`               | `api/health.ts`        | list, create, "my fish", report                                                              |
| Logic     | server/              |                        | validation, moderation, limits, cookie, store                                                |
| Shared    | shared/              |                        | fish parts, colours, types, API shapes: page and server alike                                |
| Store     | Upstash Redis        |                        | production only; memory store elsewhere ([ADR 0011](adr/0011-environments-and-local-api.md)) |

Every file: `.claude/codemap.md`. Every config: [repo map](repo-map.md).

## Rules

- Every file in `api/` becomes a function: helpers and tests stay out of it.
- Code that runs in Node imports with relative paths and the `.ts` extension; `tsconfig.node.json` (`nodenext`) refuses anything else, as Node and Vercel would.
- Unit tests sit next to their code; `tests/` holds the ones about the whole repo.
- No inline code in HTML; styles from JavaScript go through the CSSOM; text into the page through `textContent` ([ADR 0005](adr/0005-strict-csp-no-third-party.md)).

## Security headers and CSP

Every response carries the headers of `vercel.json`; `vite preview` serves the same ones, so browser tests see the production policy.

| Header                     | Value, in short                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| Content-Security-Policy    | everything from `'self'`; no inline code; no frames; Trusted Types with no policy; HTTPS only         |
| X-Content-Type-Options     | `nosniff`                                                                                             |
| X-Frame-Options            | `DENY`                                                                                                |
| Referrer-Policy            | `strict-origin-when-cross-origin`                                                                     |
| Permissions-Policy         | every powerful feature off: camera, microphone, location, payment, USB, topics...                     |
| Cross-Origin-Opener-Policy | `same-origin`                                                                                         |
| On `/api/*`                | `Cache-Control: no-store` unless a function sets its own; `Cross-Origin-Resource-Policy: same-origin` |

Trusted Types with no policy: `innerHTML` and other string-to-HTML sinks throw in Chromium, so a fish name can never become markup. Vercel adds HSTS itself ([Vercel](https://vercel.com/docs/headers/response-headers)).

Local differences, both in `vite.config.ts`: no `upgrade-insecure-requests` (WebKit would upgrade `http://localhost`), and the WebKit test server drops COOP (Playwright's WebKit stalls on the process swap).
