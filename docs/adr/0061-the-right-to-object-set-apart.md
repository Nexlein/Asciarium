# ADR 0061: The right to object, set apart

- Status: Accepted
- Date: 2026-12-19
- Links: supersedes [ADR 0044](0044-asciarium-s-own-legal-page.md), partly; [ADR 0054](0054-a-young-fish-s-report-reaches-the-owner.md); [#140](https://github.com/Nexlein/Asciarium/pull/140)

## Context

- The legal page gave objection as the fifth word of one list of rights ("Access, rectification, erasure, restriction, objection"). Its basis is legitimate interest (GDPR Art. 6(1)(f)), and Art. 21(4) asks that the right to object be "presented clearly and separately from any other information" ([GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj)).
- The final audit (2026-12-19, axis J) also found facts the page left out: Vercel's firewall counts requests per IP address ([rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)), the publisher can read Vercel's request logs for an hour on Hobby ([runtime logs](https://vercel.com/docs/logs/runtime#limits)), what stays after a fish is removed, and what a young fish's report does ([ADR 0054](0054-a-young-fish-s-report-reaches-the-owner.md)).

## Decision

| Point     | Choice                                                                                                                                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rights    | a fish or link removed, your data (access, rectification, erasure, restriction; an answer within a month, two more for a complex one, Art. 12(3)), objecting on its own row, the CNIL                                   |
| Objecting | its own `dt` and `dd` (`legal.rights.object`, `objectText`): on grounds of the visitor's situation, at any time (Art. 21(1)), at the same address                                                                       |
| The facts | the network row gives the firewall's window as row 7 of the [owner setup](../operations.md#owner-setup) sets it; the searches row and the fine print say the publisher can read the logs for an hour after each request |
| True      | `src/i18n/legal.test.ts` reads the firewall's window and the month to answer from `docs/operations.md`, and fails when the right to object joins the other rights again                                                 |
| Sign-off  | the structure is decided; the new words, in English and French, signed off by the owner for V1 on 2026-12-19                                                                                                            |

## Consequences

- The firewall's rule lives in Vercel's dashboard: a change to its window changes row 7 of the owner setup and the legal page together, or the test fails.
- Vercel keeps runtime logs an hour on Hobby and a day on Pro ([runtime logs](https://vercel.com/docs/logs/runtime#limits)): moving to Pro changes `legal.keeps.searches.vercel` and `legal.fine.logsText` in `src/i18n/en.ts` and `fr.ts`.
- The legal page's visual shots change (the rights take one row more).
- An erasure on request (Art. 17) keeps the fish's number and identifier, and the browser's cookie stays renewed: one fish per browser, so a removed visitor cannot come straight back with a new one, weighs more than erasing the identifier, and the page says so (`legal.keeps.fish.after`). A visitor who insists can have the record deleted by hand (`DEL fish:<id>`), and that browser may then make a new fish.

## Errata

- 2026-12-22, Decision, Sign-off: "only the new words, in English and French, await the owner's sign-off" → "the new words, in English and French, signed off by the owner for V1 on 2026-12-19"
- 2026-12-22, Decision, The facts, and Consequences, the firewall's rule: "step 7 of the runbook" → "row 7 of the owner setup": the runbook's first-release list has a step 7 of its own
