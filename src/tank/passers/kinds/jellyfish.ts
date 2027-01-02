// A jellyfish passing by: a bell flat, tall or crowned that closes as it pushes, thin threads that trail after it and a
// few frilled arms under its middle. Pure: no page.
import { drawCount, drawOne, drawWeighted, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { near } from '../../low-poly/solids.ts';
import type { Point } from '../../low-poly/solids.ts';
import { TURN, chain, pushAt, tapered } from '../parts.ts';
import type { Creature, Part } from '../parts.ts';

const JELLYFISH = {
    kinds: [
        { weight: 0.4, half: [30, 38], high: [22, 28], rim: 1.5, threads: { count: [6, 11], long: [34, 70] } },
        { weight: 0.35, half: [22, 28], high: [32, 40], rim: 2.5, threads: { count: [4, 7], long: [46, 84] } },
        { weight: 0.25, half: [27, 34], high: [25, 31], rim: 7, threads: { count: [5, 9], long: [24, 50] } }
    ],
    scallops: [5, 8],
    /** How far off its even place a thread hangs, as a share of half its width, and half how thick it is. */
    strays: [-0.06, 0.06],
    thin: [0.8, 1.5],
    /** How far its threads and its arms wave, in radians. */
    waves: { threads: [0.28, 0.56], arms: [0.34, 0.64] },
    arms: { count: [2, 4], long: [26, 48], thick: [3, 5] },
    hearts: { count: [0, 5], size: [2.2, 4] },
    face: 0.45,
    eye: [2.2, 3.2]
} as const;

/** The top of its bell, from one end of its rim over to the other, as shares of half its width and of its height. */
const TOP = [
    [1, -0.2],
    [0.88, -0.6],
    [0.48, -0.92],
    [0, -1.02],
    [-0.48, -0.92],
    [-0.88, -0.6],
    [-1, -0.2]
] as const;

/** A jellyfish drawn with `random`: its parts at any moment. */
export function jellyfish(random: Random): Creature {
    const kind = drawWeighted<(typeof JELLYFISH.kinds)[number]>(random, JELLYFISH.kinds);
    const [half, high] = [within(random, kind.half), within(random, kind.high)];
    const scallops = 2 * drawCount(random, JELLYFISH.scallops);
    const top = TOP.map(([x, y]): Point => near(random, [x, y, 0], 0.04));
    const domes = [
        near(random, [-0.42, -0.5, 0.55], 0.08),
        near(random, [0.38, -0.56, 0.5], 0.08),
        near(random, [0, -0.78, 0.55], 0.06),
        near(random, [0.02, -0.2, 0.5], 0.06)
    ];
    const count = drawCount(random, kind.threads.count);
    const threads = Array.from({ length: count }, (_, at) => ({
        across: ((at + 0.5) / count - 0.5) * 1.75 + within(random, JELLYFISH.strays),
        long: within(random, kind.threads.long),
        thick: within(random, JELLYFISH.thin),
        late: random()
    }));
    const { count: armCounts, long: armLongs, thick: armThicks } = JELLYFISH.arms;
    const armCount = drawCount(random, armCounts);
    const arms = Array.from({ length: armCount }, (_, at) => ({
        across: ((at + 0.5) / armCount - 0.5) * 0.8,
        long: within(random, armLongs),
        thick: within(random, armThicks),
        late: random()
    }));
    const waves = {
        threads: within(random, JELLYFISH.waves.threads),
        arms: within(random, JELLYFISH.waves.arms)
    };
    const heartCount = drawCount(random, JELLYFISH.hearts.count);
    const heart = within(random, JELLYFISH.hearts.size);
    const eye = random() < JELLYFISH.face ? within(random, JELLYFISH.eye) : 0;
    const [thread, frill, roof, spot, seen] = [
        drawOne(random, ['()', '()', '{}', '~', ':'] as const),
        drawOne(random, ['{}', '{}', '()', '%', '~'] as const),
        drawOne(random, ['-~', '--', '~w', '-v', '^-', '=u'] as const),
        drawOne(random, ['o', '*', '°', '+', "'"] as const),
        drawOne(random, ['o', '°', '.', '^'] as const)
    ];
    return ({ stroke, sway, tuck, spread, lean }) => {
        const push = Math.max(pushAt(stroke, 0.32), tuck);
        // Flat and wide, or narrow and tall
        const [wide, tall] = [
            half * (1 - 0.24 * push) * (1 + 0.12 * spread),
            high * (1 + 0.2 * push) * (1 - 0.16 * spread)
        ];
        const out = ([x, y, z]: Point): Point => [x * wide, y * tall, z * half];
        // Its rim hangs in points or in scallops, drawn in as it closes
        const rim = Array.from({ length: scallops + 1 }, (_, at): Point => {
            const across = -1 + (2 * at) / scallops;
            const hang = at % 2 ? kind.rim : 0;
            return [across * wide * (0.96 - 0.1 * push), hang + (1 - across ** 2) * 3 * (1 - push), 0];
        });
        // What trails sways, streams to one side, and fans out from its middle or gathers under it
        const trail = (late: number, far: number, by: number, across: number) =>
            Math.PI / 2 +
            Math.sin(TURN * (sway + late - far * 0.8)) * by * (0.35 + far) * (1 - 0.45 * push) +
            lean * 0.8 * (0.3 + far) -
            across * spread * 0.55;
        return [
            ...threads.map(({ across, long, thick, late }): Part => {
                const line = chain([across * wide * 0.92, -1], long * (0.9 + 0.2 * push), 7, (far) =>
                    trail(late * 0.4 + across * 0.2, far, waves.threads, across)
                );
                return { kind: 'limb', tint: 'under', line, widths: tapered(7, thick, 0.5), text: thread };
            }),
            ...arms.map(({ across, long, thick, late }): Part => {
                const line = chain([across * wide, -2], long * (0.92 + 0.16 * push), 6, (far) =>
                    trail(late * 0.3, far, waves.arms, across)
                );
                const widths = line.map((_, at) => thick * (at % 2 ? 1 : 0.62) * (1 - 0.7 * (at / 6)));
                return { kind: 'limb', tint: 'tip', line, widths, text: frill };
            }),
            { kind: 'hull', tint: 'body', outline: [...rim, ...top.map(out)], domes: domes.map(out), text: roof },
            ...Array.from({ length: heartCount }, (_, at): Part => {
                const across = heartCount > 1 ? (at / (heartCount - 1) - 0.5) * 1.1 : 0;
                return {
                    kind: 'mark',
                    tint: 'tip',
                    at: [across * wide, -tall * (0.68 - 0.3 * across ** 2)],
                    size: heart,
                    text: spot
                };
            }),
            ...(eye ? [-1, 1] : []).map((side): Part => ({
                kind: 'eye',
                at: [side * wide * 0.3, -tall * 0.3],
                size: eye,
                look: 'dark',
                text: seen
            }))
        ];
    };
}
