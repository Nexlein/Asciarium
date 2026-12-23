# ADR 0054: A young fish's report reaches the owner

- Status: Superseded by [ADR 0068](0068-the-owner-s-fish.md), partly: his own fish waits for him again even once he has restored it
- Date: 2026-12-18
- Links: supersedes [ADR 0004](0004-moderation.md), partly; [ADR 0021](0021-reports-per-block.md)

## Context

- A fish's reports count only once it is a day old ([ADR 0004](0004-moderation.md)): fish made for a raid must wait a day. Until then, a report got 204 and left no trace.
- On launch day every fish is younger than a day. An audit on 2026-12-18 (axis M) found that visitors could report a slur all day and the owner would hear nothing, on the day he is told to watch the tank.
- The owner's list (`moderation`) and the health alert already exist: a fish in that set makes `/api/health` say `moderation`, the uptime check fails and GitHub mails him.

## Decision

| Rule                | Value                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A young report      | from a fish under a day old (`REPORTER_MIN_AGE_MS`), or whose age cannot be read: it counts toward no hide, as before; the fish reported, if it swims, joins `moderation` (`flag` in `server/store/store.ts`), unless the owner restored it (its `restored` field): a fish he kept waits for him again only through counted reports, until its visitor changes its links, which drops `restored` |
| Limits              | it passes the report limits per address and per block first, as a counted report does ([ADR 0021](0021-reports-per-block.md))                                                                                                                                                                                                                                                                    |
| Answer              | 204; 404 `not-found` when no fish swims with that id, as for a counted report                                                                                                                                                                                                                                                                                                                    |
| What it keeps       | the reported fish's id in `moderation` until the owner deletes or restores it (a fish he hides waits on), and in the exports made meanwhile (`waiting`, [ADR 0017](0017-backup-the-fish-only.md)); nothing of the reporter. Its network's hashes go into the report counters of the day, as for any report                                                                                       |
| What the owner sees | `npm run moderate -- list` shows the fish, swimming, with the blocks and reporters of its counted reports (none when only young fish reported it); `restore` takes it off the list and keeps it swimming                                                                                                                                                                                         |

## Consequences

- The alert fires on launch day: one young report is enough to mail the owner, at the uptime check's next run.
- A young troll can put good fish in the owner's list, never out of the tank. The report limits bound it (`LIMITS.reportsPerAddress` and `reportsPerBlock` in `server/rules.ts`). `restore` takes each back off the list for good: the troll's next young report leaves it there, so the alert does not come back every hour.
- A fish the owner kept, then given new links by its visitor, is no longer what he kept. Any change of links by the visitor counts, even to the same links (the GitHub code of a GDPR proof too): harmless, since it only takes the owner's restore off the visitor's own fish. Then young reports reach him again, and the reports from before his restore count again within their 24 hours. A change of links costs one command more.
- A young report now costs the report limits' commands plus the flag's: 3 commands for the flag, so 8 to 10 in all when the fish joins the list ([API](../api.md#what-a-request-costs)). The bounds per address and per block do not move: a counted report costs more.
- The legal page (`legal.keeps.reports.hide` in `src/i18n/en.ts` and `fr.ts`) says that a report from a fish under a day old may put the reported fish in front of the publisher, and counts on the network's report limits ([ADR 0061](0061-the-right-to-object-set-apart.md)). The owner signed the words off for V1 on 2026-12-19.

## Errata

- 2026-12-23, Consequences, the cost: "4 commands for the flag, so 9 to 11 in all" → "3 commands for the flag, so 8 to 10 in all": the script reads the fish's fields with one command
- 2026-12-22, Consequences, the legal page: "Before the tank's release, the legal page must say that a report from a fish under a day old puts the reported fish in front of the publisher" → "The legal page says that a report from a fish under a day old may put the reported fish in front of the publisher" (a fish the owner restored stays out of his list); "The owner signs the words off; they come in a later change" → "The owner signed the words off for V1 on 2026-12-19": the words came in [#140](https://github.com/Nexlein/Asciarium/pull/140)
