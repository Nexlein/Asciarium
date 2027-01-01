// The bubbles of a fish's picture (bubble-picture.ts), painted on a made-up canvas (fixture.ts): where each lands, how
// large, on its glow, and the canvas left as it was. The browser tests (e2e/tank-download.spec.ts) read a real picture
// back.
import { describe, expect, it, vi } from 'vitest';
import { seeded } from '../world/chance.ts';
import { MOTIF_STYLES, mixOf } from '../world/mix.ts';
import { paintBubbles, paintedBubble } from './bubble-picture.ts';
import type { PaintedBubble } from './bubble-picture.ts';
import { boxOf, madeUpCanvas, MadeUpPath } from './fixture.ts';
import type { Painted, State } from './fixture.ts';
import { bubbles, POSTCARD } from './postcard.ts';

vi.stubGlobal('Path2D', MadeUpPath);

/** The canvas as the picture has it: its scale, and the bubbles' glow. */
const START = { shadowColor: 'glow', shadowBlur: 8, matrix: [POSTCARD.scale, 0, 0, POSTCARD.scale, 0, 0] } as const;

/** Where something was painted, in CSS pixels, its shadow if asked: left, right, top, foot. */
function sidesOf(painted: Painted, isShadow = false) {
    const { left, top, width, height } = boxOf(painted, isShadow);
    return [left, left + width, top, top + height].map((at) => at / POSTCARD.scale) as [number, number, number, number];
}

/** The bubbles of a few pictures, each with its drawing, its colours as they are mixed. */
const DRAWN: PaintedBubble[] = Array.from({ length: 40 }, (_, seed) => bubbles(seeded(seed), mixOf(seed)))
    .flat()
    .map((bubble) => paintedBubble(bubble, (share, other) => `${share}% ${other}`));

/** What painting this bubble does to a canvas that starts so. */
function paintedOn(bubble: PaintedBubble, start: Partial<State> = START) {
    const { painted, ...drawn } = madeUpCanvas(start);
    paintBubbles(drawn.context, [bubble], 'ink', (size) => `${size}px`);
    return {
        ...drawn,
        painted: painted.filter((each) => 'd' in each),
        texts: painted.flatMap((each) => ('text' in each ? [each.text] : []))
    };
}

describe("a bubble of a fish's picture", () => {
    it('comes in each style, a character or a drawing', () => {
        expect(new Set(DRAWN.map(({ style }) => style))).toEqual(new Set(MOTIF_STYLES));
        for (const bubble of DRAWN) {
            const { texts, painted: shapes } = paintedOn(bubble);
            expect(texts).toEqual(bubble.style === 'ascii' ? [bubble.glyph] : []);
            expect(shapes.length > 0).toBe(bubble.style !== 'ascii');
        }
    });

    it('is painted, drawn, over the middle of its character, about as large', () => {
        for (const bubble of DRAWN.filter(({ drawing }) => drawing)) {
            const [, ...shapes] = paintedOn(bubble).painted;
            const boxes = shapes.map((shape) => sidesOf(shape));
            const [left, right] = [Math.min(...boxes.map(([at]) => at)), Math.max(...boxes.map(([, at]) => at))];
            const [top, foot] = [Math.min(...boxes.map(([, , at]) => at)), Math.max(...boxes.map(([, , , at]) => at))];
            const { x, y, size } = bubble;
            expect(Math.abs((left + right) / 2 - x)).toBeLessThan(0.12 * size);
            expect(Math.abs((top + foot) / 2 - (y - 0.375 * size))).toBeLessThan(0.12 * size);
            expect((right - left) / size).toBeGreaterThan(0.3);
            expect((right - left) / size).toBeLessThan(0.8);
        }
    });

    it('stands on one glow, thrown from out of the picture, and leaves the canvas as it was', () => {
        for (const bubble of DRAWN.filter(({ drawing }) => drawing)) {
            const { painted: all, state, depth } = paintedOn(bubble);
            const [glow, ...shapes] = all;
            expect(glow!.shadowColor).toBe('glow');
            expect(sidesOf(glow!)[1]).toBeLessThan(0);
            const boxes = shapes.map((shape) => sidesOf(shape));
            expect(sidesOf(glow!, true)[0]).toBeCloseTo(Math.min(...boxes.map(([left]) => left)), 1);
            expect(sidesOf(glow!, true)[2]).toBeCloseTo(Math.min(...boxes.map(([, , top]) => top)), 1);
            for (const { shadowColor } of shapes) expect(shadowColor).toBe('transparent');
            expect(state()).toMatchObject({ ...START, fillStyle: 'ink' });
            expect(depth()).toBe(0);
            // On a sticker, no glow: itself alone
            expect(paintedOn(bubble, {}).painted).toHaveLength(shapes.length);
        }
    });

    it('takes its own colour, lighter where it glints, thin inside in low poly', () => {
        for (const { style, drawing } of DRAWN) {
            const colours = new Set(drawing?.shapes.map(({ colour }) => colour));
            if (style === 'pixel') expect(colours).toEqual(new Set(['100% transparent', '50% #fff']));
            if (style === 'facets')
                expect([...colours]).toEqual(expect.arrayContaining(['28% transparent', '50% #fff']));
        }
    });
});
