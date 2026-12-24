// The page's arrival from above the water: the camera's way down, the rush of bubbles and how each fish of the first
// cast comes in (src/tank/world/descent.ts). Played: e2e/tank-descent.spec.ts; the new ways swum:
// src/tank/world/sim/entering.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import type { Range } from './chance.ts';
import { DESCENT, ENTRY, planDescent, planEntries, planEntry, unsetCamera } from './descent.ts';
import type { Entry, First } from './descent.ts';
import { mixOf } from './mix.ts';

/** A visit's mix of styles. */
const MIX = mixOf(1);

/** Whether `value` is in `range`, its ends in. */
const inRange = (value: number, [low, high]: Range) => value >= low && value <= high;

describe('planDescent', () => {
    it('starts the camera above the surface and sinks it, every number within its range', () => {
        const random = seeded(4);
        for (const screen of ['wide', 'phone'] as const)
            for (let visit = 0; visit < 200; visit++) {
                const plan = planDescent(random, screen, MIX);
                expect(inRange(plan.above, DESCENT.above[screen])).toBe(true);
                expect(inRange(plan.start, DESCENT.start)).toBe(true);
                expect(inRange(plan.sink, DESCENT.sink)).toBe(true);
                expect(plan.plunge).toBeGreaterThan(plan.start);
                expect(plan.plunge).toBeLessThan(plan.start + plan.sink);
                expect(inRange(plan.rush.length, DESCENT.rush.count[screen])).toBe(true);
                for (const bubble of plan.rush) {
                    expect(bubble.glyph).toHaveLength(1);
                    expect(inRange(bubble.size, DESCENT.rush.size)).toBe(true);
                    expect(inRange(Math.abs(bubble.sway), DESCENT.rush.sway)).toBe(true);
                    expect(inRange(bubble.after, DESCENT.rush.after)).toBe(true);
                }
            }
    });

    it("rushes fewer bubbles past a phone's camera, each another way", () => {
        const random = seeded(9);
        expect(planDescent(random, 'phone', MIX).rush.length).toBeLessThan(
            planDescent(random, 'wide', MIX).rush.length
        );
        const { rush } = planDescent(random, 'wide', MIX);
        expect(new Set(rush.map((bubble) => bubble.across)).size).toBe(rush.length);
        expect(new Set(rush.map((bubble) => bubble.sway > 0)).size).toBe(2);
    });

    it("rushes bubbles in characters, in pixels and in low poly, as the visit's mix has them", () => {
        const { rush } = planDescent(seeded(9), 'wide', MIX);
        for (const style of ['ascii', 'pixel', 'facets'])
            expect(rush.filter((bubble) => bubble.style === style).length / rush.length, style).toBeGreaterThan(0.15);
    });
});

describe('unsetCamera', () => {
    it("keeps the camera's numbers the page started with, its plunge with them, and the rush as drawn", () => {
        const plan = planDescent(seeded(1), 'wide', MIX);
        const kept = unsetCamera(plan);
        expect(kept).toMatchObject(DESCENT.unset);
        expect(kept.plunge).toBeGreaterThan(DESCENT.unset.start);
        expect(kept.plunge).toBeLessThan(DESCENT.unset.start + DESCENT.unset.sink);
        expect(kept.rush).toBe(plan.rush);
    });

    it('are the numbers descent.css gives the camera before the script runs', () => {
        const css = readFileSync(new URL('../../styles/descent.css', import.meta.url), 'utf8');
        const value = (name: string) => Number(new RegExp(`${name}:\\s*([\\d.]+)`).exec(css)?.[1]);
        expect(value('--dive') / 100).toBe(DESCENT.unset.above);
        expect(value('--sink')).toBe(DESCENT.unset.sink);
        expect(value('--sink-from')).toBe(DESCENT.unset.start);
    });
});

/** The entries of a full cast on many visits. */
function many(first: readonly First[] = []): Entry[][] {
    const random = seeded(21);
    return Array.from({ length: 400 }, () => planEntries(random, 24, first));
}

describe('planEntry', () => {
    it('lets one fish in on its own, any way but a school; one to be in sight soon, never past a wall', () => {
        const random = seeded(3);
        const ways = new Set(Array.from({ length: 400 }, () => planEntry(random).way));
        expect([...ways].toSorted()).toEqual(['appear', 'fall', 'rise', 'side']);
        const soon = new Set(Array.from({ length: 400 }, () => planEntry(random, 'linked').way));
        expect([...soon].toSorted()).toEqual(['appear', 'fall', 'rise']);
    });
});

