// The page's arrival from above the water: the camera's way down, the rush of bubbles and how each fish of the first
// cast comes in (src/tank/world/ways/descent.ts). Played: e2e/tank-descent.spec.ts; the new ways swum:
// src/tank/world/sim/entering.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import type { Range } from '../chance.ts';
import { DESCENT, ENTRY, isUnderWay, planDescent, planEntries, planEntry, playedFrom } from './descent.ts';
import type { CastPlan, DescentPlan, Entry, First, Length } from './descent.ts';
import { MOTIF_STYLES, mixOf } from '../mix.ts';

/** A visit's mix of styles. */
const MIX = mixOf(1);
const LENGTHS = ['full', 'short'] as const;
/** The ways as likely as ENTRY has them, at its times. */
const PLAIN: CastPlan = { ways: ENTRY.ways, pace: 1 };

/** This many arrivals of this length. */
function visits(length: Length, count = 200, screen: 'wide' | 'phone' = 'wide'): DescentPlan[] {
    const random = seeded(4);
    return Array.from({ length: count }, () => planDescent(random, screen, MIX, length));
}

/** Seconds into the page the last of the words, their buttons and the bar is in. */
const wordsIn = ({ start, sink, parts }: DescentPlan) =>
    start + sink * Math.max(...Object.values(parts).map(({ from, took }) => from + took));

/** Whether `value` is in `range`, its ends in. */
const inRange = (value: number, [low, high]: Range) => value >= low && value <= high;

