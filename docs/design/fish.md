# A fish

Its parts, its colours, both ways it may face, and how it swims. All of them: [Design](README.md).

## A fish

One line of monospace text, built from closed lists ([ADR 0004](../adr/0004-moderation.md)): no free drawing, so only the name can carry abuse.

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

That makes 648 shapes, each with its colours, a name and a number. The widest fish is 8 characters. [The owner's](who-swims.md#the-owners-fish), apart, is 9.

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

The tail, the body and the eye each take their own colour; the mouth follows the body ([ADR 0014](../adr/0014-a-free-hue-per-part.md)).

```text
  ><     (((     °      >
  30    200     ink    200
```

| A part's colour | Stored as                                                            | Drawn as                                                                                                                                                                            |
| --------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a hue           | whole degrees on the colour wheel, 0 to `HUE_MAX` (`shared/fish.ts`) | `oklch(L C hue)`: the theme's lightness `--fish-l`, and as much chroma as sRGB holds that hue, up to `--fish-vivid` ([ADR 0025](../adr/0025-each-hue-as-vivid-as-srgb-holds-it.md)) |
| the text colour | `"ink"`                                                              | the theme's `--ink`                                                                                                                                                                 |

- Every hue, at its chroma, reads at WCAG AA (4.5:1) on the page, a card and a raised card, in both themes: `tests/tokens.test.ts` checks every one. The anemones take one quieter chroma for every hue, `--fish-c`.
- Any hue, not any colour: a free lightness would hide some fish in one theme, a dark blue on Midnight, a pale yellow on Daylight.
- `--signal` marks activity around a fish, your own and the newest one, never as its colour; and the brackets of the button that acts ([Buttons](buttons-and-brand.md#buttons)).
- A fish is never told apart by its colour alone: its name and its number do that ([ADR 0010](../adr/0010-accessibility-and-motion.md)).
- Far fish are hazed into the water and out of focus, below AA on purpose: depth, not information. The one held is sharp; their name and number read at AA on the card and in the list. In Daylight, near and middle fish cast a soft shadow down onto the water (`--fish-shadow`); dark water shows none. Forced colours draw every fish sharp, in the text's colour over a decor in the quiet grey, and hide the specks out of focus.
- The bar floats on the water: its quiet text takes `--on-water`, nearer the ink than `--muted`, so it reads at AA over the water's top, three rays that cross and the vignette (`tests/tokens.test.ts`).
- The words on the water take `--muted` over their pool of calm water (`.intro::before`): they read at AA where it thins, down to the water's middle, under up to three rays that cross. A dark theme's `--muted` is a step nearer the ink for it (`tests/tokens.test.ts`).

## How a fish swims

`src/tank/world/sim.ts` moves every fish, bubble and ripple in whole steps (`STEP` in `src/tank/world/sim/place.ts`, played by `advance` in `src/tank/world/sim/world.ts`), without the page; the page only draws them.

```mermaid
stateDiagram-v2
    accTitle: A fish's states
    accDescr: A fish cruises along its lane, bobbing. At a wall, as far before it as its turn reaches ahead, or now and then where its turn has room, it turns round in its own way: it coasts to a stop (COAST) while its characters turn, then swims off from rest. A tap close by gives up a turn where the fish is, faces it away at once, and it darts off. Under the pause and reduced motion a turn ends at once (settleWorld). Hovered, tapped or focused, it is held: in either state it brakes to a stop (BRAKE_TIME), once in if it still comes in past a wall, a turn waits where it is but for a snap or a scramble, which end at once, and it floats a few pixels about where it was caught (HELD_BOB), so a mouse kept still stays on it; released, it goes on from there and speeds up again, in its own time.
    [*] --> cruise
    cruise --> turn: a wall, now and then with room
    turn --> cruise: the turn's end, a tap, the pause
    note right of turn: Held (hover, tap, focus), a fish brakes to a stop in either state and floats, bobbing; released, it speeds up again
```

| Moves                 | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A fish                | in its own way, read from its id: [below](#a-fishs-own-way); [the owner's](who-swims.md#the-owners-fish) in others each time it comes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| A half-turn           | in the style of its personality: [below](#a-half-turn)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Food                  | a hungry fish goes for a crumb and eats it; its appetite is its own, read from its id as its other ways ([Feeding the fish](panes.md#feeding-the-fish))                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| What it has in mind   | it follows others, goes to look at something, rests, takes fright: [below](#what-a-fish-has-in-mind)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| A tap on the water    | a ring of light, and the fish close by dart away from it (`DASH_TIME`), their fright going on to others ([below](#what-a-fish-has-in-mind))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| The pointer           | rings of light where it passes; the fish let it be, so a hover can reach them. Kept still over open water, the curious come and look at it, and stop short of it                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A bubble              | of one of three kinds, the usual one, a bead or a large one (`KINDS` in `world/sim/bubbles.ts`), in the visit's own mix (`drawBubbling`), each with its rise, its sway and its sizes: four round things as it rises, a star as it pops, at the surface or, for some, on its way, and its halo; its start from rest, its speed-up and how much later than `STAGES` it grows its own too (`BUBBLE`); the anemones' bursts and waits from `VENTS`. `MAX_BUBBLES` at most, the ordinary ones `ORDINARY_BUBBLES`: the newest fish's stream and the owner's gold always have room, those of a creature touched up to `TOUCHED_BUBBLES` |
| Who swims (`cast.ts`) | your fish and the newest always; the others drawn from the latest fish, one swapped now and then; [the owner's](who-swims.md#the-owners-fish) on visits of its own                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### A fish's own way

Read from its id, and for the owner's fish drawn anew each time it comes (`personality.ts`, [ADR 0031](../adr/0031-a-fish-swims-in-its-own-way.md)):

- its speed and beat; far fish slower than near ones (`DEPTH_SPEED`)
- its body: supple, tail-only, quiver or stiff; its gait: steady, strokes or rests
- its path about the height it likes: level, waves or roams, and now and then another height, a roamer often; a tilt as it climbs; a slow mood
- two rare moves: a sprint, a pause, a hop, a few bubbles
- its habits: how often it turns round of its own accord, how long it takes to ease into its pace, how hard it darts off, how readily a current carries it
- the wave through its body ([ADR 0026](../adr/0026-the-fish-swim-in-twelve-places-a-beat.md)): near and middle fish, and the maker's preview (the plain way, `PLAIN_SWIM`), each character leaning with it, beating with their pace; straight under the pause and reduced motion
- where a new one starts: the emptiest lane, clear of the fish level with it where the tank has room (`clearPlace`, up to `PLACES` tries), on any plane, so a tank held still shows no two texts mashed together; there, the visitor's own, the owner's and one asked for by its link start under the words, which would hide them (`Ways.highest`)

### What a fish has in mind

Each fish draws for itself, from its temper, read from its id (`Temper` in `personality.ts`), and from what it sees; nobody plans the tank ([ADR 0080](../adr/0080-the-fish-have-a-mind-of-their-own.md), `src/tank/world/sim/minds.ts`). A small state machine, one thing at a time, the first of these:

```mermaid
flowchart LR
    accTitle: What a fish does first
    accDescr: At each step a fish does the first of these that is so. Startled by a tap or by a fish near it, it darts off. Else, hungry with a crumb in sight, it goes for it. Else it goes on with what it has in mind: to follow another, to look at something, or to rest. Else it swims its own way, at the height it likes, and now and then it draws something new to have in mind.
    fright{Startled?} -- yes --> dart[darts off]
    fright -- no --> crumb{A crumb<br>to eat?}
    crumb -- yes --> eat[goes for it]
    crumb -- no --> aim{Something<br>in mind?}
    aim -- yes --> do[follows, looks<br>or rests]
    aim -- no --> own[swims its own way]
    own -. now and then .-> aim
```

| In mind  | Who                                             | What                                                                                                                                                                                | Set by   |
| -------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| A shoal  | the sociable; under a set mark, a loner         | two to five of a plane swim together a while: one leads, the others keep a place each beside it, never quite still, and turn a moment after it                                      | `SHOAL`  |
| A look   | the curious, a few at a time                    | up to a [creature that passes](who-swims.md#creatures-that-pass-by), a fish just made, the owner's as it comes in, or a mouse kept still, ahead of it; it stops, looks, turns round | `LOOK`   |
| A rest   | any but the owner's, once tired; a fright tires | low in the water, slower, for a while                                                                                                                                               | `REST`   |
| A court  | the owner's fish, seldom                        | two to four fish go along with it, clear of its crown and its name                                                                                                                  | `COURT`  |
| A fright | all but the boldest                             | from a tap, on from fish to fish, each a moment later and less hard, till it dies down; a crumb is dropped for it (`frights.ts`)                                                    | `SPREAD` |

Its card says it, in a line ([The card](card-and-list.md#the-card)). Under the pause and reduced motion the fish have nothing new in mind.

### A half-turn

In the style of the fish's personality, read from its id, or for the owner's fish one drawn for each turn (`personality.ts`, `turns.ts`, [ADR 0027](../adr/0027-a-fish-turns-round-in-its-own-way.md)):

- a train in a U, stacked or in depth, a ribbon, a pivot, a snap, a scramble or a leapfrog
- each turn draws its own chances within set ranges (`RANGES`): the way, the curve, the speed, which character goes when, how a snap or a leapfrog lands; its phases come at set shares of it (`POSE`)
- each character moves on its own, on a far fish too; only the owner's skull moves in one piece. The card never covers them (`lineBox`)

<p align="center">
    <img src="../media/half-turn.gif" width="480" alt="Close on a few fish in Midnight: one turns round in a scramble, its characters jumbled for a moment, then set again facing the other way, while the others swim on">
</p>
