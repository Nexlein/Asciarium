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

| Part      | Where                            | Now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page      | `index.html`, `404.html`, `src/` | the bar (language, themes, pause) and the tank page (`src/pages/home.ts`), English at `/`, French at `/fr/`, the 404 in both ([Pages and languages](#pages-and-languages))                                                                                                                                                                                                                                                                                                                         |
| Styles    | `src/styles/`                    | the portfolio's tokens, Midnight and Daylight (`tokens.css`); the bar and page frame (`base.css`); the tank and all in it (`tank.css`); the seabed and the footer's sand (`seabed.css`)                                                                                                                                                                                                                                                                                                            |
| Tank      | `src/tank/`                      | the engine without the page, the world (`sim.ts`) and who swims (`cast.ts`); then one file per piece on the page, from the loop (`tank.ts`) and the API client (`data.ts`) to the card, the list, the maker and the words; the seabed in a folder of its own (`seabed/`, [ADR 0028](adr/0028-the-seabed-is-drawn-at-random.md), [ADR 0029](adr/0029-small-creatures-are-pixel-art.md)) ([ADR 0018](adr/0018-tank-engine.md), [ADR 0022](adr/0022-make-a-fish-in-the-page.md), [Design](design.md)) |
| Functions | `api/`                           | one function, `api/index.ts`, for every route: list, create, "my fish", report, form token, health, through the table in `server/router.ts`                                                                                                                                                                                                                                                                                                                                                        |
| Logic     | `server/`                        | the router (`server/router.ts`), the routes (`server/routes/`), `serve`, settings, signing, limits, request checks, the stores, the word check                                                                                                                                                                                                                                                                                                                                                     |
| Shared    | `shared/`                        | name rules, fish parts and drawing, API shapes, the site's address, time units, untrusted JSON read safely, used by the page and the server alike                                                                                                                                                                                                                                                                                                                                                  |
| Store     | Upstash Redis                    | production only; memory store elsewhere ([ADR 0011](adr/0011-environments-and-local-api.md))                                                                                                                                                                                                                                                                                                                                                                                                       |

Every file: `.claude/codemap.md`. Every config: [repo map](repo-map.md).

| Browsers                                                                                                                                                                                                                                                                                                                                                                                     | Chrome | Firefox | Safari | Older                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the floor: [`color-mix()`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/color-mix), [`Array#toSorted`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/toSorted), [media ranges](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media#browser_compatibility) (`PHONE` in `src/tank/screen.ts`) | 111    | 115     | 16.4   | unsupported; Vite's default target is about the same, and turns `light-dark()` into variables ([Vite](https://vite.dev/config/build-options#build-target)) |
| the card and the list fade in ([`@starting-style`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@starting-style))                                                                                                                                                                                                                                                     | 117    | 129     | 17.5   | they appear at once                                                                                                                                        |
| the list's rows share columns ([`subgrid`](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Subgrid))                                                                                                                                                                                                                                                                     | 117    |         |        | each row takes its own                                                                                                                                     |
| the panes' thin scrollbar ([`scrollbar-width`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scrollbar-width), `scrollbar-color`)                                                                                                                                                                                                                                    | 121    | 64      | 18.2   | the browser's own scrollbar                                                                                                                                |

## Rules

- Every file in `api/` becomes a function: helpers and tests stay out of it.
- Relative imports name the `.ts` file: `tsconfig.node.json` (`nodenext`) refuses an import without an extension, and `tests/imports.test.ts` refuses a `.js` one. Vercel runs `.ts` specifiers (checked on a preview), and plain `node` needs them, so the moderation script can import `server/`.
- What the page and the server must agree on lives once in `shared/`: the name rules, the fish parts, the API shapes ([API](api.md), [Design](design.md)). Neither side keeps a copy.
- Unit tests sit next to their code; `tests/` holds the ones about the whole repo.
- No inline code in the templates (the head script, `vite-plugins/head.ts`, is the one inline script in the built pages, allowed by its hash); styles from JavaScript go through the CSSOM; text into the page through `textContent` ([ADR 0005](adr/0005-strict-csp-no-third-party.md)).

## Pages and languages

```mermaid
flowchart LR
    accTitle: How a page is built in each language
    accDescr: Vite builds each template, index.html and 404.html, with its script and styles. The page plugin then writes it once per language: it puts the shared bar at the bar mark, fills each double-brace key from the English or French words, and puts the canonical and alternate links and the share preview's tags at the seo mark; it also writes the sitemap of the listed pages. The head plugin adds the icons, the theme colours, the preloads of the Latin font files and the one inline script to every page.
    template["index.html, 404.html<br/>keys in double braces"] --> vite["Vite build"]
    head["vite-plugins/head.ts<br/>icons, theme colours, font preloads, head script"] --> vite
    vite --> pages["vite-plugins/pages.ts"]
    words["src/i18n/en.ts, fr.ts"] --> pages
    bar["src/ui/bar.html"] --> pages
    pages --> en["dist/index.html, 404.html"]
    pages --> fr["dist/fr/index.html, fr/404.html"]
    pages --> sitemap["dist/sitemap.xml"]
```

| What        | How                                                                                                                                                                                                                                                                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Words       | `src/i18n/en.ts` and `fr.ts`, the same keys; a template asks for a dotted key between double braces, escaped; a missing key fails the build. French spacing: `src/i18n/dictionaries.test.ts`                                                                                                                                           |
| Links       | `link.home`, `link.other`, `link.portfolio` (nexlein.dev, same language), `link.legal` (its `#asciarium` section), worked out per page; `<!-- seo -->` takes the canonical and alternate links, none on the 404                                                                                                                        |
| Sharing     | `<!-- seo -->` also takes the Open Graph tags and X's card: name, title, description, the language's picture at `OG_SIZE` (`vite-plugins/pages.ts`) and its description (`page.shareImageAlt`); none on the 404. The pictures: [Brand images](design.md#brand-images)                                                                  |
| Sitemap     | written by the build from the listed pages (`sitemap()` in `vite-plugins/pages.ts`), each home with its alternates; `public/robots.txt` names it; none on the dev server                                                                                                                                                               |
| Dev server  | `npm run dev` renders the four pages the same way, on the fly; it and `npm run preview` move `/fr` to `/fr/`, as Vercel does                                                                                                                                                                                                           |
| Head script | `vite-plugins/head.ts`: icons, a theme-color per system theme, a preload per Latin font file (other subsets load by `unicode-range`), and the script after the charset, run before the first paint: theme, `js` and `still` classes on `<html>`, a French browser's first visit sent to `/fr/`, the 404 under `/fr/` to `/fr/404.html` |
| Its hash    | the CSP allows it by its sha256 only: editing it means a new hash in `vercel.json` (`tests/headers.test.ts` prints it)                                                                                                                                                                                                                 |
| 404         | Vercel answers every unknown address with `/404.html`; `data-static` keeps the head script from sending a French browser to `/fr/<unknown address>`                                                                                                                                                                                    |
| `/fr`       | redirects to `/fr/` for good (`vercel.json`): one address                                                                                                                                                                                                                                                                              |
| The bar     | one copy, `src/ui/bar.html`, at each template's `<!-- bar -->`; `src/ui/bar.ts` remembers the language, says each state with `aria-pressed`, and fires `themechange` (`src/ui/themes.ts`) and `motionpause` (`src/ui/motion.ts`) for the tank. One row down to 320 px (`base.css`)                                                     |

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
