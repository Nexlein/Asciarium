// The seabed's low poly motifs (docs/adr/0076-low-poly-on-the-seabed.md): the twins of a few single characters, as the
// pixel ones are (src/tank/seabed/motifs.ts), each in its character's place and colour: a shell or a stone buried in
// the sediment, a pair of eyes in a cave. A unit is a CSS pixel. Pure: no page.
import { drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { stone } from '../../low-poly/motifs.ts';
import type { Motif, MotifTint } from '../../low-poly/motifs.ts';
import { facesOf } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';

/** A buried stone: its sides, how far across from its middle, how uneven. */
const STONE = { sides: [5, 6], across: [1.6, 2.7], stray: 0.2 } as const;

/** A stone in the sediment. */
export function pebble(random: Random): Motif {
    return stone(random, drawCount(random, STONE.sides), within(random, STONE.across), STONE.stray);
}

/** A buried shell: how far its fan reaches from its hinge, how far it opens either side, in radians, its ribs. */
const SHELL = { reach: [4.4, 5.6], spread: [0.8, 1.15], ribs: [3, 4] } as const;

/** A shell in the sediment: a fan of ribs over its hinge, each folded. */
export function shell(random: Random): Motif {
    const reach = within(random, SHELL.reach);
    const spread = within(random, SHELL.spread);
    const ribs = drawCount(random, SHELL.ribs);
    const half = Math.sin(spread) * reach;
    const hinge: Point = [half, reach, 0];
    const at = (share: number, far: number, out = 0): Point => {
        const angle = spread * (2 * share - 1);
        return [half + Math.sin(angle) * far, reach - Math.cos(angle) * far, out];
    };
    const folds = Array.from({ length: ribs }, (_, rib) => {
        const ridge = at((rib + 0.5) / ribs, reach, 1.2);
        return [
            [hinge, at(rib / ribs, reach * 0.9), ridge],
            [hinge, ridge, at((rib + 1) / ribs, reach * 0.9)]
        ];
    });
    return { wide: 2 * half, high: reach, faces: facesOf('own', folds.flat()) };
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
        faces: faces.concat(
            faces.map(({ points, colour }) => ({ colour, points: points.map(([x, y, z]): Point => [x + next, y, z]) }))
        )
    });
    const glint: Point[] = [
        [across * 0.45, across * 0.9, 0],
        [across * 0.9, across * 0.4, 0],
        [across, across * 0.85, 0]
    ];
    const [top, foot] = [cut.high - EYES.shut, cut.high];
    const line: Point[] = [
        [0, top, 0],
        [2 * across, top, 0],
        [2 * across, foot, 0],
        [0, foot, 0]
    ];
    return {
        open: pair(facesOf<MotifTint>('own', []).concat(cut.faces, facesOf('light', [glint]))),
        shut: pair(facesOf('dark', [line]))
    };
}
