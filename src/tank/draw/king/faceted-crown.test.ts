import { describe, expect, it } from 'vitest';
import { facetsOf } from '../../low-poly/facets.ts';
import { lightOf } from '../../low-poly/light.ts';
import { seeded } from '../../world/chance.ts';
import { crownPaints, drawFacetedCrown } from './faceted-crown.ts';

const crowns = Array.from({ length: 800 }, (_, seed) => drawFacetedCrown(seeded(seed)));
type Crown = (typeof crowns)[number];
const corners = ({ solid: { faces } }: Crown, colour: string) =>
    faces.filter((face) => face.colour === colour).flatMap(({ points }) => points);
/** Its points as a set, each to a thousandth. */
const placed = (points: readonly (readonly [number, number, number])[], wide: number, isMirrored: boolean) =>
    new Set(
        points.map(([x, y, z]) => [isMirrored ? wide - x : x, y, z].map((at) => Math.round(at * 1000) + 0).join(' '))
    );

describe("the crown of the owner's fish in low poly", () => {
    it('is the same from the same numbers, and never twice the same from others', () => {
        expect(drawFacetedCrown(seeded(7))).toEqual(drawFacetedCrown(seeded(7)));
        expect(new Set(crowns.map((crown) => JSON.stringify(crown))).size).toBe(crowns.length);
    });

    it('has three points to five, three the most often, each side the other’s mirror: one crown serves both ways', () => {
        const counts = crowns.map(({ tips }) => tips.length);
        expect(new Set(counts)).toEqual(new Set([3, 4, 5]));
        expect(counts.filter((count) => count === 3).length / counts.length).toBeCloseTo(0.5, 0.9);
        for (const crown of crowns) {
            const gold = corners(crown, 'gold');
            expect(placed(gold, crown.solid.wide, true)).toEqual(placed(gold, crown.solid.wide, false));
        }
    });

    it('stands on its foot, no point out of its drawing but its stones, each tip a fair way over its band', () => {
        for (const crown of crowns) {
            const { wide, high } = crown.solid;
            const gold = corners(crown, 'gold');
            expect(Math.max(...gold.map(([, y]) => y))).toBeCloseTo(high);
            for (const [x, y] of gold) {
                expect(x).toBeGreaterThanOrEqual(-1e-9);
                expect(x).toBeLessThanOrEqual(wide + 1e-9);
                expect(y).toBeGreaterThan(0);
            }
            for (const [, y] of corners(crown, 'jewel')) expect(y).toBeGreaterThan(-1e-9);
            for (const { x, y } of crown.tips) {
                expect(y).toBeGreaterThan(3);
                expect(y).toBeLessThan(high);
                expect(gold.some(([at, up]) => Math.hypot(at - wide / 2 - x, high - up - y) < 1e-6)).toBe(true);
            }
        }
    });

    it('is the highest in its middle or at its sides, the first a little more often, and never flat for all', () => {
        const middle = crowns.filter(({ tips }) => tips.length === 3 && tips[1]!.y > tips[0]!.y).length;
        const three = crowns.filter(({ tips }) => tips.length === 3).length;
        expect(middle / three).toBeCloseTo(0.6, 0.9);
    });

    it('carries stones on its band, one for each point at most, and on its tips in some', () => {
        const stones = crowns.map((crown) => ({ crown, count: corners(crown, 'jewel').length / 12 }));
        const isTipped = ({ crown, count }: (typeof stones)[number]) =>
            corners(crown, 'jewel').some(([, y]) => y < crown.solid.high / 3) && count > crown.tips.length;
        for (const each of stones) {
            const { crown, count } = each;
            expect([1, 3, 4, 5]).toContain(count - (isTipped(each) ? crown.tips.length : 0));
        }
        expect(stones.filter(isTipped).length / stones.length).toBeCloseTo(0.45, 0.9);
    });

    it('catches the visit’s light: gold of several tones, its stones in their own hue', () => {
        for (const [seed, { solid }] of crowns.slice(0, 100).entries()) {
            const paths = facetsOf(solid.faces, crownPaints(80, 200), lightOf(seed));
            const tones = new Set(paths.map(({ night }) => night));
            expect(tones.size).toBeGreaterThan(4);
            // Few paths, whatever it draws
            expect(paths.length).toBeLessThan(16);
        }
        expect(crownPaints(80, 200).jewel.day.h).toBe(200);
        expect(crownPaints(80, 200).gold.night.h).toBe(80);
    });
});
