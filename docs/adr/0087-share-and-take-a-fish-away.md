# ADR 0087: Share and take a fish away

- Status: Accepted
- Date: 2027-01-01
- Links: supersedes [ADR 0037](0037-download-a-fish-as-a-picture.md) and [ADR 0073](0073-share-the-fish-just-made.md), partly; [ADR 0079](0079-a-picture-for-each-fish-s-link.md), [ADR 0085](0085-the-whole-seabed-in-three-styles.md)

## Context

A fish could be taken away as a picture, from its card or the list, not at the moment its maker looks at it. A phone's share menu sent its link alone. Every picture had the same bare water but for its bubbles, and the two other formats the owner had in mind, a sticker and a text to paste, waited. The owner chose, from pictures of each: the picture and its link together, a small decor drawn at random, and a sticker outlined in white.

## Decision

| Point                 | Choice                                                                                                                                                                                                                                         | Where                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| One button, a menu    | Download opens three choices: picture, sticker, copy as text. In three places: the card's corner, the list's foot, and beside Share once a fish is made                                                                                        | `share/take-away.ts`, `panes/menu.ts`              |
| The menu              | the browser's own popover, right after its button: a press elsewhere or Escape closes it and does nothing else, the focus and the Tab order follow. Without popovers (before Chrome 114, Firefox 125, Safari 17), the button saves the picture | `panes/menu.ts`                                    |
| The picture's decor   | rays, the water's light, and a floor composed and drawn by the seabed's own code, then painted from the page: whatever the seabed learns to draw, the picture draws too                                                                        | `picture/scenery.ts`, `picture/element-picture.ts` |
| Readable              | the floor is drawn wider than the picture, which shows a part of it with nothing tall behind the fish and its words                                                                                                                            | `shownFrom` and `clearOf` in `picture/postcard.ts` |
| The sticker           | the fish alone on a clear ground, a white outline round it, in the same colours whatever the theme: it goes on light chats, dark ones and photos. It leans, and bubbles leave its mouth                                                        | `picture/sticker.ts`                               |
| The text              | its line of characters, bubbles after its mouth, its name and number, its link, a line each: a chat's font is seldom monospace, so no line leans on the one above                                                                              | `share/fish-text.ts`                               |
| Its way               | right or left, drawn each time, in all three: a drawn skeleton and its crown are mirrored, and lit for it, as in the tank                                                                                                                      | `drawFacing` in `draw/fish/line.ts`                |
| Share, under a finger | the picture, painted on the press, and the link **in the text**: an app given a file drops the address beside it. By the link alone where the menu takes no picture (Firefox), or none could be painted in four seconds                        | `share/share-button.ts`                            |

Paths in `src/tank/`.

Not chosen:

- An animated GIF: an encoder, a dependency or a large script of ours, for a heavy file.
- A theme to pick for the picture: it is the page's, one press away.
- A share menu with a mouse: the page's address and the files are at hand there.
- A decor of its own for the picture: a second seabed to keep in step with the first.

## Consequences

- Each picture, sticker or text is drawn anew, from ranges (`POSE`, `SCENERY`, `DRAWN`, `BUBBLES`): two alike would be a rare chance. Only what must be read stays in its place: the words; a sticker's colours stay dark enough for white.
- Nothing is sent, no dependency, the CSP as it was. What paints a file is a script of its own (`picture/fish-file.ts`, 7 kB compressed), fetched as a menu or Share is offered: the page is lighter than before, as few visitors take a fish away. A picture takes a few tenths of a second, two or three on a phone six times slower than a computer; a browser keeps a press good for a share for five.
- A picture is heavier, about 1 MB: a soft gradient does not pack well in a PNG.
- In forced colours the picture has its water and its bubbles, no other decor: the system takes its colours away.
- A new thing on the seabed made of anything but characters, outlines or paths needs a line in `picture/element-picture.ts`.
- The picture a link shows ([ADR 0079](0079-a-picture-for-each-fish-s-link.md)) keeps its plain water and its fish facing right: the server has no page to lay a floor out in, and a link shows one picture, always the same.
- Tests: `src/tank/picture/postcard.test.ts`, `src/tank/picture/fish-picture.test.ts`, `src/tank/picture/sticker.test.ts`, `src/tank/share/fish-text.test.ts`, `src/tank/share/outcome.test.ts`, `src/tank/share/share-button.test.ts`; `e2e/tank-download.spec.ts` (each format read back, the menu by keyboard, mouse and finger), `e2e/tank-fish-link.spec.ts` (the share), `e2e/a11y.spec.ts`.

## Errata

- 2027-01-02, Decision and Consequences: `card/take-away.ts`, `card/fish-text.ts`, `draw/line.ts`, `panes/share-button.ts`, `src/tank/card/fish-text.test.ts`, `src/tank/card/outcome.test.ts`, `src/tank/panes/share-button.test.ts` → `share/take-away.ts`, `share/fish-text.ts`, `draw/fish/line.ts`, `share/share-button.ts`, `src/tank/share/fish-text.test.ts`, `src/tank/share/outcome.test.ts`, `src/tank/share/share-button.test.ts`, the folders of src/tank/ sorted by job ([ADR 0088](0088-the-tank-s-folders-need-each-other-one-way.md))
