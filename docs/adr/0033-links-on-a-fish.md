# ADR 0033: Links on a fish

- Status: Superseded by [ADR 0050](0050-names-and-links-that-pass-for-the-site.md), partly: what a link may hold; by [ADR 0062](0062-the-backup-keeps-the-links-taken-off.md), partly: the mark through a backup
- Date: 2026-12-12
- Links: [ADR 0003](0003-one-fish-per-browser-signed-cookie.md), [ADR 0004](0004-moderation.md), [ADR 0005](0005-strict-csp-no-third-party.md), [ADR 0010](0010-accessibility-and-motion.md), [ADR 0017](0017-backup-the-fish-only.md), [ADR 0019](0019-list-in-words.md)

## Context

The owner wants a visitor to leave a way to reach them: a LinkedIn profile, a GitHub account or their own site, shown on their fish's card, and changed whenever they like after the fish is made. A link seen by every visitor draws spam, phishing and people passing for someone else, so the links must stay as closed as the fish's parts are ([ADR 0004](0004-moderation.md)). The kinds of link will change: adding, dropping or changing one must stay one entry, not a change across the code.

Proving that an account is the visitor's own was weighed and left out:

| Option                        | Verdict                                                                                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A code sent by e-mail         | no: an e-mail proves nothing about a GitHub or LinkedIn account; it needs a mail service and keeps addresses                                                           |
| Sign-in with GitHub (OAuth)   | not now: real proof, but a secret, a callback, friction ([ADR 0003](0003-one-fish-per-browser-signed-cookie.md)); only for GitHub. A later "checked" mark could use it |
| Sign-in with LinkedIn (OIDC)  | no: it gives a name, an e-mail and a picture, not the profile's address, so the link cannot be checked                                                                 |
| A token on the visitor's site | no: the server would fetch addresses visitors choose                                                                                                                   |
| No proof, said plainly        | chosen: the links are the visitor's word; the card shows them as they are, the legal notice says they are not checked, reports and the owner take a bad one off        |

## Decision

- **One list of link kinds** (`shared/links.ts`), for the page and the server alike. Each kind says how a visitor's input reads (to the value kept, or a refusal and why), the address built from that value, and what the card shows beside the kind's name. Every check, the API, the maker's fields, the card, the list and the tests go through the list: a new kind is one entry and its words in English and French; a dropped kind's stored links are skipped as a fish is read, so no stored fish breaks.

    | Kind     | The visitor types                          | Kept                                        | The address                          | Shown          |
    | -------- | ------------------------------------------ | ------------------------------------------- | ------------------------------------ | -------------- |
    | LinkedIn | the profile's address, or its name         | the name: 3 to 100 letters, digits, hyphens | `https://www.linkedin.com/in/<name>` | `<name>`       |
    | GitHub   | the account's address, `@name` or the name | the name, as GitHub allows it (39 at most)  | `https://github.com/<name>`          | `<name>`       |
    | Site     | an address                                 | the address, cleaned                        | the address kept                     | its host, path |

    The server builds the LinkedIn and GitHub addresses itself, so neither can lead anywhere else. A site is the only free address, so it passes more: `https` only, a host name of Latin letters, digits and hyphens with a dot (no IP address, no port, no `xn--` look-alikes), no user name or password, no query or fragment, 100 characters at most, no link shortener (a short list on the server), and the name filter's words checked in its host and path ([ADR 0004](0004-moderation.md)).

- **One link of each kind at most**, all optional. A fish keeps them in an optional `links` field, read with a default as any new field of a fish ([ADR 0017](0017-backup-the-fish-only.md)): stored fish and backups without it stay valid, and the backup keeps its version.
- **Made with the fish, changed after**: `POST /api/fish` takes them, and `PATCH /api/me` changes them while the fish swims. The cookie proves the fish is the visitor's ([ADR 0003](0003-one-fish-per-browser-signed-cookie.md)); the request passes the same checks as the others (Origin, size, a known field only), with counts of changes a day per fish, per network address and per network block (`LIMITS` in `server/rules.ts`). Only the links change: the name and the fish stay as made, so no name gets past the filter afterwards. An empty field takes its link off.
- **In the page**: the card shows the links under the date, each row a link with its kind beside it; a pointer may move onto the card to follow one, and a tap shows the card with its links on a touch screen. The card stays hidden from screen readers and its links out of the Tab order; under the list's rows, the chosen fish's links, for the keyboard and screen readers. The maker takes the links last, none needed, and a button beside the count opens a pane to change them while the visitor's fish swims ([ADR 0010](0010-accessibility-and-motion.md), [ADR 0019](0019-list-in-words.md)). Each link opens in a new tab with `rel="nofollow ugc noopener noreferrer"`: no search ranking for a spammer, no hold on the tank's page, no address sent along. Leaving for a link is a navigation, which the strict CSP does not touch ([ADR 0005](0005-strict-csp-no-third-party.md)).
- **Moderation**: a report hides the fish and its links ([ADR 0004](0004-moderation.md)); the owner may also take a fish's links off and leave it swimming (`npm run moderate`). Taken off by the owner, they stay off: the visitor's changes are refused from then on (`links-locked`), before the day's count, so a notice about a link is answered once. The mark lives beside the fish in the store, not in its JSON: a backup loaded into an empty store forgets it, and the owner takes the links off again.
- **Privacy**: links are personal data the visitor publishes. They live with the fish, go with it when it is removed, and leave the store at once when the visitor takes them off. The legal notice says what is kept, shown, not checked, and how to take it off; its wording waits for the owner.

## Consequences

- A visitor may pass for someone else with another person's address. Nothing checks it; reports and the owner answer it.
- A changed link reaches other visitors as the list's cache renews (`LIST_CACHE`, under a minute); the visitor's own page shows it at once.
- A new kind of link is an entry in `shared/links.ts` and its words; the tests go over every entry.
