# Recipes

Small changes, step by step. Each recipe names the files to touch and the checks that fail until it is done. A recipe that changes a decision ends with a new ADR: the one it changes becomes "Superseded by NNNN, partly" ([ADR 0000](adr/0000-record-decisions.md), [ADR 0016](adr/0016-errata-in-accepted-adrs.md)); the owner decides.

| Recipe                                                              | For                                                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Add a shape to a part](#add-a-shape-to-a-part)                     | a tail, a body, an eye or a size                                         |
| [Add a new part](#add-a-new-part)                                   | a part with its own list, such as a fin                                  |
| [Add a kind of link](#add-a-kind-of-link)                           | a site a fish may link to, searchable or not                             |
| [Retune a limit](#retune-a-limit)                                   | a limit, a wait or a cache                                               |
| [Add a piece to the seabed](#add-a-piece-to-the-seabed)             | a piece in characters, in pixels or in low poly, still or alive, or sand |
| [Add a way in or out](#add-a-way-in-or-out)                         | how a fish goes into the water or leaves it                              |
| [Add a weather](#add-a-weather)                                     | something new in the sky or on the water                                 |
| [Change the night sky](#change-the-night-sky)                       | the stars, the constellations                                            |
| [Add a piece to the sky](#add-a-piece-to-the-sky)                   | something the page arrives under                                         |
| [Change what passes in the water](#change-what-passes-in-the-water) | currents, plankton, bubbles, what becomes of crumbs left on the sand     |
| [Add a style to the owner's fish](#add-a-style-to-the-owners-fish)  | another way to draw his skeleton                                         |
| [Change what the creatures say](#change-what-the-creatures-say)     | the lines of those that pass by                                          |
| [Add a creature that passes by](#add-a-creature-that-passes-by)     | a kind beside the octopus, the shrimp, the jellyfish and the turtle      |
| [Add a page or a string](#add-a-page-or-a-string)                   | a template, or words in both languages                                   |
| [Add a theme](#add-a-theme)                                         | a third theme beside Midnight and Daylight                               |
| [Add a language](#add-a-language)                                   | not supported                                                            |

## Add a shape to a part

A shape in a part's list (a tail, a body, an eye, a size). A list only grows, at its end: a stored fish names its parts by value.

1. `shared/fish.ts`: the shape at the end of its list (`TAILS`, `BODIES`, `EYES`, `SIZES`).
2. `src/i18n/en.ts` and `fr.ts`: its name. Run `npx prettier --write` on both: a long line wraps.
3. `shared/fish.test.ts`: the number of shapes.
4. `npm run media:fish`, for the picture a link shows: look at `server/picture/parts.png` and `docs/media/fish-link.png`, commit what changed.
5. `docs/design/fish.md`: the parts table, the count under it and the widest fish; `docs/design/visitor.md`: the table of what each shape reads as.

The maker, `drawnText` and `tests/fixtures.ts` read the lists. A shape that makes the widest fish wider needs more:

| Fails until done                    | Why                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `npm run typecheck`                 | the dictionaries lack the name                                         |
| `shared/fish.test.ts`               | the number of shapes; a fish wider than the widest it allows           |
| `tests/docs.test.ts`                | the two parts tables, the count and the widest fish                    |
| `npm run test:visual` (maker shots) | the pane shows one more radio; the tank's fish stay (`e2e/picture.ts`) |

## Add a new part

A part (a fin) with its own list. A stored fish and the backups (`server/store/backup-v1.json`) lack it.

1. `shared/fish.ts`: the list, its type in `FishParts`, its entry in `SHAPES`; in `COLOURED` too if it takes a colour. `readParts` reads it with a default, as `{ fin: DEFAULT, ...fields }` before its check over `SHAPED`.
2. `src/i18n/en.ts` and `fr.ts`: the part's name and each shape's name.
3. `src/tank/maker/maker-fields.ts` (its group in the pane), `drawnText` in `src/tank/words.ts`, `fishSegments` in `shared/fish.ts` (where it is drawn); then `npm run media:fish`, for the picture a link shows.
4. `tests/fixtures.ts`: the part on each fish; `docs/design/fish.md` and `docs/design/visitor.md`: the parts tables and the count.

| Fails until done                    | Why                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `npm run typecheck`                 | `SHAPES`, the words, the maker's groups, `drawnText`, the fixtures     |
| `shared/fish.test.ts`               | the number of shapes; a character that does not turn round cleanly     |
| `tests/docs.test.ts`                | the parts tables and their count                                       |
| `server/store/backup.test.ts`       | the frozen backup lacks the part: read only with its default           |
| `npm run test:visual` (maker shots) | the pane shows one more group; the tank's fish stay (`e2e/picture.ts`) |

## Add a kind of link

A kind of link a fish may carry: Bluesky, Mastodon ([ADR 0033](adr/0033-links-on-a-fish.md)). Its order in `LINKS` is the order the card, the list and the fields show. A new kind is a new decision: a new ADR, and ADR 0033 "Superseded by NNNN, partly", ADR 0043 too when the kind is searchable; in `docs/adr/README.md`, the new ADR's row, and the status of each ADR it supersedes.

1. `shared/links.ts`: an entry in `LINKS`: `read` (what a visitor types, to the value kept or why not; a value kept reads back to itself), `href` (the https address, built from the value) and `shown` (what the card shows beside the kind's name, which `read` takes back).
2. `src/i18n/en.ts` and `fr.ts`: in `links`, its name (`kinds`), a placeholder and the sentence when it is no address of that kind (`notA`).
3. `shared/links.test.ts`: what it takes and refuses, and its entry in the tests that go over every kind.
4. A kind whose host the visitor picks, as a site's or a Mastodon account's server: `host` in its entry, which the server's list of link shorteners checks (`isRefusedLink` in `server/links.ts`), and a case in `server/links.test.ts`. The look-alike check (`passesForTheSite`) reads a site's host, and the whole value of any other kind: it may not hold the site's or the owner's name, unless it is one of the owner's own accounts there. The field's `autocomplete` (`linkField` in `src/tank/panes/link-fields.ts`) treats the site alone.
5. `docs/api.md` names the kinds; the legal notice (`legal` in `src/i18n/en.ts` and `fr.ts`), if it names them: the owner signs it off.

A kind a visitor may search a fish by, as LinkedIn and GitHub ([ADR 0043](adr/0043-search-by-link.md)), names its site in each of these places:

| File                           | What                                                                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/search.ts`             | `KINDS`; `readSearch` (a text both sites take is a bare name: a third site makes that rule a choice); `readSearchPath`, which writes the kind's typed form back (`in/…`, `@…`), or its address answers 404; `finds`                                                             |
| `server/store/redis.ts`        | the same match in the Lua script `SEARCH`. It matches plain text in the JSON, lowercased by Lua's `string.lower`, which knows ASCII only: a searchable value takes printable ASCII without `"` or `\`, which JSON escapes, or the memory store finds a fish that Redis does not |
| Comments                       | those that name the two sites: the search's comment in `index.html`, the headers of `src/tank/list/search.ts` and `shared/search.ts` (and its doc comments), and the comment over `SEARCH` in `server/store/redis.ts`                                                           |
| `server/store/contract.ts`     | a case in the store contract, so the memory and the Redis stores agree                                                                                                                                                                                                          |
| `src/i18n/en.ts` and `fr.ts`   | the search's words (`searchLabel`, `searchNotLink`) and the legal notice's line on searches                                                                                                                                                                                     |
| `docs/design/card-and-list.md` | [Finding a fish by its link](design/card-and-list.md#finding-a-fish-by-its-link) and the list's Search row name the sites                                                                                                                                                       |

To drop a kind, take its entry and words out: a stored fish's link of that kind is skipped as it is read (`readLinks`), so no fish breaks.

| Fails until done                    | Why                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run typecheck`                 | the words lack the kind, or the tests' records of every kind do                          |
| `shared/links.test.ts`              | its reads, address and what it shows                                                     |
| `shared/search.test.ts`             | a search that reads back to another address                                              |
| `tests/docs.test.ts`                | the new ADR without its row in `docs/adr/README.md`, or a status there unlike its file's |
| `npm run test:redis`                | the Lua `SEARCH` against the contract (Docker; CI runs it)                               |
| `npm run test:visual` (maker shots) | the maker shows one more field                                                           |

## Retune a limit

1. Change the constant: `server/rules.ts` (limits, reports, caches), `shared/api.ts` (waits the page and the server share), `src/tank/` (the page's own).
2. Docs name the constant: search `docs/` for the old value, where a sentence keeps the number beside the name.
3. An ADR that states the number: a changed decision gets a new ADR; the owner decides.

Fails until done: a unit test that pins the number (`server/limits.test.ts` counts `LIMITS.tankPerDay` out); `npm run test:redis` when a window changes.

## Add a piece to the seabed

A piece of the floor, still or alive ([The seabed](design/tank.md#the-seabed)). Every piece is built from rules and ranges, never picked from a few finished shapes ([ADR 0030](adr/0030-the-decor-is-generated-from-rules.md)); a pixel figure draws its parts as well as its sizes, its spread measured over many seeds before it ships ([ADR 0060](adr/0060-figures-drawn-from-enough-parts-to-seldom-repeat.md)). Take the rows that apply: a piece in characters takes Characters; a small creature, Pixels and Low poly; what grows, Lit pixels and Low poly ([ADR 0029](adr/0029-small-creatures-are-pixel-art.md), [ADR 0076](adr/0076-low-poly-on-the-seabed.md)); one drawn in several styles by chance, Twin or Motif too ([ADR 0032](adr/0032-ascii-and-pixel-art-mixed.md)); every piece, Held, Placed and Tests.

| Row        | Files (in `src/tank/seabed/` but the CSS)                                                         | What                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Characters | `pieces.ts`                                                                                       | a function that draws it from `random` and a `size` from 0 to 1, its poses beside it; its ranges and looks at the top (`SHAPES`, `LOOKS`); `tint` on the cells that take its hue; its characters from the families in `src/tank/world/glyphs.ts`                                                                                                                                                                                                    |
| Pixels     | `figures/`, `things.ts`                                                                           | a generator that draws a `Figure` (`figure.ts`) on a `Sheet` (`sheet.ts`) within its ranges in `SHAPES` (`animals.ts`, `shrimp.ts`, `shells.ts`, `wreck.ts`, [ADR 0045](adr/0045-pixel-creatures-from-rules.md)); its poses `framed` together; its dyes, its facing, how deep it `sinks` lying still (under half)                                                                                                                                   |
| Low poly   | `low-poly/`, `things.ts`                                                                          | a maker that draws a `Model` from its ranges (`animals.ts`, `shells.ts`, `wreck.ts`, `garden.ts`, `landscape.ts`), its faces in the tints of `tints.ts`, from the solids of `src/tank/low-poly/solids.ts`; its poses `framed` together, its facing, its size, how deep it `sinks`. A creature or a thing: its line in `things.ts`, both its makers                                                                                                  |
| Lit pixels | `relief/`, `plants.ts`                                                                            | what grows and stands in the visit's light: `Growth` (`growth.ts`) of limbs in a tint of `tints.ts`, made pixels by `reliefsOf` (`src/tank/low-poly/relief.ts`); a plant's limbs once in `plants.ts` for both styles ([ADR 0085](adr/0085-the-whole-seabed-in-three-styles.md))                                                                                                                                                                     |
| Twin       | `twins.ts`, `parts.ts`                                                                            | its pixel twin from the same shape and hue, or its lit pixels; its model in `garden.ts` or `landscape.ts`; its style drawn with `lay.style` (a coral: `model` and `pixels` in its `Coral` entry, `mixes` if some of its polyps may be motifs); its name in the Style row of [The seabed](design/tank.md#the-seabed), the list of twins                                                                                                              |
| Motif      | `motifs.ts`, `twins.ts`                                                                           | a drawing in a character's place, laid in by `withMotifs`; in low poly, `low-poly/motifs.ts`                                                                                                                                                                                                                                                                                                                                                        |
| Held       | `types.ts`, `compose.ts`, `draw.ts`                                                               | its list in `Seabed` (a still drawing: `props`), filled by `compose.ts`, put in the page by `draw.ts`. Alive: its poses in `draw.ts` (`Posed`), what leans in a current in its `leaning`, its pace in `life.ts` (`PACE`, `FIRST_POSE`), its list in `livingOf` (`compose.ts`)                                                                                                                                                                       |
| Placed     | `parts.ts`, `scenes.ts`, `reef.ts`, `compose.ts`, `budget.ts`                                     | where it stands: a `Part` of a scene's row; or a new scene, in the kinds `composeSeabed` draws from. Its count, size and chance in `BUDGET`, for both screens; a small thing on the open sand, its share in `trinkets.shares`                                                                                                                                                                                                                       |
| CSS        | `src/styles/seabed.css`                                                                           | only for a class that needs a style of its own: `sb-` and its name, its colours in `light-dark()` for both themes. A tinted cell takes the `sb-tint` rule; a figure needs none                                                                                                                                                                                                                                                                      |
| Tests      | `pieces.test.ts`, `figures/figures.test.ts`, `compose.test.ts`, `twins.test.ts`, `motifs.test.ts` | the piece among every piece, its bounds if it takes a size; a figure's `BOUNDS` (and `INSIDE` if outlined); a model's `BOUNDS` (`low-poly/models.test.ts`), a rock's outline (`landscape.test.ts` of each style), a plant in lit pixels (`relief/plants.test.ts`), a motif's place (`low-poly/motifs.test.ts`); on the sand in `compose.test.ts` (`footed`); a twin counted by `twinsOf` (and `heldBack` if only the budget keeps it in characters) |

| Fails until done                          | Why                                                                                                                                                             |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                       | a chance missing on one screen, a pose kind without its pace, a model's colour with no paint                                                                    |
| `src/tank/seabed/pieces.test.ts`          | the piece not a rectangle, past its bounds, or the same from every seed                                                                                         |
| `src/tank/seabed/figures/figures.test.ts` | a figure without bounds, past them, the same from every seed, poses of other sizes, a pose over the sand, an outline open, a letter uncoloured, sunk too deeply |
| `src/tank/seabed/low-poly/models.test.ts` | a model past its bounds, the same from two seeds or of one size, a pose out of its box or off the sand                                                          |
| `src/tank/seabed/relief/plants.test.ts`   | a plant in lit pixels past its bounds, off the sand, in loose pixels, the same from two seeds                                                                   |
| `src/tank/seabed/compose.test.ts`         | the floor past its budget, a living piece not in `livingOf`, a piece on sloping sand, scenes that overlap, a figure in one colour                               |
| `src/tank/seabed/motifs.test.ts`          | a motif past its character's place, or the same from every seed                                                                                                 |
| `npm run test:visual` (the home's shots)  | the floor at the visual tests' seed: a new draw moves every draw after it, so every home shot changes, not only where the piece shows: look, then update        |

A new kind of sand: a `Shape` in `src/tank/seabed/ground.ts`, added to `SHAPES`; `ground.test.ts` fails if it leaves its rows.

## Add a way in or out

How a fish goes into the water or leaves it ([Ways in and out](design/who-swims.md#ways-in-and-out)). Each way is a plan drawn in `src/tank/world/` with no page, which `src/tank/arrivals.ts` makes into the world's `Launch` or `Exit`. A new way is a new decision: a new ADR beside [ADR 0035](adr/0035-three-ways-into-the-water.md), [ADR 0036](adr/0036-the-page-arrives-from-above-the-water.md) or [ADR 0042](adr/0042-fish-come-and-go-their-ways.md).

| Way                                      | The plan                                                                                                                                                                                                                 | In the world                                                                                                                                                                                                                                                                           | Tests                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Launch: the maker's fish                 | `src/tank/world/ways/launch.ts`: its ranges in `LAUNCH`, its case in `LaunchPlan`, `WAYS`, `planLaunch`                                                                                                                  | `launch` in `arrivals.ts`, to a `Launch` (a plan neither `in` nor `dive` takes the swim-off branch); what the pane does in `LetGo` (`src/tank/maker/let-go.ts`); in `src/tank/world/sim/entering.ts`, its case in `Launch`, where it starts (`launchX`), a way down or up (`diveFrom`) | `launch.test.ts` (names every way), `entering.test.ts`, `seeds.test.ts`, `e2e/tank-maker.spec.ts`         |
| Entry: the first cast, a fish swapped in | `src/tank/world/ways/descent.ts`: its weight in `ENTRY.ways`, its ranges in `ENTRY`, its case in `Entry`, its branch in `planEntries` (a way with none is drawn as another), `drawWay` if a linked fish must not take it | `entryFor` in `arrivals.ts`, to a `Launch` as above; `comesWhole` in `src/tank/world/school/comings.ts`, whether it fades in                                                                                                                                                           | `descent.test.ts`, `school.test.ts`, `seeds.test.ts`, `e2e/tank-descent.spec.ts`, `e2e/tank-swap.spec.ts` |
| Exit: a fish swapped out                 | `src/tank/world/ways/exits.ts`: its weight in `EXIT.ways`, `planExit`                                                                                                                                                    | in `src/tank/world/sim/leaving.ts`, its case in `Exit`, `leaveBy`, and `isOut` past a wall; its motion in `swim.ts` and `place.ts`; the fade in `comings.ts`                                                                                                                           | `exits.test.ts`, `leaving.test.ts`, `seeds.test.ts`, `e2e/tank-swap.spec.ts`                              |

A way under way is the swimmer's own state: `Swimmer.exit` (out) and `Swimmer.dive` (down or up) in `src/tank/world/sim/types.ts`, a case each for a new one. Held still, every way ends at once: `settleWorld` (`src/tank/world/sim/world.ts`) must end the new one too. `seeds.test.ts` goes over every way in and out by hand: add the new one there. Then the table in [Ways in and out](design/who-swims.md#ways-in-and-out).

## Add a weather

What it is: [The weather](design/tank.md#the-weather).

| Where                       | What                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/tank/world/sky/sky.ts` | its name in `Weather`, its weight in each season of `WEATHER` (a draw of 0.5 stays "clouds": the visual tests' sky), its ranges in `SKY`                                                          |
| `src/styles/descent.css`    | the sky's grey and the rays under it, by `data-weather`                                                                                                                                           |
| If something falls          | its kind in `Fall` and its delay (`sky.ts`), how it falls (`MOTION.fall`, `paintFall` in `src/tank/draw/arrival/sky-view.ts`), its look in `LOOKS`                                                |
| If it lands on the water    | how many (`RATE`) and how (`LAND`) in `src/tank/world/sky/surface.ts`; its drawing in each style (`DRAWINGS` in `src/tank/draw/water/surface-view.ts`), its colour in `src/styles/tank/water.css` |
| `docs/design/tank.md`       | its row                                                                                                                                                                                           |

Checks: the types ask for its ranges in `SKY`; `src/tank/world/sky/sky.test.ts`, `src/tank/world/sky/surface.test.ts`, `e2e/tank-weather.spec.ts`.

## Change what passes in the water

What it is: [The water's life](design/tank.md#the-waters-life).

| To change                                            | Where                                                                                                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| how often a current comes, how strong, how long      | `CURRENT` in `src/tank/world/sim/currents.ts`                                                                                                                                                                                        |
| how much something drifts with it                    | a fish: `CARRIES` in the same file; a bubble or a crumb: `carried` in its `KINDS`; a creature that passes by: `drifts` in `OWN` (`src/tank/passers/crossing.ts`); its ink and the murk: `DRIFTS` (`src/tank/passers/draw/clouds.ts`) |
| how much something leans                             | `LEAN` in `src/tank/draw/water/current-view.ts`                                                                                                                                                                                      |
| what it carries                                      | `CARRIED`, and `DRAWINGS` in each style, in `src/tank/draw/water/current-view.ts`                                                                                                                                                    |
| the plankton's hues and sparks                       | `GLOW`, `SPARK` in `src/tank/world/plankton.ts`                                                                                                                                                                                      |
| how many crumbs cloud the water, and its colours     | `RISES` in `src/tank/passers/murk.ts`; `MURK` in `src/tank/passers/draw/ink.ts`                                                                                                                                                      |
| how often they go for crumbs, how fast the crab does | `ANSWERS` in `src/tank/seabed/life/grazing.ts`; `HURRY` in `src/tank/seabed/life/crab.ts`                                                                                                                                            |
| how far a snail or a shrimp goes for them, how fast  | `NOTICES` in `src/tank/seabed/life/crawler.ts`; `CREEPS` in `src/tank/seabed/life/life.ts`                                                                                                                                           |
| a kind of bubble                                     | `KINDS` in `src/tank/world/sim/bubbles.ts`                                                                                                                                                                                           |

Checks: `currents.test.ts`, `bubbles.test.ts` and `swim.test.ts` in `src/tank/world/sim/`, `src/tank/world/plankton.test.ts`, `src/tank/passers/murk.test.ts`, `src/tank/seabed/life/crab.test.ts`, `src/tank/seabed/life/crawler.test.ts`, `src/tank/passers/draw/ink-and-dye.test.ts`, `e2e/tank-water.spec.ts`; the engine's pinned worlds (`src/tank/world/sim/seeds.test.ts`) change: look at the tank, then `-u`.

## Change the night sky

What it is: [ADR 0083](adr/0083-a-night-sky-never-twice-the-same.md).

| To change                                                                        | Where                                                                                                             |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| how many stars and constellations                                                | `SKY` in `src/tank/world/sky/sky.ts`                                                                              |
| how a star looks, how the loose ones gather                                      | `STAR`, `NIGHT` in `src/tank/world/sky/stars.ts`; its drawing in each style: `src/tank/draw/arrival/star-view.ts` |
| the invented constellations, how often a real one comes, how the lines are drawn | `INVENTED`, `REAL_CHANCE`, `DASHES` in `src/tank/world/sky/constellations.ts`                                     |
| how the lines come in                                                            | `LINES` in `src/tank/draw/arrival/constellations-view.ts`                                                         |
| a real constellation's stars or lines                                            | its line in `src/tank/world/sky/star-atlas.ts`, said in its header as a change                                    |

Checks: `src/tank/world/sky/stars.test.ts`, `src/tank/world/sky/constellations.test.ts`, `src/tank/world/sky/star-atlas.test.ts`, `e2e/tank-descent.spec.ts`.

## Add a piece to the sky

What it is: [ADR 0084](adr/0084-the-whole-sky-in-three-styles.md).

| Where                                                   | What                                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/tank/world/sky/sky.ts`                             | when it comes and where, in `planSky`; how large and how clear, in `LOOKS`                       |
| `src/tank/world/sky/sky-shapes.ts`                      | its shape, drawn from ranges, and what it is in characters                                       |
| `src/tank/pixel-art/sky.ts`, `src/tank/low-poly/sky.ts` | the same shape in pixels, its letters tones; in flats                                            |
| `src/tank/draw/arrival/sky-view.ts`                     | its three ways, given to `inStyle`; the size of its characters in `FONT`; how it moves, `MOTION` |
| `src/styles/descent.css`                                | its colour, by the hour and the theme                                                            |
| `docs/adr/0084-the-whole-sky-in-three-styles.md`        | its row                                                                                          |

Checks: `src/tank/world/sky/sky.test.ts`, `src/tank/world/sky/sky-shapes.test.ts`, `src/tank/pixel-art/sky.test.ts`, `src/tank/low-poly/sky.test.ts`, `e2e/tank-descent.spec.ts`.

## Add a style to the owner's fish

His fish draws one of `STYLES` each time it comes ([ADR 0069](adr/0069-the-owner-s-fish-in-several-styles.md)). A style gives a bone to each character of its line; the wave, the half-turns, the card, the list and the picture need nothing more.

1. A file beside `src/tank/draw/king/skeleton.ts` and `src/tank/draw/king/faceted-skeleton.ts`: what draws it, from `random` and the ribs' lengths: a drawing for each character, and the crown's foot.
    - A `Drawing`: flat shapes, each an SVG path in the colour of a part, plain, lighter, darker or thin. Or a `FacetDrawing`: faces in space, which the visit's light paints ([ADR 0075](adr/0075-low-poly.md)).
    - A character is `CELL` units wide and `HIGH` high (`src/tank/draw/king/skeleton.ts`), decimals allowed. The spine crosses the middle of the height at both sides, so it runs on from one character to the next.
    - A shape of the lower jaw says `jaw`: `src/styles/tank/king.css` opens it as it eats. Without one, a meal does not show.
2. Its name as the drawing's `style`, which gives it a class of its own (`glyph-element.ts`): `src/styles/tank/king.css` says there what sets it apart, as `shape-rendering` does for the pixels.
3. `src/tank/draw/king/king.ts`: its entry in `STYLES`.
4. `e2e/tank.ts`: its draw in `KING`, and what only it shows. A style more moves the others' draws too: find each again.
5. `docs/design/who-swims.md`: the owner's fish; `docs/checks.md`: its test file, if it has one.

| Fails until done                  | Why                                                                        |
| --------------------------------- | -------------------------------------------------------------------------- |
| `src/tank/draw/fish/line.test.ts` | the styles come as often as one another, each with its bones and its crown |
| `npm run test:e2e`, his fish      | a draw of `KING` names another style                                       |
| `npm run test:visual`             | the baselines show the draws of before                                     |

## Change what the creatures say

`src/i18n/phrases.ts`: a line is `{ en, fr }`, in the list for all of them (`any`), for one kind, or for a press (`touched`). Add, change or remove as many as you like, one at least in each list: one is drawn at random. A no-break space before `? ! : ;` in French, written `\u00a0`; `npx vitest run src/i18n` says where one is missing.

## Add a creature that passes by

A kind beside the octopus, the shrimp, the jellyfish and the turtle ([ADR 0077](adr/0077-passers-by.md)), in `src/tank/passers/`:

1. Its own file, in `kinds/`: a maker that draws its shape once from ranges named at the top, then returns its parts at any moment (`Creature` in `src/tank/passers/parts.ts`). The same parts at every moment, in the same order, about a hundred and fifty pixels across at most. It answers its stroke, its sway and each posture, and no part jumps.
2. Its name in `Sight` (`src/tank/world/sim/types.ts`), so the fish may look at it, and what their card says then, EN and FR (`tank.doing.looks` in `src/i18n/`); in `habits.ts`, its row: size, speed, stroke, the ways and the edges it likes, postures, three or four reactions true to it.
3. `src/i18n/phrases.ts`: its lines.
4. `kinds/creatures.test.ts` and `draw/dressings.test.ts` hold it to its bounds and its postures in the three styles, once it is in `HABITS`. `tsconfig.world.json` lists its file. `pinned.test.ts` records its drawings once they look right on the page (`-u`).
5. `e2e/tank-passers.spec.ts` and `e2e/clips.spec.ts`: a new kind changes who comes on a given seed, so the seeds they name are to be found again.
6. The tables in [Creatures that pass by](design/who-swims.md#creatures-that-pass-by).

## Add a page or a string

| Change | Files                                                                                                                                                                              | Fails until done                                                                                                                                                         |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| String | `src/i18n/en.ts` and `fr.ts` together; `{{key}}` in the template                                                                                                                   | `npm run typecheck` (French lacks the key); the build (a key with no text)                                                                                               |
| Page   | a template at the root, its entry in `PAGES` (`vite-plugins/pages.ts`), the templates named in [Pages and languages](architecture.md#pages-and-languages); the build input follows | the build (a template without its marks, title or description); `vite-plugins/pages.test.ts` (the sitemap). `e2e/a11y.spec.ts` then checks it in each language and theme |

## Add a theme

1. `src/ui/themes.ts`: its id in `THEMES`, its `--bg` in `THEME_COLORS`, its `--ink` in `THEME_INK`.
2. `src/styles/tokens.css`: its block, with its `color-scheme`, `dark` or `light`. Every `light-dark()` pair (in `tokens.css`, `seabed.css`, `descent.css`) takes its side from it: a new theme shares Midnight's or Daylight's water, sand and sky unless those pairs change.
3. `src/ui/bar.html`: its button; `src/styles/base.css`: its selector.
4. `src/i18n/en.ts` and `fr.ts`: its name under `themes`.
5. `npm run media:cursors`: the tank's cursors in its colours; commit `public/cursors/` and `src/styles/cursors.css`.

Fails until done: `tests/themes.test.ts` (block, button, selector, `--bg`, `--ink`), `scripts/cursors.test.ts` (its cursors), `tests/tokens.test.ts` (its colours), the build (its name, `{{themes.<id>}}` in the bar). `e2e/a11y.spec.ts` and `e2e/visual.spec.ts` take it from `THEMES`: `npm run test:visual:update`, then look at the new shots.

## Add a language

Not supported: the site keeps exactly two languages, with one link to the other ([ADR 0046](adr/0046-two-languages-and-a-binary-switch.md)). A third starts with a new ADR; ADR 0046's Consequences list what it takes beyond a dictionary (the head script and its hash, the bar's switch, plural forms, the name filter, the portfolio's pages). `src/core/lang.test.ts` fails on a third language and points there.
