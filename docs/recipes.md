# Recipes

Small changes, step by step. Each recipe names the files to touch and the checks that fail until it is done.

## Add a shape to a part

A shape in a part's list (a tail, a body, an eye, a size). A list only grows, at its end: a stored fish names its parts by value.

1. `shared/fish.ts`: the shape at the end of its list (`TAILS`, `BODIES`, `EYES`, `SIZES`).
2. `src/i18n/en.ts` and `fr.ts`: its name. Run `npx prettier --write` on both: a long line wraps.
3. `shared/fish.test.ts`: the number of shapes.
4. `docs/design.md`: the two parts tables (shapes, then read as) and the count under them.

Nothing else: the maker, `drawnText` and `tests/fixtures.ts` read the lists.

| Fails until done                    | Why                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `npm run typecheck`                 | the dictionaries lack the name                                         |
| `shared/fish.test.ts`               | the number of shapes                                                   |
| `tests/docs.test.ts`                | the two parts tables and the count                                     |
| `npm run test:visual` (maker shots) | the pane shows one more radio; the tank's fish stay (`e2e/picture.ts`) |

## Add a new part

A part (a fin) with its own list. A stored fish and the backups (`server/store/backup-v1.json`) lack it.

1. `shared/fish.ts`: the list, its type in `FishParts`, its entry in `SHAPES`; in `COLOURED` too if it takes a colour. `readParts` reads it with a default, as `{ fin: DEFAULT, ...fields }` before its check over `SHAPED`.
2. `src/i18n/en.ts` and `fr.ts`: the part's name and each shape's name.
3. `src/tank/maker/maker-fields.ts` (its group in the pane), `drawnText` in `src/tank/words.ts`, `fishSegments` in `shared/fish.ts` (where it is drawn).
4. `tests/fixtures.ts`: the part on each fish; `docs/design.md`: the parts tables and the count.

| Fails until done                    | Why                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `npm run typecheck`                 | `SHAPES`, the words, the maker's groups, `drawnText`, the fixtures     |
| `shared/fish.test.ts`               | the number of shapes; a character that does not turn round cleanly     |
| `tests/docs.test.ts`                | the parts tables and their count                                       |
| `server/store/backup.test.ts`       | the frozen backup lacks the part: read only with its default           |
| `npm run test:visual` (maker shots) | the pane shows one more group; the tank's fish stay (`e2e/picture.ts`) |

## Add a kind of link

A kind of link a fish may carry: Bluesky, Mastodon ([ADR 0033](adr/0033-links-on-a-fish.md)). Its order in `LINKS` is the order the card, the list and the fields show.

