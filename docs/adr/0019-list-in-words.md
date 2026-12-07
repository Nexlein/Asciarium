# ADR 0019: The list shows each fish in the words it is read with

- Status: Accepted
- Date: 2026-12-07
- Links: the cleanup after the second audit, branch `fix/cleanup`

## Context

A row of the list of fish was read as one line in words ([ADR 0010](0010-accessibility-and-motion.md)), "Bubbles, number 1, 6 December 2026, 3 days in the tank", and showed "Bubbles #1 2026-12-06 3 d". [WCAG 2.5.3, Label in Name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html) (level A) asks that the name hold the words shown: axe-core's check failed on every row, and `e2e/a11y.spec.ts` left it out as a known gap (second audit, 2026-12-06). On 2026-12-07 the owner left the choice to the cleanest way.

Screen readers do not all read "#" as "number": NVDA says "number" in English and "dièse" in French. Its French symbol file leaves "n°" to the voice, which says "numéro" ([English](https://github.com/nvaccess/nvda/blob/master/source/locale/en/symbols.dic), [French](https://github.com/nvaccess/nvda/blob/master/source/locale/fr/symbols.dic)).

## Decision

| Point          | Rule                                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A row          | shows its date and days in words, the words it is read with: "6 December 2026", "3 days in the tank" ("6 décembre 2026", "3 jours dans l'aquarium"); the card keeps them short, "2026-12-06" and "3 d" |
| The number     | "#12" in English, "n° 12" in French with a no-break space, on the card and in the list alike: in French it replaces "`#<number>` next to the name" ([ADR 0012](0012-fish-numbers.md))                  |
| The drawn fish | hidden from screen readers in a row: a picture, not words                                                                                                                                              |
| The check      | axe-core's label-in-name rule runs with the others (`e2e/a11y.spec.ts`)                                                                                                                                |

## Consequences

- A row takes three or four lines instead of two: the list shows fewer fish before it scrolls.
- The eye reads the words a screen reader says, and a voice user can say any of them to pick a fish.
- A new language writes the number the way its screen readers read it.
