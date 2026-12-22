# ADR 0017: Back up the fish only, with the owner's script

- Status: Superseded by [ADR 0052](0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md), partly: how the export reads the fish, its cost, and the names the import takes; by [ADR 0062](0062-the-backup-keeps-the-links-taken-off.md), partly: the links taken off
- Date: 2026-12-06
- Links: [#21](https://github.com/Nexlein/Asciarium/pull/21)

## Context

- The fish live in one Upstash Redis database, on the Free plan ([ADR 0002](0002-upstash-redis-over-rest.md)). Upstash writes each change to disk; every plan but Free also keeps copies on other machines ([durability](https://upstash.com/docs/redis/features/durability)). Nothing else holds the fish.
- Upstash's console offers a daily backup, kept one to three days, and an export of the whole database as an RDB file ([backup](https://upstash.com/docs/redis/features/backup), [export](https://upstash.com/docs/redis/howto/importexport)). Its docs name no plan for either.
- Either copies the whole database, so the network hashes and the reports too. The legal page says they are gone within 24 hours ([ADR 0006](0006-ip-hash-24-hours.md); Asciarium's own `/legal.html`, [ADR 0044](0044-asciarium-s-own-legal-page.md)): a backup kept a day, or an RDB file on a disk, would keep them longer.

## Decision

| Point    | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What     | the fish only: each fish in its state (swimming, hidden, or the number and id a deleted one keeps), how many numbers were taken, and the ids that wait for the owner. Never a network hash, a report, a limit's counter or a form token's nonce                                                                                                                                                                                                            |
| Export   | `npm run moderate -- export <file>` reads the fish a page of keys at a time and writes JSON. It writes nothing when the fish changed while it read them (the file would not load back), asks before replacing a file that is not a backup, that holds a fish the database does not have, or that took more numbers, and writes beside the file before moving over it, so a cut write keeps the last backup                                                 |
| Import   | `npm run moderate -- import <file>` checks the file (`server/store/backup.ts`), asks, then loads it into an empty database in batches of 1,000 fish. The first batch sets the numbers taken, so a visitor's fish made meanwhile takes the next one; each batch adds its own waiting fish. A cut import, run again with the same file within 24 hours, writes only the fish not there yet, so what changed since stays; one whose answer was lost says done |
| Where    | one file on the owner's machine, outside the repo. Each export replaces it, so a fish deleted since leaves the backup                                                                                                                                                                                                                                                                                                                                      |
| When     | after the owner's fish #0, after each `delete`, and once a month                                                                                                                                                                                                                                                                                                                                                                                           |
| Not used | Upstash's daily backup and RDB export: they keep the network data past 24 hours                                                                                                                                                                                                                                                                                                                                                                            |

## Consequences

- Both stores pass the same backup tests (`server/store/contract.ts`), the Redis one against a real Redis: a backup loaded into an empty store gives back the same fish, list, numbers and waiting fish, and holds nothing of the network. Redis alone: thousands of fish in requests under a megabyte, a cut import that goes on and keeps what changed since, a lost answer, a tank left without its counter.
- A restored fish keeps its id, number, date and state: a visitor's cookie still finds it. Reports, counters and nonces start again from zero; they last a day at most anyway. A fish still swimming that waits for the owner waits again, with no block counted.
- A backup outlives the code that wrote it. `server/store/backup-v1.json` is a backup of version 1, as `export` writes it but laid out by Prettier, frozen: it must always read. A new field of a fish is optional, read with a default (`readParts` in `shared/fish.ts`); any other change bumps `version` and maps the old one.
- An export costs about one command per fish (an `HMGET` each, and a `SCAN` per page of keys): 3,000 fish exported 12 times a month take about 36K of the 500K.
- The backup holds the names of hidden fish, on the owner's machine only. A deleted fish keeps its number and id, in the database ([ADR 0004](0004-moderation.md)) and so in the backup; the legal page (`/legal.html`, [ADR 0044](0044-asciarium-s-own-legal-page.md)) says a fish is kept "until it is removed" and names this record.
- Restoring needs an empty database, before visitors make fish: the steps are in [operations](../operations.md#incidents-and-keys).
- Revisit if the fish move to a paid plan with replicas, or if the backup must run on its own.

## Errata

- 2026-12-06, Consequences, legal page: "does not name this record yet: a sentence for it waits for the owner's text" → "the legal page names it since Portfolio [#183](https://github.com/Nexlein/Portfolio/pull/183), merged into the Portfolio's `dev` and not yet released to its `main`, so not yet live"
- 2026-12-06, Decision, Export: "asks before replacing a file that is not a backup or that took more numbers" → "asks before replacing a file that is not a backup, that took more numbers, or that holds more fish"
- 2026-12-08, Decision, Export and Consequences, legal page: the two errata of 2026-12-06, listed only → made in the text
- 2026-12-14, Context, the legal page: "its Asciarium section, `nexlein.dev/legal.html#asciarium`, goes live with the portfolio's next release" → "Asciarium's own `/legal.html`, ADR 0044"
- 2026-12-14, Consequences, legal page: "names this record since Portfolio #183, merged into the Portfolio's `dev` and not yet released to its `main`, so not yet live" → "the legal page (`/legal.html`, ADR 0044) names this record"
- 2026-12-22, Decision, Export: "that took more numbers, or that holds more fish" → "that holds a fish the database does not have, or that took more numbers": a new tank with more fish than the lost one replaced its only backup without asking
