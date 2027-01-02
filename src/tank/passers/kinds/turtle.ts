// A sea turtle passing by, seen from its side: a shell in plates, a long flipper that rows on each side, small ones to
// steer with behind, a head on a short neck, which it draws in. Pure: no page.
import { drawCount, drawOne, drawWeighted, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { near } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import { TURN, chain } from '../parts.ts';
import type { Creature, Part } from '../parts.ts';

const TURTLE = {
    kinds: [
        { weight: 0.5, half: [31, 37], high: [23, 28], back: 0 },
        { weight: 0.25, half: [35, 42], high: [19, 23], back: 0.14 },
        { weight: 0.25, half: [27, 31], high: [27, 33], back: -0.06 }
    ],
    /** How many plates its shell shows, and how far each is off its even place, as a share of half its length. */
    plates: [2, 4],
    strays: [-0.05, 0.05],
    rim: [4.4, 6.4],
    flipper: { long: [40, 54], thick: [7.4, 10] },
    steer: { long: [17, 24], thick: [4.8, 6.6] },
    neck: [6, 12],
    head: [10.5, 13.5],
    up: [-9, 0],
    /** How far its head goes up and down as it swims, in pixels. */
    nod: [0.6, 2],
    eye: [2.8, 3.9],
    row: { middle: [2, 2.35], by: [0.62, 0.95] },
    marks: { chance: 0.6, size: [1.8, 3.2] }
} as const;

/** Its shell, from its tail over to its neck, as shares of half its length and of its height. */
const SHELL = [
    [-1, 0],
    [-0.93, -0.34],
    [-0.66, -0.74],
    [-0.2, -0.97],
    [0.3, -0.98],
    [0.72, -0.72],
    [0.96, -0.32],
    [1, 0]
] as const;

/** Half widths along a flipper, widest past its shoulder. */
const widths = (thick: number) => [thick * 0.72, thick, thick * 0.86, thick * 0.55, 0.6];

/** A turtle drawn with `random`: its parts at any moment. */
export function turtle(random: Random): Creature {
    const kind = drawWeighted<(typeof TURTLE.kinds)[number]>(random, TURTLE.kinds);
    const [half, high] = [within(random, kind.half), within(random, kind.high)];
    // Highest at its middle, or further back
    const shell = SHELL.map(([x, y]): Point => near(random, [x - kind.back * -y * (1 - x ** 2), y, 0], 0.025));
    const count = drawCount(random, TURTLE.plates);
    const plates = Array.from(
        { length: count },
        (_, at) => ((at + 0.5) / count - 0.5) * 1.5 + within(random, TURTLE.strays)
    );
    const rim = within(random, TURTLE.rim);
    const coat = drawOne(random, ['tip', 'petal', 'under'] as const);
    const marks = random() < TURTLE.marks.chance ? within(random, TURTLE.marks.size) : 0;
    const flipper = { long: within(random, TURTLE.flipper.long), thick: within(random, TURTLE.flipper.thick) };
    const steer = { long: within(random, TURTLE.steer.long), thick: within(random, TURTLE.steer.thick) };
    const row = { middle: within(random, TURTLE.row.middle), by: within(random, TURTLE.row.by) };
    const [neck, size, up] = [within(random, TURTLE.neck), within(random, TURTLE.head), within(random, TURTLE.up)];
    const eye = within(random, TURTLE.eye);
    const nods = within(random, TURTLE.nod);
    const [skin, brow, edge, roof, plate, seen] = [
        drawOne(random, ['()', '()', '{}', '[]'] as const),
        drawOne(random, ['--', '~-', '=-'] as const),
        drawOne(random, ['=', '-', '~'] as const),
        drawOne(random, ['--', '~-', '^-', '=-', '"-'] as const),
        drawOne(random, ['#', 'o', '*', '%', '+', '^'] as const),
        drawOne(random, ['°', 'o', '-', '@'] as const)
    ];
    return ({ stroke, sway, tuck, spread, lean }) => {
        const out = 1 - tuck;
        const beat = Math.sin(TURN * stroke);
        // Its flippers held out ahead, or swept back along its shell, where they beat less
        const held = { middle: row.middle - 0.8 * spread, by: row.by * (1 - 0.45 * Math.abs(spread)) };
        // A flipper bends the other way from its beat, its tip after it; seen end on as it passes its shoulder
        const rowing = (from: Place, long: number, shift: number): Place[] => {
            const now = Math.sin(TURN * (stroke + shift));
            const after = Math.cos(TURN * (stroke + shift));
            const shown = long * (0.8 + 0.2 * Math.abs(now)) * (0.25 + 0.75 * out);
            return chain(from, shown, 4, (far) => held.middle - now * held.by - after * 0.45 * far + 0.25 * far);
        };
        const nod = up + Math.sin(TURN * sway) * nods + lean * size * 0.9;
        const reach = half + (neck + size * 0.4) * out - size * 0.6 * tuck;
        const head: Place = [reach, -high * 0.22 + nod * out];
        const steering = (from: Place, shift: number): Part => ({
            kind: 'limb',
            tint: shift ? 'under' : 'body',
            line: chain(from, steer.long * (0.3 + 0.7 * out), 3, (far) => 2.55 + (beat * 0.22 + shift) * far),
            widths: [steer.thick * 0.7, steer.thick, steer.thick * 0.75, 0.6],
            text: '='
        });
        const on = ([x, y, z]: Point): Point => [x * half, y * high, z * high];
        return [
            {
                kind: 'limb',
                tint: 'under',
                line: rowing([half * 0.66, -3], flipper.long * 0.84, 0.06),
                widths: widths(flipper.thick * 0.86),
                text: skin
            },
            steering([-half * 0.7, -1], 0.35),
            {
                kind: 'limb',
                tint: 'body',
                line: [[half * 0.7, -high * 0.2], [(half * 0.7 + head[0]) / 2, (head[1] - high * 0.2) / 2 + 1], head],
                widths: [size * 0.62, size * 0.52, size * 0.48],
                text: '='
            },
            {
                kind: 'hull',
                tint: 'body',
                outline: [
                    [-0.72, -0.5],
                    [0.05, -0.74],
                    [0.7, -0.44],
                    [1.12, 0.12],
                    [0.86, 0.42],
                    [-0.1, 0.6],
                    [-0.8, 0.3]
                ].map(([x, y]): Point => [head[0] + x! * size, head[1] + y! * size, 0]),
                domes: [
                    [head[0] - 0.1 * size, head[1] - 0.14 * size, size * 0.6],
                    [head[0] + 0.5 * size, head[1], size * 0.4]
                ],
                text: brow,
                size: 1.25 * size
            },
            {
                kind: 'hull',
                tint: 'rim',
                outline: [
                    [-0.92, -0.1],
                    [0.92, -0.1],
                    [0.72, 0.24],
                    [0.1, 0.34],
                    [-0.66, 0.22]
                ].map(([x, y]): Point => [x! * half, y! * high, 0]),
                domes: [[0, 0.08 * high, high * 0.4]]
            },
            {
                kind: 'hull',
                tint: coat,
                outline: shell.map(on),
                domes: plates.map((x): Point => on([x, -0.62 + 0.3 * x ** 2, 0.72])),
                text: roof
            },
            // The lines between its plates, from its back down to its rim
            ...plates.slice(1).map((x, at): Part => {
                const middle = (x + plates[at]!) / 2;
                const top = on([middle, -0.93 + 0.36 * middle ** 2, 0]);
                return {
                    kind: 'limb',
                    tint: 'seam',
                    line: [
                        [top[0], top[1]],
                        [middle * half * 1.06, -rim]
                    ],
                    widths: [0.7, 0.7],
                    text: ':'
                };
            }),
            ...(marks ? plates : []).map((x): Part => ({
                kind: 'mark',
                tint: 'body',
                at: [x * half, (-0.58 + 0.3 * x ** 2) * high],
                size: marks,
                text: plate
            })),
            {
                kind: 'limb',
                tint: 'under',
                line: [-1.03, -0.5, 0, 0.5, 1.03].map((x): Place => [x * half, -rim * 0.45 + (1 - x ** 2) * 1.5]),
                widths: [rim * 0.2, rim * 0.5, rim * 0.55, rim * 0.5, rim * 0.2],
                text: edge
            },
            steering([-half * 0.62, 0], 0),
            {
                kind: 'limb',
                tint: 'body',
                line: rowing([half * 0.52, 0], flipper.long, 0),
                widths: widths(flipper.thick),
                text: skin
            },
            { kind: 'eye', at: [head[0] + size * 0.28, head[1] - size * 0.2], size: eye, look: 'dark', text: seen }
        ];
    };
}
