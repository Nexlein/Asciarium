# ADR 0052: The backup reads the tank by pages and keeps old names

- Status: Accepted
- Date: 2026-12-18
- Links: supersedes [ADR 0017](0017-backup-the-fish-only.md), partly; [ADR 0020](0020-command-budget-per-network.md), [ADR 0024](0024-keep-the-list-when-the-store-fails.md)

## Context

- The export of [ADR 0017](0017-backup-the-fish-only.md) read each `SCAN` page of keys, then one `HMGET` per fish. Upstash bills each command of a pipeline, and a script one command plus one per command it runs ([billing](https://upstash.com/docs/redis/overall/billing)): an export cost about one command per fish, so moving the reads into a script would save nothing.
- An audit on 2026-12-18 (axis N) counted it at the tank's cap of 500 fish a day: about 60,000 fish after four months, 183,000 after a year. One export then costs 60K to 183K of the Free plan's 500K a month, and ADR 0017 asks for one after each `delete` and once a month. With the fish's own share (about 285K a month at the cap, [ADR 0020](0020-command-budget-per-network.md)), a busy week of deletes could spend the month, and Upstash then refuses every command until it ends ([ADR 0024](0024-keep-the-list-when-the-store-fails.md)).
- Every swimming fish's JSON is already in the tank's sorted set, scored by its number, byte for byte as in its own key.
- The import checked each name against today's name rules (`checkName`, `shared/name.ts`) and refused the whole file when one failed. The same audit (axis B) found that a stricter rule, a shorter `NAME_MAX` or a character taken out, would then refuse every backup holding an older name: the owner could restore no fish after losing the database. The export checks its file the same way, so it would refuse to write too.

## Decision

| Point  | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Export | the swimming fish come from the tank, 1,000 a command (`ZRANGE BYSCORE LIMIT`, each page from past the last number of the one before). Then a `SCAN` names every fish's key, looking through 1,000 keys of any kind a page, and only the keys the tank did not hold are read one by one: the hidden and deleted fish, and a fish made meanwhile. Last, a fish read as swimming that now waits for the owner is read again from its own key: it was hidden meanwhile |
| Memory | each request reads one page, some 400 KB of fish at most (`EXPORT_PAGE` in `server/store/redis.ts`): the export never asks Upstash for the whole tank at once, however large it grows                                                                                                                                                                                                                                                                               |
| Import | a name must be text no longer than the site's input (`NAME_INPUT_MAX`); today's name rules are not run again, as the word list already was not. `npm run moderate -- import` names each fish whose name they would refuse or change (`oddNames` in `server/store/backup.ts`), with its number and id, before it asks, then loads it as it is                                                                                                                        |

## Consequences

- An export costs about one command per 1,000 swimming fish, one per 1,000 keys of any kind, one per hidden or deleted fish, and two or three more: a year at the cap (183,000 fish, a few hundred hidden or deleted) takes under a thousand commands, where it took 183,000. ADR 0017's cost line is superseded by this one.
- A fish hidden while the export runs is written hidden. One deleted meanwhile is written as it was when its page was read: the owner exports after a `delete`. The pages go by number, so a swap meanwhile mostly moves a fish to a page still to come, or to the keys read one by one; a late swap can leave one number twice, which `readBackup` refuses before anything is written, so the export asks to run again.
- `server/store/redis.test.ts` counts the commands of an export of 2,500 fish: under 20.
- A stricter name rule no longer needs a new backup version: old names load, and the owner sees which ones to keep or delete (`npm run moderate -- delete <id>`). The page sets a name with `textContent`, so a name the rules would now refuse shows as plain text and runs nothing.
