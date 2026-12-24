# ADR 0050: Names and links that pass for the site

- Status: Superseded by [ADR 0064](0064-an-export-compares-fish-and-a-linkedin-code-is-no-word.md), partly: the code that ends a LinkedIn address; by [ADR 0067](0067-the-owner-names-his-fish.md), partly: the name of the owner's fish
- Date: 2026-12-18
- Links: [#129](https://github.com/Nexlein/Asciarium/pull/129), [ADR 0004](0004-moderation.md), [ADR 0033](0033-links-on-a-fish.md)

## Context

An audit before the launch (2026-12-18) made fish through the real checks as a troll would. These swam: slurs in the spellings that dodge the lists (Niqqa, Nibba, Phag, Tafiole, Raton), hate phrases and codes (Gas the jews, Führer, SS 1488), self-harm incitement (Kill yourself), and names that pass for the site's staff (Moderator, Staff, Official). Well-known adult sites passed as a fish's site, and so did hosts that pass for the site's own (`asciarium.nexlein.dev.evil.com`, `nexle1n.dev`). On launch day no report counts yet ([ADR 0004](0004-moderation.md)), so the word check is the only guard until the owner sees the fish. The owner chose on 2026-12-18 to add them by kind, in English and French.

## Decision

| Point             | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Words             | slurs, hate, self-harm incitement, adult sites and a few sexual spellings join the owner's lists in `server/words/extra.ts`, matched by the same check as every word (lower case, accents, leetspeak, letters repeated), with their plurals and near spellings. The sexual spellings (Conasse, Couille, Niquer, Sperm, Seggs, Pr0n) are spellings of words the vendored lists refuse already. The hate codes come from the ADL's database; the adult sites from the first 30 of a public ranking and a manual check, each named in the file                                     |
| Read across names | an entry whose letters two innocent words can hold goes in the list of whole words (`WHOLE_WORDS`): Raton alone, Sale raton and Rahowa are refused, Sara Howard, Max Hamster and Monique Rose swim. A whole word must be the entry exactly, so its plurals and feminine forms are listed beside it (Lopettes, Sales juives). A probe of innocent word pairs over the new entries left in the list matched anywhere finds none. An innocent word or phrase that holds one is allowed (Raton laveur, Ratons laveurs, Sperm whale, Flotteur, Pique-niquer, Moral support, Coville) |
| Codes of digits   | 1488 and 8814 are refused inside any word of a name, with the strongest short words: a name needs a letter, so no whole word holds digits alone. SS or HH with 88 (SS88, SS 88, 88 SS, 88 HH) and SS with 1488 are refused as words. 88 or 14 alone swim: years and ages. In a link, a number of 7 digits or more is an id, not a word: a post's number that holds 1488 refuses no link. A shorter one counts, as a troll can pad a code (14888): an item's number such as 21488 refuses its link, and a code doubled (14881488) passes                                         |
| Left out alone    | Heil (leetspeak reads it as Hell; Sieg Heil and its misspellings are refused), retard (French for "late"), Aryan (a first name), Mongol (a people); their hate phrases and the slur Mongoloid are refused                                                                                                                                                                                                                                                                                                                                                                       |
| Staff             | the site's roles are reserved as words, in English and French, as admin and owner were: administrator, moderator, mod, modo, staff, official, support, webmaster, propriétaire, creator, founder and their forms                                                                                                                                                                                                                                                                                                                                                                |
| Look-alikes       | a link that holds the site's name or its owner's, dressed up as a name would be (nexle1n, asc1arium), is refused unless it is his own: for a site's host, `nexlein.dev` and its subdomains, the tank's included; for an account's name, his GitHub account (GitHub asciarium-staff is refused). The old name, aquarium, and the staff words stay free in a link: anyone's aquarium, or a university's staff page, may be a visitor's site                                                                                                                                       |

## Consequences

- The visitor's messages do not change: a refused name or link says what it said before.
- Known costs, kept in `server/words.test.ts`:
    - Raton is refused, as the slur a troll types on launch day: so are Ratons, a pet rat named Raton, Mon Raton, Petit Raton and Ratón Pérez, the tooth mouse. To look at again after the first weeks.
    - Fish 21488 is refused with 1488; 14 88 over two words swims.
    - A staff word glued to another in lower case swims (Modteam, Thestaff), as mydick does, and so does a whole word glued so (Grossecouille); Mods, the 1960s youth culture, is refused.
    - Mood, Flotteur and Coville are allowed by name, so a new innocent word caught by a new entry needs its own allowed entry.
- The owner's fish #0 goes through the same check: its name may hold no reserved word; its site may be `nexlein.dev` or the tank's own address, and its GitHub his own account.
- `server/links.ts` refuses the look-alikes with `holdsSiteName` (`server/words.ts`), which reads the reserved site names (`SITE_NAMES`) as the name check does.
- The defaults on Raton, Heil, 88 and 14, and the sexual spellings were taken for the owner on 2026-12-18; he may overrule them in the lists alone.
- ADR 0004 is superseded in part (the reserved names), and ADR 0033 in part (what a link may hold).

## Errata

- 2026-12-24, Decision, Staff: "webmaster, propriétaire and their forms" → "webmaster, propriétaire, creator, founder and their forms"
