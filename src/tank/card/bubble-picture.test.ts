// The bubbles of a fish's picture (bubble-picture.ts), painted on a made-up canvas that keeps what it is told: where
// each lands, how large, on its glow, and the canvas left as it was. The browser tests (e2e/tank-download.spec.ts) read
// a real picture back.
import { describe, expect, it, vi } from 'vitest';
import { seeded } from '../world/chance.ts';
import { MOTIF_STYLES, mixOf } from '../world/mix.ts';
import { paintBubbles, paintedBubble } from './bubble-picture.ts';
import type { PaintedBubble } from './bubble-picture.ts';
import { bubbles, POSTCARD } from './postcard.ts';

vi.stubGlobal(
    'Path2D',
    class {
        d: string;
        constructor(d: string) {
            this.d = d;
        }
    }
);

/** The canvas's state a painter may set, and its place: how large a unit is, and where its corner is. */
const START = { fillStyle: '', shadowColor: 'glow', shadowOffsetX: 0, scale: POSTCARD.scale, x: 0, y: 0 };
type State = typeof START;
interface Painted extends State {
    d: string;
}

/** A canvas that keeps each shape it fills, with its state then. */
function canvas() {
    let state = { ...START };
    const saved: State[] = [];
    const painted: Painted[] = [];
    const texts: string[] = [];
    const methods = {
        save: () => saved.push({ ...state }),
        restore: () => {
            state = saved.pop()!;
        },
        translate: (x: number, y: number) => {
            state.x += x * state.scale;
            state.y += y * state.scale;
        },
        scale: (by: number) => {
            state.scale *= by;
        },
        fill: ({ d }: { d: string }) => painted.push({ ...state, d }),
        fillText: (text: string) => texts.push(text)
    };
    const context = new Proxy(methods, {
        get: (_, key) => Reflect.get(key in methods ? methods : state, key) as unknown,
        set: (_, key, value) => Reflect.set(state, key, value)
    }) as unknown as CanvasRenderingContext2D;
    return { context, painted, texts, state: () => state, depth: () => saved.length };
}

/** A path's box on the picture, in CSS pixels, its shadow's if asked: left, right, top, foot. */
function boxOf({ d, scale, x, y, shadowOffsetX }: Painted, isShadow = false) {
    let [across, down] = [0, 0];
    const points = Array.from(d.matchAll(/([MLhv])([^A-Za-z]+)/g), ([, letter, numbers]) => {
        const [first = 0, second = 0] = numbers!.trim().split(/[ ,]+/).map(Number);
        if (letter === 'h') across += first;
        else if (letter === 'v') down += first;
        else [across, down] = [first, second];
        return [across, down] as const;
    });
    const xs = points.map(([at]) => (x + at * scale + (isShadow ? shadowOffsetX : 0)) / POSTCARD.scale);
    const ys = points.map(([, at]) => (y + at * scale) / POSTCARD.scale);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const;
}

/** The bubbles of a few pictures, each with its drawing, its colours as they are mixed. */
const DRAWN: PaintedBubble[] = Array.from({ length: 40 }, (_, seed) => bubbles(seeded(seed), mixOf(seed)))
    .flat()
    .map((bubble) => paintedBubble(bubble, (share, other) => `${share}% ${other}`));

/** What painting this bubble does to a canvas. */
function paintedOn(bubble: PaintedBubble) {
    const drawn = canvas();
    paintBubbles(drawn.context, [bubble], 'ink', (size) => `${size}px`);
    return drawn;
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
            const boxes = shapes.map((shape) => boxOf(shape));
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
            expect(boxOf(glow!)[1]).toBeLessThan(0);
            const boxes = shapes.map((shape) => boxOf(shape));
            expect(boxOf(glow!, true)[0]).toBeCloseTo(Math.min(...boxes.map(([left]) => left)), 1);
            expect(boxOf(glow!, true)[2]).toBeCloseTo(Math.min(...boxes.map(([, , top]) => top)), 1);
            for (const { shadowColor } of shapes) expect(shadowColor).toBe('transparent');
            expect(state()).toMatchObject({ ...START, fillStyle: 'ink' });
            expect(depth()).toBe(0);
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
