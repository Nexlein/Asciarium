// The crab's crossings, and the crumbs left on the sand (crab.ts), on made-up elements whose time the tests move on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seeded } from '../../world/chance.ts';
import { startCrab } from './crab.ts';
import type { DrawnSeabed } from '../draw.ts';
import { FRAME, Part, placeOf, play } from '../fixture.ts';
import { reaches } from './grazing.ts';
import type { Morsel } from './grazing.ts';

vi.stubGlobal('document', { documentElement: { classList: { contains: () => false } } });

const [WIDE, COLUMNS, CELL] = [77, 160, 7];
/** The rock's columns, and its height in pixels. */
const ROCK = { from: 100, to: 120, top: -60 };

/** A way from just off one side to just off the other, over the rock or along the sand. */
const way = (isOver: boolean) =>
    Array.from({ length: COLUMNS + 44 }, (_, i) => {
        const middle = i - 22 + 5;
        return { x: (i - 22) * CELL, y: isOver && middle >= ROCK.from && middle <= ROCK.to ? ROCK.top : 0 };
    });

/** A crab on a floor of so many columns, a rock on it, held where it is or not. */
function crab(isHeld = false) {
    const [element, walk, halt, left, right] = Array.from({ length: 5 }, () => new Part()) as [
        Part,
        Part,
        Part,
        Part,
        Part
    ];
    const drawn = {
        element,
        walk,
        halt,
        steps: [left, right],
        ways: [way(false), way(true)],
        wide: WIDE,
        tempo: 0.5
    } as unknown as NonNullable<DrawnSeabed['crab']>;
    const walker = startCrab(drawn, 130, () => isHeld);
    return { walker, element, halt, parts: [element, walk, halt, left, right] };
}

/** Whether its claws are up now. */
function isStopped(halt: Part): boolean {
    const { keyframes, currentTime, delay = 0, duration } = halt.live[0]!;
    const at = (currentTime - delay) / duration;
    return at >= keyframes[2]!.offset! && at <= keyframes[3]!.offset!;
}

const isOff = ({ x }: { x: number }) => x <= -WIDE || x >= COLUMNS * CELL;

/** A crab away, off the floor for a while. */
function away() {
    const one = crab();
    play(one, [], 200, () => !isOff(placeOf(one.element)));
    play(one, [], 200, () => isOff(placeOf(one.element)));
    // On past the side, to the end of its way
    play(one, [], 12);
    return one;
}

/** Makes the page's chance this seed's. */
const draws = (at: number) => vi.mocked(Math.random).mockImplementation(seeded(at));
const SEEDS = Array.from({ length: 60 }, (_, seed) => seed + 1);
/** A crumb on the sand at this column. */
const crumb = (id: number, col: number, y = 0): Morsel => ({ id, x: col * CELL, y });

