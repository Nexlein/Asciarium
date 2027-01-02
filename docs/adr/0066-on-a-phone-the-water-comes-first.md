# ADR 0066: On a phone, the water comes first

- Status: Superseded by [ADR 0069](0069-the-owner-s-fish-in-several-styles.md), partly: the owner's tag after his name may be under 14 px
- Date: 2026-12-23
- Links: supersedes [ADR 0040](0040-a-hint-for-a-first-visit.md), partly; [ADR 0010](0010-accessibility-and-motion.md), [ADR 0018](0018-tank-engine.md); [#167](https://github.com/Nexlein/Asciarium/pull/167)

## Context

The owner tried the site on a phone (2026-12-23): the words were big and left little of the tank to see, a fish touched did not always show its card, and the sand did not meet its line. Measured on an iPhone's page in Safari (390 x 664):

- the words ended 305 px down, nearly half the screen, and the first visit's hint 443 px down;
- the fish swam from 94 px down, so many of them passed behind the words, out of sight and out of reach;
- the card stayed hidden when neither over nor under its fish left the words uncovered: 3 taps in 12 showed nothing, and with the hint open nearly all of them;
- the solid sand was drawn 4 px under the line the rocks and the creatures stand on, on every screen: a strip of water showed under them.

## Decision

| Point        | On a phone (`PHONE`; the words' look and the card's scroll on its side too, `HANDHELD`)                                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The words    | the name at 26 px, the text at 14 px, right under the bar; the count beside the name once the fish are in; the list's button says List, and screen readers still read List of fish. They end about 185 px down, on a phone held on its side too, where the name drawn in ASCII took a third of the height. The buttons keep to one row on a phone from 360 px wide, in French too, whose button to make a fish says "Créer le vôtre"                          |
| The fish     | swim under the words' buttons and the calm water round them, and lower over the floor than on a wide screen (`bounds` in `src/tank/screen/bounds.ts`). When a row of buttons comes or goes, even alone (`relayoutOn` in `src/tank/loop.ts`), a fish keeps the line it swims on; one the words now cover goes down as far as it was in the tank before (`resize` in `src/tank/world/sim/world.ts`)                                                             |
| The card     | when neither side, over nor under its fish is clear, it goes right under the words, as near its fish as it can: on any window too narrow for it beside them. Where the hint leaves it no room, it goes over the hint, never over the words. An open pane still keeps it away. Where the tank is taller than the window (a short phone, or any on its side), a touch scrolls the page just enough to show the card whole (`reveal` in `src/tank/card/card.ts`) |
| The hint     | a finger's line says only to tap a fish; screen readers, which open a card from the list, still hear about the list                                                                                                                                                                                                                                                                                                                                           |
| Out of focus | no stalk in front, and smaller specks: on a view this narrow they only smeared it                                                                                                                                                                                                                                                                                                                                                                             |

On every screen:

- the sand meets its line (`src/tank/seabed/draw.ts`), and the crumbs rest on it (`src/tank/seabed/seabed.ts`);
- a press on a button or a choice under a field whose error comes or goes counts (`sayAfterPress` in `src/tank/panes/field-error.ts`): the field, left, changed its error at once, which moved the button from under the press; it now waits for the click. The pane now has room to grow on a phone, so it happened there each time;
- an iPhone turned on its side enlarges no text by itself (`text-size-adjust` in `src/styles/base.css`).

## Consequences

- No text is under 14 px (ADR 0010), and every button keeps its 44 px target.
- A browser without `:has()` (Firefox before 121), or larger text, keeps the count in the buttons' row: a second row there, nothing lost.
- Larger text or a long line under the count can still take most of a phone: the fish keep 160 px of water, partly behind the words then.
- Tests: `e2e/tank-phone.spec.ts` (the words' share, no fish behind them, a card for every fish touched, whole in the window, the text twice as large, a button that comes in late, a press that counts), `src/tank/screen/bounds.test.ts`, `src/tank/card/card.test.ts`, `src/tank/world/sim/world.test.ts`, and the rocks on the sand in `e2e/tank-seabed.spec.ts`.

## Errata

- 2027-01-02, Decision and Consequences: `src/tank/bounds.ts`, `src/tank/maker/field-error.ts`, `src/tank/bounds.test.ts` → `src/tank/screen/bounds.ts`, `src/tank/panes/field-error.ts`, `src/tank/screen/bounds.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
