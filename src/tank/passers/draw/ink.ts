// The cloud of ink an octopus leaves (docs/adr/0077-passers-by.md), or of murk where too many crumbs lie
// (docs/adr/0086-the-water-is-alive.md): puffs that spread and grow as it thins, drawn in its style as any creature is
// (parts.ts), its stroke how far the cloud has spread. Pure: no page.
import { drawCount, drawOne, within } from '../../world/chance.ts';
import type { Tint } from '../../low-poly/tints.ts';
import type { Random, Range } from '../../world/chance.ts';
import { ring } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import { TURN } from '../parts.ts';
import type { Creature, Part } from '../parts.ts';

const CLOUD = {
    puffs: [8, 14],
    /** How large a puff starts, and how many times as large it ends; how far it gets, and its rise, in pixels. */
    size: [4, 9],
    grows: [1.8, 3],
    far: [14, 58],
    rises: [4, 22],
    sides: [6, 8],
    /** How far off its round each corner of a puff is, as a share of its size. */
    dents: 0.14,
    /** How far off its even place round the cloud a puff is, in radians. */
    strays: [-0.4, 0.4]
} as const;

/** The angle from one puff to the next, a sunflower's, in radians: no two lie one behind the other. */
const GOLDEN = 2.4;

/** What a cloud is of: the characters it may be drawn in, its puffs' tints, the seconds it takes to thin out, how much
 * it hides of the water at most, 0 to 1, and how often it is drawn again, a share of what a creature is. */
export interface Stuff {
    faces: readonly [string, ...string[]];
    tints: readonly [Tint, ...Tint[]];
    thins: Range;
    hides: Range;
    pace: number;
}

/** An octopus's ink, in its own colours. */
export const INK: Stuff = {
    faces: ['@', '%', '&', '#', '*'],
    tints: ['under', 'body', 'seam', 'petal'],
    thins: [2.4, 4],
    hides: [0.65, 0.95],
    pace: 1
};
/** What rises off crumbs that rot: browns and the green of moss, slow to go. */
export const MURK: Stuff = {
    faces: ['%', '&', '#', '~'],
    tints: ['cork', 'wood', 'moss', 'farLeaf'],
    thins: [7, 14],
    hides: [0.3, 0.6],
    pace: 0.35
};

/** A cloud drawn with `random`: its puffs, by how far it has spread. */
export function cloudOf({ faces, tints }: Stuff, random: Random): Creature {
    const face = drawOne(random, faces);
    const count = drawCount(random, CLOUD.puffs);
    const puffs = Array.from({ length: count }, (_, at) => {
        // Round the cloud and out from its middle, none on another
        const [angle, far] = [at * GOLDEN + within(random, CLOUD.strays), within(random, CLOUD.far)];
        return {
            tint: drawOne(random, tints),
            to: [Math.cos(angle) * far, Math.sin(angle) * far * 0.8] as const,
            rises: within(random, CLOUD.rises),
            size: within(random, CLOUD.size),
            grows: within(random, CLOUD.grows),
            edge: ring(random, [0, 0, 0], {
                across: 1,
                sides: drawCount(random, CLOUD.sides),
                turn: random() * TURN,
                stray: CLOUD.dents
            })
        };
    });
    return ({ stroke }) => {
        const spread = 1 - (1 - stroke) ** 3.4;
        return puffs.map(({ tint, to, rises, size, grows, edge }): Part => {
            const half = size * (1 + (grows - 1) * spread);
            const [x, y] = [to[0] * spread, to[1] * spread - rises * stroke];
            return {
                kind: 'hull',
                tint,
                outline: edge.map(([ex, ey]): Point => [x + ex * half, y + ey * half, 0]),
                domes: [[x - half * 0.15, y - half * 0.2, half * 0.7]],
                face,
                size: half * 1.5
            };
        });
    };
}
