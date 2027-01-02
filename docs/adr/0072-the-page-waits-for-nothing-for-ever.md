# ADR 0072: The page waits for nothing for ever

- Status: Accepted
- Date: 2026-12-24
- Links: supersedes [ADR 0051](0051-the-tank-when-the-store-is-slow-or-fails.md) and [ADR 0028](0028-the-seabed-is-drawn-at-random.md), each partly

## Context

An audit before the launch looked for what a weak network, or a store down for a minute, leaves on the page. Two things stayed away with no word:

- **The maker.** `/api/me` refused (503, or 429 behind a carrier's one address) was asked again twice, then only when the network came back. The fish swam, and a visitor with none was never offered to make one, for as long as the page stayed open.
- **The tank itself.** The fish and the seabed wait for the page's font, whose width they are drawn in ([ADR 0028](0028-the-seabed-is-drawn-at-random.md)), with no limit. One file of the font that hangs left the tank empty until the browser gave up, a minute or more, with the list in.

## Decision

| Point                  | Choice                                                                                                                                                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The visitor's own fish | asked again as the list is: past the quick tries, slowly, for as long as the page stays open and shows (`src/tank/client/keep-loading.ts`). Still quietly: the tank works without                                                                                                         |
| The font               | waited for `FONT_WAIT` at most from the page's start (`src/tank/screen/font.ts`), if the stylesheet is in; then the tank is laid out in the fallback's width, and again as soon as the font comes, whatever other file still hangs. A fish's picture waits as long for its own characters |
| A new fish             | its request goes on when the visitor leaves the page (`keepalive`), as by the language link: the browser still takes the cookie, and the fish stays theirs. Firefox before 133 has no such request: left within that second, the cookie is lost there, as before                          |

## Consequences

- On a network that takes longer than `FONT_WAIT` for the font, the seabed is drawn twice: first in the fallback's columns, then in the font's, its motions afresh.
- While the store is down, a tab that shows adds one request for `/api/me` to each slow try, as the list's own do: 2 an hour after the first hour.
- Tests: `src/tank/screen/font.test.ts`, `src/tank/client/client.test.ts` (`keepalive`), `e2e/tank-fish.spec.ts` (a font that never comes; the maker offered once the store is back).

## Errata

- 2027-01-01, Decision, The font: "A fish's picture waits as long" → half as long (`PAINT_WAIT` in `src/tank/picture/fish-picture.ts`), so that a phone still takes the press for a share ([ADR 0087](0087-share-and-take-a-fish-away.md))
- 2027-01-02, Decision and Consequences: `src/tank/keep-loading.ts`, `src/tank/font.ts`, `src/tank/font.test.ts`, `src/tank/client.test.ts` → `src/tank/client/keep-loading.ts`, `src/tank/screen/font.ts`, `src/tank/screen/font.test.ts`, `src/tank/client/client.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
