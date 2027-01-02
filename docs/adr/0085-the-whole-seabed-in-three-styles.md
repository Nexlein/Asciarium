# ADR 0085: The whole seabed in three styles

- Status: Accepted
- Date: 2026-12-31
- Links: supersedes [ADR 0076](0076-low-poly-on-the-seabed.md), partly; [ADR 0075](0075-low-poly.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md)

## Context

[ADR 0076](0076-low-poly-on-the-seabed.md) left the largest things of the floor without pixels: the rocks, the kelp, the grass and the sea fans; a branching coral and a sea flower had some parts in pixels, never all. A visit that leans to pixels still had a landscape in characters or in low poly. And some of it hardly changed from floor to floor: one anemone on each, four scenes on each from 1920 px wide, a rock always as high for its width.

## Decision

**What the floor grows, and its rocks, come in pixels too**, lit by the visit's light as low poly is:

| Thing           | In pixels                                                             | Drawn from ranges                                                                                |
| --------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Rock            | stones of flat tones, lit where they lean, darker seams, moss on top  | how many stones, how high each stands off, its moss and where; its cave's mouth, square or round |
| Kelp            | a stem and its leaves, each folded in two tones, near or farther back | how far it winds, its leaves, how wide                                                           |
| Grass           | blades from one foot                                                  | how many, how high, which way each bends                                                         |
| Branching coral | a round trunk, finer branches, a knob on each tip                     | its forks, how thick, its tips' size, its hue and theirs                                         |
| Sea fan         | ribs that fork, bars from one to the next                             | how wide it opens, its ribs, its bars, how far apart                                             |
| Sea flowers     | stalks, petals round a heart, shut to a bud                           | how many, how high, their petals                                                                 |

How it is made:

- **A pixel knows how it leans, not its colour** (`src/tank/low-poly/relief.ts`): a drawing holds its tints and where its surface faces; the light and the theme give the tones, the same as a face of low poly in the same paint (`src/tank/low-poly/tints.ts`). What passes by is lit so too.
- **One plant, two drawings** (`src/tank/seabed/plants.ts`): the limbs of a stalk of kelp, a tuft or a coral, a fan's reach and a bed of flowers' stems are drawn once; each style then draws them its way.
- **What is thin is lit as one**: a light worked out for each pixel of a blade a pixel or two wide is noise.
- **A rock keeps the outline its characters gave it**, as in low poly: the crab climbs it, a worm stands on it, eyes look out of its cave.
- **The stalks behind and close to the glass** take pixels of a whole number of the page's.

**More or less of everything**:

| Count                                                                    | Before                                              | Now                                                                                                               |
| ------------------------------------------------------------------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Scenes                                                                   | always 4 from 1920 px wide, 3 on the largest phones | about one per 65 columns, one more or fewer: 2 to 4 at 1440 px, 3 to 5 from 1920 px; 2 or 3 on the largest phones |
| Anemones                                                                 | always 1                                            | 1, and up to 0.6 more per 100 columns, a phone 1.6: 1 to 3 at 1920 px, a second one now and then on a phone       |
| Things drawn, not in characters, among those that may be (`drawn`), most | 16, a phone 8                                       | 28, a phone 12: fewer floors than before reach it, with more to draw                                              |

| Drawn now                                                                         | Before                                               |
| --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| How far a visit leans to one style: at most, 9 times as much of one as of another | 3 times                                              |
| The one anemone of a floor without a reef: beside any scene                       | after the first scene                                |
| A reef's anemone: nearer or farther from its rocks                                | as near on every one                                 |
| A garden: its corals in any order, its flowers on either side                     | the smallest in the middle, its flowers to the right |
| A wreck: in any order                                                             | one order, or its mirror                             |
| A meadow's urchin: anywhere among its beds                                        | after the first bed                                  |
| A rock: from flat to tall for its width                                           | one height for each width                            |
| Sponge tubes: any pipe the tallest, the others half as high or nearly as high     | the middle one, the others at 0.7                    |
| A coral's forks and how fast it thins, how much shorter a tuft is at its edges    | the same on every one                                |
| The shells buried by the footer: 1 to 3 per 100 columns                           | 2 or 3 on any screen                                 |

Not chosen:

- Pixel rocks and plants with a palette of their own, as the small creatures have ([ADR 0029](0029-small-creatures-are-pixel-art.md)): side by side with low poly they would stand in another light.
- Mixed rocks, kelp, grass or fans: their characters are lines, with no part to swap.

## Consequences

- No thing of the floor is left out of a style but the crabs and the like, which have no characters: a visit can lean to pixels as a whole. `styleOf` (`src/tank/world/mix.ts`) no longer needs its rule for what had no pixel twin.
- A plant changed in `plants.ts` changes in both styles. A new one: [Recipes](../recipes.md#add-a-piece-to-the-seabed).

## Errata

- 2027-01-02, Decision: `src/tank/pixel-art/relief.ts`, `src/tank/seabed/tints.ts` → `src/tank/low-poly/relief.ts`, `src/tank/low-poly/tints.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
