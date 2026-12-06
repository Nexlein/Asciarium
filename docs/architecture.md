# Architecture

One page, a few Vercel Functions, one Redis database ([ADR 0001](adr/0001-vanilla-typescript-vite-vercel-functions.md), [ADR 0002](adr/0002-upstash-redis-over-rest.md)).

```mermaid
flowchart LR
    accTitle: How Asciarium is served
    accDescr: The browser loads the page from Vercel's CDN, with the security headers of vercel.json, and calls the functions under /api. The functions run the server folder, which talks to Upstash Redis in the EU over HTTPS in production, and keeps everything in memory anywhere else.
    browser["Browser<br/>index.html, 404.html, src/"] -- "page, CSS, JS" --> cdn["Vercel CDN<br/>dist/ + vercel.json headers"]
    browser -- "fetch /api/*" --> functions["Vercel Functions, fra1<br/>api/"]
    functions --> server["server/"]
    server -- "HTTPS, production only" --> redis[("Upstash Redis, EU")]
```

## Parts

The table describes `dev`. Production (`main`) serves the placeholder page until the next release ([release](operations.md#branches-and-release)).

| Part      | Where                            | Now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Planned        |
| --------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| Page      | `index.html`, `404.html`, `src/` | the bar (language, themes, pause) and the tank page (`src/pages/home.ts`), English at `/`, French at `/fr/`, the 404 in both ([Pages and languages](#pages-and-languages))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | the fish maker |
| Styles    | `src/styles/`                    | the portfolio's tokens: Midnight and Daylight, the lightness and chroma of fish hues; the bar and the page frame (`base.css`), the tank, its decor, the fish, their card, their list and its report (`tank.css`)                                                                                                                                                                                                                                                                                                                                                                                                                                                         | the fish maker |
| Tank      | `src/tank/`                      | the engine, without the page: the world (`sim.ts`: fish, bubbles, ripples) and who swims (`cast.ts`); on the page, the loop (`tank.ts`), the API's fish, yours and reports (`data.ts`) and on screen (`school.ts`), the decor's motion (`decor.ts`), the light field (`light.ts`), the fish and bubbles drawn (`render.ts`), the pointer (`pointer.ts`), a fish's card (`card.ts`), the list of fish (`list.ts`), the words (`words.ts`), phone or wide (`screen.ts`) ([ADR 0018](adr/0018-tank-engine.md), [the tank's look](design.md#the-tanks-look), [fish on the page](design.md#fish-on-the-page), [the card](design.md#the-card), [the list](design.md#the-list)) |                |
| Functions | `api/`                           | one function, `api/index.ts`, for every route: list, create, "my fish", report, form token, health, through the table in `server/router.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |                |
| Logic     | `server/`                        | the router (`server/router.ts`), the routes (`server/routes/`) and `serve`, settings per environment, signing, cookie, form token, networks, limits, request checks, stores (memory, Redis), the word check                                                                                                                                                                                                                                                                                                                                                                                                                                                              |                |
| Shared    | `shared/`                        | name rules, fish parts and drawing, API shapes, the site's address, used by the page and the server alike                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |                |
| Store     | Upstash Redis                    | production only; memory store elsewhere ([ADR 0011](adr/0011-environments-and-local-api.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |                |

Every file: `.claude/codemap.md`. Every config: [repo map](repo-map.md).

## Rules

- Every file in `api/` becomes a function: helpers and tests stay out of it.
- Relative imports name the `.ts` file: `tsconfig.node.json` (`nodenext`) refuses an import without an extension, and `tests/imports.test.ts` refuses a `.js` one. Vercel runs `.ts` specifiers from `api/` through `server/` into `shared/`: proved on a preview on 2026-12-05, with both forms working there. Plain `node` needs `.ts`, so the moderation script can import `server/`.
- What the page and the server must agree on lives once in `shared/`: the name rules, the fish parts, the API shapes ([API](api.md), [Design](design.md)). Neither side keeps a copy.
- Unit tests sit next to their code; `tests/` holds the ones about the whole repo.
- No inline code in the templates (the head script, `vite-plugins/head.ts`, is the one inline script in the built pages, allowed by its hash); styles from JavaScript go through the CSSOM; text into the page through `textContent` ([ADR 0005](adr/0005-strict-csp-no-third-party.md)).

## Pages and languages

```mermaid
flowchart LR
    accTitle: How a page is built in each language
    accDescr: Vite builds each template, index.html and 404.html, with its script and styles. The page plugin then writes it once per language: it puts the shared bar at the bar mark, fills each double-brace key from the English or French words, and puts the canonical and alternate links at the seo mark. The head plugin adds the icon, the theme colours and the one inline script to every page.
    template["index.html, 404.html<br/>keys in double braces"] --> vite["Vite build"]
    head["vite-plugins/head.ts<br/>icon, theme colours, head script"] --> vite
    vite --> pages["vite-plugins/pages.ts"]
    words["src/i18n/en.ts, fr.ts"] --> pages
    bar["src/ui/bar.html"] --> pages
    pages --> en["dist/index.html, 404.html"]
    pages --> fr["dist/fr/index.html, fr/404.html"]
```

| What        | How                                                                                                                                                                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Words       | `src/i18n/en.ts` and `fr.ts`, the same keys; a template asks for one by its dotted key between double braces, escaped; a missing key fails the build                                                                                                                                                         |
| Links       | `link.home`, `link.other`, `link.portfolio` (nexlein.dev in the same language), `link.legal` (its legal page's `#asciarium` section) and the other language's code, worked out per page; `<!-- seo -->` takes the canonical and alternate links, none on the 404                                             |
| Dev server  | `npm run dev` renders `/`, `/fr/`, `/404.html` and `/fr/404.html` the same way, on the fly; it and `npm run preview` move `/fr` to `/fr/`, as Vercel does                                                                                                                                                    |
| Head script | `vite-plugins/head.ts` adds the icon, a theme-color per system theme, and the head script after the charset, run before the first paint: theme, classes `js` and `still` (pause) on `<html>`, a French browser's first visit moved to `/fr/`, the 404 under `/fr/` moved to `/fr/404.html`                   |
| Its hash    | the CSP allows it by its sha256 only: editing it means a new hash in `vercel.json` (`tests/headers.test.ts` prints it)                                                                                                                                                                                       |
| 404         | Vercel answers every unknown address with `/404.html`; `data-static` keeps the head script from sending a French browser to `/fr/<unknown address>`                                                                                                                                                          |
| `/fr`       | redirects to `/fr/` for good (`vercel.json`), so the French page has one address                                                                                                                                                                                                                             |
| The bar     | one copy, `src/ui/bar.html`, put at each template's `<!-- bar -->` line; `src/ui/bar.ts`: the language link remembers the choice, the theme buttons and the pause say their state with `aria-pressed`; a theme picked fires `themechange`, the pause `motionpause` (`src/ui/motion.ts`), so the tank follows |

## Security headers and CSP

Every response carries the headers of `vercel.json`. `vite preview` serves its `/(.*)` rule, so browser tests see the production CSP; the local API plugin (`vite-plugins/api.ts`) adds the `/api/*` rule under each route's own headers ([ADR 0011](adr/0011-environments-and-local-api.md)); the asset cache is production only.

| Header                     | Value, in short                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Content-Security-Policy    | everything from `'self'`; no inline code but the head script, by its hash; no frames; Trusted Types with no policy; HTTPS only |
| X-Content-Type-Options     | `nosniff`                                                                                                                      |
| X-Frame-Options            | `DENY`                                                                                                                         |
| Referrer-Policy            | `strict-origin-when-cross-origin`                                                                                              |
| Permissions-Policy         | every powerful feature off: camera, microphone, location, payment, USB, topics...                                              |
| Cross-Origin-Opener-Policy | `same-origin`                                                                                                                  |
| On `/api/*`                | `Cache-Control: no-store` unless a function sets its own; `Cross-Origin-Resource-Policy: same-origin`                          |

Trusted Types with no policy: `innerHTML` and other string-to-HTML sinks throw in every current engine (Baseline since February 2026), so a fish name can never become markup. Vercel adds HSTS itself ([Vercel](https://vercel.com/docs/headers/response-headers)).

Local differences, both in `vite.config.ts`: no `upgrade-insecure-requests` (WebKit would upgrade `http://localhost`), and the WebKit test server drops COOP (Playwright's WebKit stalls on the process swap).
