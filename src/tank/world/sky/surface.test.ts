// The weather at the surface, seen from under it (src/tank/world/sky/surface.ts). In the page:
// e2e/tank-weather.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { COUNTED, ICE, MOST, RATE, createSurface } from './surface.ts';
import type { Piece } from './surface.ts';

const WIDTH = 1200;
/** A frame, in seconds. */
const FRAME = 1 / 30;

const SEEDS = Array.from({ length: 80 }, (_, at) => at + 1);

/** The pieces of one kind at each frame of so many seconds. */
function watch(
    kind: 'rain' | 'snow',
    {
        seed = 1,
        strength = 0.5,
        seconds = 60,
        width = WIDTH
    }: Partial<Record<'seed' | 'strength' | 'seconds' | 'width', number>> = {}
): Piece[][] {
    const surface = createSurface(seeded(seed), { kind, strength }, width);
    return Array.from({ length: Math.round(seconds / FRAME) }, () => {
        surface.advance(FRAME, width);
        return structuredClone([...surface.pieces()]);
    });
}

/** What landed and is gone by the end of a watch: as it landed, and as it was last seen. */
function gone(frames: Piece[][]): { first: Piece; last: Piece }[] {
    const seen = new Map<number, { first: Piece; last: Piece }>();
    for (const piece of frames.flat()) seen.set(piece.id, { first: seen.get(piece.id)?.first ?? piece, last: piece });
    for (const { id } of frames.at(-1)!) seen.delete(id);
    return [...seen.values()];
}

/** How many land in all, over a watch. */
const landed = (frames: Piece[][]) => new Set(frames.flat().flatMap(({ id }) => (id >= 0 ? [id] : []))).size;
const icy = SEEDS.filter((seed) => watch('snow', { seed, seconds: FRAME })[0]!.some(({ kind }) => kind === 'floe'));

describe('rain at the surface', () => {
    it('rings where each drop lands, wider and fainter until it is gone', () => {
        const frames = watch('rain', { seconds: 20 });
        const rings = new Map<number, Piece[]>();
        for (const ring of frames.flat()) {
            expect(ring.kind).toBe('ring');
            rings.set(ring.id, [...(rings.get(ring.id) ?? []), ring]);
        }
        expect(rings.size).toBeGreaterThan(50);
        for (const { first, last } of gone(frames)) {
            expect(last.scale).toBeGreaterThan(0.9);
            expect(last.scale).toBeGreaterThan(2 * first.scale);
            expect(last.opacity).toBeLessThan(first.opacity / 4);
        }
        for (const looks of rings.values()) {
            const first = looks[0]!;
            expect(new Set(looks.map(({ x, y }) => `${x} ${y}`)).size).toBe(1);
            // By the waves, over the bar's words, and along the whole width
            expect(Math.abs(first.y)).toBeLessThanOrEqual(10);
            expect(first.x).toBeGreaterThanOrEqual(0);
            expect(first.x).toBeLessThanOrEqual(WIDTH);
        }
    });

    it('lands as many as it is hard, the lightest a drizzle', () => {
        for (const [strength, rate] of [
            [0, RATE.rain[0]],
            [0.5, (RATE.rain[0] + RATE.rain[1]) / 2]
        ] as const) {
            const each = SEEDS.slice(0, 12).map((seed) => landed(watch('rain', { seed, strength })) / 60);
            const mean = each.reduce((sum, count) => sum + count, 0) / each.length;
            expect(mean).toBeGreaterThan((rate * WIDTH * 0.75) / 1000);
            expect(mean).toBeLessThan((rate * WIDTH * 1.25) / 1000);
        }
    });

    it('counts a phone’s water as a little wider, so its downpour is one too, and the widest as less', () => {
        const [least, most] = COUNTED;
        const [phone, wider, wide, widest] = [390, least, most, 2 * most].map((width) =>
            landed(watch('rain', { width }))
        );
        expect(phone).toBe(wider);
        expect(wider).toBeLessThan(wide!);
        expect(widest).toBe(wide);
    });

    it('comes harder then lighter, by long turns', () => {
        // Over a few visits, the quarter of a minute most land in against the one the fewest do: by chance alone, a
        // fifth more
        const shares = SEEDS.slice(0, 12).map((seed) => {
            const frames = watch('rain', { seed, strength: 1, width: 2000 });
            const quarters = [0, 1, 2, 3].map((at) => landed(frames.slice(at * 450, (at + 1) * 450)));
            return Math.max(...quarters) / Math.min(...quarters);
        });
        expect(shares.reduce((sum, share) => sum + share, 0) / shares.length).toBeGreaterThan(1.4);
    });

    it('never comes as a beat', () => {
        const frames = watch('rain', { seed: 3, seconds: 60 });
        const perSecond = Array.from({ length: 60 }, (_, second) => {
            const now = frames.slice(second * 30, (second + 1) * 30);
            const before = new Set((frames[second * 30 - 1] ?? []).map(({ id }) => id));
            return new Set(now.flat().flatMap(({ id }) => (before.has(id) ? [] : [id]))).size;
        });
        expect(new Set(perSecond).size).toBeGreaterThan(5);
    });

    it('stays light to draw, however wide the water and hard the rain', () => {
        for (const pieces of watch('rain', { strength: 1, width: 5000, seconds: 30 }))
            expect(pieces.length).toBeLessThanOrEqual(MOST);
    });

    it('leaves nothing once cleared, then goes on', () => {
        const surface = createSurface(seeded(2), { kind: 'rain', strength: 1 }, WIDTH);
        surface.advance(2, WIDTH);
        expect(surface.pieces().length).toBeGreaterThan(0);
        surface.clear();
        expect(surface.pieces()).toEqual([]);
        surface.advance(1, WIDTH);
        expect(surface.pieces().length).toBeGreaterThan(0);
    });
});

