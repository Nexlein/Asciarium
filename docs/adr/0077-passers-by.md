# ADR 0077: Creatures that pass by

- Status: Superseded by [ADR 0086](0086-the-water-is-alive.md), partly: how many files a visit asks for
- Date: 2026-12-24
- Links: supersedes [ADR 0059](0059-lighter-frames-and-fewer-requests.md), partly; [ADR 0010](0010-accessibility-and-motion.md), [ADR 0018](0018-tank-engine.md), [ADR 0032](0032-ascii-and-pixel-art-mixed.md), [ADR 0036](0036-the-page-arrives-from-above-the-water.md), [ADR 0048](0048-the-seabed-s-budget-and-its-pieces-ranges.md), [ADR 0075](0075-low-poly.md), [ADR 0076](0076-low-poly-on-the-seabed.md)

## Context

The tank holds the visitors' fish and a floor. The owner asked for something rarer: now and then a large creature that is nobody's fish swims through, says a word perhaps, does something when touched, and goes. He chose four, asked for each of the tank's three styles, and for chance everywhere: who comes and when, its shape, its style, how it swims, how fast, whether it stops, turns back, hurries or stays.

## Decision

- **Four creatures** (`src/tank/passers/`): an octopus, a shrimp, a jellyfish and a turtle. Each is one maker that draws its parts once from ranges, then gives where they are at any moment (`parts.ts`): its stroke, the sway of what trails, and how it holds itself. Three dressers read the same parts: characters, pixels, low poly (`characters.ts`, `pixels.ts`, `facets.ts`). A creature is drawn in one of them, by the visit's mix ([ADR 0076](0076-low-poly-on-the-seabed.md)).
- **Its postures**: how far it is drawn in, spread, leaning and tilted, mixed as it swims and as it rests, and it goes from one to the next a little at a time. It turns and faces the other way by its parts, not by a transform on its drawing (`whole.ts`): the light still falls from where it is, and its pixels stay square.
- **When** (`visits.ts`): at least fifteen seconds after the page has arrived or after the last one has left, then at any moment, none likelier than the next. How long that takes on average is drawn once a visit, from about a minute and a half to eight minutes. One visitor may see one at once, another none in ten minutes. Each comes alone, or two or three alike, two at most on a phone; in any of the three planes; seldom a little one, more seldom a giant.
- **Its way** (`crossing.ts`): straight through, from place to place, in and back out, in a hurry, at home for a minute or two, or a look in from the edge. What each kind is like is one table (`habits.ts`): its size, speed and stroke, the ways and the edges it takes more readily, its postures and its reactions. A shrimp hurries more often than a turtle; a jellyfish hardly ever does. It fades as it nears the surface, and lets out no bubble from the far plane: they would cross the planes before it.
- **What it says** (`src/i18n/phrases.ts`): lines for all of them, for each kind, and for a press, in both languages, in one file the owner edits. A creature says none, one or two as it goes, and answers about one press in two. A line stands over it or under it, clear of the words, of any open pane and of the bar's controls, one at a time in the tank; the creature goes slower while it speaks.
- **Touched**, each kind does one of its own three or four things, never the same twice running: ink, other colours, a roll, a dart backward, light in the dark, bubbles; a turtle draws into its shell, though a sea turtle cannot, since everyone expects it to. It takes the press: no ring on the water, no fish taken. A fish the mouse already rests on stays held as a creature passes over the two, until the mouse moves on. While the visitor feeds the fish, a press drops food as anywhere else.
- **Looks only**: its plane and its lines are hidden from assistive technology, and no keyboard way leads to it. It tells nothing, and nothing depends on it.
- **It moves with the tank's frames alone.** The pause holds it where it is, and it takes no press then. In reduced motion none comes, and one there goes.
- **Its script comes apart**, with the first frame after the page has arrived. The page's own script does not grow for what comes later, and a page held still never asks for it. If it cannot be had, none passes and the tank goes on.

Not chosen:

- Passers among the fish of the world (`src/tank/world/`): a fish is a line of characters with a place in the cast, a card and a row in the list. These share its water, its bubbles and the visit's mix of styles; their own random moves no fish's.
- A button, or an announcement to a screen reader: it would call for attention, minutes apart, over nothing to do.
- A line a visitor types: that is a chat, with what it takes to moderate one.
- A fifth, very rare one: an idea kept for later.

## Consequences

- One more file for each visit with motion on: five of the tank's own, where [ADR 0059](0059-lighter-frames-and-fewer-requests.md) had four, the fifth once the page is there. It holds the creatures, their dressers and their lines, about 16 KB gzip.
- A new kind is a maker and a row in `habits.ts`, with its lines in `phrases.ts`; a fourth style is one more dresser. The recipe: [Add a creature that passes by](../recipes.md#add-a-creature-that-passes-by).
- A drawing is changed about nine to twenty-two times a second, by its style, and moved at each frame. On a laptop, a tank the size of a phone takes up to 10 % more of one core while one is in sight, at the same number of frames a second.
- Tests: the modules' own, beside them in `src/tank/passers/`, and `e2e/tank-passers.spec.ts` for the page.
