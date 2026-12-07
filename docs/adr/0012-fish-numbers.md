# ADR 0012: Each fish shows its number, in the order fish were made

- Status: Superseded by [ADR 0019](0019-list-in-words.md), partly: the number's form in French
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

The owner wants every fish to show a public number: one per fish, in the order they were made. He makes the first fish himself: it is #0, the rarest, and visitors start at #1.

## Decision

| Point        | Rule                                                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Number       | from one Redis counter (`INCR`, minus one: the first fish is #0), taken only once every check has passed: a refused fish uses no number                                                                                                           |
| One write    | the counter, the fish and its place in the list change in one Lua script ([`EVAL`](https://upstash.com/docs/redis/commands/scripting/eval)): two fish made at once never share a number                                                           |
| Shown        | `#<number>` next to the name, in the tank and on "my fish"; part of the API shapes (step 1a)                                                                                                                                                      |
| Never reused | a deleted fish keeps its number: the tank may skip one                                                                                                                                                                                            |
| Order        | the list sorts by number, the latest first                                                                                                                                                                                                        |
| Owner first  | after the API reaches production, the owner makes his fish before the site is linked anywhere: it is #0. If a visitor got there first, his script swaps the two numbers (`npm run moderate -- swap`, [owner setup](../operations.md#owner-setup)) |

## Consequences

- The latest number tells how many fish were ever made, removed ones included: nothing private.
- Previews, local runs and tests count on their own memory store: no test fish ever takes a production number.
- A fish restored by the owner comes back with its number.
