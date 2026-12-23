# ADR 0067: The owner gives his fish his own name

- Status: Accepted
- Date: 2026-12-23
- Links: supersedes [ADR 0050](0050-names-and-links-that-pass-for-the-site.md), partly; [#173](https://github.com/Nexlein/Asciarium/pull/173), [ADR 0004](0004-moderation.md), [ADR 0012](0012-fish-numbers.md)

## Context

"Nexlein" is a reserved name: the site refuses it to every fish, so nobody passes for the owner. The refusal holds for the owner too, who wants it for his fish #0, and a fish never changes its name once made.

## Decision

| Point     | Rule                                                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| How       | `npm run moderate -- rename <id or number> <name>`, from the owner's machine: he makes his fish on the site under a free name, then renames it |
| The name  | keeps the rules of any name (`checkName`, `shared/name.ts`); the reserved names and the word list are not asked: the owner decides             |
| The fish  | one at a time, swimming or hidden; its number, look, links and place stay                                                                      |
| Meanwhile | a visitor's change of links sent for the old name is refused (`changed`; a new try goes through), so it cannot bring that name back            |
| The site  | nothing new: no route renames a fish, and no visitor can                                                                                       |

Not chosen:

- A way for the site to know the owner (a secret, a signed link): a door in the public API, for one fish.
- "Nexlein" free for the first fish only: a visitor who comes first would take it.

## Consequences

A fish named Nexlein is the owner's: no one else can have the name.
