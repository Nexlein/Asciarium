# ADR 0040: A hint for a first visit

- Status: Accepted
- Date: 2026-12-14
- Links: [ADR 0010](0010-accessibility-and-motion.md), [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0038](0038-feeding-the-fish.md), [ADR 0039](0039-a-link-to-a-fish.md)

## Context

The tank grew things no button shows: a fish's card comes from pointing at it or tapping it, and food falls where the visitor clicks once Feed is on. A first visit finds the buttons and not those. A discreet aid for a first visit was one of the last V1 ideas in the owner's notes; the owner asked for it to be beautiful and practical, in the tank's look, and left the choices to Claude (2026-12-14).

## Decision

| Point     | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What      | only what no button shows: looking at a fish's card (pointed at, tapped, or picked in the list, the way a keyboard has), and feeding them once Feed is on. Making a fish, the list and the links have their own buttons                                                                                                                                                                                                                                                              |
| Where     | a small pane of glass where a pane hangs under the words, in the room the tank keeps for one: it covers no word and moves none, and an open pane covers it                                                                                                                                                                                                                                                                                                                           |
| How       | a line each, `[ ]` like the buttons' brackets, ticked `[x]` as the visitor does it, and said "Done." to screen readers: it teaches by doing. The words for a mouse or a finger follow the screen's pointer (`hover`), in CSS; the line for food goes with its button (reduced motion), by script. An open pane marks the words (`data-pane-open`, `src/tank/panes/pane.ts`) and the hint goes under it: `:has()` would leave it over the pane in Firefox before 121, under the floor |
| When      | once the page has arrived and fish swim, never during the descent; not while a link's fish is awaited or held for the visitor, who came for that fish: it shows once that fish is let go                                                                                                                                                                                                                                                                                             |
| Goes      | a moment after the last line ticks, or with Got it; for good in this browser (`localStorage`, key `tank-hint`). Nothing is sent. Done before it shows: it never shows                                                                                                                                                                                                                                                                                                                |
| Motion    | it rises once with three bubbles and fades as it folds, each played by script once, so a pause let go later plays nothing again; held still, it shows and goes at once. The tick, an answer to the visitor, pops unless motion is reduced                                                                                                                                                                                                                                            |
| No reopen | no button brings it back: a fifth button among the words for every returning visitor, for two things each did once already, would cost more than it gives; and the list's button must stay next to its list for Shift+Tab                                                                                                                                                                                                                                                            |

## Consequences

- The page keeps one more thing in the visitor's browser: the legal page's list of what stays there (theme, language, pause) names the hint too, by its key, on Asciarium's own legal page ([ADR 0044](0044-asciarium-s-own-legal-page.md)), checked by `src/i18n/legal.test.ts`.
- A fish's card keeps clear of the hint as of the words (`areaUnder`, shared with the panes in `src/tank/panes/pane.ts`).
- Browser tests start with the hint put away (`hint` option in `e2e/fixtures.ts`), as a visitor who saw it; `e2e/tank-hint.spec.ts`, the first-visit scans of `e2e/a11y.spec.ts` and the home shots of `e2e/visual.spec.ts` show it.
- Tests: `src/tank/panes/hint.test.ts` (all done or not, storage, and the hint itself on made-up elements), `src/tank/panes/pane.test.ts` (the words marked under an open pane), `src/i18n/dictionaries.test.ts` (the button's word in the hint), `e2e/tank-hint.spec.ts`, `e2e/a11y.spec.ts`, `e2e/visual.spec.ts`.

## Errata

- 2026-12-14, Consequences, the legal page: "on the portfolio's legal page until Asciarium has its own) must name the hint too, before the release" → "names the hint too, by its key, on Asciarium's own legal page (ADR 0044), checked by src/i18n/legal.test.ts"
- 2026-12-15, Decision, How, and Consequences: `src/tank/pane.ts`, `src/tank/hint.test.ts`, `src/tank/pane.test.ts` → `src/tank/panes/pane.ts`, `src/tank/panes/hint.test.ts`, `src/tank/panes/pane.test.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
