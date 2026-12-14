# ADR 0041: The tank's cursors

- Status: Accepted
- Date: 2026-12-14
- Links: [ADR 0010](0010-accessibility-and-motion.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0038](0038-feeding-the-fish.md)

## Context

The tank showed the system's arrow on the water and over a fish, and its crosshair while feeding. One of the last V1 ideas in the owner's notes was cursors of the tank's own, in its styles. The owner chose a hook over a fish, as if to catch it, and took the plan below for the V1, other ideas waiting for a V2 (2026-12-14).

## Decision

| Point     | Choice                                                                                                                                                                                                                                                                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which     | an arrow on the water, a hook over a fish, the Feed button's crumbs while feeding (`FOOD`, `src/tank/pixel-art/icons.ts`), over a fish too                                                                                                                                                                                                          |
| Where     | in the tank only. The words, the buttons, the panes, a card and the fields keep the system's cursors: a picture ignores a visitor's larger cursor, which must still serve where they read and act                                                                                                                                                   |
| Style     | pixel art, as rows of letters like the icons: a picture cannot load the page's font, so an ASCII cursor would be drawn in pixels anyway                                                                                                                                                                                                             |
| Colours   | the theme's ink, outlined a pixel wide in its `--bg` (`THEME_INK`, `THEME_COLORS`, `src/ui/themes.ts`, checked against `tokens.css`), so that each reads on the water and on a fish; a file per theme                                                                                                                                               |
| Files     | SVG of square pixels at the page's size and at twice it, chosen by `image-set()`: Chromium, Firefox and WebKit all take it in `cursor`, and the right file at each density (tried in Playwright's image, 2026-12-14). Served from `public/cursors/`: the policy allows pictures from the site only, no `data:`                                      |
| Made      | from `src/tank/pixel-art/cursors.ts` by `npm run media:cursors`: the files and the stylesheet naming them (`src/styles/cursors.css`), committed; a test fails while they differ from what the drawings make                                                                                                                                         |
| Size      | 32 px at most, as MDN asks of cursor pictures                                                                                                                                                                                                                                                                                                       |
| Fallbacks | each value ends in the system's cursor (`auto`, `crosshair` feeding); a browser that takes no `image-set()` in a cursor keeps them all (`@supports`); forced colours keep the system's cursors, which follow the visitor's colours; without the script, no theme is set, so the system's cursors stay; no motion, so reduced motion changes nothing |
| Scrollbar | the browser's own, thin, in the ink, clearer under a mouse. One drawn in ASCII would need the scrolling done by script, and Firefox lets a page set only a scrollbar's colours and width                                                                                                                                                            |

## Consequences

- A new drawing, a theme added or a theme's colours changed means `npm run media:cursors` and its output committed: `scripts/cursors.test.ts` says so.
- A new theme needs its ink in `THEME_INK`; its cursors and their block in `cursors.css` follow from `THEMES`.
- On the water and over a fish, a visitor who set a larger or recoloured cursor in their system sees ours, 30 px at most: no media query tells the page about that setting. The words, the buttons and the panes, where they read and act, keep theirs.
- A screen of a density between one and two (1.25, 1.5) scales the 2x file down: its pixels come out a little uneven.
- Each cursor file is cached a day (`vercel.json`), as its name carries no hash: a drawing changed reaches every visitor within a day.
- Tests: `src/tank/pixel-art/cursors.test.ts`, `scripts/cursors.test.ts`, `tests/themes.test.ts`, `tests/headers.test.ts`, `e2e/tank-cursor.spec.ts`.
