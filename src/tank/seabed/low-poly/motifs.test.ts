import { describe, expect, it } from 'vitest';
import type { Motif } from '../../low-poly/motifs.ts';
import { seeded } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { eyes, pebble, shell } from './motifs.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
/** Each motif, and how many columns of characters it takes. */
const DRAWN: Record<string, { cols: number; draw: (seed: number) => Motif }> = {
    shell: { cols: 1, draw: (seed) => shell(seeded(seed)) },
    pebble: { cols: 1, draw: (seed) => pebble(seeded(seed)) },
    open: { cols: 2, draw: (seed) => eyes(seeded(seed)).open },
    shut: { cols: 2, draw: (seed) => eyes(seeded(seed)).shut }
};

describe('the seabed’s low poly motifs', () => {
    it('stay in their own box, a row high and as wide as the characters they take at most, and never come twice alike', () => {
        for (const [name, { cols, draw }] of Object.entries(DRAWN)) {
            const motifs = SEEDS.map(draw);
            for (const [at, { wide, high, faces }] of motifs.entries()) {
                expect(high, `${name} ${at}`).toBeLessThanOrEqual(GRID.line);
                expect(wide, `${name} ${at}`).toBeLessThanOrEqual(cols * GRID.narrowest);
                for (const [x, y] of faces.flatMap(({ points }) => points)) {
                    expect(Math.min(x, y), `${name} ${at}`).toBeGreaterThanOrEqual(-1e-9);
                    expect(x, `${name} ${at}`).toBeLessThanOrEqual(wide + 1e-9);
                    expect(y, `${name} ${at}`).toBeLessThanOrEqual(high + 1e-9);
                }
            }
            expect(new Set(motifs.map((motif) => JSON.stringify(motif))).size, name).toBe(SEEDS.length);
        }
    });

    it('open two eyes alike, a glint on each, and shut them to a dark line at the foot of each, as wide apart', () => {
        for (const seed of SEEDS) {
            const { open, shut } = eyes(seeded(seed));
            expect([shut.wide, shut.high]).toEqual([open.wide, open.high]);
            expect(open.faces.filter(({ colour }) => colour === 'light')).toHaveLength(2);
            expect(shut.faces.map(({ colour }) => colour)).toEqual(['dark', 'dark']);
            for (const { points } of shut.faces)
                for (const [, y] of points) expect(y).toBeGreaterThanOrEqual(shut.high - 1);
            // As many faces either side of the middle
            const half = open.wide / 2;
            const left = open.faces.filter(({ points }) => points.every(([x]) => x < half));
            expect(left).toHaveLength(open.faces.length / 2);
        }
    });
});
