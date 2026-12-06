# ADR 0017: Back up the fish only, with the owner's script

- Status: Accepted
- Date: 2026-12-06
- Links: [#21](https://github.com/Nexlein/Asciarium/pull/21)

## Context

- The fish live in one Upstash Redis database, on the Free plan ([ADR 0002](0002-upstash-redis-over-rest.md)). Upstash writes each change to disk; every plan but Free also keeps copies on other machines ([durability](https://upstash.com/docs/redis/features/durability)). Nothing else holds the fish.
- Upstash's console offers a daily backup, kept one to three days, and an export of the whole database as an RDB file ([backup](https://upstash.com/docs/redis/features/backup), [export](https://upstash.com/docs/redis/howto/importexport)). Its docs name no plan for either.
- Either copies the whole database, so the network hashes and the reports too. The legal page says they are gone within 24 hours ([ADR 0006](0006-ip-hash-24-hours.md), [nexlein.dev's legal page](https://nexlein.dev/legal.html#asciarium)): a backup kept a day, or an RDB file on a disk, would keep them longer.

## Decision

| Point    | Choice                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What     | the fish only: each fish in its state (swimming, hidden, or the number a deleted one keeps), how many numbers were taken, and the ids that wait for the owner. Never a network hash, a report, a limit's counter or a form token's nonce    |
| How      | `npm run moderate -- export <file>` writes it as JSON; `npm run moderate -- import <file>` checks the file (`server/store/backup.ts`), asks, then loads it into an empty database in one Lua script, and refuses a database that holds fish |
| Where    | one file on the owner's machine, outside the repo. Each export overwrites it, so a fish deleted since leaves the backup                                                                                                                     |
| When     | after the owner's fish #0, after each `delete`, and once a month                                                                                                                                                                            |
| Not used | Upstash's daily backup and RDB export: they keep the network data past 24 hours                                                                                                                                                             |

## Consequences

- Both stores pass the same backup tests (`server/store/contract.ts`), the Redis one against a real Redis: a backup loaded into an empty store gives back the same fish, list, numbers and waiting fish, and holds nothing of the network.
- A restored fish keeps its id, number, date and state: a visitor's cookie still finds it. Reports, counters and nonces start again from zero; they last a day at most anyway. A fish still swimming that waits for the owner waits again, with no block counted.
- An export costs a few `SCAN` pages and one command per fish: a few thousand of the 500K a month.
- The backup holds the names of hidden fish, on the owner's machine only. The legal page needs no change: a fish is kept until it is removed, and the export after each `delete` takes it out of the backup.
- Restoring needs an empty database: a new one, made as the first one was ([operations](../operations.md#owner-setup)), or this one emptied with [`FLUSHDB`](https://upstash.com/docs/redis/commands/server/flushdb), which deletes everything for good.
- Revisit if the fish move to a paid plan with replicas, or if the backup must run on its own.
