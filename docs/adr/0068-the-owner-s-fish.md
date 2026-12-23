# ADR 0068: The owner's fish, one of a kind

- Status: Accepted
- Date: 2026-12-23
- Links: supersedes [ADR 0004](0004-moderation.md), partly; [#175](https://github.com/Nexlein/Asciarium/pull/175), [ADR 0012](0012-fish-numbers.md), [ADR 0021](0021-reports-per-block.md), [ADR 0042](0042-fish-come-and-go-their-ways.md), [ADR 0067](0067-the-owner-names-his-fish.md)

## Context

The owner made the first fish, #0. He wants everyone to tell it from the others at a glance, and to meet it in the tank: a rare visitor one is nearly sure to see, not a fixture. Three rules stood in the way:

- The tank draws its fish from the latest `LIST_SIZE`: past that many newer fish, #0 leaves the list and swims no more.
- Enough reports hide any fish, so a few networks could take the owner's out.
- A fish is its line of characters, drawn the same way for all.

## Decision

It is told by its number, `OWNER_NUMBER` in `shared/owner.ts`: numbers are never given twice ([ADR 0012](0012-fish-numbers.md)), so no field, no secret and no route is needed, and no visitor can ask for it.

| Point         | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Its look      | a skeleton drawn from characters, whatever its parts: the tail, a spine with four pairs of ribs, a skull, a glowing eye, the mouth (`src/tank/draw/king.ts`), and a crown; its colours stay its own                                                                                                                                                                                                                                                                                                                                                                       |
| Its dress     | the length of its ribs and its crown are drawn anew each time it comes, from one number the member carries (`Dressed` in `src/tank/world/cast.ts`): the tank, its card, the list and its picture show the same, and no visitor sees the crown another sees. The crown comes from rules, as the seabed does ([ADR 0030](0030-the-decor-is-generated-from-rules.md)), in pixel art, in characters or in both, each as likely, whatever the visit's own mix ([ADR 0032](0032-ascii-and-pixel-art-mixed.md)): `src/tank/draw/crown.ts`. Light glints on its tips now and then |
| Its name      | in gold under it for every visitor, with an "Owner" tag; the tag on its card, in the list, in a search and on its downloaded picture, and said to a screen reader                                                                                                                                                                                                                                                                                                                                                                                                         |
| Its card      | the same card, in gold: its edge, the light around it, a warm glass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Its visits    | it comes 5 to 25 seconds after the page has arrived, stays a minute or two, leaves, comes back later, each time drawn anew (`VISITS` in `src/tank/world/school.ts`), whatever the tank holds: with many fish waiting it comes back sooner than the others, with few it is the rarer one                                                                                                                                                                                                                                                                                   |
| Always there  | where no other fish waits for its place; in a tank held still from the start (the pause stops everything where it is, so one held later keeps the fish it has); when it is the visitor's own; when a link or a search asks for it; while someone holds it                                                                                                                                                                                                                                                                                                                 |
| Its place     | the list always holds it: once `LIST_SIZE` newer fish fill the list, the server adds it at the end, read at most once per `OWNERS_KEPT_MS` in each function instance (`server/routes/fish.ts`): hidden or deleted by him, or its links changed, it may show as it was that long                                                                                                                                                                                                                                                                                           |
| Its reports   | recorded and sent to the owner's queue like any other, but they never hide it, however many (`REPORTS.spared` in `server/rules.ts`): he judges them himself. The question before a report on it promises no hiding, and the legal page says so. A visitor who reports it no longer sees it come back                                                                                                                                                                                                                                                                      |
| Other screens | forced colours draw it in the text's colour, its tag outlined; reduced motion shows it with the others, without an entry, its crown without a glint                                                                                                                                                                                                                                                                                                                                                                                                                       |

Not chosen:

- One crown for good, or a list of finished ones: the first is the same at every visit, the second repeats, and the rest of the tank does neither.
- A flag on the fish in the store: one more field to keep, export and guard, for one fish.
- Always on screen: nothing to wait for, and one place fewer for the visitors' fish.
- Refusing reports on it: the page would tell a reporter their report counts for nothing, and the owner would not hear of it.

## Consequences

- Every drawing of a fish goes through one line (`lineOf` in `src/tank/draw/line.ts`): the tank, the card, the list, the maker and the picture draw the skeleton without knowing whose it is. Another style for it is added there.
- Its bones and crown are drawn twice, in the page (`src/styles/tank/king.css`) and on the picture's canvas (`src/tank/card/king-picture.ts`), from the measures of `king.ts` and `crown.ts`; `src/tank/css-values.test.ts` keeps the style sheet to them.
- Tests that need ordinary fish leave #0 out or start their numbers above it.
- If the owner ever removes #0, nothing replaces it: its number is not given again.
