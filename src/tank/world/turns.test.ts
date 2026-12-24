import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { BODIES, EYES, TAILS } from '../../../shared/fish.ts';
import { TURN_STYLES, aheadOf, drawTurn, poseOf } from './turns.ts';
import type { Turn, TurnShape, TurnStyle } from './turns.ts';

/** A short fish and a long one, as the closed lists draw them: 6 and 8 characters, on the near plane. */
const SHORT: TurnShape = { count: 6, advance: 13.8, size: 23, head: 1 };
const LONG: TurnShape = { count: 8, advance: 13.8, size: 23, head: 1 };
/** The owner's, its head in one piece. */
const KING: TurnShape = { count: 9, advance: 13.8, size: 23, head: 3 };

/** Draws at their lowest and their highest, and one in between. */
const LOWEST = () => 0;
const HIGHEST = () => 0.999_999;

/** Every turn the tests look at: each style, each shape, at the ends of its ranges and at a few seeds. */
function turns(): { label: string; turn: Turn }[] {
    const all = [];
    for (const style of TURN_STYLES)
        for (const [name, shape] of [
            ['short', SHORT],
            ['long', LONG],
            ['king', KING]
        ] as const)
            for (const [draw, random] of [
                ['lowest', LOWEST],
                ['highest', HIGHEST],
                ['seed 1', seeded(1)],
                ['seed 2', seeded(2)]
            ] as const)
                all.push({ label: `${style}, ${name}, ${draw}`, turn: drawTurn(style, random, shape) });
    return all;
}

/** Each character's pose through a turn, at 60 frames a second. */
function frames(turn: Turn): ReturnType<typeof poseOf>[][] {
    const steps = Math.ceil(turn.seconds * 60);
    return Array.from({ length: steps + 1 }, (_, step) =>
        Array.from({ length: turn.count }, (_unused, fromHead) => poseOf(turn, fromHead, (turn.seconds * step) / steps))
    );
}

const middle = (turn: Turn, fromHead: number) => poseOf(turn, fromHead, turn.seconds / 2);
const headAt = (turn: Turn) => poseOf(turn, 0, turn.seconds * 0.4);

const uTurn = (room: { up: number; down: number }) => drawTurn('u', LOWEST, { ...LONG, room });

const STRAIGHT = { dx: 0, dy: 0, scaleX: 1, scaleY: 1, depth: 0, haze: 0, flash: 0, turned: false };

