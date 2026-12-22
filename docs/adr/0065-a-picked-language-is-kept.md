# ADR 0065: A language picked with the switch is kept

- Status: Accepted
- Date: 2026-12-22
- Links: supersedes [ADR 0001](0001-vanilla-typescript-vite-vercel-functions.md), [ADR 0044](0044-asciarium-s-own-legal-page.md) and [ADR 0046](0046-two-languages-and-a-binary-switch.md), partly; [#160](https://github.com/Nexlein/Asciarium/pull/160)

## Context

The head script sent a French browser to the French page on its first visit, and stopped as soon as the switch had stored a language, French included. A visitor who picked French, then came back to `/`, read English again: the choice was kept and never used.

## Decision

An English page opened by a visitor who reads French goes to the French one: French as they picked it with the switch, else as their browser has it.

| Picked with the switch | Browser | An English address opens in |
| ---------------------- | ------- | --------------------------- |
| French                 | any     | French                      |
| English                | any     | English                     |
| nothing                | French  | French                      |
| nothing                | another | English                     |

As before: a French address stays French for everyone, the 404 pages are not moved by it, and a visitor who comes from the site itself stays where the link leads, so the switch works with storage blocked.

## Consequences

- An English link shared with someone who picked French opens in French; the switch leads back, and is kept in turn.
- After French is picked, the Back button may land on `/fr/` again, when the browser loads the English page afresh; Back once more leaves the site.
- The portfolio follows the same rule in its own head script.
- The script changed, so its hash in `vercel.json` did too ([ADR 0005](0005-strict-csp-no-third-party.md)).
