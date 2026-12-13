# ADR 0037: Download a fish as a picture

- Status: Accepted
- Date: 2026-12-13
- Links: [ADR 0005](0005-strict-csp-no-third-party.md), [ADR 0010](0010-accessibility-and-motion.md), [ADR 0030](0030-the-decor-is-generated-from-rules.md)

## Context

The owner wanted visitors to take a fish away, above all their own, to share it (2026-12-13). Four questions were open: whose fish, in what format, how the picture looks, and how the button looks while it stays in the site's style. A mockup showed the picture in both themes, the other formats, and where the button would go; the owner took the proposal, with a picture only for now and the other formats noted for later.

## Decision

| Point      | Choice                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whose fish | any fish swimming: the tank is public, a picture of another's fish is no more than a screenshot, and one button in one place reads more simply than a button for one's own fish only                                                                                                                                                                                                                                |
| Format     | a PNG the size of a share picture, 1200x630, drawn twice over (2400x1260), sharp on a phone: it posts anywhere, LinkedIn and messages included. Text to copy, an animated GIF (an encoder: a dependency, or one written here) and a sticker on a clear background wait for later, in the owner's notes                                                                                                              |
| The look   | the tank's water in the page's theme, the fish big in its colours on a glow of its body's colour, its name and number under it, the day it came in the page's language, the site's address in a corner, all in the page's mono font; trails of bubbles either side, drawn from ranges (`BUBBLES` in `src/tank/postcard.ts`), so no two pictures are the same                                                        |
| Made where | in the browser, on a canvas, with the colours and the font the page already has (`src/tank/download.ts`): nothing is sent, no request, no dependency. Saved through a link to the picture with `download` set, its file named after the fish in ASCII: `asciarium-nemo-12` for Nemo #12                                                                                                                             |
| The button | a pixel icon, an arrow into a tray, then the word, between the brackets every button has: `[ ↓ Download ]`. The word, because an icon alone may be read as share, save or import. On a fish's card, for a mouse or a finger, out of the Tab order as its links; in the list's foot for every visitor, for the keyboard and screen readers, beside Report, which still shows only while the visitor's own fish swims |

## Consequences

- The list's foot shows for every visitor once the fish are in: Report hides alone (`enable` in `src/tank/report.ts`), not the whole foot.
- A theme added later needs nothing here: the picture reads the page's tokens as the browser works them out.
- The CSP stays as it is: a canvas, a `blob:` address followed by a link with `download`, and fonts from the site need no new source.
- Tests: `src/tank/postcard.test.ts` (the bubbles' places and growth, the file's name), `e2e/tank-download.spec.ts` (the list by keyboard, the card by mouse and finger, the PNG's size, the fish's colours and the theme read back from the picture, in every browser).
