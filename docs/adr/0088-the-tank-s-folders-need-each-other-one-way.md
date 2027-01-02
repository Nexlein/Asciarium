# ADR 0088: The tank's folders need each other one way

- Status: Accepted
- Date: 2027-01-02
- Links: [ADR 0018](0018-tank-engine.md), the engine; the folders by job: [#118](https://github.com/Nexlein/Asciarium/pull/118)

## Context

`src/tank/` was sorted into folders by job on 2026-12-15. The features since were laid where they were first used, so some folders had come to need each other: the card took its menu from the panes, which took the fish's link from the card; the maker and the panes did the same with a field's error. `draw/` held 29 files of four subjects, and two files of the seabed 1221 and 586 lines.

## Decision

- **One way**: a folder of `src/tank/` never needs one that needs it, by however many others, types included; its tests may. What two of them share goes to the one both need, or to a folder of its own (`colours/`, `share/`, `screen/`).
- **The top wires**: a folder takes nothing from the files at the top of `src/tank/` but the words (`words.ts`).
- **A subfolder for a subject**: a folder with several subjects sorts them (`draw/fish/`, `seabed/life/`, `world/school/`); inside one, its files may need each other.
- **Ranges beside what they draw**: a file cut in two takes each its own ([ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md)).

The folders and their jobs: [Architecture](../architecture.md).

## Consequences

- `tests/imports.test.ts` checks both rules, and names each link of a loop.
- A file is read, tested or changed without the folders that use it.
- Moving a file is a matter of paths: the decisions that named the old ones have a line in their errata ([ADR 0016](0016-errata-in-accepted-adrs.md)).