describe('snow at the surface', () => {
    it('has flakes sink a little, smaller and fainter until they have melted', () => {
        const flakes = gone(watch('snow', { seconds: 60 })).filter(({ first }) => first.kind === 'flake');
        expect(flakes.length).toBeGreaterThan(30);
        for (const { first, last } of flakes) {
            expect(last.y - first.y).toBeGreaterThan(10);
            expect(last.y).toBeLessThanOrEqual(64);
            expect(last.scale).toBeLessThan(first.scale / 2);
            expect(last.opacity).toBeLessThan(first.opacity / 3);
        }
        // Swaying as they go, not straight down
        expect(new Set(flakes.map(({ first, last }) => Math.sign(last.x - first.x)))).toEqual(new Set([-1, 1]));
    });

    it('turns each flake its own way as it sinks, a little or a lot', () => {
        const leans = gone(watch('snow', { seconds: 120, strength: 1 })).map(({ last }) => last.lean);
        expect(leans.length).toBeGreaterThan(50);
        expect(Math.min(...leans)).toBeLessThan(-60);
        expect(Math.max(...leans)).toBeGreaterThan(60);
        expect(Math.max(...leans.map(Math.abs))).toBeLessThanOrEqual(90);
        expect(leans.some((lean) => Math.abs(lean) < 15)).toBe(true);
    });

    it('has floes clearer than others, never faint', () => {
        const clear = icy.flatMap((seed) =>
            watch('snow', { seed, seconds: FRAME })[0]!.flatMap(({ kind, opacity }) =>
                kind === 'floe' ? [opacity] : []
            )
        );
        expect(Math.min(...clear)).toBeGreaterThanOrEqual(0.7);
        expect(Math.max(...clear) - Math.min(...clear)).toBeGreaterThan(0.2);
    });

    it('lands fewer flakes than rain does drops', () => {
        expect(landed(watch('snow', { strength: 1 }))).toBeLessThan(landed(watch('rain', { strength: 1 })) / 2);
    });

    it('has ice on some visits, about half, never in the rain', () => {
        expect(icy.length / SEEDS.length).toBeGreaterThan(ICE.chance - 0.2);
        expect(icy.length / SEEDS.length).toBeLessThan(ICE.chance + 0.2);
        for (const seed of SEEDS)
            expect(
                watch('rain', { seed, seconds: 1 })
                    .flat()
                    .some(({ kind }) => kind === 'floe')
            ).toBe(false);
    });

    it.each([320, 390, 1280, 2560])('has none over another on water %i px wide', (width) => {
        for (const seed of icy.slice(0, 12)) {
            const frames = watch('snow', { seed, width, seconds: 120 }).filter((_, at) => at % 15 === 0);
            for (const pieces of frames) {
                const floes = pieces.filter(({ kind }) => kind === 'floe').toSorted((a, b) => a.x - b.x);
                expect(floes.length).toBeGreaterThan(0);
                floes.slice(1).forEach((floe, at) => {
                    const before = floes[at]!;
                    expect(floe.x - before.x).toBeGreaterThanOrEqual((floe.wide + before.wide) / 2);
                });
            }
        }
    });

    it('has them drift on, all one way, either way from one visit to the next', () => {
        const ways = icy.map((seed) => {
            const frames = watch('snow', { seed, seconds: 60 }).filter((_, at) => at % 30 === 0);
            const steps = frames.slice(1).flatMap((pieces, at) =>
                pieces.flatMap(({ id, kind, x }) => {
                    if (kind !== 'floe') return [];
                    const step = x - frames[at]!.find((piece) => piece.id === id)!.x;
                    // Come back in by the other side, aside
                    return Math.abs(step) < WIDTH ? [step] : [];
                })
            );
            for (const step of steps) expect(Math.abs(step)).toBeGreaterThan(ICE.speed[0] / 2);
            const [way, ...others] = new Set(steps.map(Math.sign));
            expect(others).toEqual([]);
            return way;
        });
        expect(new Set(ways)).toEqual(new Set([-1, 1]));
    });

    it.each([320, 390, 1280, 3840])(
        'has some in sight as the page opens, %i px wide: held still, it shows ice',
        (width) => {
            for (const seed of icy) {
                const [floe] = createSurface(seeded(seed), { kind: 'snow', strength: 0.5 }, width).pieces();
                expect(floe!.x).toBeGreaterThanOrEqual(0);
                expect(floe!.x).toBeLessThanOrEqual(width);
            }
        }
    );

    it('takes a floe that leaves by one side back in by the other, out of sight', () => {
        let jumped = 0;
        for (const seed of icy.slice(0, 6)) {
            const frames = watch('snow', { seed, width: 390, seconds: 240 });
            const path = frames.map((pieces) => pieces.find(({ id }) => id === -1)!);
            const jumps = path.slice(1).flatMap((floe, at) => (Math.abs(floe.x - path[at]!.x) > 5 ? [floe] : []));
            jumped += jumps.length;
            for (const { x, wide } of jumps) expect(x + wide / 2 < 0 || x - wide / 2 > 390).toBe(true);
        }
        expect(jumped).toBeGreaterThan(0);
    });

    it('keeps its ice once cleared, for a page held still', () => {
        const surface = createSurface(seeded(icy[0]!), { kind: 'snow', strength: 0.5 }, WIDTH);
        surface.advance(20, WIDTH);
        surface.clear();
        const pieces = surface.pieces();
        expect(pieces.length).toBeGreaterThan(0);
        for (const { kind } of pieces) expect(kind).toBe('floe');
    });

    it('keeps its ice about where it is as the width changes, minutes in, none over another', () => {
        for (const seed of icy) {
            const surface = createSurface(seeded(seed), { kind: 'snow', strength: 0 }, 1920);
            surface.advance(600, 1920);
            surface.clear();
            const before = structuredClone(surface.pieces());
            surface.advance(0, 1880);
            surface.pieces().forEach(({ x }, at) => expect(Math.abs(x - before[at]!.x)).toBeLessThan(45));
            surface.advance(0, 400);
            const floes = surface.pieces().toSorted((one, other) => one.x - other.x);
            floes.slice(1).forEach((floe, at) => {
                const last = floes[at]!;
                expect(floe.x - last.x).toBeGreaterThanOrEqual((floe.wide + last.wide) / 2);
            });
        }
    });
});
