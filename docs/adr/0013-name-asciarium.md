# ADR 0013: The project is called Asciarium

- Status: Accepted
- Date: 2026-12-05
- Links: [#2](https://github.com/Nexlein/Asciarium/pull/2)

## Context

"Aquarium" says what the site is, not whose it is. The owner wanted a name that mixes "ASCII" and "aquarium". GitHub, as of 2026-12-05:

| Name         | On GitHub            | Verdict                                                                                                            |
| ------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Asciarium    | free                 | chosen, the owner's idea: "ASCII" reads first, "-arium" says a place                                               |
| Aquascii     | one small repository | short, but the place is gone                                                                                       |
| Asquarium    | free                 | reads as "aquarium"; ASCII hardly shows                                                                            |
| Asciiquarium | 79 repositories      | no: the name of a well-known terminal aquarium ([asciiquarium](https://robobunny.com/projects/asciiquarium/html/)) |

## Decision

| Where         | Name                                                  |
| ------------- | ----------------------------------------------------- |
| Repo          | `Nexlein/Asciarium`                                   |
| Local folder  | `Asciarium`, wherever it is cloned                    |
| Domain        | `asciarium.nexlein.dev` (DNS names are lower case)    |
| Page title    | Asciarium · nexlein.dev (`page.title` in `src/i18n/`) |
| npm package   | `asciarium` (npm names are lower case)                |
| Env variables | `ASCIARIUM_*`                                         |
| Description   | "a shared ASCII aquarium" stays: it says what it is   |

## Consequences

- GitHub redirects the old `Nexlein/aquarium` addresses; the repo itself links to the new name only.
- "aquarium" stays a reserved fish name, next to "asciarium" ([ADR 0004](0004-moderation.md)).
- The rename came before the Vercel project and the DNS record: nothing to move there.

## Errata

- 2026-12-08, Decision, Page title: "Asciarium" → "Asciarium · nexlein.dev", the title the page has had since the rename
- 2026-12-08, Decision, Local folder: "`~/dev/perso/Asciarium`" → "`Asciarium`, wherever it is cloned": a path of one machine
