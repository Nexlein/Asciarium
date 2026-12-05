# Design

What the page draws: a fish, its parts and its colours. The lists live in `shared/fish.ts`, the colour values in `src/styles/tokens.css`. The tank, its layout and its motion come with step 2.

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

That makes 648 shapes, each in one of 6 colours, with a name and a number. The widest fish is 8 characters.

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

| Id      | Hue                     |
| ------- | ----------------------- |
| `sea`   | blue                    |
| `kelp`  | green                   |
| `coral` | pink-red                |
| `sand`  | yellow                  |
| `lilac` | violet                  |
| `ink`   | the theme's text colour |

- The API stores the id, never a value: each theme gives every id its own value (`--fish-<id>`), so a fish keeps its colour in Midnight and in Daylight.
- Every value reads at WCAG AA (4.5:1) on the page and on a card, in both themes: `tests/tokens.test.ts`.
- `--signal` is no fish colour: it marks activity, your own fish and the newest one.
- A fish is never told apart by its colour alone: its name and its number do that ([ADR 0010](adr/0010-accessibility-and-motion.md)).