describe('planEntries', () => {
    it('gives every fish of the cast a way in, each way about as often as its weight', () => {
        const all = many();
        expect(all.every((entries) => entries.length === 24)).toBe(true);
        const flat = all.flat();
        const share = (test: (entry: Entry) => boolean) => flat.filter(test).length / flat.length;
        // Counted by fish: a school brings three on average for its one draw, past a wall as a fish alone does
        expect(share((entry) => entry.way === 'side')).toBeGreaterThan(0.5);
        expect(share((entry) => entry.way === 'appear')).toBeGreaterThan(0.12);
        expect(share((entry) => entry.way === 'fall')).toBeGreaterThan(0.12);
        expect(share((entry) => entry.way === 'rise')).toBeGreaterThan(0.08);
    });

    it("lets the visitor's own fish in first, before the others", () => {
        for (const [own] of many(['own'])) {
            expect(own).toBeDefined();
            expect(inRange(own!.after, ENTRY.lead)).toBe(true);
        }
    });

    it('lets a linked fish in first, where it swims: never past a wall, so its card opens as soon as it is in', () => {
        const firsts = many(['linked']).map(([first]) => first!);
        for (const first of firsts) {
            expect(first.way).not.toBe('side');
            expect(inRange(first.after, ENTRY.lead)).toBe(true);
        }
        expect(new Set(firsts.map((first) => first.way))).toEqual(new Set(['appear', 'fall', 'rise']));
    });

    it("lets the visitor's own fish in alone after a linked fish, never in a school", () => {
        const entries = planEntries(() => 0.75, 24, ['linked', 'own']);
        expect(entries[0]!.way).not.toBe('side');
        expect(entries[1]).toMatchObject({ way: 'fall' });
        expect(entries[2]!.way).toBe('side');
        for (const [linked, own] of many(['linked', 'own'])) {
            expect(inRange(linked!.after, ENTRY.lead)).toBe(true);
            expect(inRange(own!.after, ENTRY.next)).toBe(true);
            expect(own!.after).toBeGreaterThanOrEqual(linked!.after);
        }
    });

    // Every draw at 0.75 draws a school of four (ENTRY.ways), each fish 0.4125 seconds after the one before (apart),
    // past the right wall
    it("brings a school in past one wall, one fish after another, about level; never the visitor's own", () => {
        const entries = planEntries(() => 0.75, 24);
        const first = entries[0]!;
        expect(first.way).toBe('side');
        for (const [index, entry] of entries.entries()) {
            expect(entry).toMatchObject({ way: 'side', side: 'right' });
            if (entry.way !== 'side' || first.way !== 'side') continue;
            expect(entry.after).toBeCloseTo(first.after + (index % 4) * 0.4125, 9);
            expect(Math.abs(entry.height - first.height)).toBeLessThanOrEqual(ENTRY.school.spread * 2);
        }
        // The visitor's own fish comes alone: the same draw takes it another way
        const [own, next] = planEntries(() => 0.75, 24, ['own']);
        expect(own!.way).not.toBe('side');
        expect(next!.way).toBe('side');
    });

    it('draws every number of every way within its range, so no two fish come in alike', () => {
        const flat = many().flat();
        for (const entry of flat) {
            if (entry.way === 'appear') expect(inRange(entry.after, ENTRY.after)).toBe(true);
            else expect(inRange(entry.height, [0, 1])).toBe(true);
            if (entry.way === 'fall') {
                expect(inRange(entry.after, ENTRY.fallAfter)).toBe(true);
                expect(inRange(entry.above, ENTRY.fall.above)).toBe(true);
                expect(inRange(entry.fell, ENTRY.fall.fell)).toBe(true);
            }
            if (entry.way === 'rise') {
                expect(inRange(entry.took, ENTRY.rise.took)).toBe(true);
                expect(inRange(entry.nose, ENTRY.rise.nose)).toBe(true);
            }
        }
        const looks = new Set(flat.map((entry) => JSON.stringify(entry)));
        expect(looks.size).toBe(flat.length);
    });

    it('starts every fall while the sky still shows, before the camera comes to rest under the water', () => {
        // The least time from the plunge to the camera at rest
        const rest = DESCENT.sink[0] * (1 - DESCENT.plunge);
        const falls = [...many(), ...many(['own'])].flat().filter((entry) => entry.way === 'fall');
        expect(falls.length).toBeGreaterThan(0);
        for (const fall of falls) expect(fall.after - fall.fell).toBeLessThan(rest);
    });

    it('gives no more entries than fish, a school cut short at the end of the cast', () => {
        const random = seeded(2);
        for (let count = 0; count < 8; count++)
            for (let visit = 0; visit < 50; visit++) expect(planEntries(random, count, ['own'])).toHaveLength(count);
    });
});
