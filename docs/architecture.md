# Architecture

One page, a few Vercel Functions, one Redis database ([ADR 0001](adr/0001-vanilla-typescript-vite-vercel-functions.md), [ADR 0002](adr/0002-upstash-redis-over-rest.md)).

```mermaid
flowchart LR
    accTitle: How the aquarium is served
    accDescr: The browser loads the page from Vercel's CDN, with the security headers of vercel.json. It then calls the Vercel Functions under /api, which run in Frankfurt and talk to Upstash Redis in the EU over HTTPS.
    browser["Browser<br/>index.html, src/"] -- "page, CSS, JS" --> cdn["Vercel CDN<br/>dist/ + vercel.json headers"]
    browser -- "fetch /api/*" --> functions["Vercel Functions, fra1<br/>api/ → server/"]
    functions -- "REST over HTTPS" --> redis[("Upstash Redis<br/>EU, Frankfurt")]
```

## Parts

| Part      | Where                   | Status                                                          |
| --------- | ----------------------- | --------------------------------------------------------------- |
| Page      | `index.html`, `src/`    | placeholder; the tank comes in step 2, the fish maker in step 3 |
| Styles    | `src/styles/`           | the portfolio's tokens: Midnight and Daylight                   |
| Functions | `api/`                  | `api/health.ts`; the fish routes come in step 1                 |
| Logic     | server/ (step 1)        | validation, moderation, limits, cookie, store                   |
| Shared    | shared/ (steps 1 and 2) | fish parts, colours and types, for the page and the server      |
| Store     | Upstash Redis           | created by the owner before step 1                              |

## Files

```text
aquarium/
├─ index.html        the page
├─ src/              browser code: styles/ now; tank/, composer/, ui/, i18n/ later
├─ api/              Vercel Functions: one file per route, thin
├─ server/           logic the functions call, unit tested without Vercel (step 1)
├─ shared/           what the page and the server both need (steps 1 and 2)
├─ public/           files served as they are (favicon)
├─ tests/            repo-wide tests: docs, headers, functions
├─ e2e/              browser tests (Playwright)
├─ scripts/          codemap, format
├─ config/           knip, Lighthouse
├─ docs/             these pages, adr/
└─ .github/          workflows, local actions, CodeQL and zizmor settings
```

Rules:

- Every file in `api/` becomes a function: helpers and tests stay out of it.
- Code that runs in Node imports with relative paths and the `.ts` extension, so Node and Vercel run it as it is.
- Unit tests sit next to their code; `tests/` holds the ones about the whole repo.

## Security headers and CSP

Every response carries the headers of `vercel.json`; `vite preview` serves the same ones, so browser tests see the production policy ([ADR 0005](adr/0005-strict-csp-no-third-party.md)).

| Header                     | Value, in short                                                 |
| -------------------------- | --------------------------------------------------------------- |
| Content-Security-Policy    | everything from `'self'`; no inline code; no frames; HTTPS only |
| X-Content-Type-Options     | `nosniff`                                                       |
| X-Frame-Options            | `DENY`                                                          |
| Referrer-Policy            | `strict-origin-when-cross-origin`                               |
| Permissions-Policy         | camera, microphone, geolocation, payment, USB off               |
| Cross-Origin-Opener-Policy | `same-origin`                                                   |

`tests/headers.test.ts` checks them and the HTML; `e2e/smoke.spec.ts` fails on any console error, CSP violations included.

Local differences, both in `vite.config.ts`: no `upgrade-insecure-requests` (WebKit would upgrade `http://localhost`), and the WebKit test server drops COOP (Playwright's WebKit stalls on the process swap).
