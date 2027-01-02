// A bubble as it grows and pops (bubbles-and-crumbs.ts), in each style, on a made-up element, without a DOM library.
// The browser tests (e2e/tank-descent.spec.ts, e2e/tank-decor.spec.ts) draw them in the page.
import { describe, expect, it, vi } from 'vitest';
import type { Motif } from '../../low-poly/motifs.ts';
import type { Rows } from '../../pixel-art/rows.ts';
import { GLYPHS } from '../../world/glyphs.ts';
import type { MotifStyle } from '../../world/mix.ts';
import { bubbleIn } from './bubbles-and-crumbs.ts';

// What is drawn, in place of its element
vi.mock('../../low-poly/svg.ts', () => ({ motifFacets: (motif: Motif) => motif }));
vi.mock('../../pixel-art/svg.ts', () => ({ motifArt: (rows: Rows) => rows }));

const SIZES = Array.from(GLYPHS.round);
const POP = '*';

/** What a new bubble in this style shows at each of these characters. */
function shown<Drawn>(style: MotifStyle, glyphs: readonly string[]): Drawn[] {
    const drawn: unknown[] = [];
    const element = {
        set textContent(text: string) {
            drawn.push(text);
        },
        replaceChildren: (child: unknown) => drawn.push(child)
    } as unknown as HTMLElement;
    const draw = bubbleIn(style);
    for (const glyph of glyphs) draw(element, glyph);
    return drawn as Drawn[];
}

/** The way each corner of a cut bubble lies from its middle. */
const corners = ({ wide, faces }: Motif) =>
    faces.map(({ points }) => points.map(([x, y]) => Math.atan2(y - wide / 2, x - wide / 2).toFixed(6)));

describe('a bubble', () => {
    it('grows through its characters', () => {
        expect(shown('ascii', [...SIZES, POP])).toEqual([...SIZES, POP]);
    });

    it('grows in pixels, then pops', () => {
        const rows = shown<Rows>('pixel', SIZES).map(({ length }) => length);
        expect(rows).toEqual(rows.toSorted((a, b) => a - b));
        expect(rows.at(-1)).toBeGreaterThan(rows[0]!);
        expect(shown<Rows>('pixel', [POP])[0]).not.toEqual(shown<Rows>('pixel', SIZES.slice(-1))[0]);
    });

    it('grows in low poly as one cut stone, another for each bubble, then flies off in shards', () => {
        const [first, ...rest] = shown<Motif>('facets', SIZES.slice(4));
        let wide = first!.wide;
        for (const larger of rest) {
            expect(larger.wide).toBeGreaterThan(wide);
            expect(corners(larger)[0]).toEqual(corners(first!)[0]);
            ({ wide } = larger);
        }
        expect(corners(shown<Motif>('facets', SIZES.slice(4))[0]!)[0]).not.toEqual(corners(first!)[0]);
        const [popped] = shown<Motif>('facets', [POP]);
        expect(popped!.faces.length).toBeGreaterThan(first!.faces.length / 2);
        expect(popped!.wide).toBe(13);
    });
});
