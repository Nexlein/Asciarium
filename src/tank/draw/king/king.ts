// The look of the owner's fish (docs/adr/0068-the-owner-s-fish.md): a skeleton with a crown, in his own colours. Its
// line is characters as any fish's, so it waves and turns as they do. It is drawn in a style of its own each time it
// comes (docs/adr/0069-the-owner-s-fish-in-several-styles.md): in characters, some of which carry a bone, ribs above
// and below the spine, the skull its crown (crown.ts), the eye its light; or in pixel art or low poly, a part of the
// drawing (skeleton.ts, faceted-skeleton.ts) in each character's place. Its bones and its crown are drawn anew each
// time too. Pure: no page. line.ts writes the line, glyph-element.ts puts its bones in the page
// (src/styles/tank/king.css), src/tank/picture/king-picture.ts draws them on the downloaded picture.
import type { ColouredPart } from '../../../../shared/fish.ts';
import { drawOne, seeded, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { drawCrown } from './crown.ts';
import type { Crown } from './crown.ts';
import { drawFacetedSkeleton } from './faceted-skeleton.ts';
import type { FacetDrawing } from './faceted-skeleton.ts';
import { drawSkeleton, drawingOf } from './skeleton.ts';
import type { Drawing } from './skeleton.ts';

/** What a character carries. In characters: ribs, as long as `size` says, from 0 to 1; the crown on the skull; the
 * eye's light. In a style that is drawn, pixel art or low poly: its own part of the drawing, shown in its place, and
 * the crown on the skull's first. */
export type Bone =
    | { kind: 'rib'; size: number }
    | { kind: 'skull'; crown: Crown }
    | { kind: 'eye' }
    | { kind: 'drawing'; drawing: Drawing | FacetDrawing; crown?: Crown };

/** The crown this bone wears, if it does. */
export const crownOf = (bone: Bone): Crown | undefined => ('crown' in bone ? bone.crown : undefined);

/** The crown worn on these bones, if one is. */
export const crownOn = (bones: readonly Bone[]): Crown | undefined =>
    bones.map(crownOf).find((crown) => crown !== undefined);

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
/** Where the crown stands on the skull's character: on its top, a little back, so the eye stays clear. */
const FOOT = { along: 0.5, down: 0.11 } as const;

/** Its line, from its tail to its mouth, facing right: as many characters in every style. */
const LINE: readonly KingCharacter[] = [
    { character: '>', part: 'tail' },
    { character: '<', part: 'tail' },
    ...RIBS.map((): KingCharacter => ({ character: SPINE, part: 'body' })),
    { character: '(', part: 'body' },
    { character: '°', part: 'eye' },
    { character: '>', part: 'body' }
];
/** Where its skull starts on its line, and how many characters the line and the skull are. */
const SKULL_AT = 2 + RIBS.length;
export const KING_LENGTH = LINE.length;
export const SKULL_LENGTH = KING_LENGTH - SKULL_AT;

/** The bones its characters carry, one for each of its line's, with ribs this long. */
type Style = (ribs: readonly number[], random: Random) => readonly (Bone | undefined)[];

const inCharacters: Style = (ribs, random) => [
    undefined,
    undefined,
    ...ribs.map((size): Bone => ({ kind: 'rib', size })),
    { kind: 'skull', crown: drawCrown(random, FOOT) },
    { kind: 'eye' },
    undefined
];

/** The bones of a style that is drawn: a part of the drawing for each character, and a crown on the skull. */
const drawn = (cells: readonly (Drawing | FacetDrawing)[], crown: Crown): Bone[] =>
    cells.map((drawing, at) => (at === SKULL_AT ? { kind: 'drawing', drawing, crown } : { kind: 'drawing', drawing }));

const inPixels: Style = (ribs, random) => {
    const { cells, foot } = drawSkeleton(ribs, random);
    return drawn(cells.map(drawingOf), drawCrown(random, foot));
};

const inFacets: Style = (ribs, random) => {
    const { cells, foot } = drawFacetedSkeleton(ribs, random);
    return drawn(cells, drawCrown(random, foot));
};

/** Each style it is drawn in, as likely. */
const STYLES = [inCharacters, inPixels, inFacets] as const;

let last: { dress: number; line: readonly KingCharacter[] } | undefined;

/** The king's line, dressed by this number: the same one, the same style, the same bones and crown. The last is kept:
 * a turn asks for it three times in a frame, and he swims alone. */
export function kingOf(dress: number): readonly KingCharacter[] {
    if (last?.dress !== dress) last = { dress, line: dressed(dress) };
    return last.line;
}

function dressed(dress: number): readonly KingCharacter[] {
    const random = seeded(dress);
    const style = drawOne(random, STYLES);
    const bones = style(
        RIBS.map((range) => within(random, range)),
        random
    );
    return LINE.map((each, at) => {
        const bone = bones[at];
        return bone ? { character: each.character, part: each.part, bone } : each;
    });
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
