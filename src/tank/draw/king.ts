// The look of the owner's fish (docs/adr/0068-the-owner-s-fish.md): a skeleton with a crown, in his own colours. Its
// line is characters as any fish's, so it waves and turns as they do; some carry a bone: ribs above and below the
// spine, the skull its crown (crown.ts), the eye its light. Its ribs and its crown are drawn anew each time it comes.
// Pure: no page. line.ts writes the line, glyph-element.ts puts its bones in the page (src/styles/tank/king.css),
// src/tank/card/king-picture.ts draws them on the downloaded picture.
import type { ColouredPart } from '../../../shared/fish.ts';
import { seeded, within } from '../world/chance.ts';
import { drawCrown } from './crown.ts';
import type { Crown } from './crown.ts';

/** What a character carries: ribs, as long as `size` says, from 0 to 1; the crown on the skull; the eye's light. */
export type Bone = { kind: 'rib'; size: number } | { kind: 'skull'; crown: Crown } | { kind: 'eye' };

/** A character of the king's line, in the colour of one of its fish's parts. */
interface KingCharacter {
    character: string;
    part: ColouredPart;
    bone?: Bone;
}

/** The spine, a line as wide as its character, so it runs from one to the next. */
const SPINE = '\u2500';
/** How long the ribs are, from the tail, each drawn between these. */
const RIBS = [
    [0.45, 0.65],
    [0.7, 0.9],
    [0.9, 1],
    [0.8, 1]
] as const;

/** The king's line, from its tail to its mouth, facing right, dressed by this number: the same one, the same ribs and
 * crown. */
export function kingOf(dress: number): KingCharacter[] {
    const random = seeded(dress);
    const ribs = RIBS.map((range) => within(random, range));
    return [
        { character: '>', part: 'tail' },
        { character: '<', part: 'tail' },
        ...ribs.map((size): KingCharacter => ({ character: SPINE, part: 'body', bone: { kind: 'rib', size } })),
        { character: '(', part: 'body', bone: { kind: 'skull', crown: drawCrown(random) } },
        { character: '°', part: 'eye', bone: { kind: 'eye' } },
        { character: '>', part: 'body' }
    ];
}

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