1. `shared/links.ts`: an entry in `LINKS`: `read` (what a visitor types, to the value kept or why not; a value kept reads back to itself), `href` (the https address, built from the value) and `shown` (what the card shows beside the kind's name, which `read` takes back).
2. `src/i18n/en.ts` and `fr.ts`: in `links`, its name (`kinds`), a placeholder and the sentence when it is no address of that kind (`notA`).
3. `shared/links.test.ts`: what it takes and refuses, and its entry in the tests that go over every kind.
4. A kind that takes a free address, as a site does: the server's list of link shorteners (`isRefusedLink` in `server/links.ts`) and the field's `autocomplete` (`linkField` in `src/tank/maker/link-fields.ts`) treat the site alone.
5. A kind a visitor may search a fish by, as LinkedIn and GitHub ([ADR 0043](adr/0043-search-by-link.md)): `KINDS`, `readSearch` (a text both sites take is a bare name: a third site makes that rule a choice) and `finds` in `shared/search.ts`, the same match in the Lua script `SEARCH` (`server/store/redis.ts`), a case in the store contract (`server/store/contract.ts`), and the search's words in `src/i18n` (`searchLabel`, `searchNotLink`).
6. `docs/adr/0033-links-on-a-fish.md` and `docs/api.md`: the kinds named; the legal notice, if it names them (the owner signs it off).

To drop a kind, take its entry and words out: a stored fish's link of that kind is skipped as it is read (`readLinks`), so no fish breaks.

| Fails until done                    | Why                                                             |
| ----------------------------------- | --------------------------------------------------------------- |
| `npm run typecheck`                 | the words lack the kind, or the tests' records of every kind do |
| `shared/links.test.ts`              | its reads, address and what it shows                            |
| `npm run test:visual` (maker shots) | the maker shows one more field                                  |

## Retune a limit

1. Change the constant: `server/rules.ts` (limits, reports, caches), `shared/api.ts` (waits the page and the server share), `src/tank/*.ts` (the page's own).
2. Docs name the constant: search `docs/` for the old value, where a sentence keeps the number beside the name.
3. An ADR that states the number: a changed decision gets a new ADR ([ADR 0000](adr/0000-record-decisions.md), [ADR 0016](adr/0016-errata-in-accepted-adrs.md)); the owner decides.

Fails until done: a unit test that pins the number (`server/limits.test.ts` counts `LIMITS.tankPerDay` out); `npm run test:redis` when a window changes.

## Add a piece to the seabed

A piece of the floor, still or alive ([The seabed](design.md#the-seabed)).

1. In characters, for the landscape: `src/tank/seabed/pieces.ts`, a function that draws it from `random` and a `size` from 0 to 1 (the characters of its poses, if it has some, beside it), the ranges and looks it is drawn within named at the top of the file (`SHAPES`, `LOOKS`), each cell with its classes; `tint` on the cells that take the piece's own hue. Built from rules, its characters from the families in `src/tank/world/glyphs.ts` (a new character joins a family there), never picked from a few finished shapes ([ADR 0030](adr/0030-the-decor-is-generated-from-rules.md)).
   A small creature, in pixels ([ADR 0029](adr/0029-small-creatures-are-pixel-art.md)): a generator in `src/tank/seabed/figures.ts` that draws a `Figure` (`pixels.ts`) from `random` and its ranges, named in `SHAPES`, never a drawing ([ADR 0045](adr/0045-pixel-creatures-from-rules.md)): its poses from the same drawn sizes, framed together (`framed`) so they stay the same size and stand on their foot row; its dyes (the tones its letters take and the hues they are drawn in) and fixed colours, the way it faces, and how deep it may sink if it lies still (`sinks`, less than half).
   Either way, by chance ([ADR 0032](adr/0032-ascii-and-pixel-art-mixed.md)): its styles drawn in `scenes.ts` with `lay.style` (a coral: `mixes` or `figure` in its `Coral` entry), its pixel twin from the same shape and hue (`src/tank/seabed/twins.ts`), or a motif in a character's place (`src/tank/seabed/motifs.ts`, `withMotifs`); what it draws held in its `Seabed` list (`compose.ts`) and put in the page by `draw.ts`; its row in ADR 0032's table.
2. `src/styles/seabed.css`: a rule for each new class, `sb-` before its name, in both themes (`light-dark()`). A figure needs none.
3. `src/tank/seabed/scenes.ts`: where it stands, in a scene (a `Part` of a row laid side by side, which measures the scene); or a new scene, in the kinds `composeSeabed` draws from (`compose.ts`). Its count, size and chance in `budget.ts`, for both screens; a new small thing on the open sand, its share in `trinkets.shares`.
4. Alive: its poses in `draw.ts` (`Posed`), its pace in `life.ts` (`PACE`, `FIRST_POSE`), and its list in `Seabed` (`types.ts`) and `livingOf` (`compose.ts`), so the budget counts it among what moves: `compose.test.ts` fails until it is there.
5. `src/tank/seabed/pieces.test.ts`: the piece among every piece, and its bounds if it takes a size; a figure's bounds and silhouette in `figures.test.ts` (`BOUNDS`, and `INSIDE` if it is outlined), and in what stands on the sand in `compose.test.ts` (`footed`). A twin: its shape in `twins.test.ts`, or a motif in the list of `motifs.test.ts`; in `compose.test.ts`, counted by `twinsOf` (and by `heldBack` if only the budget leaves it in characters), and among the twins drawn in each of their styles.

| Fails until done                         | Why                                                                                                                                                             |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                      | a chance missing on one screen, a pose kind without its pace                                                                                                    |
| `src/tank/seabed/pieces.test.ts`         | the piece not a rectangle, past its bounds, or the same from every seed                                                                                         |
| `src/tank/seabed/figures.test.ts`        | a figure without bounds, past them, the same from every seed, poses of other sizes, a pose over the sand, an outline open, a letter uncoloured, sunk too deeply |
| `src/tank/seabed/compose.test.ts`        | the floor past its budget, a piece on sloping sand, scenes that overlap, a figure in one colour                                                                 |
| `src/tank/seabed/motifs.test.ts`         | a motif past its character's place, or the same from every seed                                                                                                 |
| `npm run test:visual` (the home's shots) | the floor at the visual tests' seed: a new draw moves every draw after it, so every home shot changes, not only where the piece shows: look, then update        |

A new kind of sand: a `Shape` in `src/tank/seabed/ground.ts`, added to `SHAPES`; `ground.test.ts` fails if it leaves its rows.

## Add a page or a language string

| Change | Files                                                                                                                                                                              | Fails until done                                                                                                                                                         |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| String | `src/i18n/en.ts` and `fr.ts` together; `{{key}}` in the template                                                                                                                   | `npm run typecheck` (French lacks the key); the build (a key with no text)                                                                                               |
| Page   | a template at the root, its entry in `PAGES` (`vite-plugins/pages.ts`), the templates named in [Pages and languages](architecture.md#pages-and-languages); the build input follows | the build (a template without its marks, title or description); `vite-plugins/pages.test.ts` (the sitemap). `e2e/a11y.spec.ts` then checks it in each language and theme |

## Add a theme

1. `src/ui/themes.ts`: its id in `THEMES`, its `--bg` in `THEME_COLORS`, its `--ink` in `THEME_INK`.
2. `src/styles/tokens.css`: its block; `src/ui/bar.html`: its button; `src/styles/base.css`: its selector.
3. `src/i18n/en.ts` and `fr.ts`: its name under `themes`.
4. `npm run media:cursors`: the tank's cursors in its colours; commit `public/cursors/` and `src/styles/cursors.css`.

Fails until done: `tests/themes.test.ts` (block, button, selector, `--bg`, `--ink`), `scripts/cursors.test.ts` (its cursors), `tests/tokens.test.ts` (its colours), the build (its name, `{{themes.<id>}}` in the bar). `e2e/a11y.spec.ts` and `e2e/visual.spec.ts` take it from `THEMES`: `npm run test:visual:update`, then look at the new shots.
