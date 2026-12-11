# Design

What the page draws: a fish, its parts and its colours, how it swims, and the tank around it. The lists live in `shared/fish.ts`, the colours in `src/styles/tokens.css`, the motion in `src/tank/` ([ADR 0018](adr/0018-tank-engine.md)). On the page: the fish, a fish's card, the list of fish and the maker.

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

## How a fish swims

`src/tank/sim.ts` moves every fish, bubble and ripple in whole steps (`STEP`), without the page; the page only draws them.

```mermaid
stateDiagram-v2
    accTitle: A fish's states
    accDescr: A fish cruises along its lane, bobbing. At a wall, as far before it as its turn reaches ahead, or now and then where its turn has room, it turns round in its own way: it coasts to a stop (COAST) while its characters turn, then swims off from rest. A tap close by gives up a turn where the fish is, faces it away at once, and it darts off. Under the pause and reduced motion a turn ends at once (endTurns). Hovered, tapped or focused, it is held: in either state it brakes to a stop (BRAKE_TIME), a turn waits where it is but for a snap or a scramble, which end at once, and it floats a few pixels about where it was caught (HELD_BOB), so a mouse kept still stays on it; released, it goes on from there and speeds up again (START_TIME).
    [*] --> cruise
    cruise --> turn: a wall, now and then with room
    turn --> cruise: the turn's end, a tap, the pause
    note right of turn: Held (hover, tap, focus), a fish brakes to a stop in either state and floats, bobbing; released, it speeds up again
```