describe('a half-turn', () => {
    it('starts as the straight fish: every character where it is, as it is', () => {
        for (const { label, turn } of turns())
            for (let fromHead = 0; fromHead < turn.count; fromHead++)
                expect(poseOf(turn, fromHead, 0), label).toEqual({ ...STRAIGHT, shown: fromHead });
    });

    it('ends as the fish turned round, straight, its head where the turn says, with no jump', () => {
        for (const { label, turn } of turns()) {
            for (let fromHead = 0; fromHead < turn.count; fromHead++) {
                const pose = poseOf(turn, fromHead, turn.seconds);
                // Turned round, the character `fromHead` from its head lies that far from its new head, the other way
                const at = -fromHead * turn.advance + pose.dx;
                const shown = pose.shown;
                expect(at - turn.end.dx, label).toBeCloseTo(shown * turn.advance, 6);
                expect(pose.dy, label).toBeCloseTo(turn.end.dy, 6);
                expect({ ...pose, dx: 0, dy: 0, shown: 0 }, label).toEqual({ ...STRAIGHT, turned: true, shown: 0 });
                // A moment before, it is all but there: the turn's last frame joins its end
                const before = poseOf(turn, fromHead, turn.seconds - 1e-6);
                for (const key of ['dx', 'dy', 'scaleX', 'scaleY', 'depth', 'haze', 'flash'] as const)
                    expect(before[key], `${label} ${key}`).toBeCloseTo(pose[key], 3);
                expect([before.shown, before.turned, before.noise], label).toEqual([pose.shown, true, undefined]);
            }
            // Each character shown once
            const shown = Array.from(
                { length: turn.count },
                (_, fromHead) => poseOf(turn, fromHead, turn.seconds).shown
            );
            expect(
                shown.toSorted((a, b) => a - b),
                label
            ).toEqual(Array.from({ length: turn.count }, (_, at) => at));
        }
    });

    it('moves no character more than two of its widths from one frame to the next, nor grows it by jumps', () => {
        for (const { label, turn } of turns()) {
            const all = frames(turn);
            for (let step = 1; step < all.length; step++)
                for (let fromHead = 0; fromHead < turn.count; fromHead++) {
                    const before = all[step - 1]![fromHead]!;
                    const now = all[step]![fromHead]!;
                    // The snap mirror flips at once, on purpose: it moves no character, it shows another
                    if (turn.style === 'snap' && before.turned !== now.turned) continue;
                    expect(Math.hypot(now.dx - before.dx, now.dy - before.dy), label).toBeLessThan(turn.advance * 2);
                    expect(Math.abs(now.scaleY - before.scaleY), label).toBeLessThan(0.2);
                }
        }
    });

    // Checked by hand and asserted once: an expect for each of the tens of thousands of poses took seconds
    it('keeps every character inside its bounds, and none flatter than three quarters of its height', () => {
        const outside: string[] = [];
        for (const { label, turn } of turns())
            for (const poses of frames(turn))
                for (const pose of poses) {
                    const within =
                        Math.abs(pose.dy) <= 2 * turn.size &&
                        Math.abs(pose.dx) <= 2 * turn.count * turn.advance &&
                        pose.scaleY >= 0.75 &&
                        pose.scaleY <= 1.4 &&
                        pose.scaleX > 0 &&
                        pose.haze >= 0 &&
                        pose.haze <= 0.5;
                    if (!within) outside.push(`${label}: ${JSON.stringify(pose)}`);
                }
        expect(outside).toEqual([]);
    });

    it('takes a time of its own, within bounds, whatever the fish', () => {
        const bounds: Record<TurnStyle, [number, number]> = {
            u: [2.2, 4.5],
            stack: [2.2, 4.5],
            depth: [2.2, 4.5],
            ribbon: [1.4, 2.1],
            pivot: [0.8, 1.2],
            snap: [0.6, 0.8],
            scramble: [1.1, 1.6],
            leap: [0.7, 2.4]
        };
        for (const { label, turn } of turns()) {
            const [low, high] = bounds[turn.style];
            expect(turn.seconds, label).toBeGreaterThanOrEqual(low);
            expect(turn.seconds, label).toBeLessThanOrEqual(high);
        }
    });

    it('is drawn anew each time: two turns of one style differ, and one seed gives one turn', () => {
        for (const style of TURN_STYLES) {
            const random = seeded(7);
            const first = drawTurn(style, random, LONG);
            const second = drawTurn(style, random, LONG);
            expect(second, style).not.toEqual(first);
            expect(drawTurn(style, seeded(7), LONG), style).toEqual(first);
        }
    });
});

