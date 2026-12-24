// A shrimp passing by: its body in plates, long feelers that sweep behind it, small legs that paddle one after another
// under its tail; it curls up as it darts off backward. Pure: no page.
import { drawCount, drawOne, drawWeighted, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Place, Point } from '../low-poly/solids.ts';
import { TURN, chain, tapered } from './parts.ts';
import type { Creature, Part } from './parts.ts';

const SHRIMP = {
    kinds: [
        { weight: 0.45, bend: [0.5, 1], thick: [8, 9.6], claws: false },
        { weight: 0.35, bend: [1.2, 1.8], thick: [8.6, 10.4], claws: false },
        { weight: 0.2, bend: [0.4, 0.8], thick: [8, 9.2], claws: true }
    ],
    long: [66, 82],
    plates: [5, 7],
    banded: 0.4,
    /** How long its feelers are, how far they rise and sweep back, and how far they wave, in radians. */
    feelers: { long: [44, 78], short: [16, 26], rise: [0.5, 1.1], sweep: [1.4, 2.4], wave: [0.12, 0.32] },
    /** How much further it bends as it paddles, in radians. */
    nod: [0.06, 0.18],
    nose: [8, 16],
    legs: [3, 4],
    paddles: [9, 14],
    fan: [15, 21],
    eye: [3, 4.2]
} as const;

/** How much further it bends curled up, in radians. */
const CURL = 2.2;

