// The look of the owner's fish (docs/adr/0068-the-owner-s-fish.md): a skeleton with a crown, in his own colours. Its
// line is characters as any fish's, so it waves and turns as they do; some carry a bone: ribs above and below the
// spine, the skull its crown, the eye its light. Pure: no page. line.ts writes the line, glyph-element.ts puts its
// bones in the page (src/styles/tank/king.css), src/tank/card/king-picture.ts draws them on the downloaded picture.
import type { ColouredPart } from '../../../shared/fish.ts';
import type { Pixels } from '../pixel-art/rows.ts';

/** What a character carries: ribs, as long as `size` says, from 0 to 1; the crown on the skull; the eye's light. */
export type Bone = { kind: 'rib'; size: number } | { kind: 'skull' } | { kind: 'eye' };

/** A character of the king's line, in the colour of one of its fish's parts. */
interface KingCharacter {
    character: string;
    part: ColouredPart;
    bone?: Bone;
}

/** The spine, a line as wide as its character, so it runs from one to the next. */
const SPINE = '\u2500';
/** How long the ribs are, from the tail. */
const RIBS = [0.55, 0.8, 1, 1];

/** The king's line, from its tail to its mouth, facing right. */
export const KING: readonly KingCharacter[] = [
    { character: '>', part: 'tail' },
    { character: '<', part: 'tail' },
    ...RIBS.map((size): KingCharacter => ({ character: SPINE, part: 'body', bone: { kind: 'rib', size } })),
    { character: '(', part: 'body', bone: { kind: 'skull' } },
    { character: '°', part: 'eye', bone: { kind: 'eye' } },
    { character: '>', part: 'body' }
];

/** A rib above the spine and its mirror under it, each a character that sweeps back from its foot, in the thick of the
 * spine: its font size, in em of the line's; where its foot is, in em of the line, from the middle of the box of its
 * character on the spine, toward the head and down; how far down its own box its foot is, 1 for the whole of it (the
 * mono font's `\` runs a little out of it). From there it is drawn wider and taller by `wide` and `tall` as its size
 * goes from 0 to 1: whatever its size, it holds to the spine. As in src/styles/tank/king.css. */
export const RIB = {
    above: '\\',
    below: '/',
    font: 0.95,
    from: { along: 0.251, down: 0.07 },
    foot: { above: 1.016, below: 0.109 },
    wide: { least: 0.75, more: 0.35 },
    tall: 0.7
} as const;

/** The crown, a little back on the skull so the eye stays clear: its width, where its left and top sit from its
 * character's, in em of the line, and how far it leans back, in degrees. As in src/styles/tank/king.css. */
export const CROWN = { width: 0.86, left: 0.22, top: -0.5, lean: 9 } as const;

/** The crown in pixels: gold, lit on its points, darker at its foot, a ruby on each side. */
export const CROWN_ART: Pixels = {
    rows: ['o...l...o', 'oo..o..oo', 'ooo.o.ooo', 'olooooolo', 'ooroooroo', 'ddddddddd'],
    palette: { o: '#f3ba25', l: '#ffefa9', d: '#b77610', r: '#ea3c3f' }
};
