// The cloud of ink an octopus leaves (docs/adr/0077-passers-by.md): puffs that spread and grow as it thins, drawn in
// its style as any creature is (parts.ts), its stroke how far the cloud has spread. Pure: no page.
import { drawCount, drawOne, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { near } from '../low-poly/solids.ts';
import type { Point } from '../low-poly/solids.ts';
import { TURN } from './parts.ts';
import type { Creature, Part } from './parts.ts';

const CLOUD = {
    puffs: [8, 14],
    /** How large a puff starts, and how many times as large it ends; how far it gets, and its rise, in pixels. */
    size: [4, 9],
    grows: [1.8, 3],
    far: [14, 58],
    rises: [4, 22],
    sides: [6, 8],
    /** How far off its even place round the cloud a puff is, in radians. */
    strays: [-0.4, 0.4]
} as const;

/** The angle from one puff to the next, a sunflower's, in radians: no two lie one behind the other. */
const GOLDEN = 2.4;

/** Seconds a cloud takes to thin out. */
export const THINS = [2.4, 4] as const;

/** A cloud of ink drawn with `random`: its puffs, by how far it has spread. */
export function inkCloud(random: Random): Creature {
    const face = drawOne(random, ['@', '%', '&', '#', '*'] as const);
    const count = drawCount(random, CLOUD.puffs);
    const puffs = Array.from({ length: count }, (_, at) => {
        // Round the cloud and out from its middle, none on another
        const [angle, far] = [at * GOLDEN + within(random, CLOUD.strays), within(random, CLOUD.far)];
        const sides = drawCount(random, CLOUD.sides);
        const turned = random() * TURN;
        return {
            tint: drawOne(random, ['under', 'body', 'seam', 'petal'] as const),
            to: [Math.cos(angle) * far, Math.sin(angle) * far * 0.8] as const,
            rises: within(random, CLOUD.rises),
            size: within(random, CLOUD.size),
            grows: within(random, CLOUD.grows),
            edge: Array.from({ length: sides }, (__, side): Point => {
                const turn = turned + (side / sides) * TURN;
                return near(random, [Math.cos(turn), Math.sin(turn), 0], 0.14);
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
