# ADR 0022: A fish is made in a pane under the words, and joins the tank at once

- Status: Superseded by [ADR 0034](0034-make-a-fish-on-the-fish.md), partly: the colours; and by [ADR 0035](0035-three-ways-into-the-water.md), partly: how the fish made joins the tank
- Date: 2026-12-08
- Links: [#52](https://github.com/Nexlein/Asciarium/pull/52) (the data), [#53](https://github.com/Nexlein/Asciarium/pull/53) (the pane), [ADR 0003](0003-one-fish-per-browser-signed-cookie.md), [ADR 0007](0007-no-captcha.md), [ADR 0014](0014-a-free-hue-per-part.md), [ADR 0018](0018-tank-engine.md)

## Context

Step 3 puts the making of a fish in the page. The API already takes one (`POST /api/fish`, after a form token from `GET /api/form-token`), so the open questions were the page's:

- Where the form sits. The tank fills the screen, and the list of fish already opens a glass pane under the words.
- How the controls read. A part like `>=` is two symbols to a screen reader, and a hue is a number.
- When to send. A token is valid from 3 seconds to 30 minutes after the server made it, and a create refused by a limit has spent it (`shared/api.ts`).
- How the new fish shows. The edge keeps the list of fish up to a minute (`LIST_CACHE` in `server/rules.ts`), so asking for it again right after would miss the new fish.

## Decision

| Point           | Choice                                                                                                                                                                                                                                                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where           | a glass pane under the words, in the list's place: opening one closes the other. Not a modal dialog, which would hide the tank                                                                                                                                                                                                                                                   |
| Who             | the button shows only when `/api/me` says `none`, in an empty tank too                                                                                                                                                                                                                                                                                                           |
| Start           | a fish drawn at random, its name empty: the preview is never blank, and the tank stays varied                                                                                                                                                                                                                                                                                    |
| Shapes and size | native radio groups, the glyph shown and a name in words for screen readers                                                                                                                                                                                                                                                                                                      |
| Colours         | a range from 0 to 359 per part, on a track of explicit oklch stops (a gradient takes an interpolation method from Firefox 127, [web.dev](https://web.dev/blog/web-platform-06-2024), and the floor is 115), read as a colour name and the number; a "No colour" box per part for the theme's ink ([ADR 0014](0014-a-free-hue-per-part.md))                                       |
| Name            | checked with the server's rules (`checkName`) once the field is left or the fish sent, then as typed; counted after the same normalisation (`normalName`, `shared/name.ts`); the word list stays on the server                                                                                                                                                                   |
| Token           | asked when the pane opens; the fish is sent no sooner than 3 seconds after the token came, on the page's clock, the token never read; used up to 25 minutes; a new one after any answer but a refused name, which the server checks before it spends one. A refused token is asked again and the fish sent once more, unseen (`createFishSender` in `src/tank/client/client.ts`) |
| After 201       | the fish joins the tank at once, first, as the visitor's and the newest (`arrival` in `src/tank/world/school/cast.ts`, `School.arrive`); no new `GET /api/fish`                                                                                                                                                                                                                  |
| `has-fish`      | another tab made one: the fish the 409 names, swimming or hidden, joins as the visitor's                                                                                                                                                                                                                                                                                         |

## Consequences

- No fish is made without JavaScript: the button, like the list's, is not there.
- The controls are built from `shared/fish.ts`'s lists, so a new part needs its name in words in both languages, or the build fails.
- Other visitors see the new fish within a minute, when the edge asks again; its maker sees it at once.
- A full cast makes room: a fish other than the newest and the held one fades out as the new one fades in.
- Revisit if the parts' lists grow past what a row of radios holds on a phone.

## Errata

- 2026-12-08, Decision, Name: "checked with the server's rules as typed" → "checked with the server's rules once the field is left or the fish sent, then as typed", as the step's plan decided it: a refusal said at each key is noise
- 2026-12-08, Decision, `has-fish`: "`/api/me` is asked again, and the fish it names joins" → "the fish the 409 names, swimming or hidden, joins", as the API's answer now carries the fish's status: no request more, and no second answer that could say none
- 2026-12-08, Links: "[ADR 0003](0003-one-fish-per-browser-signed-cookie.md), …" → "[#52](https://github.com/Nexlein/Asciarium/pull/52) (the data), [#53](https://github.com/Nexlein/Asciarium/pull/53) (the pane), [ADR 0003](0003-one-fish-per-browser-signed-cookie.md), …": the pull requests that made it
- 2026-12-15, Decision, Token and After 201: `src/tank/data.ts`, `src/tank/cast.ts` → `src/tank/client.ts`, `src/tank/world/cast.ts`, src/tank/ sorted into folders by job, data.ts renamed client.ts ([#118](https://github.com/Nexlein/Asciarium/pull/118))
- 2027-01-02, Decision: `src/tank/client.ts`, `src/tank/world/cast.ts` → `src/tank/client/client.ts`, `src/tank/world/school/cast.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
