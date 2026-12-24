# ADR 0071: The owner's links are his fish's alone

- Status: Accepted
- Date: 2026-12-24
- Links: supersedes [ADR 0050](0050-names-and-links-that-pass-for-the-site.md), partly; [ADR 0068](0068-the-owner-s-fish.md)

## Context

[ADR 0050](0050-names-and-links-that-pass-for-the-site.md) refuses a link dressed up as the owner's, and takes his real ones on any fish: the server could not tell his fish from another. So anyone could make a fish that links his GitHub account and his site. A search by GitHub name gives the newest fish first, `SEARCH_MOST` at most: `nexlein` would have found that fish before his, and a few more of them would have hidden his. Since [ADR 0068](0068-the-owner-s-fish.md), his fish is known: #0.

## Decision

- Only #0 may hold the owner's own links: his GitHub account, and `nexlein.dev` with its subdomains (`ownersLink` in `server/links.ts`). On any other fish they are refused as the look-alikes are: 400 `bad-link`, reason `refused`.
- Making a fish refuses them always: #0 swims already, and a fish has no number before it is made.
- A page of his GitHub account given as a fish's site (`github.com/Nexlein/Asciarium`) stays anyone's to link: no search looks at sites.
- LinkedIn stays as it was: `nexlein` is refused there, and the owner's profile, under his own name, is a link like any other.

## Consequences

- A visitor who works with the owner cannot link his site from their fish: the message is the one of any refused link.
- After a lost database, his new #0 takes its links once it swims, from its card, not as it is made.
- A fish made before this keeps its links until they change; `npm run moderate -- unlink` takes them off.
