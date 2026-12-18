# ADR 0050: Names and links that pass for the site

- Status: Accepted
- Date: 2026-12-18
- Links: [ADR 0004](0004-moderation.md), [ADR 0033](0033-links-on-a-fish.md)

## Context

An audit before the launch (2026-12-18) made fish through the real checks as a troll would. These swam: slurs in the spellings that dodge the lists (Niqqa, Nibba, Phag, Tafiole, Raton), hate phrases and codes (Gas the jews, Führer, SS 1488), self-harm incitement (Kill yourself), and names that pass for the site's staff (Moderator, Staff, Official). Well-known adult sites passed as a fish's site, and so did hosts that pass for the site's own (`asciarium.nexlein.dev.evil.com`, `nexle1n.dev`). On launch day no report counts yet ([ADR 0004](0004-moderation.md)), so the word check is the only guard until the owner sees the fish. The owner chose on 2026-12-18 to add them by kind, in English and French.

## Decision

| Point             | Choice                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Words             | slurs, hate, self-harm incitement, adult sites and a few sexual spellings join the owner's lists in `server/words/extra.ts`, matched by the same check as every word (lower case, accents, leetspeak, letters repeated). The adult sites come from a public ranking, the hate codes from the ADL's database, both named in the file         |
| Read across names | an entry whose letters two innocent words can hold goes in the list of whole words (`WHOLE_WORDS`): Raton alone, Sale raton and Rahowa are refused, Sara Howard and Monique Rose swim. An innocent word or phrase that holds one is allowed (Raton laveur, Sperm whale, Flotteur, Pique-niquer)                                             |
| Codes of digits   | 1488 and 8814 are refused inside any word, with the strongest short words: a name needs a letter, so no whole word holds digits alone. SS or HH with 88 (SS88, SS 88, 88 SS) and SS with 1488 are refused as words. 88 or 14 alone swim: years and ages                                                                                     |
| Staff             | the site's roles are reserved as words, in English and French, as admin and owner were: administrator, moderator, mod, modo, staff, official, support, webmaster, propriétaire and their forms                                                                                                                                              |
| Look-alike hosts  | a site's host that holds the site's name or its owner's, dressed up as a name would be (nexle1n, asc1arium), is refused unless it is `nexlein.dev` or one of its subdomains, the tank's included. The old name, aquarium, and the staff words stay free in a host: anyone's aquarium, or a university's staff page, may be a visitor's site |

## Consequences

- The visitor's messages do not change: a refused name or link says what it said before.
- Known costs, kept in `server/words.test.ts`: the plural Ratons and a pet rat named Raton are refused; Fish 21488 is refused with 1488; 14 88 over two words swims; Heil alone swims, as leetspeak reads it as Hell; Mood and Flotteur are allowed by name, so a new innocent word caught by a new entry needs its own allowed entry.
- The owner's fish #0 goes through the same check: its name may hold no reserved word, and its site may be `nexlein.dev` or the tank's own address.
- `server/links.ts` refuses the look-alike hosts with `holdsSiteName` (`server/words.ts`), which reads the reserved site names (`SITE_NAMES`) as the name check does.
- ADR 0004 is superseded in part (the reserved names), and ADR 0033 in part (what a site's host may hold).
