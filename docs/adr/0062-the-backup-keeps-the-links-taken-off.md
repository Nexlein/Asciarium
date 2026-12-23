# ADR 0062: The backup keeps the links taken off

- Status: Accepted
- Date: 2026-12-19
- Links: supersedes [ADR 0017](0017-backup-the-fish-only.md), [ADR 0033](0033-links-on-a-fish.md) and [ADR 0052](0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md), partly; [ADR 0054](0054-a-young-fish-s-report-reaches-the-owner.md); [#141](https://github.com/Nexlein/Asciarium/pull/141)

## Context

- `npm run moderate -- unlink <id>` takes a fish's links off for good: the fish is marked `unlinked`, and its visitor's changes answer `links-locked` from then on ([ADR 0033](0033-links-on-a-fish.md)). The visitor reads that the links "no longer change" (`locked` in `src/i18n/en.ts`).
- ADR 0033 chose to let a backup forget the mark: the owner would take the links off again after an import. The final audit of 2026-12-19 judged that against the visitor's words: until the owner did, the visitor could put links back. Both stores lost the mark ([ADR 0017](0017-backup-the-fish-only.md) keeps each fish in its state, not the mark).
- The Redis store keeps the mark as a field of the fish's own key. The export reads the swimming fish from the tank, not from their keys ([ADR 0052](0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md)): reading the mark there would cost a command per fish again, and a script pays one per command it runs.
- `restored` (when the owner kept a fish, [ADR 0054](0054-a-young-fish-s-report-reaches-the-owner.md)) is not in the backup either. It only says which reports and young reports count, and a backup holds no report.

## Decision

| Point          | Choice                                                                                                                                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| In the backup  | a swimming or hidden fish whose links the owner took off carries `"unlinked": true` beside its status, and no links. Absent means not locked: every backup written before reads as it did, so `version` stays 1. Any other value, on any fish, or a mark on a fish that still has links refuses the file; a deleted fish's mark is dropped |
| In Redis       | `unlink` also adds the fish's id to the set `unlinked`. The export reads it with one `SMEMBERS`, in the request that reads the count and the waiting list; the import writes the field and the set back, and counts the set as a database not empty                                                                                        |
| A deleted fish | `delete` takes the mark off its record and its id out of the set: it keeps its id and number only                                                                                                                                                                                                                                          |
| Not in it      | `restored`: lost, a fish the owner kept reaches his list again through its next young report. That errs toward his eyes, and the reports it filtered are not backed up anyway                                                                                                                                                              |

## Consequences

- A fish whose links the owner took off stays locked after a restore of the database: `server/store/contract.ts` checks it in both stores, and `server/store/backup.test.ts` the file.
- An export costs one command more, whatever the tank holds: ADR 0052's "two or three more" becomes three or four. An `unlink` and a `delete` cost one more each, and an import two more per fish marked (the field and the set).
- An `unlink` while an export runs can meet a fish already read with its links: the export then finds a mark on a fish with links, writes nothing and asks to run again, as for a swap meanwhile (ADR 0052).
- The set starts empty: a fish whose links were taken off before this change holds only the field, and the export would miss it. `unlink <id>` again adds it. The tank is not released yet, so none is expected.
- `delete` takes the mark off, so a deleted fish's record holds its number and id only, as the legal page says. Its links never come back: a removed fish has none to restore.