describe('planDescent', () => {
    it('holds the camera above the surface and sinks it, every number within its range', () => {
        const [finest, coarsest] = DESCENT.rush.grain;
        const [smallest, largest] = DESCENT.rush.size;
        for (const length of LENGTHS)
            for (const screen of ['wide', 'phone'] as const)
                for (const plan of visits(length, 200, screen)) {
                    const { start, sink, rises, pace } = DESCENT[length];
                    expect(inRange(plan.start, start)).toBe(true);
                    expect(inRange(plan.sink, sink)).toBe(true);
                    expect(plan.plunge).toBeGreaterThan(plan.start);
                    expect(plan.plunge).toBeLessThan(plan.start + plan.sink);
                    expect(inRange(plan.flash.took, DESCENT.flash.took)).toBe(true);
                    expect(inRange(plan.flash.bright, DESCENT.flash.bright)).toBe(true);
                    expect(inRange(plan.flash.across, DESCENT.flash.across)).toBe(true);
                    expect(inRange(plan.cast.pace, pace)).toBe(true);
                    expect(inRange(plan.rush.length, DESCENT.rush.count[screen])).toBe(true);
                    for (const bubble of plan.rush) {
                        expect(bubble.glyph).toHaveLength(1);
                        expect(inRange(bubble.across, [0, 1])).toBe(true);
                        expect(inRange(bubble.size, [smallest * finest, largest * coarsest])).toBe(true);
                        expect(inRange(Math.abs(bubble.sway), DESCENT.rush.sway)).toBe(true);
                        expect(inRange(bubble.took, rises)).toBe(true);
                        expect(inRange(bubble.after, DESCENT.rush.after)).toBe(true);
                    }
                }
    });

    it('has the words in within two seconds, short; in full, long enough to take in the sky', () => {
        for (const plan of visits('short')) expect(wordsIn(plan)).toBeLessThan(2);
        for (const plan of visits('full')) expect(wordsIn(plan)).toBeGreaterThan(2.5);
    });

    it('has the words in before any bubble has risen: the page has arrived then, and would cut them short', () => {
        for (const length of LENGTHS)
            for (const plan of visits(length))
                for (const { after, took } of plan.rush)
                    expect(plan.plunge + after + took).toBeGreaterThan(wordsIn(plan));
    });

    it('brings the words, their buttons and the bar in each its own way, in any order; the bar never from aside', () => {
        const plans = visits('short');
        for (const { parts } of plans) {
            for (const part of Object.values(parts)) {
                expect(inRange(part.from, DESCENT.parts.from)).toBe(true);
                expect(inRange(part.took, DESCENT.parts.took)).toBe(true);
                expect(inRange(part.aside, DESCENT.parts.aside)).toBe(true);
                expect(inRange(part.down, DESCENT.parts.down)).toBe(true);
            }
            expect(parts.bar.aside).toBe(0);
        }
        const orders = plans.map(({ parts }) =>
            Object.entries(parts)
                .toSorted(([, one], [, other]) => one.from - other.from)
                .map(([name]) => name)
                .join()
        );
        expect(new Set(orders).size).toBe(6);
    });

    it('favours one way in for the first fish of a visit, any but past a wall, so two visits differ', () => {
        const favoured = visits('full').map(({ cast }) =>
            cast.ways.filter(({ weight }, at) => weight !== ENTRY.ways[at]!.weight)
        );
        for (const ways of favoured) expect(ways).toHaveLength(1);
        expect(new Set(favoured.map(([one]) => one!.way))).toEqual(new Set(['appear', 'fall', 'rise']));
    });

    it("rushes fewer bubbles past a phone's camera, each another way", () => {
        const random = seeded(9);
        expect(DESCENT.rush.count.phone[1]).toBeLessThanOrEqual(DESCENT.rush.count.wide[0]);
        const { rush } = planDescent(random, 'wide', MIX, 'full');
        expect(new Set(rush.map((bubble) => bubble.across)).size).toBe(rush.length);
        expect(new Set(rush.map((bubble) => bubble.sway > 0)).size).toBe(2);
    });

    it('rushes a fine fizz on one visit and large bubbles on another, in a narrow column or right across', () => {
        const rushes = visits('full').map(({ rush }) => rush);
        const largest = rushes.map((rush) => Math.max(...rush.map(({ size }) => size)) / DESCENT.rush.size[1]);
        expect(Math.min(...largest)).toBeLessThan(0.8);
        expect(Math.max(...largest)).toBeGreaterThan(1.2);
        const columns = rushes.map((rush) => rush.map(({ across }) => across));
        const widths = columns.map((column) => Math.max(...column) - Math.min(...column));
        expect(Math.min(...widths)).toBeLessThan(0.45);
        expect(Math.max(...widths)).toBeGreaterThan(0.9);
        // Somewhere across: a narrow one by either edge
        const narrow = columns.filter((_, at) => widths[at]! < 0.6);
        expect(narrow.some((column) => Math.max(...column) < 0.6)).toBe(true);
        expect(narrow.some((column) => Math.min(...column) > 0.4)).toBe(true);
    });

    it("rushes bubbles in characters, in pixels and in low poly, as the visit's mix has them", () => {
        const even = { ascii: 1, pixel: 1, facets: 1, mixed: 0 };
        const { rush } = planDescent(seeded(9), 'wide', even, 'full');
        for (const style of MOTIF_STYLES)
            expect(rush.filter((bubble) => bubble.style === style).length / rush.length, style).toBeGreaterThan(0.2);
    });
});

