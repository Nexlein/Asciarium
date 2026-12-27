# ADR 0078: A page of its own for each fish

- Status: Superseded by [ADR 0079](0079-a-picture-for-each-fish-s-link.md), partly: the picture
- Date: 2026-12-27
- Links: supersedes [ADR 0039](0039-a-link-to-a-fish.md), partly; [ADR 0011](0011-environments-and-local-api.md), [ADR 0020](0020-command-budget-per-network.md), [ADR 0024](0024-keep-the-list-when-the-store-fails.md), [ADR 0046](0046-two-languages-and-a-binary-switch.md)

## Context

A link to a fish was the home with a query, `/?fish=42`. A network or a messaging app that shows a link reads the page without running its script, so every fish's link showed the same title, the site's. The owner asked for a preview of its own for each fish, and chose the address `/fish/42`; for a fish hidden or removed, the site's own preview (2026-12-27).

## Decision

| Point              | Choice                                                                                                                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The address        | `/fish/42`, `/fr/fish/42` (`src/core/fish-page.ts`): what Copy link and Share give, and where the language link leads from one. `/?fish=42` still brings the fish, for the links already shared                                                                                                                                                    |
| What answers       | the one function ([ADR 0011](0011-environments-and-local-api.md)), by a rewrite for a number as an address writes it and nothing else: `/fish/042` or `/fish/Nemo` stays a missing page. It carries the two homes the build made (`includeFiles` in `vercel.json`), so the page is the home to the letter, its script and its security headers too |
| What changes in it | the title, the description and the address, in the head (`server/fish-page.ts`): "Ada #42 · Asciarium". The name is escaped as every text of the pages. The canonical link and the alternates go: a network that follows them would show the home's preview. The picture stays the site's                                                          |
| The fish           | the API's own answer to `GET /api/fish/{number}`, asked inside the function: one rule for who swims, one count per network ([ADR 0020](0020-command-budget-per-network.md)), the same time at the edge, about a minute, so a fish removed leaves its page as soon as the list                                                                      |
| No fish            | hidden, removed, never made, or the network over its count: the home as it is, with a 200, and the page's script says what became of the fish                                                                                                                                                                                                      |
| The store down     | the home as it is, with the failure's status, kept by no cache: the edge then sends the page it still holds, for a day at most ([ADR 0024](0024-keep-the-list-when-the-store-fails.md)), and a network keeps no wrong preview                                                                                                                      |
| Search engines     | `X-Robots-Tag: noindex`: a page per fish would be the home, thousands of times. Not in `robots.txt`: networks read it too, and would show nothing                                                                                                                                                                                                  |

Not chosen:

- A page for each fish written at build time: a fish is made at any moment.
- Vercel's middleware in front of the home: a second runtime, and a run for every visit.
- An answer 404 for a fish gone: some networks show nothing of a 404, and the visitor still finds the tank there.

## Consequences

- A visit by such a link runs the function unless the edge holds the page, and counts once more against the network's day, beside the fish the page asks for. Past that count the page still opens, under the site's name.
- A query a network adds (`?fbclid=`) makes another copy at the edge. The count bounds what they cost the store, not the pages sent: the firewall's rule must cover these addresses too ([owner setup](../operations.md#owner-setup), row 7).
- A network keeps a preview it has read as long as it likes: a fish renamed or removed may keep its name there.
- The page is read from the disk at each run: a few milliseconds, when the edge has nothing.
- `server/` reads the languages and the words in `src/core/` and `src/i18n/`, which run in Node already for the build.
- Tests: `src/core/fish-page.test.ts` (the address), `server/fish-page.test.ts` (the page, each fallback), `tests/api.test.ts` (the rewrite takes the same addresses, and the function carries each language's home), `vite-plugins/api.test.ts` (the local servers), `e2e/tank-fish-link.spec.ts` (opened, copied, shared, the page as served).
