# Design

What the page draws: a fish, its parts and its colours, how it swims, and the tank around it. The lists live in `shared/fish.ts`, the colours in `src/styles/tokens.css`, the motion in `src/tank/` ([ADR 0018](adr/0018-tank-engine.md)).

| About            | Sections                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A fish           | [A fish](#a-fish), [Both ways](#both-ways), [Colours](#colours), [How a fish swims](#how-a-fish-swims)                                                                                    |
| The tank         | [The tank's look](#the-tanks-look), [The seabed](#the-seabed), [Fish on the page](#fish-on-the-page), [Ways in and out](#ways-in-and-out)                                                 |
| A fish looked at | [The card](#the-card), [The list](#the-list), [Downloading a fish](#downloading-a-fish), [A link to a fish](#a-link-to-a-fish), [Finding a fish by its link](#finding-a-fish-by-its-link) |
| The panes        | [Feeding the fish](#feeding-the-fish), [The first visit](#the-first-visit), [Making a fish](#making-a-fish), [Your links](#your-links)                                                    |
| Pieces           | [Buttons](#buttons), [The cursors](#the-cursors), [Brand images](#brand-images)                                                                                                           |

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

| A part's colour | Stored as                                                            | Drawn as                                                                                                                                                                         |
| --------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a hue           | whole degrees on the colour wheel, 0 to `HUE_MAX` (`shared/fish.ts`) | `oklch(L C hue)`: the theme's lightness `--fish-l`, and as much chroma as sRGB holds that hue, up to `--fish-vivid` ([ADR 0025](adr/0025-each-hue-as-vivid-as-srgb-holds-it.md)) |
| the text colour | `"ink"`                                                              | the theme's `--ink`                                                                                                                                                              |

- Every hue, at its chroma, reads at WCAG AA (4.5:1) on the page, a card and a raised card, in both themes: `tests/tokens.test.ts` checks every one. The anemones take one quieter chroma for every hue, `--fish-c`.
- Any hue, not any colour: a free lightness would hide some fish in one theme, a dark blue on Midnight, a pale yellow on Daylight.
- `--signal` marks activity around a fish, your own and the newest one, never as its colour; and the brackets of the button that acts ([Buttons](#buttons)).
- A fish is never told apart by its colour alone: its name and its number do that ([ADR 0010](adr/0010-accessibility-and-motion.md)).
- Far fish are hazed into the water and out of focus, below AA on purpose: depth, not information. The one held is sharp; their name and number read at AA on the card and in the list. In Daylight, near and middle fish cast a soft shadow down onto the water (`--fish-shadow`); dark water shows none. Forced colours draw every fish sharp.
- The bar floats on the water: its quiet text takes `--on-water`, a step nearer the ink than `--muted`, so it reads at AA over the water's top, two rays that cross and the vignette (`tests/tokens.test.ts`).
- The words on the water take `--muted` over their pool of calm water (`.intro::before`): they read at AA where it thins, down to the water's middle, under up to three rays that cross. A dark theme's `--muted` is a step nearer the ink for it (`tests/tokens.test.ts`).

## How a fish swims

`src/tank/world/sim.ts` moves every fish, bubble and ripple in whole steps (`STEP` in `src/tank/world/sim/place.ts`, played by `advance` in `src/tank/world/sim/world.ts`), without the page; the page only draws them.

```mermaid
stateDiagram-v2
    accTitle: A fish's states
    accDescr: A fish cruises along its lane, bobbing. At a wall, as far before it as its turn reaches ahead, or now and then where its turn has room, it turns round in its own way: it coasts to a stop (COAST) while its characters turn, then swims off from rest. A tap close by gives up a turn where the fish is, faces it away at once, and it darts off. Under the pause and reduced motion a turn ends at once (settleWorld). Hovered, tapped or focused, it is held: in either state it brakes to a stop (BRAKE_TIME), a turn waits where it is but for a snap or a scramble, which end at once, and it floats a few pixels about where it was caught (HELD_BOB), so a mouse kept still stays on it; released, it goes on from there and speeds up again, in its own time.
    [*] --> cruise
    cruise --> turn: a wall, now and then with room
    turn --> cruise: the turn's end, a tap, the pause
    note right of turn: Held (hover, tap, focus), a fish brakes to a stop in either state and floats, bobbing; released, it speeds up again
```

| Moves                 | How                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A fish                | in its own way, read from its id: [below](#a-fishs-own-way)                                                                                                                                                                                                                                                                                                                   |
| A half-turn           | in the style of its personality: [below](#a-half-turn)                                                                                                                                                                                                                                                                                                                        |
| Food                  | a hungry fish goes for a crumb and eats it; its appetite is its own, read from its id ([Feeding the fish](#feeding-the-fish))                                                                                                                                                                                                                                                 |
| A tap on the water    | a ring of light, and the fish close by dart away from it (`DASH_TIME`)                                                                                                                                                                                                                                                                                                        |
| The pointer           | rings of light where it passes; the fish ignore it, so a hover can reach them                                                                                                                                                                                                                                                                                                 |
| A bubble              | four round things as it rises, each a step or two bigger, a star as it pops at the surface, and its halo: each bubble draws its own (`bubbleLooks` in `world/sim/bubbles.ts`), and its rise, speed-up and sway (`BUBBLE`); the anemones' bursts and waits from `VENTS`. `MAX_BUBBLES` at most, the ordinary ones `ORDINARY_BUBBLES`: the newest fish's stream always has room |
| Who swims (`cast.ts`) | your fish and the newest always; the others drawn from the latest fish, one swapped now and then                                                                                                                                                                                                                                                                              |

### A fish's own way

Read from its id (`personality.ts`, [ADR 0031](adr/0031-a-fish-swims-in-its-own-way.md)):

- its speed and beat; far fish slower than near ones (`DEPTH_SPEED`)
- its body: supple, tail-only, quiver or stiff; its gait: steady, strokes or rests
- its path about the height it likes: level, waves or roams; a tilt as it climbs; a slow mood
- two rare moves: a sprint, a pause, a hop, a few bubbles
- its habits: how often it turns round of its own accord, how quickly it speeds up, how hard it darts off
- the wave through its body ([ADR 0026](adr/0026-the-fish-swim-in-twelve-places-a-beat.md)): near and middle fish, and the maker's preview (the plain way, `PLAIN_SWIM`), each character leaning with it, beating with their pace; straight under the pause and reduced motion
- where a new one starts: the emptiest lane, clear of the fish level with it where the tank has room (`clearPlace`, up to `PLACES` tries), on any plane, so a tank held still shows no two texts mashed together

### A half-turn

In the style of the fish's personality, read from its id (`personality.ts`, `turns.ts`, [ADR 0027](adr/0027-a-fish-turns-round-in-its-own-way.md)):

- a train in a U, stacked or in depth, a ribbon, a pivot, a snap, a scramble or a leapfrog
- each turn draws its own chances within set ranges (`RANGES`): the way, the curve, the speed, which character goes when, how a snap or a leapfrog lands; its phases come at set shares of it (`POSE`)
- each character moves on its own, a far fish's too, and the card keeps clear of them (`lineBox`)

<p align="center">
    <img src="media/half-turn.gif" width="480" alt="Close on a few fish in Midnight: one turns round in a scramble, its characters jumbled for a moment, then set again facing the other way, while the others swim on">
</p>

## The tank's look

The window is the glass: the tank fills it, seen at night, lit from the surface. `index.html` writes the decor at build time, so the page shows it without JavaScript; `src/tank/` draws its looks anew at each visit, from rules and ranges (`DRAWN` in `decor.ts`, [ADR 0030](adr/0030-the-decor-is-generated-from-rules.md)), sets it moving, and draws a new seabed in place of the page's floor ([The seabed](#the-seabed)).

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/home-en-midnight-wide.png" width="412" alt="The tank in Midnight: deep blue water, rays from the surface, fish of many colours over the sand">
    <img src="../e2e/visual.spec.ts-snapshots/home-en-daylight-wide.png" width="412" alt="The tank in Daylight: clear blue water, light at the surface and bluer below, the same fish in darker inks over warm sand">
</p>

```mermaid
flowchart LR
    accTitle: The tank's layers, back to front
    accDescr: Back to front: the water and its rays, the light field, the far plane, the middle plane, the floor, the near plane, the front plane, then the surface, the vignette and the words on the glass. The planes drift against the mouse, the front one most.
    water["water, rays"] --> light["light field"] --> far["far plane"] --> mid["middle plane"] --> floor["floor"] --> near["near plane"] --> front["front plane"] --> glass["surface, vignette, words"]
```

| Layer        | Shows                                                                                                                                                                                                                                   | Moves                                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Water        | a gradient, top, middle and deep (`--water-*` in `tokens.css`): Midnight deep water lit in `--cold`; Daylight clear blue water, `--sky-water` mixed with white, with white light and rays. The portfolio's six colours stay as they are |                                                                                                                                        |
| Rays         | soft beams from the surface (the `.ray` elements in `index.html`), each placed, slanted and as wide as drawn                                                                                                                            | sway and brighten, each its own way and pace (`MOTION` in `decor.ts`)                                                                  |
| Light field  | `.` `·` `:` on a canvas, where three slow waves cancel out, their sizes, speeds and ways drawn each visit (`LIGHT` in `light.ts`), and rings where the pointer passes or taps                                                           | redrawn several times a second (`LIGHT_EVERY` in `tank.ts`)                                                                            |
| Far plane    | two hazed kelp stalks, each as high, wound and placed as drawn, the far dunes                                                                                                                                                           | drifts least                                                                                                                           |
| Middle plane | marine snow, specks drawn                                                                                                                                                                                                               | falls                                                                                                                                  |
| Floor        | the seabed, drawn at random each visit ([The seabed](#the-seabed)); in Daylight, warm sand and brown rocks (`--sand`, `--rock`)                                                                                                         | some of what lives there moves, by chance (`seabed/life.ts`)                                                                           |
| Near plane   | bubbles from the anemones, in bursts (`VENTS` in `world/sim/bubbles.ts`)                                                                                                                                                                | rise, grow, pop at the surface, or at the foot of the bar's controls when they rise beneath them (`world/sim/bubbles.ts`, `render.ts`) |
| Front plane  | two dark kelp stalks out of focus, drawn like the far ones, big snow                                                                                                                                                                    | drifts most                                                                                                                            |
| Surface      | a line of waves, one length drawn                                                                                                                                                                                                       | drifts by one wave, over and over, at a pace drawn each visit (`MOTION` in `decor.ts`)                                                 |
| Vignette     | the corners darker, the glass's edge                                                                                                                                                                                                    |                                                                                                                                        |
| Name         | Asciarium drawn in ASCII, wider than a phone, where the `h1` is read but not seen; on a phone, the `h1` in Plex Mono                                                                                                                    |                                                                                                                                        |

The planes drift against the mouse, each by its share (`DRIFT` in `src/tank/draw/parallax.ts`).

| When                           | The tank                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No JavaScript                  | the decor and the page's own floor, still, on a band of sand; no light field, snow or bubbles ([as it shows](../e2e/visual.spec.ts-snapshots/no-js-en-dark-wide.png))                                                                                                                                                                                                                                                                                                                             |
| Reduced motion                 | the decor and the seabed still, no crab, the light field drawn once; no snow or bubbles                                                                                                                                                                                                                                                                                                                                                                                                           |
| The pause                      | everything stops where it is, and goes on from there                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Off screen, or the page hidden | the loop stops: no bubbles, light or parallax until it shows again; the seabed rests                                                                                                                                                                                                                                                                                                                                                                                                              |
| A phone                        | `PHONE` in `world/screen-kind.ts`: fewer rays (`motion-and-phone.css`), no far stalks, less snow (`SNOW` in `decor.ts`), a lighter seabed cut at its edges (`BUDGET` in `seabed/budget.ts`); a phone either way up (`HANDHELD`, a touch screen whose short side is a phone's width): fewer fish (`CAST_SIZE`), the light field's canvas at one pixel per CSS pixel (`light.ts`), and text at 14 px at least, the name under your fish measured at that size (`motion-and-phone.css`, `render.ts`) |
| A touch screen                 | `(pointer: coarse)` in `motion-and-phone.css`: a finger's target, 44 px (`--target`), for a fish's links and the maker's swatches; the card's corner buttons and the maker's eye reach past their box, so the card and the fish keep their look                                                                                                                                                                                                                                                   |
| Forced colours                 | the seabed in the system's quiet grey on its own ground, the creatures as silhouettes; the footer's links in the system's colours                                                                                                                                                                                                                                                                                                                                                                 |
| Print                          | the footer's links in ink, without the sand                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A visitor's text spacing       | the seabed, a drawing, keeps its own: its characters stay on their shapes                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A theme picked                 | the light field takes the new colour at once                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A short window                 | the tank keeps a `min-height` (`.tank` in `src/styles/tank/water.css`), room for a pane under the words: on the smallest phones the floor is a short scroll away                                                                                                                                                                                                                                                                                                                                  |
| Larger text                    | the bar grows, on two rows if it must, and the words, card and fish keep under it (`src/tank/tank.ts` measures it); larger text or spacing (WCAG 1.4.12) makes the tank taller, and it is laid out again once it stops changing (`relayoutOn` in `src/tank/loop.ts`)                                                                                                                                                                                                                              |

## The seabed

Drawn at random once a visit, from the visit's seed: one seed and one width draw one floor ([ADR 0028](adr/0028-the-seabed-is-drawn-at-random.md)). Every count, size and chance is in `BUDGET` (`src/tank/seabed/budget.ts`), a phone's lighter.

```mermaid
flowchart LR
    accTitle: How the seabed is made
    accDescr: The visit's seed and the floor's width in characters go to the composer, which draws the sand, the scenes, the small things and the crab within the screen's budget. The drawer puts them in the page, and life moves what was drawn to move.
    seed["seed, width"] --> compose["compose.ts: sand, scenes, budget"] --> draw["draw.ts: text, shapes, living things"] --> life["life.ts: what moves"]
```

| Scene        | Holds                                                                                                       | By chance                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reef         | a rock, kelp behind it, an anemone and grass at its feet                                                    | a smaller rock against it, a cave with eyes, worms or a small coral on top, a snail, a seahorse                                                   |
| Coral garden | two or three corals of different kinds (branching, fan, sponge tubes), the tallest in the middle            | grass or sea flowers at its edges                                                                                                                 |
| Wreck        | a bottle with a message, or an anchor                                                                       | a clam or a scallop, a starfish, an urchin, rarely a treasure chest that opens now and then                                                       |
| Meadow       | beds of sea flowers between tufts of grass                                                                  | an urchin                                                                                                                                         |
| Open sand    | pebbles, shells, starfish, a few flowers; an anemone between the scenes if no reef has one, for the bubbles | a shrimp walking, or curled up still ([ADR 0049](adr/0049-a-cuter-shrimp-that-walks-on-its-legs.md)), a hermit crab, a crab crossing now and then |

| Drawn by chance | How                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sand            | its kind (dunes, ripples, a bank, a hollow), how high, wide and deep it is, and how high it lies                                                                                                                                                                                                                                                                                                                                                |
| Which scenes    | about one per so many columns, in a drawn order, now and then a kind twice; one that does not fit gives way to the next; a wreck laid either way                                                                                                                                                                                                                                                                                                |
| Size            | each piece within its screen's range                                                                                                                                                                                                                                                                                                                                                                                                            |
| Characters      | every piece built from rules, its characters from families (`glyphs.ts`, [ADR 0030](adr/0030-the-decor-is-generated-from-rules.md)): never one of a few finished shapes                                                                                                                                                                                                                                                                         |
| Pixel creatures | each figure built from its rules, its sizes in `SHAPES` (`src/tank/seabed/figures.ts`, [ADR 0045](adr/0045-pixel-creatures-from-rules.md)): a crab's body, claws and legs, an urchin's spines, a shell's ribs or coil, a shrimp long, a little curled or curled up ([ADR 0049](adr/0049-a-cuter-shrimp-that-walks-on-its-legs.md)); hues drawn in its ranges, each degree as likely; either way if it faces one, how deep a still thing is sunk |
| Style           | each twin in characters, in pixels or mixed, by the visit's mix, the list of twins: anemones, starfish, sea flowers, branching corals, sponge tubes, shells and pebbles on the sand and in the sediment, worms' plumes, eyes in a cave, the chest in pixels alone, and the tank's bubbles and snow; within the floor's budget; a mixed one's share of parts in pixels ([ADR 0032](adr/0032-ascii-and-pixel-art-mixed.md))                       |
| Colour          | each living piece a hue of its own at the fish's lightness and chroma (the `sb-tint` class in `src/styles/seabed.css`); sand, rock, shells and what sank in the theme's floor colours                                                                                                                                                                                                                                                           |
| Motion          | whether each living thing moves, its tempo, how far it swings, rests or bobs, how long a pose shows; each crab's crossing, its way (along the sand or over the rocks), its stop and its time away                                                                                                                                                                                                                                               |

The landscape is thin lines of characters (`GRID` in `src/tank/seabed/grid.ts`), a column as wide as the page draws the font (`seabed.ts`); the small creatures are pixel art ([ADR 0029](adr/0029-small-creatures-are-pixel-art.md)); some things come in either style or both, by chance (the table in [ADR 0032](adr/0032-ascii-and-pixel-art-mixed.md)). The footer lies in the same sand, deeper (`.foot` in `src/styles/seabed.css`). A new piece: [Recipes](recipes.md#add-a-piece-to-the-seabed).

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/home-fr-daylight-phone.png" width="181" alt="A phone's lighter floor, in French and Daylight: a few pieces on the sand, an anemone in the middle, the footer's links in the sand below; the hint over the water">
</p>

## Fish on the page

The tank asks `GET /api/fish` and `GET /api/me` together (`src/tank/client.ts`), puts the cast in the world (`src/tank/world/school.ts`) and draws each fish as a line of text (`src/tank/draw/render.ts`). When `/api/me` does not answer, the visitor's fish is unknown, never taken for none: it swims as anyone's, with no reports and no maker, until a quiet retry (after `RETRY_WAIT`, or when the network comes back) finds it. Later than `EXTRA_WAIT`, the list and the page, it is not waited for: the fish come in, and it joins as yours once its answer comes ([ADR 0051](adr/0051-the-tank-when-the-store-is-slow-or-fails.md)).

| What               | How                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How many           | `CAST_SIZE` (`src/tank/world/school.ts`), fewer on a phone either way up (`device()` in `src/tank/screen.ts`): your fish and the newest always, the others drawn from the latest `LIST_SIZE` (`server/rules.ts`)                                                                                                                                                                                                                    |
| Sizes, far to near | `FISH_SIZE` in `src/tank/draw/render.ts`, smaller on a phone, never under the floor of [ADR 0010](adr/0010-accessibility-and-motion.md); far fish hazed into the water and out of focus, near ones casting a shadow in Daylight ([Colours](#colours))                                                                                                                                                                               |
| Your fish          | its name under it in `--signal`, kept inside the tank (`nameShift` in `src/tank/draw/render.ts`); while reports hide it, shown to you alone, marked and said under the count; once removed, said there too                                                                                                                                                                                                                          |
| Names              | Schibsted Grotesk (`--font-sans`), its Latin Extended file loaded only for a name that needs it (`src/styles/tokens.css`); Vietnamese letters, which pass the name check ([ADR 0004](adr/0004-moderation.md)), come from the system's font                                                                                                                                                                                          |
| The newest         | blows a stream of `--signal` bubbles; your fish is the newest when newer than the edge's list (`LIST_CACHE` in `server/rules.ts`), unless reports hide it                                                                                                                                                                                                                                                                           |
| Swaps              | now and then (`SWAP_WAIT` in `src/tank/world/school.ts`), one fish leaves its way as another comes in one of the first cast's ways, on the same plane ([Ways in and out](#ways-in-and-out), [ADR 0042](adr/0042-fish-come-and-go-their-ways.md)); never yours, the newest or the one held, none while the list is open, and at once when held still. A fish reported then swapped out, or gone (404), does not come back this visit |
| The count          | a status line under the words; an empty tank or a list failed or late (`API_WAIT`) is said there, and asked again after `RETRY_WAIT`, `RETRIES` times (`src/tank/keep-loading.ts`), then from `SLOW_WAIT`, each wait twice the last up to `SLOW_WAIT_MAX`, never while the page is hidden; and when the network comes back                                                                                                          |
| Screen readers     | the tank is one described image, naming up to `NAMED` fish (`src/tank/words.ts`)                                                                                                                                                                                                                                                                                                                                                    |
| Arriving           | the page arrives from above the water, under a sky of the visitor's hour and weather; the first cast comes in one by one, each its own way ([Ways in and out](#ways-in-and-out), [ADR 0036](adr/0036-the-page-arrives-from-above-the-water.md))                                                                                                                                                                                     |
| Still              | under reduced motion or the pause, the fish are drawn once, or stop where they are                                                                                                                                                                                                                                                                                                                                                  |
| A bad answer       | a fish whose shape is off is left out (`readFish` in `shared/fish.ts`); without "my fish", the tank swims all the same                                                                                                                                                                                                                                                                                                              |

<p align="center">
    <img src="media/arriving.gif" width="558" alt="The page arriving at noon: the sun and clouds over the sea, the camera sinks under the surface, the words come down into place, and the first fish come in one by one">
    <img src="media/swaps.gif" width="155" alt="On a phone in Midnight: ten fish swim under the words; one leaves and another comes in, so ten still swim">
</p>

Every sentence the tank says, in both languages: `src/i18n/en.ts` and `fr.ts`.

## Ways in and out

How a fish comes into the water and leaves it: the first cast as the page arrives ([ADR 0036](adr/0036-the-page-arrives-from-above-the-water.md)), a fish swapped in or out ([ADR 0042](adr/0042-fish-come-and-go-their-ways.md)), the visitor's fish made ([ADR 0035](adr/0035-three-ways-into-the-water.md)). Each way, its timings and its place are drawn at random: in by `ENTRY.ways` (`src/tank/world/descent.ts`), out by `EXIT.ways` (`src/tank/world/exits.ts`), made by `planLaunch` (`src/tank/world/launch.ts`), each way as likely. Held still, every way ends at once. A new way: [Recipes](recipes.md#add-a-way-in-or-out).

| Way          | Looks                                                                                                  | Comes in                                                      | Leaves                                           | Made                                            |
| ------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- |
| Past a wall  | swims in, or out, past a side wall, out of sight till there                                            | yes, alone or a school of a few; never a linked or found fish | yes, if its pace takes it out soon (`EXIT.side`) | yes, as the pane fades                          |
| Appear, fade | fades in, or out, where it swims                                                                       | yes                                                           | yes                                              | only when the pane was closed while it was sent |
| From the sky | falls from the sky the page arrives under, splashes in, then dives                                     | the first cast, while the sky shows                           | no                                               | no                                              |
| Dive         | from just under the surface, nose down, a ring and bubbles where it goes in                            | as a fall, once the sky is gone                               | no                                               | yes, once the pane has faded                    |
| Up           | rises into the glare of the surface as it fades                                                        | no                                                            | yes                                              | no                                              |
| The floor    | rises from the floor, or sinks down to it as it fades                                                  | yes                                                           | yes                                              | no                                              |
| Swim off     | the preview swims off out of the pane, shrinking to the fish's size; the fish takes over where it ends | no                                                            | no                                               | yes                                             |

## The card

A fish looked at brakes to a stop, floats, and shows its card beside it, which follows it (`src/tank/card/card.ts`), a pane of frosted glass; the first picture under [The list](#the-list) shows one.

| What               | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows              | the fish, big, on a glow of its body's colour; its name, number, date and days in the tank; its marks, in `--signal`                                                                                                                                                                                                                                                                                                                                                        |
| Links              | under a hairline, if it has any (`src/tank/card/link-rows.ts`, [ADR 0033](adr/0033-links-on-a-fish.md)): a row each, the whole row the link, its kind dim beside its address between brackets, on one line (an ellipsis cuts a long one, read whole), `> <` when hovered; each opens a new tab, with `rel="nofollow ugc noopener noreferrer"`. The mouse may rest on the card to follow one, a click leaves the focus where it was, a tap on one follows it, the card stays |
| Download           | `[↓]`, the icon alone in the fish's top right corner, the word in its tooltip, so the card is no taller: the fish's picture ([Downloading a fish](#downloading-a-fish)); a click leaves the focus where it was                                                                                                                                                                                                                                                              |
| Copy link          | `[⧉]`, the icon alone in the top left corner, as Download: the fish's link ([A link to a fish](#a-link-to-a-fish)); a tick a moment once copied, and "Link copied." in its tooltip                                                                                                                                                                                                                                                                                          |
| Opens              | a mouse over a fish, or a tap on it or close by (`FINGER_REACH`), never a swipe (`src/tank/pointer.ts`); a tap that takes a fish sends no click on to a button near the finger                                                                                                                                                                                                                                                                                              |
| Closes             | a linked fish's, see [A link to a fish](#a-link-to-a-fish); else `LEAVE_WAIT` after the mouse leaves the fish and the card, which it may rest on; Escape (not one ending a composition), the fish then waiting for the mouse to leave ([WCAG 1.4.13](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)); a tap elsewhere than the card, or a click on the water; a swap                                                                           |
| Where              | right of the fish, else left; on a phone, under or over it. Below the bar, inside the tank, clear of the words and of an open pane; hidden while no place is clear                                                                                                                                                                                                                                                                                                          |
| Date, number, days | `2026-12-03` in the visitor's time zone; `#15`, in French `n° 15`, as screen readers read `#` "dièse" ([ADR 0019](adr/0019-list-in-words.md)); days by the calendar, "today" on the first                                                                                                                                                                                                                                                                                   |
| Motion             | comes in tipped back, turns toward the mouse with a sheen; under reduced motion, flat and at once                                                                                                                                                                                                                                                                                                                                                                           |
| Screen readers     | hidden from them, its links and its button out of the Tab order: the list reads the same facts and gives the same links and button                                                                                                                                                                                                                                                                                                                                          |

## The list

A button under the count opens the list of every fish swimming (`src/tank/list/list.ts`), on the card's glass: the tank for the keyboard and screen readers ([ADR 0010](adr/0010-accessibility-and-motion.md)), and for anyone who would rather read than chase a fish.

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/list-en-midnight-wide.png" width="644" alt="The list open in Midnight: Fish 18, the visitor's own, first; Fish 23 chosen, its card beside the list, Copy link and Download in its corners, its links on the card and under the rows, Download and Copy link under them; the question &quot;Report Fish 23? Enough reports hide a fish until it is checked.&quot; with Report and Cancel">
    <img src="../e2e/visual.spec.ts-snapshots/list-fr-daylight-phone.png" width="181" alt="The same on a phone, in French and Daylight: the list takes the width, and no card shows">
</p>

| What           | How                                                                                                                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows          | once the fish are in; not without JavaScript, nor for an empty tank or a failed list                                                                                                                                                                                                                                                                          |
| Search         | at the top, over the rows: a fish by its maker's LinkedIn or GitHub ([Finding a fish by its link](#finding-a-fish-by-its-link)); away while the list asks whether to report a fish                                                                                                                                                                            |
| Order          | your fish first, then the newest first                                                                                                                                                                                                                                                                                                                        |
| A row          | the fish drawn small (hidden from screen readers), its name and number, date and days in words ([ADR 0019](adr/0019-list-in-words.md)), its marks                                                                                                                                                                                                             |
| Choosing       | opening chooses the first row, or the linked fish while it is held ([A link to a fish](#a-link-to-a-fish)); the arrows, Home, End and a name's first letters move the choice; a click or a tap chooses. The fish chosen brakes to a stop, floats, glows and shows its card; its row is ringed in `--muted`, 3:1 once the focus leaves                         |
| A mouse        | over a row, looks at its fish; off the list, back at the one chosen                                                                                                                                                                                                                                                                                           |
| Links          | under the rows, the chosen fish's links, as on its card: a list named after the fish, "Nemo's links", each link read with its kind and "(opens in a new tab)", a Tab stop each between the rows and the foot; the row's spoken line ends with "links below". None, and the place goes                                                                         |
| The card       | beside its fish, else beside the list, clear of both; none on a phone, where the fish still glows                                                                                                                                                                                                                                                             |
| Room           | the pane fits under the words, never past the tank's floor: its rows give way first, then they scroll with the links under them, a wheel or a finger going on past the rows' end; its foot stays whole and in sight                                                                                                                                           |
| Download       | the foot, for every visitor: the picture of the fish chosen ([Downloading a fish](#downloading-a-fish))                                                                                                                                                                                                                                                       |
| Copy link      | the foot, beside Download: the link of the fish chosen, said by a status line ([A link to a fish](#a-link-to-a-fish))                                                                                                                                                                                                                                         |
| Reporting      | in the foot (`src/tank/list/report.ts`), after Download and Copy link, while your fish swims: Report, off on yours and on one already reported, yet still in the Tab order; it asks again, Report or Cancel, Escape cancels; then `POST /api/report` ([API](api.md#reporting))                                                                                |
| After a report | thanks, also for a fish under a day old (the API takes it, counts nothing), and the row and card marked "Reported" for the visit, brought back by a search too; else too many reports, the fish gone (it leaves the tank and the list), or not sent. Said once the focus is back on the row. Your fish hidden or removed meanwhile: said at once, Report goes |
| Closes         | the button again, or Escape anywhere, once a card the mouse brought is put away; from inside, the focus goes back to the button                                                                                                                                                                                                                               |
| Swaps          | none while open, nor for the least of `SWAP_WAIT` after; your new fish joins at once ([making a fish](#making-a-fish)), the choice and the focus kept                                                                                                                                                                                                         |
| Screen readers | one Tab stop; each row read as one line, its states last (`src/tank/words.ts`); the question a group named by it; a report's outcome and your fish's state are status lines                                                                                                                                                                                   |
| Motion         | the pane slides in, the chevron turns; under reduced motion, at once                                                                                                                                                                                                                                                                                          |

## Downloading a fish

A fish's picture, to keep or share ([ADR 0037](adr/0037-download-a-fish-as-a-picture.md)), from its card or the list's foot: `src/tank/card/postcard.ts` lays it out, `src/tank/card/download.ts` paints and saves it.

<p align="center">
    <img src="media/postcard.png" width="600" alt="A fish's picture as downloaded, in Midnight: the fish drawn large in its colours on a glow, its name and number under it, the day it came into the tank, trails of bubbles either side, and asciarium.nexlein.dev in the corner">
</p>

| What    | How                                                                                                                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whose   | any fish swimming                                                                                                                                                                                 |
| File    | a PNG, a share picture's size drawn twice over (`POSTCARD`), named after the fish in ASCII: `asciarium-nemo-12` for Nemo #12                                                                      |
| Shows   | the tank's water, the fish big in its colours on a glow of its body's colour, its name and number, "In the tank since 3 December 2026", the site's address in the corner, in the page's mono font |
| Theme   | the page's, and its language: every colour read from the page as the browser works it out, so a fish looks as it swims                                                                            |
| Bubbles | trails either side of the fish, rising, swaying and growing through the round characters (`BUBBLES`): no two pictures alike                                                                       |
| Made    | in the browser, on a canvas: nothing is sent; a second press while one is drawn waits for none                                                                                                    |

## A link to a fish

An address that opens the tank on one fish ([ADR 0039](adr/0039-a-link-to-a-fish.md)): `src/tank/card/fish-link.ts` writes it, reads it and copies it, `src/tank/tank.ts` brings the fish in and `src/tank/attention.ts` holds it, `GET /api/fish/{number}` finds it ([API](api.md#routes)).

| What        | How                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The address | the page's, in its language, with the fish's number: `/?fish=42`, `/fr/?fish=42`; the language link keeps it. Anything but a number as an address writes it is no link                                                                                                                                                                                                                               |
| Comes in    | first, alone, on the middle plane, even when older than the latest `LIST_SIZE`: by a way in sight soon, never past a wall, which would keep its card back for seconds ([Ways in and out](#ways-in-and-out)); your fish after it; no swap takes it out while it is awaited or held                                                                                                                    |
| Then        | held, its card open, and "Here is Ada, #2." under the count, until the visitor turns to another fish (in the list, or a tap), taps or clicks the water, or presses Escape on its card; a mouse over other fish shows theirs, then its again; the list opens on it meanwhile. Held still, at once                                                                                                     |
| Missing     | hidden, removed or never made, alike: "Fish #42 is no longer in the tank." for the visit, and the tank as ever. Its answer lost, or later than `EXTRA_WAIT`, the list and the page while the list holds the fish: the list's copy comes. Older than the list: its answer is waited for. Lost and not in the list: nothing is said ([ADR 0051](adr/0051-the-tank-when-the-store-is-slow-or-fails.md)) |
| Copying     | from its card or the list's foot ([The card](#the-card), [The list](#the-list)), with the clipboard; a browser that refuses says so                                                                                                                                                                                                                                                                  |

## Finding a fish by its link

A field at the top of the list finds a fish by its maker's LinkedIn or GitHub ([ADR 0043](adr/0043-search-by-link.md)): `src/tank/list/search.ts` asks `GET /api/search/{kind}/{name}` ([API](api.md#searching)), `src/tank/attention.ts` brings the fish found in.

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/search-en-midnight-wide.png" width="644" alt="A search in Midnight: &quot;@fish18&quot; typed, one fish found, Fish 18, the visitor's own, in the list's room">
</p>

| What      | How                                                                                                                                                                                                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The field | "Find a fish by LinkedIn or GitHub", one field and `[ Search ]`: a full address, or a name alone (`in/` or `@` before it says which site); Enter searches too. Exact, case aside: never part of a name, never a site                                                                                                                                                            |
| Its line  | under the field, a status line: how many fish have the link, none, a text that is no LinkedIn or GitHub link nor a name, too many searches today, or a search that failed. A newer search makes an older answer moot                                                                                                                                                            |
| Found     | a row each, as the list's, a button each, read in the list's words; they take the room of the list's rows, links and foot, and scroll within it. The list comes back with a search that finds none, or once the field is emptied                                                                                                                                                |
| Choosing  | the list closes, the focus back on its button, so the visitor sees the fish come: if it does not swim, it comes in first, on the middle plane, by a way in sight soon, as a full cast's fish leaves its way ([Fish on the page](#fish-on-the-page)); then held, its card open, and "Here is Ada, #2." under the count, as a linked fish ([A link to a fish](#a-link-to-a-fish)) |
| Closing   | the list closed and opened again finds the field empty                                                                                                                                                                                                                                                                                                                          |

## Feeding the fish

Food dropped in the water, for any visitor ([ADR 0038](adr/0038-feeding-the-fish.md)): `src/tank/panes/feed-button.ts` takes the button and says what came of it, `src/tank/world/sim/crumbs.ts` draws a pinch and moves its crumbs, `src/tank/world/sim/meals.ts` sends the hungry fish to them.

<p align="center">
    <img src="media/feeding.gif" width="480" alt="Close on the water in Midnight: a pinch of crumbs falls in at the surface and sinks, and the hungry fish turn and gather under it, one eating a crumb">
</p>

| What            | How                                                                                                                                                                                                                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The button      | `[ ⁘ Feed ]` beside List of fish. A mouse or a finger turns it on (`> Feed <`, its crumbs as the cursor over the water: [The cursors](#the-cursors)); each press on the water then drops a pinch above it. The button, Escape or a pane turns it off                                                                                                                         |
| Without a mouse | a key drops a pinch at once, by chance in the water beside the words; off, the button is a plain one                                                                                                                                                                                                                                                                         |
| A pinch         | a few crumbs (`PINCH`), flakes that sink slowly and sway wide, or pellets that sink fast; each in characters or in pixels by the visit's mix, in `--food`; `MAX_CRUMBS` at most: then nothing drops and the status line says why, till the fish eat some or the crumbs on the sand fade; the water loses its cursor for food, and the button, once off, reads as unavailable |
| The fish        | a hungry one goes for the nearest crumb it sees, `CHASERS` at most to one crumb (`world/sim/crumbs.ts`); its mouth opens and shuts on it, a bubble comes out; full after a few (`bites` in `APPETITE`, `personality.ts`), it swims slower a while. Some let most crumbs go by                                                                                                |
| Left over       | a crumb rests on the sand, or a rock, then fades, each in its own time (`ON_SAND` in `world/sim/crumbs.ts`)                                                                                                                                                                                                                                                                  |
| Screen readers  | a status line says, a few seconds after a pinch, how many fish came to eat; a pinch in a full tank, that the water has enough (`fedText`, `fullText` in `src/tank/words.ts`)                                                                                                                                                                                                 |
| Still           | reduced motion hides the button; the pause turns it off                                                                                                                                                                                                                                                                                                                      |

## The first visit

A hint under the words for a visitor who has not put it away ([ADR 0040](adr/0040-a-hint-for-a-first-visit.md)): `src/tank/panes/hint.ts` shows it, ticks it and folds it; `index.html` holds its slots, `hint` in `src/i18n/en.ts` its words, `src/styles/tank/panes.css` its look.

| What  | How                                                                                                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Says  | only what no button shows: how to see a fish's card (point at it, tap it, or pick it in the list) and how to feed the fish (Feed, then the water); in a mouse's words or a finger's, as the screen's pointer is          |
| Looks | a small pane of glass where a pane hangs, under the words; a line each, `[ ]`, ticked `[x]` as the visitor does it, the x in `--signal`, the line muted, "Done." for screen readers; `[ Got it ]` under them             |
| When  | once the page has arrived and fish swim; not while a link's fish is awaited or held for the visitor, nor in an empty tank; an open pane covers it                                                                        |
| Moves | rises once from the water, a few bubbles before it, and fades as it folds; a tick pops. Paused: only the tick, which answers the visitor. Reduced motion: none of it, and the line for food goes with the button to feed |
| Goes  | a moment after its last line is ticked, or at once with Got it, the focus back on the words' last button; for good in this browser (`localStorage`), nothing sent                                                        |

## Making a fish

A button beside the count opens the maker while this browser has no fish (`src/tank/maker/maker.ts`, its form `src/tank/maker/maker-fields.ts`, its top `src/tank/maker/maker-stage.ts`, [ADR 0022](adr/0022-make-a-fish-in-the-page.md), [ADR 0034](adr/0034-make-a-fish-on-the-fish.md)): a pane in the list's place, so the tank stays in sight.

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/maker-en-midnight-wide.png" width="644" alt="The maker open in Midnight: the fish &gt;=####*&gt; large on top, the words Tail, Body and Eye over its parts, Tail chosen and lit, the others dimmed; under it the name Bulle with 5/16, between the links' icon and the die; the tail's six shapes, the fourth chosen; Colour, cyan and the same-colour fish icon over nine swatches, cyan raised; Add to the tank and Cancel at the foot">
    <img src="../e2e/visual.spec.ts-snapshots/maker-fr-daylight-phone.png" width="181" alt="The same on a phone, in French and Daylight: the pane takes the width, Queue, Corps and Œil over the fish, and the part's panel scrolls between the top and the foot">
</p>

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/maker-links-en-midnight-wide.png" width="644" alt="The maker on its links' tab in Midnight: the links' icon pressed, &gt; icon &lt;, the fish in full colour; who sees the links, then LinkedIn, GitHub with bulle typed and focused, and Website a scroll away">
</p>

| What             | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows            | once the fish are in, an empty tank too, while `/api/me` says this browser has none; not without JavaScript                                                                                                                                                                                                                                                                                                                                                                             |
| One pane         | the maker and the list close each other (`src/tank/panes/pane.ts`); choices stay until the page is left                                                                                                                                                                                                                                                                                                                                                                                 |
| Room             | the top stays: the fish, large, its tail, body and eye each a tab with its word over it, and under it the name, between the links' tab, an icon, and the die (Surprise me). Under it the panel of the tab shown, which scrolls, from its top in each tab; the buttons at the foot, sent from any tab                                                                                                                                                                                    |
| Starts           | from a fish drawn at random, no name; Surprise me draws another, said part by part                                                                                                                                                                                                                                                                                                                                                                                                      |
| The fish         | drawn as it will swim, large, swimming on the spot and blinking while the pane is open; the part shown lit, the others dimmed, a part changed pops. A mouse over a choice shows it on the fish until it leaves. Its characters are hidden from screen readers, which read each tab's word and each choice                                                                                                                                                                               |
| The name         | in the top, in sight in every tab: a field that looks like the name, a pencil beside it; as it is typed, a count, "5/16", in the pencil's place, as the server counts (`normalName` in `shared/name.ts`), `NAME_INPUT_MAX` typed at most; why the rules refuse it, under the field, once left or sent, then as typed                                                                                                                                                                    |
| Shapes           | native radios, a group per part in its panel, each read by its name (below)                                                                                                                                                                                                                                                                                                                                                                                                             |
| Colours          | per part, a swatch for each colour: [below](#the-colours)                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Links            | in their own tab, none needed, its button an icon by the name, read "Links", "Links (2)" once some are typed. A group with who sees them, then a field per kind, labelled by it, a placeholder of the address it takes (`src/tank/maker/link-fields.ts`). Each read with the server's rules once left with words in it or sent, then as typed; why not under it. Sent, the name refused takes the focus first, else the first link refused shows its tab, before the errors are written |
| Adding           | Add to the tank, or Enter in the name or a link: the name and links checked, then the fish sent once its token is `TOKEN_MIN_AGE_MS` old ([API](api.md#making-a-fish)); the button keeps the focus, off, while it goes                                                                                                                                                                                                                                                                  |
| Made             | the pane goes for good, and the fish goes into the water: [below](#once-made)                                                                                                                                                                                                                                                                                                                                                                                                           |
| Closed meanwhile | the fish sent goes on: Cancel and Escape only close. Made: as above, but it fades in where it swims, as one found does, with no pane to swim off from; refused, said under the count, and in the pane once opened again                                                                                                                                                                                                                                                                 |
| Refused          | said under its field or in the pane: [below](#refused)                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Keyboard         | one Tab stop for the tabs, then the fields: [below](#the-keyboard)                                                                                                                                                                                                                                                                                                                                                                                                                      |
| The pointer      | a click in the pane never takes a fish behind it; a card keeps clear of the pane, measured again as it grows                                                                                                                                                                                                                                                                                                                                                                            |
| Swaps            | go on while it is open: the pane is not in the water                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Motion           | slides in like the list; as a fish made swims off, the glass clears round it and the pane closes behind it, in every browser; for the other ways, the pane fades whole; the fish on top swims on the spot and blinks, a part changed pops, the die rolls. Held still, the fish stays straight; under reduced motion, nothing moves and the pane opens at once                                                                                                                           |

### The colours

- Per part, a swatch for each colour, the middle of its band (`SWATCHES` in `src/tank/maker/colours.ts`), then No colour, the ink: native radios read by the colour's name (French agrees the tail's with "queue"), the one chosen raised and named over them.
- A fish icon gives every part the colour shown, and keeps them together while pressed (`aria-pressed`), until Surprise me.
- Surprise me draws a colour's band, then any hue of it, or now and then the ink (`drawColour`, [ADR 0047](adr/0047-motion-from-named-ranges.md)).
- In forced colours, the swatches keep their colours, the chosen one ringed in the system's highlight.

### Refused

- A name or a link: said under its field, which takes the focus (the name first), a link's tab shown, the form token kept; the focus moved out of the pane meanwhile, the tab stays, and the foot says to check the links when another tab shows; the pane closed meanwhile, it opens again on that tab, the focus in that field.
- Too many (for the form token too), the tank full, any other failure: said in the pane, and a new form token asked at once.
- A 409 for a fish made in another tab: taken as yours.
- Removed: said.

### The keyboard

- The focus starts in the name, the tail's panel shown, every opening, or in the first link refused when only links were; what was typed stays.
- The tabs, the fish's three parts then the links, take one Tab stop, the tab shown, before the name; the arrows, Home and End move between them and show each (`src/tank/maker/tabs.ts`).
- Tab between groups, arrows within.
- Escape or Cancel close, back to the button from inside; Escape waits for a card the mouse brought, and for a composition.
- A refused name takes the focus before its error is written, so it is heard once.

### Once made

- The fish goes into the water one of three ways, drawn at random with their timings and places ([Ways in and out](#ways-in-and-out), [ADR 0035](adr/0035-three-ways-into-the-water.md)): the pane fades whole and the fish swims in past a side wall; or the preview swims off out of the pane, shrinking to its size, as the glass clears round it, and the fish takes over where it ends, then its name shows; or the pane fades and the fish dives nose down from just under the surface.
- Each way ends below the words and their calm pool; the pane, out of reach, is held where it was till it closes.
- The fish is first and newest, on the middle plane, one fish out of a full cast (never the one held); the count, the list and a status line follow; the focus goes to the list's button, unless the visitor moved it.
- Held still, it is just there; paused on its way, it lands at once, and so does Escape or another pane during the swim.

<p align="center">
    <img src="media/made-in.gif" width="248" alt="Bulle sent from the maker: the pane fades whole, and the fish swims in past the left wall, under the words, its name with it">
    <img src="media/made-swim.gif" width="248" alt="Bulle sent from the maker: the preview swims off out of the pane, shrinking to the fish's size, as the glass clears round it, and the fish swims on in the tank">
    <img src="media/made-dive.gif" width="248" alt="Bulle sent from the maker: the pane fades, then the fish dives nose down from just under the surface and levels out below the words">
    <br>
    <sub>In order: past a wall, swim off, dive.</sub>
</p>

| Part | Shapes                        | Read as                                                                                                                            |
| ---- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Tail | `><` `}<` `]<` `>=` `>-` `>>` | Forked, Curly, Square, Lined, Thin, Double                                                                                         |
| Body | `(` `{` `[` `#` `=` `~`       | Round, Curly, Square, Scaly, Striped, Wavy                                                                                         |
| Eye  | `°` `o` `O` `*` `@` `x`       | Small, Round, Big, Star, Spiral, Cross                                                                                             |
| Size | `2` `3` `4`                   | Small, Medium, Large                                                                                                               |
| Hue  | 0 to `HUE_MAX`                | by bands of the oklch circle (`HUE_NAMES` in `src/tank/maker/colours.ts`): red, orange, yellow, green, cyan, blue, purple and pink |

## Your links

A button beside the count opens a pane for the links of your fish while it swims (`src/tank/panes/my-links.ts`, [ADR 0033](adr/0033-links-on-a-fish.md)): in the list's place, as the maker. A new kind of link: [Recipes](recipes.md#add-a-kind-of-link).

<p align="center">
    <img src="../e2e/visual.spec.ts-snapshots/links-en-midnight-wide.png" width="644" alt="Your links open in Midnight: your fish and its name on top, its GitHub and Website fields filled, LinkedIn left empty, then Save links and Close">
    <img src="../e2e/visual.spec.ts-snapshots/links-fr-daylight-phone.png" width="181" alt="The same on a phone, in French and Daylight: the pane takes the width">
</p>

| What             | How                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows            | the button while your fish swims; it goes, the pane with it, once your fish is hidden or removed                                                                                                                                                                                                                                                                                                                    |
| The pane         | your fish and its name on top, the links' fields as in the maker, filled with its links as shown, then Save links and Close at the foot                                                                                                                                                                                                                                                                             |
| Saving           | Save links, or Enter in a field: every link checked, then all sent with `PATCH /api/me` ([API](api.md#changing-your-links)); an empty field takes its link off. The button keeps the focus, off, while they go                                                                                                                                                                                                      |
| Saved            | said in the foot; the fields show the links as kept, unless you typed in them meanwhile; the card and the list at once; others within a minute (the list's cache)                                                                                                                                                                                                                                                   |
| Refused          | a link: its field takes the focus, then its reason is said under it, so it is heard once. The owner took the links off: said in the foot, and they go from the fields, the card and the list; they no longer change. Too many changes today, or any other failure: said in the foot. Your fish swims no more: said under the count, which takes the focus, and on its card if open; the API unsure of it, a failure |
| Closed meanwhile | the links sent go on; refused, too many or taken off, said under the count. What was typed stays until the page is left, as in the maker                                                                                                                                                                                                                                                                            |
| Keyboard         | the focus starts in the first field; Escape or Close close, back to the button from inside, which shows `> <` while the pane is open                                                                                                                                                                                                                                                                                |
| Motion           | slides in like the list; under reduced motion, at once                                                                                                                                                                                                                                                                                                                                                              |

## Buttons

Every button reads as ASCII: its words between brackets, `[ Make your fish ]`. The brackets are drawn on `aria-hidden` spans in `index.html` and `src/ui/bar.html` (their class `bracket` in `src/styles/base.css`), so a screen reader hears the words alone; generated text on the button itself would be read aloud in some browsers. No state fills a button with colour: a state turns the brackets into `> <`, the same width in a monospace font, so nothing moves.

| State           | How                                                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| At rest         | the words and brackets in `--muted`; the one that acts (Make your fish, Add to the tank, Yes) in ink between `--signal` brackets                                        |
| Hovered         | the words in ink between `> <`, `> Make your fish <`; the one that acts keeps its `--signal`. Only on a pointer that hovers: a touch screen keeps the hover after a tap |
| Open, or chosen | the list's button while the list is open, Feed while it is on, the theme on: in ink between `> <`                                                                       |
| Off             | half faded (`aria-disabled`, so it keeps the focus), no `> <` on hover                                                                                                  |
| Forced colours  | the system paints each button's border, so every one shows its box; the theme on takes the highlight                                                                    |

Every button is a target's height, 44 px (`--target`), and so is a choice's face in the maker. A few smaller ones serve a mouse (a fish's links, the swatches, the card's corner buttons, the maker's eye): on a touch screen they reach 44 px too ([The tank's look](#the-tanks-look)). The maker's parts of two characters stay about 41 px wide on a phone, above WCAG 2.5.8's 24 px: wider, the fish would come apart.

An icon in pixels may come first inside the brackets (`src/tank/pixel-art/icons.ts`): Download's arrow into a tray, Copy link's two sheets and its tick, Feed's falling crumbs; on a fish's card, the icon alone, its word in its tooltip. The pause is its drawing alone, two bars or a triangle, with no brackets. The bar's buttons keep their brackets tight, `[Midnight]`: the bar stays on one row down to 320 px wide. The maker's choices are boxes with square corners, the same line as the brackets.

## The cursors

The tank has its own cursors, in pixels like its icons ([ADR 0041](adr/0041-the-tank-s-cursors.md)): `src/tank/pixel-art/cursors.ts` draws them, `npm run media:cursors` writes them to `public/cursors/` and the stylesheet naming them to `src/styles/cursors.css` (`scripts/cursors.ts`), which `src/styles/tank.css` takes.

| Where           | Cursor                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A fish          | a hook, as if to catch it: pointing at a fish holds it                                                                 |
| Feeding         | three crumbs, as on the Feed button, over the water and over a fish                                                    |
| Everywhere else | the system's own: the water, the words, the buttons, the panes, a card, the fields. A larger cursor still serves there |
| Forced colours  | the system's own everywhere, which follow the visitor's colours                                                        |
| Without script  | the system's own everywhere: the theme is set by the script                                                            |

<p align="center">
    <img src="../public/cursors/fish-midnight-2x.svg" width="28" alt="The hook, in Midnight's ink">
    <img src="../public/cursors/food-midnight-2x.svg" width="32" alt="The three crumbs, in Midnight's ink">
</p>

Each in the theme's `--ink`, outlined in its `--bg` so that it reads on the water and on a fish, about the size of a system cursor (their drawings in `src/tank/pixel-art/cursors.ts`); a file at the page's size and one at twice it (`image-set()`), for screens of high density; the stylesheet names each by a hash of the file (`?v=`), so a cursor drawn again shows at once. A touch screen shows no cursor. The panes' scrollbars are the browser's, thin, in the ink, clearer under a mouse.

## Brand images

`npm run media:brand` builds the site, previews it and draws, from the real page held still in Midnight with the fish of `FISH` (`scripts/brand-images.ts`) from a fixed seed:

| File                          | Size     | Use                                                                                                                        |
| ----------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `public/og-image.png`, `-fr`  | 1200x630 | the share previews, one per language                                                                                       |
| `public/apple-touch-icon.png` | 180x180  | the icon on a phone's home screen: `favicon.svg` on Midnight's water                                                       |
| `public/favicon.png`          | 48x48    | `favicon.svg`, transparent, for Safari before 26 ([no SVG icon](https://caniuse.com/link-icon-svg)); linked before the SVG |

<p align="center">
    <img src="../public/og-image.png" width="600" alt="The English share preview: the tank in Midnight, the word Asciarium in ASCII over its line, fish of many colours over the kelp and anemones">
</p>

The files are committed; draw them again when the look changes. The script starts Vite through Node, so it runs on Windows too.