describe('playedFrom', () => {
    const plans = LENGTHS.map((length) => planDescent(seeded(1), 'wide', MIX, length));

    it('leaves a camera that has yet to start as drawn', () => {
        for (const plan of plans) expect(playedFrom(plan, 0)).toEqual(plan);
    });

    it('starts a camera late for its own start at once, the rest as drawn, the plunge as much later', () => {
        const [, plan] = plans;
        const late = DESCENT.unset.start - 0.1;
        expect(isUnderWay(late)).toBe(false);
        const played = playedFrom(plan!, late);
        expect(played).toEqual({ ...plan!, start: late, plunge: expect.closeTo(plan!.plunge + late - plan!.start, 9) });
    });

    it('keeps the numbers of a camera on its way already, its plunge with them, and the rush as drawn', () => {
        const late = DESCENT.unset.start + 0.1;
        expect(isUnderWay(late)).toBe(true);
        for (const plan of plans) {
            const kept = playedFrom(plan, late);
            expect(kept).toMatchObject(DESCENT.unset);
            expect(kept.plunge).toBeGreaterThan(DESCENT.unset.start);
            expect(kept.plunge).toBeLessThan(DESCENT.unset.start + DESCENT.unset.sink);
            expect(kept.rush).toBe(plan.rush);
            expect(kept.cast).toBe(plan.cast);
        }
    });

    it('are the numbers descent.css gives the camera and the words before the script runs, in shares of its time', () => {
        const css = readFileSync(new URL('../../../styles/descent.css', import.meta.url), 'utf8');
        const value = (name: string) => Number(new RegExp(`${name}:\\s*([\\d.]+)`).exec(css)?.[1]);
        expect(value('--sink')).toBe(DESCENT.unset.sink);
        expect(value('--sink-from')).toBe(DESCENT.unset.start);
        for (const [name, range] of Object.entries(DESCENT.parts))
            expect(inRange(value(`--in-${name}`), range), name).toBe(true);
        const played = css.match(/animation:[^;]*descent-[^;]*;/g)!;
        expect(played.length).toBeGreaterThan(4);
        for (const animation of played) expect(animation).not.toMatch(/\d(?:ms|s)\b/);
    });
});

/** The entries of a full cast on many visits, what its fish share as `cast` has it. */
function many(first: readonly First[] = [], cast = PLAIN): Entry[][] {
    const random = seeded(21);
    return Array.from({ length: 400 }, () => planEntries(random, 24, cast, first));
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
        const entries = planEntries(() => 0.75, 24, PLAIN, ['linked', 'own']);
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
        const entries = planEntries(() => 0.75, 24, PLAIN);
        const first = entries[0]!;
        expect(first.way).toBe('side');
        for (const [index, entry] of entries.entries()) {
            expect(entry).toMatchObject({ way: 'side', side: 'right' });
            if (entry.way !== 'side' || first.way !== 'side') continue;
            expect(entry.after).toBeCloseTo(first.after + (index % 4) * 0.4125, 9);
            expect(Math.abs(entry.height - first.height)).toBeLessThanOrEqual(ENTRY.school.spread * 2);
        }
        // The visitor's own fish comes alone: the same draw takes it another way
        const [own, next] = planEntries(() => 0.75, 24, PLAIN, ['own']);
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
        for (const length of LENGTHS) {
            const { sink, pace } = DESCENT[length];
            // The least time from the plunge to the camera at rest, and the fish that come latest
            const rest = sink[0] * (1 - DESCENT.plunge);
            const latest = { ways: ENTRY.ways, pace: pace[1] };
            const falls = [...many([], latest), ...many(['own'], latest)].flat().filter(({ way }) => way === 'fall');
            expect(falls.length).toBeGreaterThan(0);
            for (const fall of falls) if (fall.way === 'fall') expect(fall.after - fall.fell).toBeLessThan(rest);
        }
    });

    it('has them all come sooner together, as many times as the visit’s pace has it, their ways the same', () => {
        const half = many(['own'], { ways: ENTRY.ways, pace: 0.5 }).flat();
        for (const [at, { after, ...rest }] of many(['own']).flat().entries()) {
            const { after: sooner, ...same } = half[at]!;
            expect(same).toEqual(rest);
            expect(sooner).toBeCloseTo(after / 2, 9);
        }
    });

    it('makes the favourite of a visit the way most of its fish come, any other as often as before', () => {
        const ways = ENTRY.ways.map(({ way, weight }) => ({
            way,
            weight: way === 'rise' ? weight * ENTRY.favour[1] : weight
        }));
        const flat = many([], { ways, pace: 1 }).flat();
        expect(flat.filter(({ way }) => way === 'rise').length / flat.length).toBeGreaterThan(0.5);
        expect(new Set(flat.map(({ way }) => way)).size).toBe(4);
    });

    it('gives no more entries than fish, a school cut short at the end of the cast', () => {
        const random = seeded(2);
        for (let count = 0; count < 8; count++)
            for (let visit = 0; visit < 50; visit++)
                expect(planEntries(random, count, PLAIN, ['own'])).toHaveLength(count);
    });
});
