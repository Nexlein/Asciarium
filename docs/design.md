# Design

What the page draws: a fish, its parts and its colours, and how it swims. The lists live in `shared/fish.ts`, each theme's fish lightness and chroma in `src/styles/tokens.css`, the motion in `src/tank/` ([ADR 0018](adr/0018-tank-engine.md)). The tank's look, its decor and the card come with step 2.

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

## How a fish swims

`src/tank/sim.ts` moves every fish, bubble and ripple in steps of 1/60 s, without the page; the page only draws them.

```mermaid
stateDiagram-v2
    accTitle: A fish's states
    accDescr: A fish cruises along its lane, bobbing. At a wall, or once in about 40 seconds, it turns: it slows down, turns round at a standstill and speeds up again, then cruises. A tap close by that it faces turns it round at once; a tap behind it cancels a turn not yet half way. Either way it darts off. Hovered, tapped or focused, it is held: it stops in either state and goes on from there once released.
    [*] --> cruise
    cruise --> turn: a wall, now and then, a tap it faces
    turn --> cruise: 0.8 s, or a tap behind it before half way
    note right of turn: Held (hover, tap, focus), a fish stops in either state, and goes on from there once released
```

| Moves                 | How                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| A fish                | along its lane, bobbing; far fish at about half the speed of near ones. A new one takes the emptiest lane |
| A tap on the water    | a ring of light, and the fish close by dart away from it for a second and a half                          |
| The pointer           | rings of light where it passes; the fish ignore it, so a hover can reach them                             |
| A bubble              | `.` `°` `o` `O` as it rises, `*` when it pops at the surface. 30 at most; the newest fish's always fit    |
| Who swims (`cast.ts`) | your fish and the newest always; the others drawn from the latest 60, one swapped now and then            |
