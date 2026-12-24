// A creature that passes by in low poly (docs/adr/0075-low-poly.md): its parts as flat faces. Pure: no page.
import { cap, facesOf, limb, mesh, ring } from '../low-poly/solids.ts';
import type { Face, Point } from '../low-poly/solids.ts';
import { eye } from '../seabed/low-poly/model.ts';
import type { Tint } from '../seabed/low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { MIDWAY, TURN } from './parts.ts';
import type { Creature, Moment, Part } from './parts.ts';

type Hull = Extract<Part, { kind: 'hull' }>;
const pointsOf = ({ outline, domes }: Hull): readonly Point[] => [...outline, ...domes];

/** A mark is a stone of so many sides, each corner so far off its place, as a share of its size. */
const MARK = { sides: 5, stray: 0.2 } as const;

/** A creature as faces, at any moment. Its hulls are cut once: only their corners move, or its facets would flicker as
 * it swims. What else is drawn is by `seed`, the same at every moment. */
export function facesOfCreature(partsAt: Creature, seed: number) {
    const cuts = partsAt(MIDWAY).map((part) => {
        if (part.kind !== 'hull') return [];
        const points = pointsOf(part);
        return mesh(part.outline, part.domes).map((corners) => corners.map((corner) => points.indexOf(corner)));
    });
    return (moment: Moment): Face<Tint>[] => {
        const random = seeded(seed);
        return partsAt(moment).flatMap((part, at): Face<Tint>[] => {
            if (part.kind === 'hull') {
                const points = pointsOf(part);
                return cuts[at]!.map((corners) => ({
                    colour: part.tint,
                    points: corners.map((corner) => points[corner]!)
                }));
            }
            if (part.kind === 'limb') return facesOf(part.tint, limb(part.line, part.widths));
            if (part.kind === 'eye') return eye(random, part.at, part.size, part.look);
            const [x, y] = part.at;
            const round = ring(random, [x, y, 0], { across: part.size, turn: random() * TURN, ...MARK });
            return facesOf(part.tint, cap(round, [x - part.size * 0.17, y - part.size * 0.24, part.size * 0.6]));
        });
    };
}
