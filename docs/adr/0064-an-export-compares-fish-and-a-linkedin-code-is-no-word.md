# ADR 0064: An export compares fish, and a LinkedIn code is no word

- Status: Accepted
- Date: 2026-12-22
- Links: supersedes [ADR 0017](0017-backup-the-fish-only.md) and [ADR 0050](0050-names-and-links-that-pass-for-the-site.md), partly; [#152](https://github.com/Nexlein/Asciarium/pull/152)

## Context

The audit of the server before launch (2026-12-22) found two rules that did not do what they were for.

- `npm run moderate -- export <file>` replaces the only backup. It asked first when the file held more fish than the database, or had taken more numbers ([ADR 0017](0017-backup-the-fish-only.md)). A database lost, then filled by new visitors, outgrows the old one: the export then replaced the lost fish without a word.
- LinkedIn ends a default address with a code of digits and letters a to f, after the name (`marie-dupont-30612fa68`). The word check reads leetspeak in it, here `fa6`: about one such code in 600 is refused, and its owner cannot change what is wrong. That the codes have this shape is an observation, not LinkedIn's documentation.

## Decision

| Point         | Choice                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Export        | it compares ids: it asks when the file holds a fish the database does not have, says how many, and names the first five. A deleted fish keeps its id ([ADR 0004](0004-moderation.md)), so a deletion asks nothing. A file whose fish are all there but that took more numbers still asks, and so does one that is not a backup. A file that is there but cannot be read stops the export: only a missing one is a first export |
| LinkedIn code | on LinkedIn only, the last part of an address, after a hyphen, is no word when it is 8 or 9 characters long, all digits and letters a to f, with a digit at least. The rest of the address goes through the word check as before                                                                                                                                                                                               |

## Consequences

- After a fish's record is erased by hand (`DEL fish:<id>`), the next export asks: the one case where yes is the answer ([operations](../operations.md#a-visitors-request-about-their-data)).
- A code spelled like a slur passes, knowingly: `joe-1488a1488` has the shape of a code, and nothing tells it from a real one. Reports bring such a fish to the owner, and `npm run moderate -- unlink <id>` takes the link off.
- The same letters on GitHub or in a site's address are still checked.
- Revisit if LinkedIn's codes change shape.
