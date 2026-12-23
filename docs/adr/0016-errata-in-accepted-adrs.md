# ADR 0016: Errata in accepted ADRs

- Status: Accepted
- Date: 2026-12-06
- Links: [#17](https://github.com/Nexlein/Asciarium/pull/17)

## Context

[ADR 0000](0000-record-decisions.md): an accepted ADR is not rewritten; a new decision gets a new ADR. An audit of the API (2026-12-06) found accepted ADRs that described the code wrongly from the start, with no decision behind the error: ADR 0003's 409 cases, ADR 0007's reports "per network" where the code counts per address. A new ADR for each line would bury small facts away from the record they belong to, and leave the wrong text in place.

## Decision

| Point          | Rule                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Erratum        | a correction that makes an ADR describe the code as it was decided; nothing is decided anew                                   |
| Where          | in place, in that ADR                                                                                                         |
| Record         | an `## Errata` section at the end of that ADR, one line per change: `- <date>, <row or line>: <old> → <new>`                  |
| Not an erratum | a new or changed decision: a new ADR, and the old one's status becomes "Superseded by" ([ADR 0000](0000-record-decisions.md)) |

## Consequences

- ADR 0000 is superseded in part: its rule still holds for every decision.
- `tests/docs.test.ts` accepts an `## Errata` section after Consequences, and checks that each line has a date, what changed, and an arrow.
- The first errata, of 2026-12-06: ADRs 0002, 0003, 0004, 0006, 0007 and 0010.