describe('each half-turn', () => {
    it('U: the head swims round a curve above or below, the body after it, and ends that much higher or lower', () => {
        const up = drawTurn('u', LOWEST, LONG);
        const down = drawTurn('u', HIGHEST, LONG);
        expect(Math.sign(up.end.dy)).toBe(-Math.sign(down.end.dy));
        expect(Math.abs(up.end.dy)).toBeGreaterThan(LONG.size);
        expect(up.end.dx).toBeCloseTo(-LONG.count * LONG.advance, 6);
    });

    it('stacked: the head comes back over or under the body, and the fish ends on its own line', () => {
        for (const random of [LOWEST, HIGHEST]) {
            const turn = drawTurn('stack', random, LONG);
            expect(turn.end.dy).toBeCloseTo(0, 6);
            const rows = new Set(
                Array.from({ length: turn.count }, (_, at) => Math.sign(Math.round(middle(turn, at).dy)))
            );
            expect(rows.size).toBeGreaterThan(1);
        }
    });

    it('in depth: the side coming round is nearer, bigger, in front; the other farther, smaller, hazed', () => {
        const toward = drawTurn('depth', LOWEST, LONG);
        const away = drawTurn('depth', HIGHEST, LONG);
        expect(headAt(toward).depth).toBeGreaterThan(0);
        expect(headAt(toward).scaleY).toBeGreaterThan(1);
        // Seen from a little above: the nearer side lower, the farther higher
        expect(headAt(toward).dy).toBeGreaterThan(0);
        expect(headAt(away).dy).toBeLessThan(0);
        expect(headAt(away).depth).toBeLessThan(0);
        expect(headAt(away).scaleY).toBeLessThan(1);
        expect(headAt(away).haze).toBeGreaterThan(0);
        expect(toward.end).toEqual({ dx: -LONG.count * LONG.advance, dy: 0 });
    });

    it('ribbon and pivot: turn about a point of the body, the ribbon head first, the pivot all at once', () => {
        const ribbon = drawTurn('ribbon', seeded(3), LONG);
        const early = Array.from({ length: ribbon.count }, (_, at) => poseOf(ribbon, at, ribbon.seconds * 0.45).turned);
        expect(early[0]).toBe(true);
        expect(early.at(-1)).toBe(false);
        const pivot = drawTurn('pivot', seeded(3), LONG);
        const half = Array.from({ length: pivot.count }, (_, at) => poseOf(pivot, at, pivot.seconds * 0.6).turned);
        expect(new Set(half)).toEqual(new Set([true]));
    });

    it('snap: hops, flips at the top of it, lands squashed a little, on the spot', () => {
        const turn = drawTurn('snap', seeded(3), LONG);
        const poses = frames(turn).map((all) => all[0]!);
        const top = poses.reduce((best, pose) => (pose.dy < best.dy ? pose : best));
        expect(top.dy).toBeLessThan(-0.25 * LONG.size);
        expect(Math.min(...poses.map((pose) => pose.scaleY))).toBeLessThan(1);
        expect(turn.end).toEqual({ dx: -(LONG.count - 1) * LONG.advance, dy: 0 });
    });

    it('snap and leapfrog: each lands its own way, sinking and squashing within its ranges', () => {
        const snaps = Array.from({ length: 100 }, (_, seed) => drawTurn('snap', seeded(seed), LONG));
        const leaps = Array.from({ length: 100 }, (_, seed) => drawTurn('leap', seeded(seed), LONG));
        const sinks = snaps.map((turn) => (turn.style === 'snap' ? turn.sink / LONG.size : NaN));
        const lands = leaps.map((turn) => (turn.style === 'leap' ? turn.land : NaN));
        for (const [drawn, [least, most]] of [
            [sinks, [0.05, 0.11]],
            [lands, [0.06, 0.14]]
        ] as const) {
            expect(Math.min(...drawn)).toBeGreaterThanOrEqual(least);
            expect(Math.max(...drawn)).toBeLessThanOrEqual(most);
            expect(Math.max(...drawn) - Math.min(...drawn)).toBeGreaterThan((most - least) / 2);
        }
        // A leapfrog lands squashed by as much as it drew, never more
        for (const turn of leaps.slice(0, 10)) {
            const squashed = Math.min(...frames(turn).flatMap((all) => all.map((pose) => pose.scaleY)));
            expect(squashed).toBeGreaterThanOrEqual(1 - (turn.style === 'leap' ? turn.land : 0) - 1e-9);
            expect(squashed).toBeLessThan(1);
        }
    });

    it('scramble: each character flickers through its own noise, and settles turned, the new head first on the whole', () => {
        const turn = drawTurn('scramble', seeded(3), LONG);
        const noise = (fromHead: number) =>
            frames(turn)
                .map((all) => all[fromHead]!.noise)
                .filter(Boolean)
                .join('');
        expect(noise(0)).not.toBe(noise(1));
        expect(noise(0).length).toBeGreaterThan(3);
        // A settled character flashes, then shows another one turned: the new head first, more or less
        const settled = (fromHead: number) => frames(turn).findIndex((all) => all[fromHead]!.turned);
        expect(settled(turn.count - 1)).toBeLessThan(settled(0));
        expect(
            Math.max(
                ...frames(turn)
                    .flat()
                    .map((pose) => pose.flash)
            )
        ).toBeGreaterThan(0.8);
    });

    it('U: goes the way there is room for, else turns stacked, in place', () => {
        expect(uTurn({ up: 100, down: 100 }).end.dy).toBeLessThan(0);
        expect(uTurn({ up: 10, down: 100 }).end.dy).toBeGreaterThan(0);
        const none = uTurn({ up: 10, down: 10 });
        expect([none.style, none.end.dy]).toEqual(['stack', 0]);
    });

    it('reaches ahead of where its head was no further than it says: a train by its curve, a twist by its tail', () => {
        for (const { label, turn } of turns()) {
            const ahead = Math.max(
                ...frames(turn).flatMap((all) => all.map((pose, fromHead) => pose.dx - fromHead * turn.advance))
            );
            expect(ahead, label).toBeLessThanOrEqual(aheadOf(turn.style, turn) + 1e-9);
        }
        for (const style of ['snap', 'scramble', 'leap'] as const) expect(aheadOf(style, LONG)).toBe(0);
    });

    it('scramble: its noise is drawn from the characters a fish is made of, and a few symbols', () => {
        const alphabet = new Set([...TAILS, ...BODIES, ...EYES].join(''));
        const turn = drawTurn('scramble', seeded(5), LONG);
        const noise = new Set(
            frames(turn)
                .flatMap((all) => all.map((pose) => pose.noise ?? ''))
                .join('')
        );
        expect([...noise].filter((character) => alphabet.has(character)).length).toBeGreaterThan(3);
    });

    it('turns a head of several characters in one piece: side by side all along, narrower as it comes round', () => {
        for (const style of TURN_STYLES.filter((each) => each !== 'scramble')) {
            const turn = drawTurn(style, seeded(3), KING);
            let narrowest = 1;
            for (const poses of frames(turn)) {
                const [first, second, third] = poses;
                const apart = turn.advance * second!.scaleX * (second!.turned ? -1 : 1);
                // Each from where it started, one width behind the one before it
                expect(first!.dx - second!.dx + turn.advance, style).toBeCloseTo(apart);
                expect(second!.dx - third!.dx + turn.advance, style).toBeCloseTo(apart);
                expect([first!.dy, third!.dy], style).toEqual([second!.dy, second!.dy]);
                expect([first!.turned, third!.turned], style).toEqual([second!.turned, second!.turned]);
                narrowest = Math.min(narrowest, second!.scaleX);
            }
            // A snap flips at the top of its hop, as any fish's
            if (style !== 'snap') expect(narrowest, style).toBeLessThan(0.3);
        }
    });

    it('keeps the neck on the body as a head of several characters goes round, but in a ribbon or a leap, which open', () => {
        for (const style of ['u', 'stack', 'depth', 'pivot', 'snap'] as const)
            for (let seed = 0; seed < 20; seed++) {
                const turn = drawTurn(style, seeded(seed), KING);
                const apart = frames(turn).map((poses) => {
                    const [neck, next] = [poses[KING.head - 1]!, poses[KING.head]!];
                    return Math.hypot(neck.dx - next.dx + turn.advance, neck.dy - next.dy);
                });
                expect(Math.max(...apart), style).toBeLessThanOrEqual(turn.advance + 1e-6);
            }
    });

    it('leapfrog: the head jumps first over the others, each lands ahead the other way, turned in the air', () => {
        const turn = drawTurn('leap', seeded(3), LONG);
        const leaves = (fromHead: number) => frames(turn).findIndex((all) => all[fromHead]!.dy < 0);
        for (let fromHead = 1; fromHead < turn.count; fromHead++)
            expect(leaves(fromHead)).toBeGreaterThan(leaves(fromHead - 1));
        expect(turn.end.dx).toBeCloseTo(-(2 * LONG.count - 1) * LONG.advance, 6);
    });
});
