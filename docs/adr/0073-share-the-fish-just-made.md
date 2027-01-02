# ADR 0073: Share the fish just made

- Status: Superseded by [ADR 0079](0079-a-picture-for-each-fish-s-link.md), partly: the picture the link shows; and by [ADR 0087](0087-share-and-take-a-fish-away.md), partly: what the share menu is given, and the button beside it
- Date: 2026-12-24
- Links: [ADR 0022](0022-make-a-fish-in-the-page.md), [ADR 0039](0039-a-link-to-a-fish.md)

## Context

A visitor wants to show their fish the moment it swims. Its link was already there, but behind the fish: on its card, which a finger has to catch, or in the list's foot. On a phone, a copied link still has to be carried to another app and pasted. The one moment everyone looks at the same place is just after making the fish, at the line "Your fish Bulle swims in the tank."

## Decision

| Point          | Choice                                                                                                                                                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where          | one button beside that line, under it where both do not fit, in the place of the maker's as the page's strong one                                                                                                                                                |
| Under a finger | `[ Share ]`: the device's own share menu ([Web Share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)), with the fish's link and "My fish Bulle swims in Asciarium."                                                                           |
| Otherwise      | `[ Copy link ]`, as the card's and the list's: with a mouse, even where the computer has such a menu; on a device without one, or whose menu refuses the link. A menu that fails turns the button into this one for good; one closed by the visitor does nothing |
| How long       | the visit the fish was made on, as long as it swims. Later, its card has its link                                                                                                                                                                                |
| Sent           | nothing: the menu belongs to the device, and the site hears neither of it nor of the copy                                                                                                                                                                        |

## Consequences

- A failed menu's link is copied at once where the browser allows it. Safari and Firefox copy only within the press itself, so there the cross shows and the next press copies.
- A menu that finds nothing to share with answers as one the visitor closed, so that press shows nothing.
- The button lives and goes with its line: another thing said there (a link that could not be saved, the fish hidden) takes it away.
- On a phone the fish swim under it, as under the other buttons ([ADR 0066](0066-on-a-phone-the-water-comes-first.md)).
- The focus still goes to the list's button once the fish is made. On that visit, Tab goes from it to this button, then into the list if it is open.
- With the list open, two buttons read "Copy link": this one is named after its fish, "Copy link (Bulle)".
- The link shows the site's picture, not the fish's, as [ADR 0039](0039-a-link-to-a-fish.md) says.
- Tests: `src/tank/share/share-button.test.ts` (the menu, the copy, a menu closed or failed), `src/tank/own.test.ts` (when it is offered), `e2e/tank-fish-link.spec.ts`, `e2e/tank-phone.spec.ts` (the fish under it), `e2e/a11y.spec.ts`.

## Errata

- 2027-01-02, Consequences: `src/tank/panes/share-button.test.ts` → `src/tank/share/share-button.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
