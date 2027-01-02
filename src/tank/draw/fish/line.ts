// A fish's line as it is drawn, character by character, each run in its part's colour: as shared/fish.ts writes it, but
// for the owner's fish, which has a look of its own (king.ts). Everything that draws a fish draws this: the tank
// (render.ts), its card and its row in the list, its picture (src/tank/picture/) and its text. Pure: no page.
import { fishSegments, turned } from '../../../../shared/fish.ts';
import type { FishParts, FishSegment } from '../../../../shared/fish.ts';
import { isOwners } from '../../../../shared/owner.ts';
import type { Random } from '../../world/chance.ts';
import { COLUMN } from '../../world/glyphs.ts';
import type { Bone } from '../king/king.ts';
import { KING_LENGTH, SKULL_LENGTH, kingOf } from '../king/king.ts';

/** A fish to draw: its parts, its number if it has one yet (one being made has none), and the number the owner's is
 * dressed by (Dressed, src/tank/world/school/cast.ts). */
export type Look = FishParts & { number?: number; dress?: number | undefined };

/** Which way a fish faces. */
export type Facing = 'right' | 'left';

/** Which way one faces where it is taken away: either, as in the tank. */
export const drawFacing = (random: Random): Facing => (random() < 0.5 ? 'left' : 'right');

/** A character of a line, and the bone it carries, if any, with the way that one faces and its fish's colours. */
export interface Glyph {
    character: string;
    bone?: Bone & { facing: Facing; colours: FishParts['colours'] };
}

/** Characters side by side in one colour. */
export interface Run {
    colour: FishSegment['colour'];
    glyphs: Glyph[];
}

/** The fish's line facing its way, from left to right. */
export function lineOf(fish: Look, facing: Facing): Run[] {
    if (!isOwners(fish))
        return fishSegments(fish, facing).map(({ text, colour }) => ({
            colour,
            glyphs: Array.from(text, (character) => ({ character }))
        }));
    const right = kingOf(fish.dress ?? 0).map(({ character, part, bone }) => ({
        colour: fish.colours[part],
        glyphs: [
            {
                character: facing === 'right' ? character : turned(character),
                ...(bone && { bone: { ...bone, facing, colours: fish.colours } })
            }
        ]
    }));
    return facing === 'right' ? right : right.toReversed();
}

/** These characters as text. */
export const textOf = (glyphs: readonly Glyph[]): string => glyphs.map(({ character }) => character).join('');

/** The bones these characters carry, from left to right: the owner's fish's; none on another's. */
export const bonesOf = (line: readonly Pick<Run, 'glyphs'>[]) =>
    line.flatMap(({ glyphs }) => glyphs).flatMap(({ bone }) => bone ?? []);

/** How many characters the fish's line has. */
export function lengthOf(fish: Look): number {
    if (isOwners(fish)) return KING_LENGTH;
    return lineOf(fish, 'right').reduce((sum, { glyphs }) => sum + glyphs.length, 0);
}

/** How wide its line is, in em of its characters. */
export const widthOf = (fish: Look): number => lengthOf(fish) * COLUMN;

/** How many of them are its head, which turns round in one piece: the skull of the owner's fish, one on any other. */
export const headOf = (fish: Look): number => (isOwners(fish) ? SKULL_LENGTH : 1);
