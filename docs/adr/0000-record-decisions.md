# ADR 0000: Record decisions as ADRs

- Status: Superseded by [ADR 0016](0016-errata-in-accepted-adrs.md), partly: errata
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

Asciarium was framed with the owner before any code: scope, stack, storage, abuse, privacy, look. Those reasons would otherwise live only in a conversation.

## Decision

- One short file per decision in `docs/adr/`, numbered, written from [template.md](template.md), as in the portfolio.
- Lists and tables over prose.
- An accepted ADR is not rewritten. A new decision gets a new ADR, and the old one's status becomes "Superseded by".

## Consequences

- [The ADR index](README.md) lists every ADR; `tests/docs.test.ts` fails if one is missing, or if one leaves the template.
- A change that reverses a decision comes with its ADR in the same PR.
