# Design

What the page draws: a fish, its parts and its colours. The lists live in `shared/fish.ts`, each theme's fish lightness and chroma in `src/styles/tokens.css`. The tank, its layout and its motion come with step 2.

## A fish

One line of monospace text, built from closed lists ([ADR 0004](adr/0004-moderation.md)): no free drawing, so only the name can carry abuse.

```text
  ><     (((     °      >
 tail   body    eye   mouth
       x size
```

| Part  | Choices                       | Notes                           |
| ----- | ----------------------------- | ------------------------------- |
| Tail  | `><` `}<` `]<` `>=` `>-` `>>` |                                 |
| Body  | `(` `{` `[` `#` `=` `~`       | repeated "size" times           |
| Eye   | `°` `o` `O` `*` `@` `x`       |                                 |
| Size  | `2` `3` `4`                   | how many times the body repeats |
| Mouth | `>`                           | always the same                 |

That makes 648 shapes, each with its colours, a name and a number. The widest fish is 8 characters.

A part is its own id: a list may gain a part, never lose or change one, or a stored fish would break.

## Both ways

A fish swimming left is the same line read backwards, with `<` `>`, `(` `)`, `{` `}` and `[` `]` swapped:

| Swims right | Swims left |
| ----------- | ---------- |
| `><(((°>`   | `<°)))><`  |
| `}<{{o>`    | `<o}}>{`   |
| `]<[[[[@>`  | `<@]]]]>[` |

Every other character a part uses looks the same both ways: `shared/fish.test.ts` refuses a new one until it is sorted.

## Colours

The tail, the body and the eye each take their own colour; the mouth follows the body ([ADR 0014](adr/0014-a-free-hue-per-part.md)).

```text
  ><     (((     °      >
  30    200     ink    200
```

| A part's colour | Stored as                                   | Drawn as                                                     |
| --------------- | ------------------------------------------- | ------------------------------------------------------------ |
| a hue           | whole degrees on the colour wheel, 0 to 359 | `oklch(L C hue)`, with the theme's `--fish-l` and `--fish-c` |
| the text colour | `"ink"`                                     | the theme's `--ink`                                          |

- Every hue stays in sRGB and reads at WCAG AA (4.5:1) on the page, a card and a raised card, in both themes: `tests/tokens.test.ts` checks all 360.
- Any hue, not any colour: a free lightness would hide some fish in one theme, a dark blue on Midnight, a pale yellow on Daylight.
- `--signal` marks activity around a fish, your own and the newest one, never as its colour.
- A fish is never told apart by its colour alone: its name and its number do that ([ADR 0010](adr/0010-accessibility-and-motion.md)).
