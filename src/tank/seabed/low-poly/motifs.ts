// The seabed's low poly motifs (docs/adr/0076-low-poly-on-the-seabed.md): the twins of a few single characters, as the
// pixel ones are (src/tank/seabed/motifs.ts), each in its character's place and colour: a shell or a stone buried in
// the sediment, a pair of eyes in a cave. A unit is a CSS pixel. Pure: no page.
import { drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { glint, stone } from '../../low-poly/motifs.ts';
import type { Motif } from '../../low-poly/motifs.ts';
import { facesOf, moved } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import { fan } from './shells.ts';

/** A buried stone: its sides, how far across from its middle, how uneven. */
const STONE = { sides: [5, 6], across: [1.6, 2.7], stray: 0.2 } as const;

/** A stone in the sediment. */
export function pebble(random: Random): Motif {
    return stone(random, drawCount(random, STONE.sides), within(random, STONE.across), STONE.stray);
}

/** A buried shell: how far its fan reaches from its hinge, how far it opens either side, in radians, its ribs, and how
 * far out they come. */
const SHELL = { reach: [4.2, 4.85], spread: [0.55, 0.8], ribs: [2, 4], rise: 1.2 } as const;

/** A shell in the sediment: a fan of ribs over its hinge, each folded. */
export function shell(random: Random): Motif {
    const reach = within(random, SHELL.reach);
    const spread = within(random, SHELL.spread);
    const half = Math.sin(spread) * reach;
    const ribs = fan(random, [half, reach], {
        across: reach,
        spread,
        ribs: drawCount(random, SHELL.ribs),
        rise: SHELL.rise
    });
    return { wide: 2 * half, high: reach, faces: facesOf('own', ribs) };
}

/** Eyes in a cave: how far across from its middle each is, and how far apart the two, in pixels; their sides. */
const EYES = { across: [1.4, 2.2], apart: [1.6, 3.4], sides: [5, 6], stray: 0.1, shut: 0.7 } as const;

/** A pair of eyes across the two characters they take: open, two cut stones, a glint on each; shut, a dark line at the
 * foot of each. */
export function eyes(random: Random): { open: Motif; shut: Motif } {
    const across = within(random, EYES.across);
    const next = 2 * across + within(random, EYES.apart);
    const cut = stone(random, drawCount(random, EYES.sides), across, EYES.stray);
    const pair = (faces: Motif['faces']): Motif => ({
        wide: next + 2 * across,
        high: cut.high,
        faces: faces.concat(moved(faces, ([x, y, z]) => [x + next, y, z]))
    });
    const [top, foot] = [cut.high - EYES.shut, cut.high];
    const line: Point[] = [
        [0, top, 0],
        [2 * across, top, 0],
        [2 * across, foot, 0],
        [0, foot, 0]
    ];
    return {
        open: pair([...cut.faces, ...facesOf('light', [glint(random, [across, across], across)])]),
        shut: pair(facesOf('dark', [line]))
    };
}
