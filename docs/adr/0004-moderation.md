# ADR 0004: Moderation: closed fish parts, filtered names, reports after publishing

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/aquarium/pull/1)

## Context

Anyone can publish a fish with a name, seen by every visitor. Free ASCII drawing would need image moderation. A review queue before publishing would stop a visitor from seeing their fish at once.

## Decision

| Layer       | Rule                                                                                                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fish shape  | assembled from closed lists (tail, body, eye, size, colour id): the server only accepts known parts                                                                                                                                                     |
| Name, form  | 1 to 16 characters after NFKC; letters, digits, space, `-`, `'`, `_`; one letter at least; no URL                                                                                                                                                       |
| Name, words | French and English word list ([LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), CC BY 4.0) plus the owner's own, matched after lower case, accents and leetspeak are folded; short words only as whole words |
| Publishing  | at once                                                                                                                                                                                                                                                 |
| Reports     | anyone can report; 3 reports from different IPs hide the fish until the owner decides                                                                                                                                                                   |
| Owner       | deletes a fish with an admin token, from a script; the Upstash console as a fallback                                                                                                                                                                    |

## Consequences

- No drawing to moderate: only the name can carry abuse.
- The word list is vendored, with its attribution in the repo.
- Out of v1: free drawing in a grid.