describe('the crab and the crumbs on the sand', () => {
    beforeEach(() => void vi.spyOn(Math, 'random'));
    afterEach(() => void vi.restoreAllMocks());

    it('comes back in for them most times, from the nearer side, and eats one with its claws up', () => {
        const came = SEEDS.filter((at) => {
            draws(at);
            const one = away();
            const isLeft = at % 2 === 0;
            const morsel = crumb(1, isLeft ? 30 : 130);
            let due = 0;
            let entered: number | undefined;
            const left = play(one, [morsel], 20, ({ eaten, awaited, at: now }) => {
                const place = placeOf(one.element);
                if (!isOff(place)) entered ??= place.x;
                if (awaited.length > 0) due = now + awaited[0]!.seconds;
                if (eaten.length === 0) return false;
                expect(reaches(place, WIDE, morsel)).toBe(true);
                // It waits for it as long as it needs
                expect(now).toBeLessThanOrEqual(due);
                return true;
            });
            if (left.length > 0) return false;
            expect(Math.sign(entered! - (COLUMNS * CELL) / 2)).toBe(isLeft ? -1 : 1);
            let isUp = false;
            play(one, [], 3, () => (isUp = isStopped(one.halt)));
            expect(isUp).toBe(true);
            expect(Math.abs(placeOf(one.element).x + WIDE / 2 - morsel.x)).toBeLessThan(CELL);
            return true;
        });
        expect(came.length).toBeGreaterThan(SEEDS.length * 0.55);
        expect(came.length).toBeLessThan(SEEDS.length);
    });

    it('turns to them from where it is on the floor, without a jump', () => {
        for (const at of SEEDS) {
            draws(at);
            const one = crab();
            let isThere = false;
            play(one, [], 120, () => (isThere = Math.abs(placeOf(one.element).x - 40 * CELL) < CELL));
            expect(isThere).toBe(true);
            let was = placeOf(one.element);
            // One alone, ahead of it or behind as it goes, or one on each side
            play(one, at % 2 === 0 ? [crumb(1, 70)] : [crumb(1, 70), crumb(2, 20)], 12, () => {
                const place = placeOf(one.element);
                // Once off the floor, it may come back in from the other side
                if (!isOff(was)) expect(Math.abs(place.x - was.x)).toBeLessThan(CELL * 2.5);
                was = place;
                return false;
            });
        }
    });

    it('starts a new crossing once one ends, the old one let go, timed anew', () => {
        draws(1);
        const { element } = crab();
        const [first] = element.live;
        first!.onfinish!();
        expect(first!.playState).toBe('idle');
        expect(element.live).toHaveLength(1);
        expect(element.live[0]!.keyframes.map(({ offset }) => offset)).not.toEqual(
            first!.keyframes.map(({ offset }) => offset)
        );
    });

    it('crosses along the sand some times and over the rocks others, either way, its stop as long as it draws', () => {
        draws(4);
        const { element, halt } = crab();
        const crossings = Array.from({ length: 60 }, () => {
            const [motion, up] = [element.live[0]!, halt.live[0]!];
            const [left, right] = [motion.keyframes[0]!, motion.keyframes.at(-1)!].map(({ transform }) =>
                Number(/-?[\d.]+/.exec(String(transform))![0])
            );
            const isOver = motion.keyframes.some(({ transform }) => String(transform).includes(`${ROCK.top}.0px`));
            // The claws up from the third keyframe's offset to the fourth's, shares of the crossing's time
            const [, , from, to] = up.keyframes.map(({ offset }) => Number(offset));
            motion.onfinish!();
            return { way: `${isOver} ${left! < right!}`, stop: (to! - from!) * up.duration };
        });
        expect(new Set(crossings.map(({ way: taken }) => taken)).size).toBe(4);
        const stops = crossings.map(({ stop }) => stop);
        expect(Math.min(...stops)).toBeGreaterThanOrEqual(1800);
        expect(Math.max(...stops)).toBeLessThanOrEqual(3400);
        expect(Math.max(...stops) - Math.min(...stops)).toBeGreaterThan(800);
    });

    it('waits where it is on a floor held still, till let go', () => {
        draws(1);
        const { walker, parts } = crab(true);
        const states = () => new Set(parts.flatMap(({ live }) => live.map(({ playState }) => playState)));
        expect(states()).toEqual(new Set(['paused']));
        walker.hold(false);
        expect(states()).toEqual(new Set(['running']));
    });

    it('goes on to the next once it has eaten one, till none is left', () => {
        const cleared = SEEDS.filter((at) => {
            draws(at);
            const one = away();
            return play(one, [crumb(1, 30), crumb(2, 60), crumb(3, 90)], 40).length === 0;
        });
        expect(cleared.length).toBeGreaterThan(SEEDS.length * 0.55);
    });

    it('goes for the next ones that fall as soon as it has eaten those there were', () => {
        const waits = SEEDS.flatMap((at) => {
            draws(at);
            const one = away();
            if (play(one, [crumb(1, 80)], 20).length > 0) return [];
            // Those of another pinch, while it crosses the sand on its way: it may go for them or not
            let due: number | undefined;
            play(one, [crumb(2, 60), crumb(3, 100)], 3, ({ awaited, at: now }) => {
                if (awaited.length > 0) due = now;
                return due !== undefined;
            });
            return [due];
        });
        expect(waits.filter((due) => due !== undefined).length).toBeGreaterThan(waits.length * 0.5);
        expect(waits).toContain(undefined);
    });

    it('leaves the floor by a side alone, however many times it turned back on its way', () => {
        let turned = 0;
        for (const at of SEEDS.slice(0, 20)) {
            draws(at);
            const chance = seeded(at + 1000);
            const one = crab();
            let was = placeOf(one.element);
            let still = 0;
            let left: readonly Morsel[] = [];
            let heading = 0;
            for (let pinch = 0; pinch < 25; pinch++) {
                left = play(one, [...left, crumb(pinch, 10 + chance() * (COLUMNS - 20))], 4, () => {
                    const now = placeOf(one.element);
                    // From a side to another as it is away, out of sight; else a step at most
                    if (!isOff(was) || !isOff(now))
                        expect(Math.abs(now.x - was.x), `seed ${at}`).toBeLessThan(3 * CELL);
                    const goes = Math.sign(now.x - was.x);
                    if (goes !== 0 && heading !== 0 && goes !== heading) turned++;
                    if (goes !== 0) heading = goes;
                    still = now.x === was.x && !isOff(now) ? still + FRAME : 0;
                    expect(still, `seed ${at}`).toBeLessThan(4500);
                    was = now;
                    return false;
                });
            }
        }
        expect(turned).toBeGreaterThan(60);
    });

    it('goes for those it can get to, whatever lies out of its reach', () => {
        const got = SEEDS.filter((at) => {
            draws(at);
            const one = away();
            // The first on no way across, nearer the side it comes in by
            const left = play(one, [crumb(1, 20, -30), crumb(2, 30)], 30);
            expect(left.map(({ id }) => id)).toContain(1);
            return left.length === 1;
        });
        expect(got.length).toBeGreaterThan(SEEDS.length * 0.55);
    });

    it('gets to one up on a rock over the rocks alone', () => {
        const up = crumb(1, 110, ROCK.top);
        const got = SEEDS.filter((at) => {
            draws(at);
            const one = away();
            return (
                play(one, [up], 30, ({ eaten }) => {
                    if (eaten.length > 0) expect(placeOf(one.element).y).toBeCloseTo(ROCK.top, 0);
                    return eaten.length > 0;
                }).length === 0
            );
        });
        expect(got.length).toBeGreaterThan(SEEDS.length * 0.55);
    });

    it('stops at one for a time of its own, and hurries there as it likes', () => {
        const waits = SEEDS.map((at) => {
            draws(at);
            const one = away();
            let seconds = 0;
            play(one, [crumb(1, 80)], 1, ({ awaited: [first] }) => {
                seconds = first?.seconds ?? 0;
                return true;
            });
            return seconds;
        }).filter((seconds) => seconds > 0);
        expect(new Set(waits.map((seconds) => seconds.toFixed(1))).size).toBeGreaterThan(waits.length / 2);
        expect(Math.max(...waits)).toBeGreaterThan(Math.min(...waits) * 1.5);
    });
});

describe('what reaches a crumb', () => {
    it.each([
        { morsel: { x: 50, y: 0 }, is: true, why: 'under its middle' },
        { morsel: { x: 85, y: 0 }, is: true, why: 'within two fifths of its width' },
        { morsel: { x: 95, y: 0 }, is: false, why: 'past its side' },
        { morsel: { x: 50, y: -12 }, is: true, why: 'a row up' },
        { morsel: { x: 50, y: -24 }, is: false, why: 'up on a rock' }
    ])('$why: $is', ({ morsel, is }) => {
        expect(reaches({ x: 0, y: 0 }, 100, morsel)).toBe(is);
    });
});
