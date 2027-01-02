// The crown of the owner's fish in low poly (docs/adr/0075-low-poly.md): points folded along their middle on a band,
// round as a ring seen from the front, stones set in it. Each side is the other's mirror, as in every style
// (crown.ts). Pure: no page.
import { cap, facesOf, quad, ring } from '../../low-poly/solids.ts';
import type { Point, Solid } from '../../low-poly/solids.ts';
import type { Paint } from '../../low-poly/tones.ts';
import { drawOne, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';

export type CrownColour = 'gold' | 'jewel';

/** Its measures, in the pixels of the crown in pixel art: how many points it may have, half its width with three or
 * more, how high its band is, and its highest points; how high the lowest are, of that; how far its points lean
 * out. */
const SHAPE = {
    points: [3, 3, 4, 5],
    half: { few: [3.2, 4.2], more: [3.9, 4.9] },
    band: [1.2, 1.7],
    tall: [4.6, 6.3],
    lower: [0.7, 1],
    flare: [1, 1.22]
} as const;
/** How likely its middle points are the highest, not its side ones, and its tips hold a stone. */
const CHANCE = { middle: 0.6, tipped: 0.45 } as const;
/** How far the fold of a point comes out, and its sides go back on a side of the crown; how far in its band's foot
 * is. */
const DEPTH = { fold: 1, round: 1.2, foot: 0.7 } as const;
/** Its stones, half their width: how many on its band, one for each point at most, spread over this much of it. */
const STONE = { size: [0.5, 0.7], band: [1, 3, 5], spread: 0.75 } as const;

/** A crown, its foot along its bottom, and its tips, from the middle of its foot. */
export function drawFacetedCrown(random: Random): { solid: Solid<CrownColour>; tips: { x: number; y: number }[] } {
    const count = drawOne(random, SHAPE.points);
    const half = within(random, count === 3 ? SHAPE.half.few : SHAPE.half.more);
    const [band, tall, lower] = [within(random, SHAPE.band), within(random, SHAPE.tall), within(random, SHAPE.lower)];
    const flare = within(random, SHAPE.flare);
    const isMiddleHigh = random() < CHANCE.middle;
    const size = within(random, STONE.size);
    const high = tall + size;
    const at = (x: number, up: number, out: number): Point => [
        half + x,
        high - up,
        out - DEPTH.round * (x / half) ** 2
    ];
    const wide = (2 * half) / count;
    const middles = Array.from({ length: count }, (_, point) => (point + 0.5) * wide - half);
    const tips = middles.map((x) => {
        const away = Math.abs(x) / half;
        return { x: x * flare, y: tall * (lower + (1 - lower) * (isMiddleHigh ? 1 - away : away)) };
    });
    const gold = middles.flatMap((x, point) => {
        const { fold, foot } = DEPTH;
        const ridge = at(x, band, fold);
        const tip = at(tips[point]!.x, tips[point]!.y, 0);
        return [-1, 1].flatMap((side) => {
            const edge = x + (side * wide) / 2;
            const shoulder = at(edge, band, 0);
            return [[shoulder, ridge, tip]].concat(quad(at(edge, 0, -foot), at(x, 0, fold - foot), ridge, shoulder));
        });
    });
    const stone = (x: number, up: number) => {
        const middle = at(x, up, DEPTH.fold);
        return cap(ring(random, middle, { across: size, sides: 4 }), [middle[0], middle[1], middle[2] + size]);
    };
    const set = Math.min(count, drawOne(random, STONE.band));
    const apart = set > 1 ? (2 * STONE.spread * half) / (set - 1) : 0;
    const stones = Array.from({ length: set }, (_, each) => stone((each - (set - 1) / 2) * apart, band / 2));
    const tipped = random() < CHANCE.tipped ? tips.map(({ x, y }) => stone(x, y)) : [];
    const faces = [...facesOf('gold', gold), ...facesOf('jewel', [...stones.flat(), ...tipped.flat()])];
    return { solid: { wide: 2 * half, high, faces }, tips };
}

/** What it is painted with, in these hues. */
export function crownPaints(gold: number, jewel: number): Record<CrownColour, Paint> {
    const stone = { l: 0.64, c: 0.21, h: jewel };
    return {
        gold: { night: { l: 0.8, c: 0.16, h: gold }, day: { l: 0.75, c: 0.155, h: gold } },
        jewel: { night: stone, day: stone }
    };
}
