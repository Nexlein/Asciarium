// An octopus passing by: a head round, tall or finned as a dumbo's, two eyes low on it, and arms that open wide, then
// close as it pushes. Pure: no page.
import { drawCount, drawOne, drawWeighted, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { near } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import { TURN, chain, pushAt, tapered } from '../parts.ts';
import type { Creature, Part } from '../parts.ts';

const OCTOPUS = {
    kinds: [
        { weight: 0.4, half: [21, 26], high: [38, 46], waist: 0.64, arm: [38, 54], fins: false },
        { weight: 0.35, half: [17, 21], high: [48, 60], waist: 0.7, arm: [40, 58], fins: false },
        { weight: 0.25, half: [24, 29], high: [34, 41], waist: 0.74, arm: [26, 36], fins: true }
    ],
    arms: 8,
    thick: [4, 5.6],
    lean: [-0.22, 0.22],
    open: [0.7, 1.15],
    /** How far an arm curls in at its tip; how many of them curl out instead, and how
     * many times as far. */
    curl: { by: [0.5, 2.4], out: 0.3, outward: 0.6 },
    /** How far its arms wave, in radians. */
    waves: [0.18, 0.42],
    eye: { size: [4.2, 6], apart: [0.36, 0.46], up: [0.2, 0.3], pale: 0.75 },
    spots: { count: [0, 7], size: [1.2, 2.8], across: [-0.62, 0.62], up: [-0.9, -0.52] },
    fin: [15, 21]
} as const;

/** Its head, from its foot round: across as shares of half its width, up as shares of its height. */
const HEAD = [
    [-0.86, -0.22],
    [-1, -0.5],
    [-0.86, -0.8],
    [-0.36, -1],
    [0.32, -1.02],
    [0.84, -0.82],
    [1, -0.52],
    [0.86, -0.22]
] as const;

/** An octopus drawn with `random`: its parts at any moment. */
export function octopus(random: Random): Creature {
    const kind = drawWeighted<(typeof OCTOPUS.kinds)[number]>(random, OCTOPUS.kinds);
    const [half, high, lean] = [within(random, kind.half), within(random, kind.high), within(random, OCTOPUS.lean)];
    const thick = within(random, OCTOPUS.thick);
    const isTipped = random() < 0.5;
    const waves = within(random, OCTOPUS.waves);
    const { arms: count, curl: curls } = OCTOPUS;
    const arms = Array.from({ length: count }, (_, at) => ({
        side: (at / (count - 1) - 0.5) * 2,
        long: within(random, kind.arm),
        open: within(random, OCTOPUS.open),
        curl: within(random, curls.by) * (random() < curls.out ? -curls.outward : 1),
        late: random()
    }));
    const cuts = HEAD.map(([x, y]): Point => near(random, [x, y, 0], 0.045));
    const domes = [near(random, [-0.36, -0.62, 0.62], 0.08), near(random, [0.4, -0.56, 0.58], 0.08)].concat([
        near(random, [0.02, -0.24, 0.5], 0.06)
    ]);
    const { size: sizes, apart: gaps, up: heights, pale } = OCTOPUS.eye;
    const eye = { size: within(random, sizes), apart: within(random, gaps), up: within(random, heights) };
    const look = random() < pale ? 'pale' : 'dark';
    const spots = Array.from({ length: drawCount(random, OCTOPUS.spots.count) }, () => ({
        at: [within(random, OCTOPUS.spots.across), within(random, OCTOPUS.spots.up)] as const,
        size: within(random, OCTOPUS.spots.size)
    }));
    const fin = kind.fins ? within(random, OCTOPUS.fin) : 0;
    const spotted = drawOne(random, ['tip', 'under', 'rim'] as const);
    const [skin, roof, tip, spot, seen] = [
        drawOne(random, ['()', '()', '{}', '~'] as const),
        drawOne(random, ['--', '~-', '^-', '"-', '=-'] as const),
        drawOne(random, ['o', 'c', '*', '~', '°'] as const),
        drawOne(random, ['.', "'", '*', '°', '+'] as const),
        drawOne(random, ['o', 'O', '°', '@', '0'] as const)
    ];
    return ({ stroke, sway, tuck, spread, lean: swung }) => {
        const push = Math.max(pushAt(stroke), tuck);
        // Its arms open round it, or hang under it
        const opened = 1 + spread * (spread > 0 ? 1 : 0.85);
        const leant = lean + swung * 0.34;
        const [wide, tall] = [half * (1 - 0.12 * push), high * (1 + 0.1 * push)];
        // Its head leans, more toward its top
        const on = ([x, y]: Place): Place => [x * wide - leant * y * tall * 0.6, y * tall];
        const out = ([x, y, z]: Point): Point => [...on([x, y]), z * half];
        const arm = ({ side, long, open, curl, late }: (typeof arms)[number], back: boolean): Part[] => {
            const line = chain([side * wide * kind.waist * 0.86, -3], long * (1 + 0.12 * push), 6, (far) => {
                const wave = Math.sin(TURN * (sway + late * 0.35 - far * 0.55)) * waves * far;
                const wayOut = side * open * opened * (1 - 0.92 * push) * (1 - 0.35 * far);
                return (
                    Math.PI / 2 -
                    wayOut +
                    swung * 0.5 * far +
                    (wave - Math.sign(side) * curl * far ** 2) * (1 - 0.75 * push)
                );
            });
            const widths = tapered(6, thick * (back ? 0.9 : 1), 0.7, 0.9);
            const tint = back ? 'under' : 'body';
            if (!isTipped) return [{ kind: 'limb', tint, line, widths, text: skin, tip }];
            return [
                { kind: 'limb', tint, line: line.slice(0, 5), widths: widths.slice(0, 5), text: skin },
                { kind: 'limb', tint: 'tip', line: line.slice(4), widths: widths.slice(4), text: skin, tip }
            ];
        };
        const flap = Math.sin(TURN * stroke) * 0.5;
        const fins = [-1, 1].flatMap((side): Part[] => {
            const line = chain(on([side * 0.8, -0.68]), fin, 3, (far) =>
                side > 0 ? -0.5 - flap * far : Math.PI + 0.5 + flap * far
            );
            return fin ? [{ kind: 'limb', tint: 'under', line, widths: [4, 6.4, 5.2, 1], text: '~' }] : [];
        });
        return [
            ...fins,
            ...arms.flatMap((each, at) => (at % 2 ? [] : arm(each, true))),
            {
                kind: 'hull',
                tint: 'body',
                outline: [out([-kind.waist, 0.02, 0]), ...cuts.map(out), out([kind.waist, 0.02, 0])],
                domes: domes.map(out),
                text: roof
            },
            ...arms.flatMap((each, at) => (at % 2 ? arm(each, false) : [])),
            ...spots.map(({ at, size }): Part => ({ kind: 'mark', tint: spotted, at: on(at), size, text: spot })),
            ...[-1, 1].map((side): Part => ({
                kind: 'eye',
                at: on([side * eye.apart, -eye.up]),
                size: eye.size,
                look,
                text: seen
            }))
        ];
    };
}
