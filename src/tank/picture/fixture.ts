// A made-up canvas for the tests of what paints a fish's picture and its sticker, in Node: it keeps each shape and each
// text it is told to paint, with its state then, and gives where each lands.
import { COLUMN } from '../world/glyphs.ts';
import type { Box } from '../world/sim.ts';

/** What turns a painter's point into the canvas's, as a canvas's own transform: [a, b, c, d, e, f]. */
type Matrix = readonly [number, number, number, number, number, number];

/** What a path is made from, in place of the browser's: its `d`. */
export class MadeUpPath {
    d: string;
    constructor(d: string) {
        this.d = d;
    }
}

/** What a painter may set, and its place. */
export interface State {
    fillStyle: string;
    font: string;
    textAlign: string;
    shadowColor: string;
    shadowBlur: number;
    shadowOffsetX: number;
    matrix: Matrix;
}

/** Something painted: a path, or a text that starts at `x` on its baseline, `y`. */
export type Painted = State & ({ d: string } | { text: string; x: number; y: number });

const sizeIn = (font: string): number => Number(/([\d.]+)px/.exec(font)?.[1] ?? 0);

/** A canvas that starts in this state. */
export function madeUpCanvas(start: Partial<State> = {}) {
    let state: State = {
        fillStyle: '',
        font: '',
        textAlign: 'left',
        shadowColor: 'transparent',
        shadowBlur: 0,
        shadowOffsetX: 0,
        matrix: [1, 0, 0, 1, 0, 0],
        ...start
    };
    const saved: State[] = [];
    const painted: Painted[] = [];
    const move = (by: Matrix) => {
        const [a, b, c, d, e, f] = state.matrix;
        state.matrix = [
            a * by[0] + c * by[1],
            b * by[0] + d * by[1],
            a * by[2] + c * by[3],
            b * by[2] + d * by[3],
            a * by[4] + c * by[5] + e,
            b * by[4] + d * by[5] + f
        ];
    };
    const methods = {
        save: () => saved.push({ ...state }),
        restore: () => {
            state = saved.pop()!;
        },
        translate: (x: number, y: number) => move([1, 0, 0, 1, x, y]),
        scale: (x: number, y: number) => move([x, 0, 0, y, 0, 0]),
        rotate: (by: number) => move([Math.cos(by), Math.sin(by), -Math.sin(by), Math.cos(by), 0, 0]),
        measureText: (text: string) => ({ width: Array.from(text).length * COLUMN * sizeIn(state.font) }),
        fill: ({ d }: MadeUpPath) => painted.push({ ...state, d }),
        stroke: () => undefined,
        fillText: (text: string, x: number, y: number) => painted.push({ ...state, text, x, y }),
        strokeText: () => undefined
    };
    const context = new Proxy(methods, {
        get: (_, key) => Reflect.get(key in methods ? methods : state, key) as unknown,
        set: (_, key, value) => Reflect.set(state, key, value)
    }) as unknown as CanvasRenderingContext2D;
    return { context, painted, state: () => state, depth: () => saved.length };
}

/** A path's points: lines to a point, or across and down. */
function pointsOf(d: string): [x: number, y: number][] {
    let [across, down] = [0, 0];
    return Array.from(d.matchAll(/([MLhv])([^A-Za-z]+)/g), ([, letter, numbers]) => {
        const [first = 0, second = 0] = numbers!.trim().split(/[ ,]+/).map(Number);
        if (letter === 'h') across += first;
        else if (letter === 'v') down += first;
        else [across, down] = [first, second];
        return [across, down];
    });
}

/** The box of what was painted, in the canvas's pixels; its shadow's, if asked. A text's is its columns, a size
 * high. */
export function boxOf(painted: Painted, isShadow = false): Box {
    const [a, b, c, d, e, f] = painted.matrix;
    const corners = (): [number, number][] => {
        if ('d' in painted) return pointsOf(painted.d);
        const size = sizeIn(painted.font);
        const wide = Array.from(painted.text).length * COLUMN * size;
        const left = painted.x - { left: 0, center: wide / 2, right: wide }[painted.textAlign]!;
        return [
            [left, painted.y - size],
            [left + wide, painted.y]
        ];
    };
    const points = corners().map(([x, y]) => [a * x + c * y + e, b * x + d * y + f] as const);
    const xs = points.map(([x]) => x + (isShadow ? painted.shadowOffsetX : 0));
    const ys = points.map(([, y]) => y);
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}
