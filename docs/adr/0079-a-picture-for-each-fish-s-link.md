# ADR 0079: A picture for each fish's link

- Status: Accepted
- Date: 2026-12-27
- Links: supersedes [ADR 0073](0073-share-the-fish-just-made.md) and [ADR 0078](0078-a-page-of-its-own-for-each-fish.md), partly; [ADR 0037](0037-download-a-fish-as-a-picture.md), [ADR 0068](0068-the-owner-s-fish.md), [ADR 0020](0020-command-budget-per-network.md)

## Context

A fish's page has its own title ([ADR 0078](0078-a-page-of-its-own-for-each-fish.md)), but a link to it still showed the site's picture. A network reads the picture from an address, without running the page's script, so the browser cannot draw it. From two mockups the owner chose the fish big on the tank's water with the site's name above it, and the site's own picture for a fish hidden or removed (2026-12-27).

## Decision

| Point                         | Choice                                                                                                                                                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The address                   | `/fish/42.png`, `/fr/fish/42.png`: the page's, with `.png`. The same function answers, from the same answer of the API: one rule for who swims, one count per network, about a minute at the edge                                         |
| The look                      | Midnight only: a network shows one picture to everyone. The fish in its colours on a glow, its name and number, the day it came, bubbles placed by its number, so a fish's picture is always the same                                     |
| Drawn by                      | the function, in plain TypeScript (`server/picture/draw.ts`): it stamps characters from two sheets on a picture of the water, then writes the PNG with Node's zlib. About 30 ms on a desktop PC, about 60 KB, 130 KB for the owner's fish |
| The sheets                    | the page's mono font drawn once by a real browser (`npm run media:fish`), committed, about 220 KB in all: every character a name may hold, those the font lacks in the PC's own mono font, every part of a fish, the water                |
| The owner's fish              | drawn whole in its own water, in low poly under its crown, from the same command: its bones are drawings, not characters                                                                                                                  |
| No fish, or too many requests | a redirect to the site's picture in that language                                                                                                                                                                                         |
| The store down                | the failure's status and nothing else, so the edge sends the picture it still holds, as for the page                                                                                                                                      |

Not chosen:

- `@vercel/og`, or another library that draws: a dependency, a font to ship and a second way to lay the same words out.
- A browser in the function: tens of megabytes and seconds of start.
- A picture kept in a store when a fish is made: files to pay for, and to delete when a fish goes.
- The visitor's own picture ([ADR 0037](0037-download-a-fish-as-a-picture.md)) sent by the browser: the server would publish a file it cannot trust.

## Consequences

- A new part of a fish, or a change to the owner's fish, to Midnight's water or to the font, needs `npm run media:fish` ([recipes](../recipes.md#add-a-shape-to-a-part)). The tests fail for a part or a colour; the owner's fish and the water are looked at.
- The day is in UTC, one picture for everyone: near midnight it may differ by one from the card's, which is the visitor's.
- Asciarium stores no picture, but a network keeps its own copy: a fish removed may stay visible there. The legal page says so, in words the owner signed off on 2026-12-27.
- Someone who asks for many pictures costs the function more than with pages: the network's count bounds it, then the firewall's rule ([owner setup](../operations.md#owner-setup), row 7).
- Tests: `server/picture/draw.test.ts` (the sheets hold every character, the picture to the pixel), `server/picture/png.test.ts`, `server/fish-page.test.ts` (the tags, each fallback), `tests/tokens.test.ts` (the colours), `tests/api.test.ts` (the addresses, the files beside the function), `e2e/api.spec.ts` (each engine opens it).
