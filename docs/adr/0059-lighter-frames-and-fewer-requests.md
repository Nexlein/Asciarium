# ADR 0059: Lighter frames and fewer requests

- Status: Superseded by [ADR 0077](0077-passers-by.md), partly: how many files a first visit asks for
- Date: 2026-12-19
- Links: supersedes [ADR 0041](0041-the-tank-s-cursors.md), partly; [ADR 0018](0018-tank-engine.md); [#138](https://github.com/Nexlein/Asciarium/pull/138)

## Context

The wave 6 performance audit measured the production build at 1920x1080, without a GPU, the CPU slowed four times: 8 frames a second, most of it the light's canvas. Light-off and wave-off runs pointed at the canvas, and so did the tank's script, its stylesheets and its cache rules. Measured again on this branch, same method (Playwright, Chromium, `vite preview`, 60 fish, 5 s after 3 s):

| Run, 1920x1080                                    | 4× slower | not slowed |
| ------------------------------------------------- | --------- | ---------- |
| before                                            | 8.0 fps   | 12.5 fps   |
| opacity in levels, masked rows skipped (CSS mask) | 8.1 fps   | 12.0 fps   |
| no CSS mask                                       | 10.0 fps  | 21.7 fps   |
| no CSS mask, the canvas cleared but no glyph      | 10.8 fps  | 17.6 fps   |
| the mask drawn by a gradient over the canvas      | 4.1 fps   | 17.9 fps   |
| the mask drawn into each glyph (this decision)    | 9.9 fps   | 21.7 fps   |
| again later, before                               | 6.8 fps   | 15.1 fps   |
| again later, this decision                        | 8.5 fps   | 17.1 fps   |

One run each, on a laptop that other work kept busy: the numbers move by a fifth between runs, the order between them holds. So the cost was not the 1,400 `fillText` calls, nor their opacities: it was the CSS mask on a layer redrawn 15 times a second, and the canvas's redraw itself. Glyph pictures (`drawImage`) would save at most the glyphs' own share, which the run without glyphs puts near nothing.

## Decision

| Point            | Choice                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The light's fade | drawn into each glyph's opacity, read at the glyph's middle (`MASK`, `src/tank/draw/water/light.ts`), not a CSS `mask-image`; a row the fade hides is not drawn                                                                                                                                                                                                                                                                   |
| Its opacities    | the light's and the fade's together, rounded to 32 levels; one `globalAlpha` a level, not one a cell. The page looks the same: 4 shades in 255 at most against the old canvas, none past the visual tests' threshold (seeded, still tank, 1280x800 and 1920x1080, both themes)                                                                                                                                                    |
| The script       | carries the tank's words only (`WORDS`, `src/i18n/dictionaries.ts`: `tank`, `maker`, `links`); the page, missing-page, legal, hint, display and theme words go into the pages at build time. `DICTIONARIES` stays whole for the build and the tests                                                                                                                                                                               |
| Stylesheets      | `tank.css` and `legal.css` import `base.css`: one stylesheet a page, no shared one                                                                                                                                                                                                                                                                                                                                                |
| The bar's script | stays its own small file. Rolldown inlines a shared chunk only with its runtime as a file of its own, and every module wrapped: the same number of requests, 7 KB more script                                                                                                                                                                                                                                                     |
| Cache            | the cursors and the icons, `max-age` a week (`vercel.json`). The stylesheet names each cursor by a hash of its file (`?v=`, written by `scripts/cursors.ts`); the icons' names carry none. Vercel's CDN takes `stale-while-revalidate` for itself, and does not pass it on to the browser, when `Cache-Control` is the only cache header ([Vercel](https://vercel.com/docs/caching/cache-control-headers#stale-while-revalidate)) |

## Consequences

- The tank's first visit: 4 files of its own (the HTML, two scripts, one stylesheet), down from 5; its script 11 KB lighter (4.5 KB gzip).
- A wide screen without GPU raster draws about 25% more frames slowed down, 13% to 74% more not slowed. The rest of the light's cost is the canvas's redraw, 15 times a second: fewer redraws or fewer pixels a canvas would cut it, and both show (clearing only the rows drawn changed nothing).
- The fade's stops live in TypeScript now; `src/styles/tank/water.css` points to them. A change to the fade is a change to `MASK`, checked by `src/tank/draw/water/light.test.ts`.
- A word the script needs from another group (say `hint`) must join `enTank` and `frTank`, or the script will not have it: `WORDS`' type says so.
- A cursor drawn again reaches a returning visitor at once: its address changes with it. An icon changed reaches them within a week.
- Each page's stylesheet carries `base.css` (about 3 KB gzip), so a visitor going from the tank to the legal page downloads it again. One shared stylesheet would save that, at the cost of the request this saves on every first visit.
- Tests: `src/tank/draw/water/light.test.ts` (each glyph, and every cell the fade shows), `src/i18n/dictionaries.test.ts`, `tests/imports.test.ts` (no code under `src/` but `src/i18n/` reads the whole dictionaries), `e2e/pages.spec.ts` (the built script holds no missing-page or legal-page text), `tests/headers.test.ts`, `scripts/cursors.test.ts` (each cursor by its hash).

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/draw/light.ts`, `src/tank/draw/light.test.ts` → `src/tank/draw/water/light.ts`, `src/tank/draw/water/light.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
