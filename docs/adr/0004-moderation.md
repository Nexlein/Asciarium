# ADR 0004: Moderation: closed fish parts, filtered names, reports after publishing

- Status: Accepted
- Date: 2026-12-05
- Links: [#1](https://github.com/Nexlein/Asciarium/pull/1)

## Context

Anyone can publish a fish with a name, seen by every visitor. Free ASCII drawing would need image moderation. A review queue before publishing would stop a visitor from seeing their fish at once.

## Decision

Fish and names:

| Layer      | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fish shape | assembled from closed lists (tail, body, eye, size) and a colour per part ([ADR 0014](0014-a-free-hue-per-part.md)): the server only accepts known parts and colours                                                                                                                                                                                                                                                                                                                                                      |
| Raw input  | at most 64 UTF-16 units, refused before anything else                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Normalised | NFKC; then no default-ignorable code point (zero-width, fillers), no control or bidi character                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Characters | Latin letters (accents included), digits, space, `-`, `'`, `_`; `’`, `‘`, `ʼ`, `ʻ`, `´` and `` ` `` read as `'` (French Apple keyboards type `’`, German and Spanish ones `´`), `‐` and `‑` as `-`; a letter passes only if lower case without accents gives ASCII, with æ œ ø ß ð þ đ ł ħ ŋ ı spelled out (`foldName`): look-alikes such as `ƒ` or `ȝ` are refused, and so is a letter that needs a combining mark Unicode has no single character for (Yoruba `ọ̀`); one letter at least; spaces collapsed, ends trimmed |
| Length     | 1 to 16 code points, counted by one function the page and the server share                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Reserved   | nexlein, admin, owner, asciarium, aquarium, and look-alikes of them                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Words      | French and English list ([LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words), CC BY 4.0) plus the owner's, matched after lower case, accents and leetspeak are folded, with and without separators; short words only as whole words                                                                                                                                                                                                                                               |

Reports:

| Rule         | Value                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who          | a visitor whose own fish swims (valid cookie; the maker of a hidden or removed fish cannot report): one report per fish each                                                                                        |
| Hides a fish | 3 reports within 24 hours, from 3 different networks (IPv4 /24, IPv6 /48: wider than the limits, so one block of addresses counts once)                                                                             |
| Daily cap    | at most 5 fish hidden automatically a day; past that, reports wait for the owner                                                                                                                                    |
| Alert        | while a hidden fish or a waiting report needs the owner, `/api/health` says so (in public: it tells only that something waits): the uptime check fails, and GitHub mails him                                        |
| Owner        | sees reported and hidden fish, deletes or restores them with a script that talks to Upstash directly, with the REST token from the Upstash console in his `.env.local` (ignored by Git); no admin route on the site |

## Consequences

- No drawing to moderate: only the name can carry abuse.
- Latin script only: names in other alphabets are refused, and look-alike letters cannot slip a banned word through.
- A troll needs a fish of their own to report, and cannot empty the tank in a day.
- The word list is vendored, with its attribution in the repo.
- Out of v1: free drawing in a grid.