| Moves                 | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A fish                | along its lane, bobbing; far fish slower than near ones (`DEPTH_SPEED`). Near and middle ones, and the maker's preview, swim with a subtle wave through the body, the tail most, beating with their pace; straight under the pause and reduced motion ([ADR 0026](adr/0026-the-fish-swim-in-twelve-places-a-beat.md)). A new one takes the emptiest lane, and starts clear of the fish level with it where the tank has room (`clearPlace`, up to `PLACES` tries), on any plane, so a tank held still shows no two texts mashed together |
| A half-turn           | in the style of the fish's personality, read from its id (`personality.ts`): a train in a U, stacked or in depth, a ribbon, a pivot, a snap, a scramble or a leapfrog (`turns.ts`). Each turn draws its own chances within set ranges: the way, the curve, the speed, which character goes when. Each character moves on its own, a far fish's too, and the card keeps clear of them (`lineBox`) ([ADR 0027](adr/0027-a-fish-turns-round-in-its-own-way.md))                                                                             |
| A tap on the water    | a ring of light, and the fish close by dart away from it (`DASH_TIME`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| The pointer           | rings of light where it passes; the fish ignore it, so a hover can reach them                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| A bubble              | four round things as it rises, each a step or two bigger, a star as it pops at the surface, and its halo: each bubble draws its own (`bubbleLooks` in `sim.ts`). `MAX_BUBBLES` at most, the ordinary ones `ORDINARY_BUBBLES`: the newest fish's stream always has room                                                                                                                                                                                                                                                                   |
| Who swims (`cast.ts`) | your fish and the newest always; the others drawn from the latest fish, one swapped now and then                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## The tank's look

The window is the glass: the tank fills it, seen at night, lit from the surface. `index.html` writes the decor at build time, so the page shows it without JavaScript; `src/tank/` draws its looks anew at each visit, from rules and ranges (`DRAWN` in `decor.ts`, [ADR 0030](adr/0030-the-decor-is-generated-from-rules.md)), sets it moving, and draws a new seabed in place of the page's floor ([The seabed](#the-seabed)).

![The tank in Midnight: deep blue water, rays from the surface, fish of many colours over the sand](../e2e/visual.spec.ts-snapshots/home-en-midnight-wide.png)

![The tank in Daylight: clear blue water, light at the surface and bluer below, the same fish in darker inks over warm sand](../e2e/visual.spec.ts-snapshots/home-en-daylight-wide.png)

```mermaid
flowchart LR
    accTitle: The tank's layers, back to front
    accDescr: Back to front: the water and its rays, the light field, the far plane, the middle plane, the floor, the near plane, the front plane, then the surface, the vignette and the words on the glass. The planes drift against the mouse, the front one most.
    water["water, rays"] --> light["light field"] --> far["far plane"] --> mid["middle plane"] --> floor["floor"] --> near["near plane"] --> front["front plane"] --> glass["surface, vignette, words"]
```

| Layer        | Shows                                                                                                                                                                                                                                   | Moves                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Water        | a gradient, top, middle and deep (`--water-*` in `tokens.css`): Midnight deep water lit in `--cold`; Daylight clear blue water, `--sky-water` mixed with white, with white light and rays. The portfolio's six colours stay as they are |                                                                                                                          |
| Rays         | five soft beams from the surface, each placed, slanted and as wide as drawn                                                                                                                                                             | sway and brighten, each at its own pace (`decor.ts`)                                                                     |
| Light field  | `.` `·` `:` on a canvas, where three slow waves cancel out, from a moment drawn each visit, and rings where the pointer passes or taps                                                                                                  | redrawn several times a second (`LIGHT_EVERY` in `tank.ts`)                                                              |
| Far plane    | two hazed kelp stalks, each as high, wound and placed as drawn, the far dunes                                                                                                                                                           | drifts least                                                                                                             |
| Middle plane | marine snow, specks drawn                                                                                                                                                                                                               | falls                                                                                                                    |
| Floor        | the seabed, drawn at random each visit ([The seabed](#the-seabed)); in Daylight, warm sand and brown rocks (`--sand`, `--rock`)                                                                                                         | some of what lives there moves, by chance (`seabed/life.ts`)                                                             |
| Near plane   | bubbles from the anemones, one to four at a time                                                                                                                                                                                        | rise, grow, pop at the surface, or at the foot of the bar's controls when they rise beneath them (`sim.ts`, `render.ts`) |
| Front plane  | two dark kelp stalks out of focus, drawn like the far ones, big snow                                                                                                                                                                    | drifts most                                                                                                              |
| Surface      | a line of waves, one length drawn                                                                                                                                                                                                       | drifts by one wave, over and over (`decor.ts`)                                                                           |
| Vignette     | the corners darker, the glass's edge                                                                                                                                                                                                    |                                                                                                                          |
| Name         | Asciarium drawn in ASCII, wider than a phone, where the `h1` is read but not seen; on a phone, the `h1` in Plex Mono                                                                                                                    |                                                                                                                          |

The planes drift against the mouse, each by its share (`DRIFT` in `src/tank/parallax.ts`).

| When                           | The tank                                                                                                                                                                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No JavaScript                  | the decor and the page's own floor, still, on a band of sand; no light field, snow or bubbles ([as it shows](../e2e/visual.spec.ts-snapshots/no-js-en-dark-wide.png))                                                                          |
| Reduced motion                 | the decor and the seabed still, no crab, the light field drawn once; no snow or bubbles                                                                                                                                                        |
| The pause                      | everything stops where it is, and goes on from there                                                                                                                                                                                           |
| Off screen, or the page hidden | the loop stops: no bubbles, light or parallax until it shows again; the seabed rests                                                                                                                                                           |
| A phone                        | `PHONE` in `screen.ts`: two rays, no far stalks, less snow (`SNOW` in `decor.ts`), a lighter seabed cut at its edges (`BUDGET` in `seabed/budget.ts`); the light field's canvas at fewer pixels (`light.ts`)                                   |
| Forced colours                 | the seabed in the system's quiet grey on its own ground, the creatures as silhouettes; the footer's links in the system's colours                                                                                                              |
| Print                          | the footer's links in ink, without the sand                                                                                                                                                                                                    |
| A visitor's text spacing       | the seabed, a drawing, keeps its own: its characters stay on their shapes                                                                                                                                                                      |
| A theme picked                 | the light field takes the new colour at once                                                                                                                                                                                                   |
| A short window                 | the tank keeps a `min-height` (`.tank` in `src/styles/tank.css`), room for a pane under the words: on the smallest phones the floor is a short scroll away                                                                                     |
| Larger text                    | the bar grows, on two rows if it must, and the words, card and fish keep under it (`src/tank/tank.ts` measures it); larger text or spacing (WCAG 1.4.12) makes the tank taller, and it is laid out again once it stops changing (`relayoutOn`) |

## The seabed

Drawn at random once a visit, from the visit's seed: one seed and one width draw one floor ([ADR 0028](adr/0028-the-seabed-is-drawn-at-random.md)). Every count, size and chance is in `BUDGET` (`src/tank/seabed/budget.ts`), a phone's lighter.

```mermaid
flowchart LR
    accTitle: How the seabed is made
    accDescr: The visit's seed and the floor's width in characters go to the composer, which draws the sand, the scenes, the small things and the crab within the screen's budget. The drawer puts them in the page, and life moves what was drawn to move.
    seed["seed, width"] --> compose["compose.ts: sand, scenes, budget"] --> draw["draw.ts: text, shapes, living things"] --> life["life.ts: what moves"]
```

| Scene        | Holds                                                                                                       | By chance                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Reef         | a rock, kelp behind it, an anemone and grass at its feet                                                    | a smaller rock against it, a cave with eyes, worms or a small coral on top, a snail, a seahorse |
| Coral garden | two or three corals of different kinds (branching, fan, sponge tubes), the tallest in the middle            | grass or sea flowers at its edges                                                               |
| Wreck        | a bottle with a message, or an anchor                                                                       | a clam or a scallop, a starfish, an urchin                                                      |
| Meadow       | beds of sea flowers between tufts of grass                                                                  | an urchin                                                                                       |
| Open sand    | pebbles, shells, starfish, a few flowers; an anemone between the scenes if no reef has one, for the bubbles | a shrimp, a hermit crab, a crab crossing now and then                                           |

| Drawn by chance | How                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sand            | its kind (dunes, ripples, a bank, a hollow), how high, wide and deep it is, and how high it lies                                                                                                  |
| Which scenes    | about one per so many columns, in a drawn order, now and then a kind twice; one that does not fit gives way to the next; a wreck laid either way                                                  |
| Size            | each piece within its screen's range                                                                                                                                                              |
| Characters      | every piece built from rules, its characters from families (`glyphs.ts`, [ADR 0030](adr/0030-the-decor-is-generated-from-rules.md)): never one of a few finished shapes                           |
| Pixel creatures | hues drawn in each figure's ranges, either way if it faces one, how deep a still thing is sunk; the bottle and pebbles drawn whole ([ADR 0030](adr/0030-the-decor-is-generated-from-rules.md))    |
| Colour          | each living piece a hue of its own at the fish's lightness and chroma (the `sb-tint` class in `src/styles/seabed.css`); sand, rock, shells and what sank in the theme's floor colours             |
| Motion          | whether each living thing moves, its tempo, how far it swings, rests or bobs, how long a pose shows; each crab's crossing, its way (along the sand or over the rocks), its stop and its time away |

The landscape is thin lines of characters (`GRID` in `src/tank/seabed/grid.ts`), a column as wide as the page draws the font (`seabed.ts`); the small creatures are pixel art ([ADR 0029](adr/0029-small-creatures-are-pixel-art.md)). The footer lies in the same sand, deeper (`.foot` in `src/styles/seabed.css`).

## Fish on the page

The tank asks `GET /api/fish` and `GET /api/me` together (`src/tank/data.ts`), puts the cast in the world (`src/tank/school.ts`) and draws each fish as a line of text (`src/tank/render.ts`). When `/api/me` does not answer, the visitor's fish is unknown, never taken for none: it swims as anyone's, with no reports and no maker, until a quiet retry (after `RETRY_WAIT`, or when the network comes back) finds it.

| What               | How                                                                                                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| How many           | `CAST_SIZE` (`src/tank/school.ts`), fewer on a phone: your fish and the newest always, the others drawn from the latest `LIST_SIZE` (`server/rules.ts`)                                                                                                                                          |
| Sizes, far to near | `FISH_SIZE` in `src/tank/render.ts`, smaller on a phone, never under the floor of [ADR 0010](adr/0010-accessibility-and-motion.md); far fish hazed into the water and out of focus, near ones casting a shadow in Daylight ([Colours](#colours))                                                 |
| Your fish          | its name under it in `--signal`, kept inside the tank (`nameShift` in `src/tank/render.ts`); while reports hide it, shown to you alone, marked and said under the count; once removed, said there too                                                                                            |
| Names              | Schibsted Grotesk (`--font-sans`), its Latin Extended file loaded only for a name that needs it (`src/styles/tokens.css`); Vietnamese letters, which pass the name check ([ADR 0004](adr/0004-moderation.md)), come from the system's font                                                       |
| The newest         | blows a stream of `--signal` bubbles; your fish is the newest when newer than the edge's list (`LIST_CACHE` in `server/rules.ts`), unless reports hide it                                                                                                                                        |
| Swaps              | now and then (`SWAP_WAIT` in `src/tank/school.ts`), one fish fades out as another fades in, on the same plane; never yours, the newest or the one held, none while the list is open, and at once when held still. A fish reported then swapped out, or gone (404), does not come back this visit |
| The count          | a status line under the words; an empty tank or a list failed or late (`API_WAIT`) is said there, and asked again after `RETRY_WAIT`, `RETRIES` times (`src/tank/keep-loading.ts`), and when the network comes back                                                                              |
| Screen readers     | the tank is one described image, naming up to `NAMED` fish (`src/tank/words.ts`)                                                                                                                                                                                                                 |
| Still              | under reduced motion or the pause, the fish are drawn once, or stop where they are                                                                                                                                                                                                               |
| A bad answer       | a fish whose shape is off is left out (`readFish` in `shared/fish.ts`); without "my fish", the tank swims all the same                                                                                                                                                                           |

Every sentence the tank says, in both languages: `src/i18n/en.ts` and `fr.ts`.

## The card

A fish looked at brakes to a stop, floats, and shows its card beside it, which follows it (`src/tank/card.ts`), a pane of frosted glass; the first picture under [The list](#the-list) shows one.

| What               | How                                                                                                                                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows              | the fish, big, on a glow of its body's colour; its name, number, date and days in the tank; its marks, in `--signal`                                                                                                                                                                                    |
| Opens              | a mouse over a fish, or a tap on it or close by (`FINGER_REACH`), never a swipe (`src/tank/pointer.ts`); a tap that takes a fish sends no click on to a button near the finger                                                                                                                          |
| Closes             | `LEAVE_WAIT` after the mouse leaves the fish and the card, which it may rest on; Escape (not one ending a composition), the fish then waiting for the mouse to leave ([WCAG 1.4.13](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)); a tap elsewhere than the card; a swap |
| Where              | right of the fish, else left; on a phone, under or over it. Below the bar, inside the tank, clear of the words and of an open pane; hidden while no place is clear                                                                                                                                      |
| Date, number, days | `2026-12-03` in the visitor's time zone; `#15`, in French `n° 15`, as screen readers read `#` "dièse" ([ADR 0019](adr/0019-list-in-words.md)); days by the calendar, "today" on the first                                                                                                               |
| Motion             | comes in tipped back, turns toward the mouse with a sheen; under reduced motion, flat and at once                                                                                                                                                                                                       |
| Screen readers     | hidden from them: the list reads the same facts                                                                                                                                                                                                                                                         |

## The list

A button under the count opens the list of every fish swimming (`src/tank/list.ts`), on the card's glass: the tank for the keyboard and screen readers ([ADR 0010](adr/0010-accessibility-and-motion.md)), and for anyone who would rather read than chase a fish.

![The list open in Midnight: Fish 18, the visitor's own, first; Fish 23 chosen, its card beside the list; the question "Report Fish 23? Enough reports hide a fish until it is checked." with Report and Cancel](../e2e/visual.spec.ts-snapshots/list-en-midnight-wide.png)

![The same on a phone, in French and Daylight: the list takes the width, and no card shows](../e2e/visual.spec.ts-snapshots/list-fr-daylight-phone.png)

| What           | How                                                                                                                                                                                                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows          | once the fish are in; not without JavaScript, nor for an empty tank or a failed list                                                                                                                                                                                                                                              |
| Order          | your fish first, then the newest first                                                                                                                                                                                                                                                                                            |
| A row          | the fish drawn small (hidden from screen readers), its name and number, date and days in words ([ADR 0019](adr/0019-list-in-words.md)), its marks                                                                                                                                                                                 |
| Choosing       | opening chooses the first row; the arrows, Home, End and a name's first letters move the choice; a click or a tap chooses. The fish chosen brakes to a stop, floats, glows and shows its card; its row is ringed in `--muted`, 3:1 once the focus leaves                                                                          |
| A mouse        | over a row, looks at its fish; off the list, back at the one chosen                                                                                                                                                                                                                                                               |
| The card       | beside its fish, else beside the list, clear of both; none on a phone, where the fish still glows                                                                                                                                                                                                                                 |
| Room           | the pane fits under the words: its rows scroll, its foot stays whole                                                                                                                                                                                                                                                              |
| Reporting      | the foot (`src/tank/report.ts`), while your fish swims: Report, off on yours and on one already reported, yet still in the Tab order; it asks again, Report or Cancel, Escape cancels; then `POST /api/report` ([API](api.md#reporting))                                                                                          |
| After a report | thanks, also for a fish under a day old (the API takes it, counts nothing), and the row and card marked "Reported" for the visit; else too many reports, the fish gone (it leaves the tank and the list), or not sent. Said once the focus is back on the row. Your fish hidden or removed meanwhile: said at once, the foot goes |
| Closes         | the button again, or Escape anywhere, once a card the mouse brought is put away; from inside, the focus goes back to the button                                                                                                                                                                                                   |
| Swaps          | none while open, nor for `SWAP_WAIT.min` after; your new fish joins at once ([making a fish](#making-a-fish)), the choice and the focus kept                                                                                                                                                                                      |
| Screen readers | one Tab stop; each row read as one line, its states last (`src/tank/words.ts`); the question a group named by it; a report's outcome and your fish's state are status lines                                                                                                                                                       |
| Motion         | the pane slides in, the chevron turns; under reduced motion, at once                                                                                                                                                                                                                                                              |

## Making a fish

A button beside the count opens the maker while this browser has no fish (`src/tank/maker.ts`, its form `src/tank/maker-fields.ts`, [ADR 0022](adr/0022-make-a-fish-in-the-page.md)): a pane in the list's place, so the tank stays in sight.

![The maker open in Midnight: the fish >=###*> with its name Bulle on top, beside Surprise me; the name field with 5/16; the tail's six shapes, the fourth chosen, and its colour slider on cyan with No colour; the body's shapes under them, the rest a scroll away; Add to the tank and Cancel at the foot](../e2e/visual.spec.ts-snapshots/maker-en-midnight-wide.png)

![The same on a phone, in French and Daylight: the pane takes the width, and Sans couleur goes under its slider](../e2e/visual.spec.ts-snapshots/maker-fr-daylight-phone.png)

| What             | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows            | once the fish are in, an empty tank too, while `/api/me` says this browser has none; not without JavaScript                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| One pane         | the maker and the list close each other (`src/tank/pane.ts`); choices stay until the page is left                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Room             | the fish and Surprise me on top, the buttons at the foot; the fields between scroll                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Starts           | from a fish drawn at random, no name; Surprise me draws another, said part by part                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The fish         | drawn as it will swim, its name under it; hidden from screen readers, which read each choice                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| The name         | a count, "5/16", as the server counts (`normalName` in `shared/name.ts`), `NAME_INPUT_MAX` typed at most; why the rules refuse it, under the field, once left or sent, then as typed                                                                                                                                                                                                                                                                                                                                                                  |
| Shapes           | native radios, a group per part, each read by its name (below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Colours          | per part, a slider from 0 to `HUE_MAX` on a track of the theme's hues, read as a colour (French agrees the tail's with "queue") and a number; No colour takes the ink ([ADR 0014](adr/0014-a-free-hue-per-part.md)); in forced colours, the system's slider                                                                                                                                                                                                                                                                                           |
| Adding           | Add to the tank, or Enter in the name only: the name checked, then the fish sent once its token is `TOKEN_MIN_AGE_MS` old ([API](api.md#making-a-fish)); the button keeps the focus, off, while it goes                                                                                                                                                                                                                                                                                                                                               |
| Made             | the pane goes for good. The fish swims off from the preview (`LAUNCH` in `src/tank/render.ts`): its line flies to the water below the words and their calm pool, shrinking to its size, starting from rest, as the pane fades round it, out of reach; then its name shows. First and newest, on the middle plane, one fish out of a full cast (never the one held); the count, the list and a status line follow; the focus goes to the list's button, unless the visitor moved it. Held still, it is just there; paused mid-flight, it lands at once |
| Closed meanwhile | the fish sent goes on: Cancel and Escape only close. Made: as above, but it fades in where it swims, as one found does, with no pane to swim off from; refused, said under the count, and in the pane once opened again                                                                                                                                                                                                                                                                                                                               |
| Refused          | a name: said under the field, which takes the focus. Too many (for the form token too), the tank full, any other failure: said in the pane, and a new form token asked at once. A 409 for a fish made in another tab: taken as yours. Removed: said                                                                                                                                                                                                                                                                                                   |
| Keyboard         | the focus starts in the name; Tab between groups, arrows within. Escape or Cancel close, back to the button from inside; Escape waits for a card the mouse brought, and for a composition. A refused name takes the focus before its error is written, so it is heard once                                                                                                                                                                                                                                                                            |
| The pointer      | a click in the pane never takes a fish behind it; a card keeps clear of the pane, measured again as it grows                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Swaps            | go on while it is open: the pane is not in the water                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Motion           | slides in like the list, and fades as a fish made swims off, where the browser fades `display` (`transition-behavior`); under reduced motion, at once                                                                                                                                                                                                                                                                                                                                                                                                 |

| Part | Shapes                        | Read as                                                                                                                                                        |
| ---- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tail | `><` `}<` `]<` `>=` `>-` `>>` | Forked, Curly, Square, Lined, Thin, Double                                                                                                                     |
| Body | `(` `{` `[` `#` `=` `~`       | Round, Curly, Square, Scaly, Striped, Wavy                                                                                                                     |
| Eye  | `°` `o` `O` `*` `@` `x`       | Small, Round, Big, Star, Spiral, Cross                                                                                                                         |
| Size | `2` `3` `4`                   | Small, Medium, Large                                                                                                                                           |
| Hue  | 0 to `HUE_MAX`                | by bands of the oklch circle (`HUE_NAMES` in `src/tank/words.ts`): red from 10, then orange, yellow, green, cyan, blue, purple, and pink from 335 and below 10 |

## Buttons

Every button reads as ASCII: its words between brackets, `[ Make your fish ]`. The brackets are drawn on `aria-hidden` spans in `index.html` and `src/ui/bar.html` (their class `bracket` in `src/styles/base.css`), so a screen reader hears the words alone; generated text on the button itself would be read aloud in some browsers. No state fills a button with colour: a state turns the brackets into `> <`, the same width in a monospace font, so nothing moves.

| State           | How                                                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| At rest         | the words and brackets in `--muted`; the one that acts (Make your fish, Add to the tank, Yes) in ink between `--signal` brackets                                        |
| Hovered         | the words in ink between `> <`, `> Make your fish <`; the one that acts keeps its `--signal`. Only on a pointer that hovers: a touch screen keeps the hover after a tap |
| Open, or chosen | the list's button while the list is open, the theme on: in ink between `> <`                                                                                            |
| Off             | half faded (`aria-disabled`, so it keeps the focus), no `> <` on hover                                                                                                  |
| Forced colours  | the system paints each button's border, so every one shows its box; the theme on takes the highlight                                                                    |

The pause is its drawing alone, two bars or a triangle, with no brackets. The bar's buttons keep their brackets tight, `[Midnight]`: the bar stays on one row down to 320 px wide. The maker's choices are boxes with square corners, the same line as the brackets.

## Brand images

`npm run media:brand` builds the site, previews it and draws, from the real page held still in Midnight with 24 fish from a fixed seed:

| File                          | Size     | Use                                                                                                                        |
| ----------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `public/og-image.png`, `-fr`  | 1200x630 | the share previews, one per language                                                                                       |
| `public/apple-touch-icon.png` | 180x180  | the icon on a phone's home screen: `favicon.svg` on Midnight's water                                                       |
| `public/favicon.png`          | 48x48    | `favicon.svg`, transparent, for Safari before 26 ([no SVG icon](https://caniuse.com/link-icon-svg)); linked before the SVG |

The files are committed; draw them again when the look changes. The script starts Vite through Node, so it runs on Windows too.
