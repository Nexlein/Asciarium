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

| A part's colour | Stored as                                   | Drawn as                                                     |
| --------------- | ------------------------------------------- | ------------------------------------------------------------ |
| a hue           | whole degrees on the colour wheel, 0 to 359 | `oklch(L C hue)`, with the theme's `--fish-l` and `--fish-c` |
| the text colour | `"ink"`                                     | the theme's `--ink`                                          |

- Every hue stays in sRGB and reads at WCAG AA (4.5:1) on the page, a card and a raised card, in both themes: `tests/tokens.test.ts` checks all 360.
- Any hue, not any colour: a free lightness would hide some fish in one theme, a dark blue on Midnight, a pale yellow on Daylight.
- `--signal` marks activity around a fish, your own and the newest one, never as its colour.
- A fish is never told apart by its colour alone: its name and its number do that ([ADR 0010](adr/0010-accessibility-and-motion.md)).
- Far fish are hazed into the water, below AA on purpose: depth, not information. Their name and number read at AA on the card and in the list.
- The bar floats on the water: its quiet text takes `--on-water`, a step nearer the ink than `--muted`, so it reads at AA over the water's top, two rays that cross and the vignette (`tests/tokens.test.ts`).

## How a fish swims

`src/tank/sim.ts` moves every fish, bubble and ripple in whole steps (`STEP`), without the page; the page only draws them.

```mermaid
stateDiagram-v2
    accTitle: A fish's states
    accDescr: A fish cruises along its lane, bobbing. At a wall, or now and then, it turns: it slows down, turns round at a standstill and speeds up again, then cruises. A tap close by that it faces turns it round at once; a tap behind it cancels a turn not yet half way. Either way it darts off. Hovered, tapped or focused, it is held: it stops in either state and goes on from there once released.
    [*] --> cruise
    cruise --> turn: a wall, now and then, a tap it faces
    turn --> cruise: TURN_TIME, or a tap behind it before half way
    note right of turn: Held (hover, tap, focus), a fish stops in either state, and goes on from there once released
```

| Moves                 | How                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| A fish                | along its lane, bobbing; far fish slower than near ones (`DEPTH_SPEED`). A new one takes the emptiest lane |
| A tap on the water    | a ring of light, and the fish close by dart away from it (`DASH_TIME`)                                     |
| The pointer           | rings of light where it passes; the fish ignore it, so a hover can reach them                              |
| A bubble              | `.` `°` `o` `O` as it rises, `*` as it pops at the surface. `MAX_BUBBLES` at most; the newest fish's fit   |
| Who swims (`cast.ts`) | your fish and the newest always; the others drawn from the latest fish, one swapped now and then           |

## The tank's look

The window is the glass: the tank fills it, seen at night, lit from the surface. `index.html` writes the decor at build time, so the page shows it without JavaScript; `src/tank/` sets it moving.

![The tank in Midnight: deep blue water, rays from the surface, fish of many colours over the sand](../e2e/visual.spec.ts-snapshots/home-en-midnight-wide.png)

![The tank in Daylight: pale sky water, the same fish and decor in darker inks](../e2e/visual.spec.ts-snapshots/home-en-daylight-wide.png)

```mermaid
flowchart LR
    accTitle: The tank's layers, back to front
    accDescr: Back to front: the water and its rays, the light field, the far plane, the middle plane, the floor, the near plane, the front plane, then the surface, the vignette and the words on the glass. The planes drift against the mouse, the front one most.
    water["water, rays"] --> light["light field"] --> far["far plane"] --> mid["middle plane"] --> floor["floor"] --> near["near plane"] --> front["front plane"] --> glass["surface, vignette, words"]
```

| Layer        | Shows                                                                                                  | Moves                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Water        | a gradient: Midnight deep water lit in `--cold`, Daylight sky water (`--water-*` in `tokens.css`)      |                                                                                                                          |
| Rays         | five soft beams from the surface                                                                       | sway and brighten, each at its own pace (`decor.ts`)                                                                     |
| Light field  | `.` `·` `:` on a canvas, where three slow waves cancel out, and rings where the pointer passes or taps | redrawn several times a second (`LIGHT_EVERY` in `tank.ts`)                                                              |
| Far plane    | two hazed kelp stalks                                                                                  | drifts least                                                                                                             |
| Middle plane | marine snow                                                                                            | falls                                                                                                                    |
| Floor        | dunes, two rocks, four anemones, nine kelp stalks                                                      | kelp leans, tentacles sway (`decor.ts`)                                                                                  |
| Near plane   | bubbles from the anemones, one to three at a time                                                      | rise, grow, pop at the surface, or at the foot of the bar's controls when they rise beneath them (`sim.ts`, `render.ts`) |
| Front plane  | two dark kelp stalks out of focus, big snow                                                            | drifts most                                                                                                              |
| Surface      | a line of waves                                                                                        | drifts by one wave, over and over (`decor.ts`)                                                                           |
| Vignette     | the corners darker, the glass's edge                                                                   |                                                                                                                          |

