// The way the visitor's fish swims from the maker to its place (src/tank/launch.ts). Drawn in the page:
// e2e/tank-maker.spec.ts.
import { describe, expect, it } from 'vitest';
import { launchPath } from './launch.ts';

/** Set off 300 pixels up and 400 to the right of its place, twice as big: a way of 500 pixels. */
const FROM = { x: 400, y: -300, scale: 2 };

/** How big the fish is drawn at this share of its swim. */
const scaleAt = (progress: number) => launchPath(FROM, progress).scale;

/** How far a point is from the straight way back, across it. */
const offWay = (x: number, y: number) => Math.abs(x * (3 / 5) + y * (4 / 5));

describe('launchPath', () => {
    it('starts at the preview, as big, and lands on the fish, at its size', () => {
        expect(launchPath(FROM, 0)).toEqual(FROM);
        const end = launchPath(FROM, 1);
        expect(end.x).toBeCloseTo(0, 9);
        expect(end.y).toBeCloseTo(0, 9);
        expect(end.scale).toBe(1);
    });

    it('holds its ends past them', () => {
        expect(launchPath(FROM, -1)).toEqual(launchPath(FROM, 0));
        expect(launchPath(FROM, 2)).toEqual(launchPath(FROM, 1));
    });

    it('sets off from rest and settles in: little way made at either end, most in the middle', () => {
        // The scale follows the way along it, without the sway: 2 at the preview, 1 at the fish
        expect(2 - scaleAt(0.05)).toBeLessThan(0.01);
        expect(scaleAt(0.95) - 1).toBeLessThan(0.01);
        expect(scaleAt(0.5)).toBeCloseTo(1.5, 9);
    });

    it('sways across the way in strokes, as far as 22 pixels at most, none at either end', () => {
        const sways = Array.from({ length: 101 }, (_, step) => {
            const { x, y } = launchPath(FROM, step / 100);
            return offWay(x, y);
        });
        expect(sways[0]).toBeCloseTo(0, 9);
        expect(sways[100]).toBeCloseTo(0, 9);
        expect(Math.max(...sways)).toBeGreaterThan(10);
        expect(Math.max(...sways)).toBeLessThanOrEqual(22);
        // Two strokes: across one way, then the other, twice
        const sides = Array.from({ length: 99 }, (_, step) => {
            const { x, y } = launchPath(FROM, (step + 1) / 100);
            return Math.sign(x * (3 / 5) + y * (4 / 5));
        });
        const turns = sides.slice(1).filter((side, at) => side !== 0 && side !== sides[at]).length;
        expect(turns).toBe(3);
    });

    it('sways less on a short way, and not at all with none', () => {
        const short = { x: 40, y: 0, scale: 1 };
        const most = Math.max(...Array.from({ length: 101 }, (_, step) => Math.abs(launchPath(short, step / 100).y)));
        expect(most).toBeLessThanOrEqual(40 * 0.12);
        // At 0.3, 21.6% of the way made, by hand: 3 - 2 × 0.216
        expect(launchPath({ x: 0, y: 0, scale: 3 }, 0.3)).toEqual({ x: 0, y: 0, scale: expect.closeTo(2.568, 9) });
    });
});
