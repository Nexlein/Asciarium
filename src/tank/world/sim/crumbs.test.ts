import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { GLYPHS } from '../glyphs.ts';
import { CHASERS, PINCH, drawPinch, mealFor, moveCrumb } from './crumbs.ts';
import type { Crumb } from './crumbs.ts';
import { STEP } from './place.ts';

/** A crumb drawn for a test, sinking from `y`. */
function crumbAt(x: number, y: number): Crumb {
    const [crumb] = drawPinch(seeded(3), { x, top: y }, 0, 0, Infinity);
    return { ...crumb!, x, y, centre: x, wait: 0 };
}

/** A sand line a step down at 500 px across. */
const sand = (x: number) => (x < 500 ? 590 : 600);

/** A crumb `seconds` in the water. */
const age = (crumb: Crumb, seconds: number) => ({ ...crumb, age: seconds });

describe('a pinch', () => {
    it('holds a few crumbs, none round as a bubble, scattered about where it fell, at the surface, trickling in', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const crumbs = drawPinch(seeded(seed), { x: 500, top: 30 }, 7, 100, Infinity);
            expect(crumbs.length).toBeGreaterThanOrEqual(PINCH.count[0]);
            expect(crumbs.length).toBeLessThanOrEqual(PINCH.count[1]);
            crumbs.forEach((crumb, at) => {
                expect(crumb.id).toBe(100 + at);
                expect(crumb.pinch).toBe(7);
                expect(GLYPHS.crumb).toContain(crumb.glyph);
                expect(GLYPHS.round).not.toContain(crumb.glyph);
                expect(Math.abs(crumb.x - 500)).toBeLessThanOrEqual(PINCH.scatter[1]);
                expect(crumb.y).toBe(30);
                expect(crumb.wait).toBeLessThanOrEqual(PINCH.trickle);
            });
        }
    });

    it('scatters some pinches tight and some wide: its spread drawn once, each crumb anywhere within it', () => {
        // How far its farthest crumb fell from where the pinch did, for each of many pinches
        const spreads = Array.from({ length: 400 }, (_, seed) =>
            Math.max(...drawPinch(seeded(seed), { x: 500, top: 30 }, 0, 0, Infinity).map(({ x }) => Math.abs(x - 500)))
        );
        // A crumb's own spread drawn each time would put a whole pinch within 12 px about one time in twelve
        expect(spreads.filter((spread) => spread <= 12).length / spreads.length).toBeGreaterThan(0.14);
        expect(Math.max(...spreads)).toBeGreaterThan(30);
    });

    it('draws its crumbs in their own ways: two seeds give two pinches', () => {
        const one = drawPinch(seeded(1), { x: 500, top: 30 }, 0, 0, Infinity);
        const two = drawPinch(seeded(2), { x: 500, top: 30 }, 0, 0, Infinity);
        expect(one).not.toEqual(two);
    });
});

describe('a crumb', () => {
    const walls = { left: 40, right: 1400 };

    it('waits its turn, then sinks, swaying about its line, slowly at first', () => {
        const crumb = { ...crumbAt(500, 30), wait: 0.2, drift: 0 };
        moveCrumb(crumb, 0.1, walls, () => 600, 0);
        expect(crumb.y).toBe(30);
        let last = crumb.y;
        const falls: number[] = [];
        for (let t = 0; t < 3; t += STEP) {
            moveCrumb(crumb, STEP, walls, () => 600, 0);
            expect(Math.abs(crumb.x - 500)).toBeLessThanOrEqual(crumb.sway + 1e-9);
            falls.push(crumb.y - last);
            last = crumb.y;
        }
        expect(crumb.y).toBeGreaterThan(30);
        expect(falls.at(-1)!).toBeGreaterThan(falls[5]!);
    });

    it('rests on the sand and fades each in a time of its own, within its ranges', () => {
        const crumbs = Array.from({ length: 40 }, (_, seed) =>
            drawPinch(seeded(seed), { x: 500, top: 30 }, 0, 0, Infinity)
        ).flat();
        for (const { rest, fade } of crumbs) {
            expect(rest).toBeGreaterThanOrEqual(6);
            expect(rest).toBeLessThanOrEqual(10);
            expect(fade).toBeGreaterThanOrEqual(1.5);
            expect(fade).toBeLessThanOrEqual(2.5);
        }
        expect(new Set(crumbs.map(({ rest }) => rest)).size).toBe(crumbs.length);
        // On the sand, it shows whole for its rest, half way through its fade half, then goes
        const crumb = { ...crumbAt(500, 580), rest: 7, fade: 2 };
        crumb.rested = 0;
        moveCrumb(crumb, 6.9, walls, sand, 0);
        expect(crumb.opacity).toBe(1);
        moveCrumb(crumb, 1.1, walls, sand, 0);
        expect(crumb.opacity).toBeCloseTo(0.5);
        expect(moveCrumb(crumb, 1, walls, sand, 0)).toBe(false);
    });

    it('rests on the sand where it lands, fades there, and goes', () => {
        const crumb = crumbAt(500, 580);
        let left = true;
        for (let t = 0; t < 30 && left; t += STEP) left = moveCrumb(crumb, STEP, walls, sand, 0);
        expect(left).toBe(false);
        expect(crumb.y).toBe(sand(crumb.x));
        expect(crumb.opacity).toBe(0);
    });

    it('keeps inside the walls, however it drifts', () => {
        const crumb = { ...crumbAt(45, 30), drift: -6, sway: 16 };
        for (let t = 0; t < 10; t += STEP) moveCrumb(crumb, STEP, walls, () => 2000, 0);
        expect(crumb.x).toBeGreaterThanOrEqual(walls.left);
    });
});

describe('who goes for a crumb', () => {
    const eater = { mouth: { x: 500, y: 400 }, notice: 0.5, sight: 300, reach: { top: 120, bottom: 710 } };

    it('the nearest it sees: in the water long enough, within sight, at a height it reaches', () => {
        const near = age(crumbAt(560, 400), 1);
        const far = age(crumbAt(700, 400), 1);
        expect(mealFor(eater, [far, near], new Map())).toBe(near);
        expect(mealFor(eater, [age(near, 0.2)], new Map())).toBeUndefined();
        expect(mealFor(eater, [age(crumbAt(900, 400), 1)], new Map())).toBeUndefined();
        expect(mealFor(eater, [age(crumbAt(520, 60), 1)], new Map())).toBeUndefined();
        expect(mealFor(eater, [{ ...near, rested: 0 }], new Map())).toBeUndefined();
    });

    it('none sought by CHASERS fish already: the next crumb instead', () => {
        const near = age({ ...crumbAt(560, 400), id: 1 }, 1);
        const next = age({ ...crumbAt(620, 400), id: 2 }, 1);
        expect(mealFor(eater, [near, next], new Map([[1, CHASERS]]))).toBe(next);
        expect(mealFor(eater, [near, next], new Map([[1, CHASERS - 1]]))).toBe(near);
    });
});