The planes drift against the mouse, each by its share (`DRIFT` in `src/tank/parallax.ts`).

| When                           | The tank                                                                                                                                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No JavaScript                  | the decor, still; no light field, snow or bubbles ([as it shows](../e2e/visual.spec.ts-snapshots/no-js-en-dark-wide.png))                                                                                                                                                            |
| Reduced motion                 | the decor still, the light field drawn once; no snow or bubbles                                                                                                                                                                                                                      |
| The pause                      | everything stops where it is, and goes on from there                                                                                                                                                                                                                                 |
| Off screen, or the page hidden | the loop stops: no bubbles, light or parallax until it shows again                                                                                                                                                                                                                   |
| A phone                        | `PHONE` in `screen.ts`: two rays, one rock, two anemones, three kelp stalks on the floor and none far, less snow (`SNOW` in `decor.ts`); the light field's canvas at fewer pixels (`light.ts`)                                                                                       |
| A theme picked                 | the light field takes the new colour at once                                                                                                                                                                                                                                         |
| A short window                 | the tank keeps a `min-height` (`.tank` in `src/styles/tank.css`), room for the list of fish or the maker under the words: on a phone on its side, or the smallest upright, the floor is a short scroll away. The fish swim in less room, clear of the bar and the floor all the same |
| Larger text                    | the bar grows, on two rows if it must: the words and the card keep under it, as tall as `src/tank/tank.ts` measures it. Larger text or wider spacing (WCAG 1.4.12) makes the tank taller: it keeps room under the words for a pane, and scrolls to the floor                         |

## Fish on the page