/** A shrimp drawn with `random`: its parts at any moment. */
export function shrimp(random: Random): Creature {
    const kind = drawWeighted<(typeof SHRIMP.kinds)[number]>(random, SHRIMP.kinds);
    const [bent, thick, long] = [within(random, kind.bend), within(random, kind.thick), within(random, SHRIMP.long)];
    const count = drawCount(random, SHRIMP.plates);
    const isBanded = random() < SHRIMP.banded;
    const nose = within(random, SHRIMP.nose);
    const feelers = [0, 1].map(() => ({
        long: within(random, SHRIMP.feelers.long),
        rise: within(random, SHRIMP.feelers.rise),
        sweep: within(random, SHRIMP.feelers.sweep),
        waves: within(random, SHRIMP.feelers.wave),
        late: random()
    }));
    const short = within(random, SHRIMP.feelers.short);
    const nods = within(random, SHRIMP.nod);
    const legs = drawCount(random, SHRIMP.legs);
    const paddle = within(random, SHRIMP.paddles);
    const fan = within(random, SHRIMP.fan);
    const eye = within(random, SHRIMP.eye);
    const [plate, seen] = [
        drawOne(random, ['(', '[', '{', '|', ')'] as const),
        drawOne(random, ['°', 'o', '*', '@'] as const)
    ];
    return ({ stroke, sway, tuck, spread, lean }) => {
        // Stretched out, or hunched
        const bend = bent * (1 - 0.6 * spread) + Math.sin(TURN * sway) * nods + (CURL - bent * 0.4) * tuck;
        // From its head back, down as it bends, its tail higher or lower
        const from = Math.PI - bend * 0.36 * (1 - tuck * 0.6) + lean * 0.4;
        const spine = chain([long * 0.32, 0], long * 0.78, count, (far) => from - bend * far ** 1.3 + bend * 0.1);
        const widths = spine.map((_, at) => thick * (at ? 1.06 - 0.6 * (at / count) ** 1.2 : 0.9));
        const angle = from - bend + bend * 0.1;
        const end = spine.at(-1)!;
        const [headX, headY] = spine[0]!;
        const across = (at: number, side: 1 | -1): Place => {
            const [x, y] = spine[at]!;
            const [px, py] = spine[Math.max(0, at - 1)]!;
            const [nx, ny] = spine[Math.min(count, at + 1)]!;
            const far = Math.hypot(nx - px, ny - py) || 1;
            // Its back is over it, whichever way its spine goes
            return [x + (side * (ny - py) * widths[at]!) / far, y - (side * (nx - px) * widths[at]!) / far];
        };
        const paddles = Array.from({ length: count - 1 }, (_, at): Part => {
            const swing = Math.sin(TURN * (stroke * 2 - at * 0.17)) * 0.6 * (1 - tuck);
            const [x, y] = across(at + 1, 1);
            const root: Place = [x + (spine[at + 1]![0] - x) * 0.4, y + (spine[at + 1]![1] - y) * 0.4];
            const lie = Math.atan2(y - root[1], x - root[0]);
            return {
                kind: 'limb',
                tint: 'under',
                line: chain(root, paddle * (1 - 0.35 * (at / count)), 2, (far) => lie + 0.3 + swing * far),
                widths: [2.4, 2, 0.6],
                text: "'",
                size: 15
            };
        });
        const walking = Array.from({ length: legs }, (_, at): Part => {
            const swing = Math.sin(TURN * (stroke - at * 0.22)) * 0.16;
            const line = chain(
                [headX - 6 + at * 5, headY + thick * 0.6],
                17 - at,
                3,
                (far) => 0.9 + swing + far * 1.1 - tuck
            );
            return { kind: 'limb', tint: 'under', line, widths: [1.7, 1.4, 1.1, 0.5], text: '(', size: 13 };
        });
        const claw = Math.sin(TURN * sway) * 0.2;
        const claws = [0, 1].map((side): Part => ({
            kind: 'limb',
            tint: side ? 'body' : 'under',
            line: chain(
                [headX + 2, headY + thick * 0.5],
                27 - side * 4,
                4,
                (far) => 1 - far * 1.5 + claw - side * 0.22
            ),
            widths: [1.8, 1.5, 3.4, 4.2, 0.6],
            text: '-',
            tip: '<'
        }));
        return [
            ...[-0.62, 0, 0.62].map((turn): Part => ({
                kind: 'limb',
                tint: turn ? 'body' : 'tip',
                line: chain(end, fan * (turn ? 1 : 1.08), 2, () => angle + turn * (1 - 0.4 * tuck)),
                widths: [1.8, 4, 0.9],
                text: turn ? '=' : '-'
            })),
            ...paddles,
            ...walking,
            ...(kind.claws ? claws : []),
            ...spine.slice(1).map((_, at): Part => {
                const back = count - 1 - at;
                return {
                    kind: 'limb',
                    tint: isBanded && back % 2 ? 'tip' : 'body',
                    line: spine.slice(back, back + 2),
                    widths: widths.slice(back, back + 2),
                    text: plate,
                    size: 2.5 * widths[back + 1]!,
                    across: true
                };
            }),
            ...spine.slice(1, -1).map((_, at): Part => ({
                kind: 'limb',
                tint: 'seam',
                line: [across(at + 1, 1), across(at + 1, -1)],
                widths: [0.6, 0.6]
            })),
            {
                kind: 'hull',
                tint: 'body',
                outline: [
                    [headX - 5, headY - widths[0]! * 1.02, 0],
                    [headX + 6, headY - thick * 0.72, 0],
                    [headX + 9 + nose, headY - thick * 0.72 - nose * 0.16, 0],
                    [headX + 9, headY - thick * 0.16, 0],
                    [headX + 11, headY + thick * 0.4, 0],
                    [headX + 4, headY + thick * 0.84, 0],
                    [headX - 5, headY + widths[0]! * 1.02, 0]
                ],
                domes: [[headX + 2, headY - 0.5, thick * 0.8] satisfies Point],
                face: '>',
                size: 2.4 * thick
            },
            ...feelers.map(({ long: reach, rise, sweep, waves, late }): Part => {
                const line = chain([headX + 9, headY - thick * 0.3], reach, 7, (far) => {
                    const wave = Math.sin(TURN * (sway + late * 0.3 - far * 0.4)) * waves * far;
                    return -rise - far * sweep * (1 - tuck * 0.5) * (1 - 0.4 * spread) + wave;
                });
                return { kind: 'limb', tint: 'tip', line, widths: tapered(7, 0.95, 0.4), text: '~' };
            }),
            {
                kind: 'limb',
                tint: 'under',
                line: chain([headX + 9, headY], short, 3, (far) => -0.1 + far * 0.5 + Math.sin(TURN * sway) * 0.12),
                widths: tapered(3, 1, 0.4)
            },
            { kind: 'eye', at: [headX + 5.4, headY - thick * 0.42], size: eye, look: 'dark', text: seen }
        ];
    };
}
