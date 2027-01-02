# ADR 0032: ASCII and pixel art, mixed

- Status: Superseded by [ADR 0076](0076-low-poly-on-the-seabed.md), partly: how the mix is drawn, and which things come in which style
- Date: 2026-12-12
- Links: [ADR 0029](0029-small-creatures-are-pixel-art.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md), [ADR 0028](0028-the-seabed-is-drawn-at-random.md), [ADR 0010](0010-accessibility-and-motion.md)

## Context

The seabed draws its landscape in characters and its small creatures in pixels ([ADR 0029](0029-small-creatures-are-pixel-art.md)). The owner likes the two styles together and asked for more of the mix, without turning the site into pixel art: some things that come sometimes in characters, sometimes in pixels, sometimes both at once, all by chance, in a share of each that is about even. An animated mockup on the real tank, on 2026-12-11, set the looks; the owner dropped the large starfish drawn with arms in characters and had the anemones redrawn in the site's own shape. The owner then approved an inventory of everything the site draws, checked in the code, with the style each thing may take and every chance the mix draws.

## Decision

- **The visit's mix** (`src/tank/world/mix.ts`): drawn once a visit from the floor's seed, so it holds as the floor does. The share of things drawn in pixels, 30 to 70 percent, so some visits lean one way and some the other, and the share of things drawn mixed, 10 to 35 percent. Each thing draws its own style from it (`styleOf`): mixed by the share of mixed things, else in pixels by the share of pixels; a thing with no pixel twin comes mixed by the share of pixels. A mixed thing draws the share of its parts in pixels, one at least (`pixelParts`).
- **What may be drawn which way**:

    | Thing                              | Styles                            | In pixels or mixed                                                                                                     |
    | ---------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
    | bubbles                            | characters or pixels, each bubble | a rim as wide as its character is round, as tall as its character at most, to a pixel; sparks as it pops               |
    | snow, the mid plane's              | characters or pixels, each speck  | a pixel or two                                                                                                         |
    | anemones                           | characters, pixels or mixed       | each tentacle drawn at its angle and length, its bead at the tip, over a core on the sand; mixed, some beads in pixels |
    | starfish                           | a character, or pixels            | five arms of a drawn length and turn                                                                                   |
    | sea flowers                        | characters or mixed               | some flowers in pixels, open and shut alike                                                                            |
    | branching corals                   | characters or mixed               | some polyps in pixels, round or a star as the characters are                                                           |
    | sponge tubes                       | characters or pixels              | the same pipes, their mouths dark, their rims lit                                                                      |
    | shells and pebbles on the sand     | characters or pixels              | a cockle, a spiral shell or pebbles, each as often as in characters                                                    |
    | shells and pebbles in the sediment | characters or pixels              | a shell or a grain                                                                                                     |
    | worms' plumes                      | characters, pixels or mixed       | a stem with barbs, its foot when drawn in                                                                              |
    | eyes in a cave                     | characters or pixels              | two eyes lit, a dark line as they blink                                                                                |
    | a treasure chest by a wreck, rare  | pixels                            | it opens now and then on its gold; bubbles rise from it now and then, as from an anemone                               |

    The landscape (rocks, caves, sand, dunes, the sediment's grains, kelp, grass, sea fans), the small creatures and things of [ADR 0029](0029-small-creatures-are-pixel-art.md), the visitors' fish, and the site's frame (the surface, the drawn title, the 404's fish, the buttons, the card, the list, the maker) keep their one style. The light (rays, the halo, the rings under a tap) is light, not a thing drawn.

- **A twin in pixels comes from the same shape and hue** its characters would draw: the anemone's tentacles, spread and length, the tubes' pipes, the starfish's hue. Its palette follows the decor's rules ([ADR 0030](0030-the-decor-is-generated-from-rules.md)); a starfish and sponge tubes face the front and stand whole on the sand. It takes the place its characters would, in the same scene and with the same chance, and it moves as its characters do: an anemone sways, a plume comes out and goes in, eyes blink, flowers open, a coral's hue drifts.
- **Pixel art** (`src/tank/pixel-art/`): rows of letters (`rows.ts`), what the whole tank draws in pixels, and the one SVG builder that puts them in the page (`svg.ts`). **Motifs**: the pixel twin of a single character, each drawn from rules with its variants and fitting the place its character takes: the seabed's own, a bead, a star, a flower, a bud, a shell, a plume out and drawn in, eyes (`src/tank/seabed/motifs.ts`, its place `FITS` in `grid.ts`), and the tank's, a bubble, its sparks, a speck of snow (`src/tank/pixel-art/motifs.ts`). A cell of the seabed's grid may carry one (`Cell.motif` in `grid.ts`), drawn in its character's place. A motif's letters name tones, not colours: it is drawn in the colour its character would take, lighter or darker, or an anemone's tip colour (the `motif-light`, `motif-dark` and `motif-tip` classes in `src/styles/tank/creatures.css`), so it follows the theme, a hue's drift, your own bubbles' signal colour and forced colours as the characters do.
- **Sequences**: the styles, motifs, mixed parts and the starfish's figure come from the floor's own sequence for them, seeded as the hues' is; sponge tubes take their pipes, and shells and pebbles their kind, from the shapes' sequence, as in characters. A style may still change what the floor draws after it, since a twin in pixels is drawn from other numbers than its characters and may take another width: the same seed and mix still draw the same floor. Bubbles and snow draw their style as the page makes them, as the snow drew its specks; the anemones' and chests' bubbles draw from their own sequence, so the fish the tank draws do not hang on when the page lays out its floor.
- **The budget**: one floor draws at most so many things in pixels or mixed (`pixels` in `budget.ts`, fewer on a phone); past it, the others come in characters. A thing drawn for a scene that does not fit, or for sand with no room left, gives its room back; the open sand takes things only where they can be seen, so the budget is spent in sight. The chest has its own chance (`chest`).
- **In the page**: one SVG builder for figures and motifs (`src/tank/pixel-art/svg.ts`), through the DOM, which the strict CSP allows ([ADR 0005](0005-strict-csp-no-third-party.md)). Without JavaScript the page keeps its own drawing, all in characters. Under reduced motion and the pause, everything stays still as before; forced colours draw a motif in one colour, its character's ([ADR 0010](0010-accessibility-and-motion.md)).

## Consequences

- The line between the two styles is now the table above, not the landscape against the creatures. A new thing that may be drawn either way takes its styles in `parts.ts` (`lay.style`; a coral, `mixes` or `figure` in its entry) and its pixel twin from the same shape ([Recipes](../recipes.md#add-a-piece-to-the-seabed)).
- The starfish in characters is one character; its arms are drawn only in pixels.
- A floor's layout now depends on the mix, since a twin in pixels may take more or fewer columns than its characters: the same seed still draws the same floor.
- Tests: `mix.test.ts`, both `motifs.test.ts`, `twins.test.ts`, and the seabed's rows in [Checks](../checks.md).

## Errata

- 2026-12-15, Decision: `src/tank/mix.ts` → `src/tank/world/mix.ts`, src/tank/ sorted into folders by job ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2026-12-15, Decision: `src/styles/tank.css` → `src/styles/tank/creatures.css`, tank.css split into src/styles/tank/ ([#119](https://github.com/Nexlein/Asciarium/pull/119))
- 2027-01-02, Consequences: takes its styles in `scenes.ts` → takes its styles in `parts.ts`
