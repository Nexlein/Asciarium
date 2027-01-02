# Buttons, cursors and brand images

The pieces the pages share. The other pages: [Design](README.md).

## Buttons

Every button reads as ASCII: its words between brackets, `[ Make your fish ]`. The brackets are drawn on `aria-hidden` spans in `index.html` and `src/ui/bar.html` (their class `bracket` in `src/styles/base.css`), so a screen reader hears the words alone; generated text on the button itself would be read aloud in some browsers. No state fills a button with colour: a state turns the brackets into `> <`, the same width in a monospace font, so nothing moves.

| State           | How                                                                                                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| At rest         | the words and brackets in `--muted`; the one that acts (Make your fish, Add to the tank, Save links, Share, and Report once it asks to confirm) in ink between `--signal` brackets |
| Hovered         | the words in ink between `> <`, `> Make your fish <`; the one that acts keeps its `--signal`. Only on a pointer that hovers: a touch screen keeps the hover after a tap            |
| Open, or chosen | the list's button while the list is open, Feed while it is on, the theme on: in ink between `> <`                                                                                  |
| Off             | half faded (`aria-disabled`, so it keeps the focus), no `> <` on hover                                                                                                             |
| Forced colours  | the system paints each button's border, so every one shows its box; the theme on takes the highlight                                                                               |

Every button is a target's height, 44 px (`--target`), and so is a choice's face in the maker. A few smaller ones serve a mouse (a fish's links, the swatches, the card's corner buttons, the maker's eye): on a touch screen they reach 44 px too ([The tank's look](tank.md#the-tanks-look)). The maker's parts stay the fish's width, about 53 px for two characters and 26 px for the eye, above WCAG 2.5.8's 24 px: wider, the fish would come apart.

An icon in pixels may come first inside the brackets (`src/tank/pixel-art/icons.ts`): Download's arrow into a tray and its menu's frame, sticker and lines, Share's arrow out of a box, Copy link's two sheets, its tick and its cross, Feed's falling crumbs; on a fish's card, the icon alone, its word in its tooltip. The pause is its drawing alone, two bars or a triangle, with no brackets. The bar's buttons keep their brackets tight, `[Midnight]`: the bar stays on one row down to 320 px wide. The maker's choices are boxes with square corners, the same line as the brackets.

## The cursors

The tank has its own cursors, in pixels like its icons ([ADR 0041](../adr/0041-the-tank-s-cursors.md)): `src/tank/pixel-art/cursors.ts` draws them, `npm run media:cursors` writes them to `public/cursors/` and the stylesheet naming them to `src/styles/cursors.css` (`scripts/cursors.ts`), which `src/styles/tank.css` takes.

| Where           | Cursor                                                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A fish          | a hook, as if to catch it: pointing at a fish holds it; over a creature passing by too                                 |
| Feeding         | three crumbs, as on the Feed button, over the water and over a fish                                                    |
| Everywhere else | the system's own: the water, the words, the buttons, the panes, a card, the fields. A larger cursor still serves there |
| Forced colours  | the system's own everywhere, which follow the visitor's colours                                                        |
| Without script  | the system's own everywhere: the theme is set by the script                                                            |

<p align="center">
    <img src="../../public/cursors/fish-midnight-2x.svg" width="28" alt="The hook, in Midnight's ink">
    <img src="../../public/cursors/food-midnight-2x.svg" width="32" alt="The three crumbs, in Midnight's ink">
</p>

Each in the theme's `--ink`, outlined in its `--bg` so that it reads on the water and on a fish, about the size of a system cursor (their drawings in `src/tank/pixel-art/cursors.ts`); a file at the page's size and one at twice it (`image-set()`), for screens of high density; the stylesheet names each by a hash of the file (`?v=`), so a cursor drawn again shows at once. A touch screen shows no cursor. The panes' scrollbars are the browser's, thin, in the ink, clearer under a mouse.

## Brand images

`npm run media:brand` builds the site, previews it and draws, from the real page held still in Midnight with the fish of `FISH` (`scripts/brand-images.ts`) from a fixed seed:

| File                          | Size     | Use                                                                                                                        |
| ----------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `public/og-image.png`, `-fr`  | 1200x630 | the share previews, one per language                                                                                       |
| `public/apple-touch-icon.png` | 180x180  | the icon on a phone's home screen: `favicon.svg` on Midnight's water                                                       |
| `public/favicon.png`          | 48x48    | `favicon.svg`, transparent, for Safari before 26 ([no SVG icon](https://caniuse.com/link-icon-svg)); linked before the SVG |

<p align="center">
    <img src="../../public/og-image.png" width="600" alt="The English share preview: the tank in Midnight, the word Asciarium in ASCII over its line, fish of many colours over kelp, corals, a bottle, a clam and a shrimp">
</p>

A link to a fish shows its own picture, which the server draws ([ADR 0079](../adr/0079-a-picture-for-each-fish-s-link.md)), always in Midnight; the owner's in low poly, under its crown:

<p align="center">
    <img src="../media/fish-link.png" width="405" alt="The picture of a link to Nemo #42: the word Asciarium in ASCII, the fish big in orange, violet and red on the dark water, its name, its number, the day it came, bubbles either side">
    <img src="../media/fish-link-owner.png" width="405" alt="The picture of a link to the owner's fish, in French: a low poly skeleton with an orange tail and a gold crown, its name, its number and the owner's tag">
</p>

`npm run media:fish` draws what it is made from, in `server/picture/` (`scripts/fish-picture.ts`), and these two examples.

The files are committed; draw them again when the look changes. The scripts start Vite through Node, so they run on Windows too.