The tank asks `GET /api/fish` and `GET /api/me` together (`src/tank/data.ts`), then puts the cast in the world (`src/tank/school.ts`) and draws each fish as a line of text (`src/tank/render.ts`). A visitor with no fish makes one in the page ([Making a fish](#making-a-fish)).

| What               | How                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How many           | `CAST_SIZE` (`src/tank/school.ts`), fewer on a phone, as the page opens: your fish and the newest always, the others drawn from the latest `LIST_SIZE` (`server/rules.ts`)                                                                                                                                                                                                                                                                                        |
| Sizes, far to near | `FISH_SIZE` in `src/tank/render.ts`, smaller on a phone, never under the floor of [ADR 0010](adr/0010-accessibility-and-motion.md). Far fish are hazed into the water                                                                                                                                                                                                                                                                                             |
| Your fish          | its name under it, in `--signal`, moved along by a side of the tank to stay inside it however long (`nameShift` in `src/tank/render.ts`), measured again once a font comes in; while reports hide it, still shown to you alone, marked "Hidden" ("Masqué") and said under the count: "Your fish is hidden while it is checked." ("Votre poisson est masqué le temps d'une vérification."); once removed, "Your fish was removed." ("Votre poisson a été retiré.") |
| Names              | Schibsted Grotesk (`--font-sans`); its Latin Extended file loads only for a name that needs it (`src/styles/tokens.css`). It has no Vietnamese letters (ễ, ị, ư, ợ), which pass the name check ([ADR 0004](adr/0004-moderation.md)): the system's font draws those, in the same name                                                                                                                                                                              |
| The newest         | blows a stream of `--signal` bubbles. Your fish, when it is newer than the list the edge keeps (`LIST_CACHE` in `server/rules.ts`), unless reports hide it                                                                                                                                                                                                                                                                                                        |
| Swaps              | now and then (`SWAP_WAIT` in `src/tank/school.ts`), one fish fades out as another fades in, on the same plane; never yours, the newest or the one held, and none while the list is open. A fish reported, once swapped out, and one gone (a report answered 404) do not come back this visit. A swap under way when the tank is held still ends at once                                                                                                           |
| The count          | under the words: "24 fish" ("24 poissons"); "No fish yet." when the tank is empty, and a line when the list cannot be had, or takes over `API_WAIT` (`src/tank/data.ts`): it is asked again after `RETRY_WAIT`, `RETRIES` times (`src/tank/keep-loading.ts`), and whenever the network comes back. A status line: screen readers hear it when it changes                                                                                                          |
| Screen readers     | the tank is one described image: "24 fish swim in the tank, including Nemo, Ada and Bubbles." (up to `NAMED` in `src/tank/words.ts`: "3 fish swim in the tank: Nemo, Ada and Bubbles.")                                                                                                                                                                                                                                                                           |
| Still              | under reduced motion or the pause, the fish are drawn once where they start, or stop where they are                                                                                                                                                                                                                                                                                                                                                               |
| A bad answer       | a fish whose shape is off is left out (`readFish` in `shared/fish.ts`); without "my fish", the tank swims all the same                                                                                                                                                                                                                                                                                                                                            |

## The card

A fish looked at stops and shows its card beside it (`src/tank/card.ts`): a pane of frosted glass. The first picture under [The list](#the-list) shows one.

| What           | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows          | the fish, big, on a glow of its body's colour; its name and number; the day it was made and its days in the tank; its marks, in `--signal`                                                                                                                                                                                                                                                                                                                                 |
| Opens          | a mouse over a fish, or a tap with a finger or a pen on it or close by (`FINGER_REACH`), the nearest one, never a swipe (`src/tank/pointer.ts`): the fish stops and glows in its body's colour                                                                                                                                                                                                                                                                             |
| Closes         | the mouse leaves the fish and the card, which it may cross to and rest on (`LEAVE_WAIT` after leaving them, in `src/tank/pointer.ts`); Escape, the mouse left where it is, and the fish waits for the mouse to leave it before it shows again ([WCAG 1.4.13](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)); or another tap, on it or on the water: the fish swims on; a tap on the card keeps it. A fish swapped out takes its card with it |
| Where          | to the right of the fish, else to its left, level with it; on a phone, under it or over it. Below the bar, in the tank, following the drift, clear of the words so their buttons stay within reach; with the list or the maker open, of that pane too ([The list](#the-list)). Out of sight while no place is clear                                                                                                                                                        |
| The date       | the day it was made, in the visitor's time zone, as digits: `2026-12-03`                                                                                                                                                                                                                                                                                                                                                                                                   |
| The number     | `#15`; in French `n° 15`, a no-break space between, since French screen readers read "#" as "dièse" ([ADR 0019](adr/0019-list-in-words.md))                                                                                                                                                                                                                                                                                                                                |
| Days           | in the tank, by the calendar so they agree with the date: "3 d" ("3 j", a no-break space between); 0 on its first day                                                                                                                                                                                                                                                                                                                                                      |
| Marks          | "Your fish" ("Votre poisson"), "Newest" ("Dernier arrivé"); then, quieter, "Hidden" ("Masqué") on your fish while reports hide it                                                                                                                                                                                                                                                                                                                                          |
| Motion         | it comes in tipped back, then turns toward the mouse with a sheen sliding across; under reduced motion it shows at once, flat, and one the mouse turned before stands straight                                                                                                                                                                                                                                                                                             |
| Screen readers | the card is hidden from them: the list of fish reads them the same facts ([The list](#the-list))                                                                                                                                                                                                                                                                                                                                                                           |

## The list

A button under the count, "List of fish" ("Liste des poissons"), opens the list of every fish swimming (`src/tank/list.ts`), on a pane of the same glass as the card. It is the tank for the keyboard and screen readers ([ADR 0010](adr/0010-accessibility-and-motion.md)), and for anyone who would rather read than chase a fish.

![The list open in Midnight: Fish 18, the visitor's own, first; Fish 23 chosen, its card beside the list; the question "Report Fish 23? This fish will be checked." with Report and Cancel](../e2e/visual.spec.ts-snapshots/list-en-midnight-wide.png)

![The same on a phone, in French and Daylight: the list takes the width, and no card shows](../e2e/visual.spec.ts-snapshots/list-fr-daylight-phone.png)

| What           | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows          | once the fish are in; not without JavaScript, nor when the tank is empty or the list cannot be had                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Order          | your fish first, then the newest first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A row          | the fish, drawn small, hidden from screen readers; its name and number; its date and days in words, "6 December 2026", "3 days in the tank", the words it is read with ([ADR 0019](adr/0019-list-in-words.md)); its marks, as on its card                                                                                                                                                                                                                                                                                                                                                                                                           |
| Choosing       | opening chooses the first row; the arrows, Home, End and a name's first letters move the choice; a click or a tap chooses. The fish chosen stops, glows and shows its card; its row is raised and ringed in `--muted`, which stands out at 3:1 once the focus is elsewhere                                                                                                                                                                                                                                                                                                                                                                          |
| A mouse        | over a row, it looks at that row's fish; off the list, back at the one chosen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| The card       | keeps clear of the words and the list: beside its fish, else beside the list, level with it; on a phone, none, and the fish still glows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Room           | the pane keeps within the room the tank leaves under the words: its rows give way and scroll, its foot stays whole                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Reporting      | its foot (`src/tank/report.ts`), while your fish swims: "Report this fish" ("Signaler ce poisson") for the fish chosen, off on yours and on one already reported, yet still in the Tab order. It asks again, "Report Nemo? This fish will be checked." ("Signaler Nemo ? Ce poisson sera vérifié."), with Report and Cancel; Escape cancels. Then `POST /api/report`, Report waiting, off, until it answers ([API](api.md#reporting))                                                                                                                                                                                                               |
| After a report | "Thank you, Nemo has been reported." ("Merci, le poisson Nemo a bien été signalé."), and the row and the card say "Reported" ("Signalé") for the visit; else too many reports from your network today, the fish already gone, which leaves the tank and the list, or the report not sent. Said once the focus is back on the row, unless the visitor put it elsewhere meanwhile, and gone when the question is asked again. If your fish was hidden or removed meanwhile, the line under the count says so, the foot goes, and your fish is marked "Hidden" or leaves the tank, at once; if the API no longer knows it, the report is said not sent |
| Closes         | the button again, or Escape with the focus anywhere, once a card the mouse brought is put away; from inside the list it takes the focus back to the button: the fish swims on                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Swaps          | none while the list is open, so every row stays true, and the next one at least `SWAP_WAIT.min` after it closes. Your new fish comes all the same ([making a fish](#making-a-fish)): the rows follow at once, the choice and the focus kept                                                                                                                                                                                                                                                                                                                                                                                                         |
| Screen readers | one stop for Tab; each row read as one line: "Nemo, #12, 3 December 2026, 3 days in the tank, Your fish" ("Nemo, n° 12, 3 décembre 2026, 3 jours dans l'aquarium, Votre poisson"); one "day", and in French "0 jour" and "1 jour", and the first of the month "1er"; then its states, "Hidden", "Reported". The question is a group named by it; what became of a report, and where your fish stands, are status lines, read when they change                                                                                                                                                                                                       |
| Motion         | the pane slides in and the chevron turns over; under reduced motion, both at once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Making a fish

A button beside the count, "Make your fish" ("Créer mon poisson"), opens the maker while this browser has no fish (`src/tank/maker.ts`, [ADR 0022](adr/0022-make-a-fish-in-the-page.md)): a pane of the list's glass, in the list's place, so the tank stays in sight.

![The maker open in Midnight: the fish >=###*> with its name Bulle on top, beside Surprise me; the name field with 5/16; the tail's six shapes, the fourth chosen, and its colour slider on cyan with No colour; the body's shapes under them, the rest a scroll away; Add to the tank and Cancel at the foot](../e2e/visual.spec.ts-snapshots/maker-en-midnight-wide.png)

![The same on a phone, in French and Daylight: the pane takes the width, and Sans couleur goes under its slider](../e2e/visual.spec.ts-snapshots/maker-fr-daylight-phone.png)

```mermaid
sequenceDiagram
    accTitle: Making a fish in the page
    accDescr: The visitor opens the maker, which asks for a form token at once. The visitor names and shapes the fish and adds it. The page checks the name with the server's rules, waits until the token is 3 seconds old, and posts the fish. On 201 the tank takes the fish at once, the maker goes, and the focus moves to the list's button. A refused name is said under the field; any other refusal in the pane, which stays open; a refusal once the pane was closed, under the count too.
    actor visitor as Visitor
    participant maker as Maker, src/tank/maker.ts
    participant data as src/tank/data.ts
    participant api as API
    participant tank as Tank, src/tank/tank.ts
    visitor->>maker: Make your fish
    maker->>data: prepare()
    data->>api: GET /api/form-token
    visitor->>maker: a name, shapes, hues, Add to the tank
    Note over maker: the name checked with shared/name.ts
    maker->>data: send(the fish)
    Note over data: waits until the token is 3 s old
    data->>api: POST /api/fish
    api-->>data: 201, the fish
    data-->>maker: made
    maker->>tank: made(the fish)
    Note over tank: the maker ends, the fish swims first,<br/>the count and the list follow
```

| What             | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shows            | once the fish are in, also in an empty tank, while `/api/me` says this browser has none; not without JavaScript                                                                                                                                                                                                                                                                                                                                                                         |
| One pane         | opening the maker closes the list, and the list the maker; what was chosen stays until the page is left                                                                                                                                                                                                                                                                                                                                                                                 |
| Room             | the pane keeps within the room the tank leaves under the words: the fish and Surprise me on top, and the buttons at the foot, stay; the fields between scroll                                                                                                                                                                                                                                                                                                                           |
| Starts           | from a fish drawn at random, every shape and a hue per part, and no name; "Surprise me" ("Au hasard") draws another                                                                                                                                                                                                                                                                                                                                                                     |
| The fish         | drawn on top as it will swim, its name under it in `--signal`, as the tank shows yours; hidden from screen readers, which read each choice instead                                                                                                                                                                                                                                                                                                                                      |
| The name         | the count "5/16", counted as the server will (`normalName` in `shared/name.ts`), 64 characters typed at most; why the rules refuse it, under the field, once the field is left with words in it or the fish is sent, then as it is typed, read by screen readers as it changes: "Give your fish a name.", "16 characters at most.", "Letters, digits, spaces, ' _ and - only.", "The name needs a letter." (in French, "Donnez un nom à votre poisson." and so on)                      |
| Shapes           | native radios, a group per part, the characters shown and the shape read by its name in words                                                                                                                                                                                                                                                                                                                                                                                           |
| Colours          | per part, a slider from 0 to 359 on a track of the hues as the theme draws them, read as a colour and a number, "red, 25" ("rouge, 25"); "No colour" ("Sans couleur") takes the theme's ink ([ADR 0014](adr/0014-a-free-hue-per-part.md)). In forced colours, the system's own slider                                                                                                                                                                                                   |
| Adding           | "Add to the tank" ("Ajouter à l'aquarium") or Enter in the name, never on a shape, a hue or its box: the name checked first, then the fish sent once its form token is 3 seconds old ([API](api.md#making-a-fish)); the button keeps the focus, off, while it goes, and a second press does nothing                                                                                                                                                                                     |
| Made             | the pane and its button go for good. The fish swims at once, first and the newest, on the middle plane; in a full tank one fish fades out as it fades in, never the one held; held still, it shows whole. The count and the list follow, its rows at once if it is open, the line under the count says "Your fish Bulle swims in the tank." ("Votre poisson Bulle nage dans l'aquarium."), and the focus goes to the list's button, unless the visitor put it elsewhere meanwhile       |
| Closed meanwhile | a fish sent goes on: Cancel or Escape only close the pane, and the focus stays where the visitor puts it. Made, it swims as above; refused, the line under the count says why, "Your fish was not added. Choose another name." ("Votre poisson n'a pas été ajouté. Choisissez un autre nom.") for a name, and so does the pane once opened again, which clears that line                                                                                                                |
| Refused          | a name the server refuses: "Choose another name." ("Choisissez un autre nom.") under the field, which takes the focus. Too many new fish from the network, the tank full for the day, or any other failure: a line in the pane, which stays open, and a new form token asked at once, so trying again waits for nothing. A fish made meanwhile in another tab: the page asks `/api/me` again and takes it as yours, as if made here. A fish the owner removed: "Your fish was removed." |
| Keyboard         | opening puts the focus in the name; Tab goes from group to group, the arrows choose in one. Escape or Cancel close it: from inside, back to its button; Escape from elsewhere leaves the focus where it is. Escape waits for a card the mouse brought, and for a letter being composed                                                                                                                                                                                                  |
| The pointer      | a click in the pane never takes a fish behind it; a card keeps clear of the pane                                                                                                                                                                                                                                                                                                                                                                                                        |
| Swaps            | go on while it is open: the pane is not in the water                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Motion           | the pane slides in, as the list does; under reduced motion, at once                                                                                                                                                                                                                                                                                                                                                                                                                     |

| Part | Shapes                        | Read as                                                                                                                                                        |
| ---- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tail | `><` `}<` `]<` `>=` `>-` `>>` | Forked, Curly, Square, Lined, Thin, Double (Fourchue, Bouclée, Carrée, Rayée, Fine, Double)                                                                    |
| Body | `(` `{` `[` `#` `=` `~`       | Round, Curly, Square, Scaly, Striped, Wavy (Rond, Bouclé, Carré, Écailleux, Rayé, Ondulé)                                                                      |
| Eye  | `°` `o` `O` `*` `@` `x`       | Small, Round, Big, Star, Spiral, Cross (Petit, Rond, Grand, Étoile, Spirale, Croix)                                                                            |
| Size | `2` `3` `4`                   | Short, Medium, Long (Court, Moyen, Long)                                                                                                                       |
| Hue  | 0 to 359                      | by bands of the oklch circle (`HUE_NAMES` in `src/tank/words.ts`): red from 10, then orange, yellow, green, cyan, blue, purple, and pink from 335 and below 10 |
