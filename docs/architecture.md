# Architecture

One page, a few Vercel Functions, one Redis database ([ADR 0001](adr/0001-vanilla-typescript-vite-vercel-functions.md), [ADR 0002](adr/0002-upstash-redis-over-rest.md)).

```mermaid
flowchart LR
    accTitle: How Asciarium is served
    accDescr: The browser loads the page from Vercel's CDN, with the security headers of vercel.json, and calls the functions under /api. The functions run the server folder, which talks to Upstash Redis in the EU over HTTPS in production, and keeps everything in memory anywhere else.
    browser["Browser<br/>index.html, src/"] -- "page, CSS, JS" --> cdn["Vercel CDN<br/>dist/ + vercel.json headers"]
    browser -- "fetch /api/*" --> functions["Vercel Functions, fra1<br/>api/"]
    functions --> server["server/"]
    server -- "HTTPS, production only" --> redis[("Upstash Redis, EU")]
```

## Parts

| Part      | Where                | Now                                                                                                                                                                                                         | Planned                                                    |
| --------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Page      | `index.html`, `src/` | placeholder                                                                                                                                                                                                 | the tank, the fish maker; English at `/`, French at `/fr/` |
| Styles    | `src/styles/`        | the portfolio's tokens: Midnight and Daylight, the lightness and chroma of fish hues                                                                                                                        | a theme switch, a pause                                    |
| Functions | `api/`               | one function, `api/index.ts`, for every route: list, create, "my fish", report, form token, health, through the table in `server/router.ts`                                                                 |                                                            |
| Logic     | `server/`            | the router (`server/router.ts`), the routes (`server/routes/`) and `serve`, settings per environment, signing, cookie, form token, networks, limits, request checks, stores (memory, Redis), the word check |                                                            |
| Shared    | `shared/`            | name rules, fish parts and drawing, API shapes, used by the page and the server alike                                                                                                                       |                                                            |
| Store     | Upstash Redis        | production only; memory store elsewhere ([ADR 0011](adr/0011-environments-and-local-api.md))                                                                                                                |                                                            |

Every file: `.claude/codemap.md`. Every config: [repo map](repo-map.md).

## Rules

- Every file in `api/` becomes a function: helpers and tests stay out of it.
- Relative imports name the `.ts` file: `tsconfig.node.json` (`nodenext`) refuses an import without an extension, and `tests/imports.test.ts` refuses a `.js` one. Vercel runs `.ts` specifiers from `api/` through `server/` into `shared/`: proved on a preview on 2026-12-05, with both forms working there. Plain `node` needs `.ts`, so the moderation script can import `server/`.
- What the page and the server must agree on lives once in `shared/`: the name rules, the fish parts, the API shapes ([API](api.md), [Design](design.md)). Neither side keeps a copy.
- Unit tests sit next to their code; `tests/` holds the ones about the whole repo.
- No inline code in HTML; styles from JavaScript go through the CSSOM; text into the page through `textContent` ([ADR 0005](adr/0005-strict-csp-no-third-party.md)).

## Security headers and CSP

Every response carries the headers of `vercel.json`. `vite preview` serves its `/(.*)` rule, so browser tests see the production CSP; the local API plugin (`vite-plugins/api.ts`) adds the `/api/*` rule under each route's own headers ([ADR 0011](adr/0011-environments-and-local-api.md)); the asset cache is production only.

| Header                     | Value, in short                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| Content-Security-Policy    | everything from `'self'`; no inline code; no frames; Trusted Types with no policy; HTTPS only         |
| X-Content-Type-Options     | `nosniff`                                                                                             |
| X-Frame-Options            | `DENY`                                                                                                |
| Referrer-Policy            | `strict-origin-when-cross-origin`                                                                     |
| Permissions-Policy         | every powerful feature off: camera, microphone, location, payment, USB, topics...                     |
| Cross-Origin-Opener-Policy | `same-origin`                                                                                         |
| On `/api/*`                | `Cache-Control: no-store` unless a function sets its own; `Cross-Origin-Resource-Policy: same-origin` |

Trusted Types with no policy: `innerHTML` and other string-to-HTML sinks throw in every current engine (Baseline since February 2026), so a fish name can never become markup. Vercel adds HSTS itself ([Vercel](https://vercel.com/docs/headers/response-headers)).

Local differences, both in `vite.config.ts`: no `upgrade-insecure-requests` (WebKit would upgrade `http://localhost`), and the WebKit test server drops COOP (Playwright's WebKit stalls on the process swap).
