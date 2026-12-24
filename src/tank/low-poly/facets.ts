// A low poly thing lit and painted (docs/adr/0075-low-poly.md): its faces, each at the tone its light gives it, as flat
// shapes, those of one tone side by side in one path, so the page holds few. Pure: no page. svg.ts puts them in the
// page, src/tank/card/king-picture.ts on the downloaded picture.
import { stepOf } from './light.ts';
import type { Light } from './light.ts';
import { clockwise, overlap } from './solids.ts';
import type { Face, Point } from './solids.ts';
import { toned } from './tones.ts';
import type { Paint, Step } from './tones.ts';

/** Flat shapes of one colour, as one SVG path, in each theme's own colour. In forced colours, how much of the text's
 * colour it takes, in percent, over the window's. */
export interface Facet {
    d: string;
    night: string;
    day: string;
    ink: number;
    jaw: boolean;
}

/** In forced colours, the share of the text's colour the deepest shade takes, and how much more each step does. */
const INK = { least: 55, more: 9 } as const;

/** The share of the text's colour a tone of this paint takes in forced colours, in percent: a hole takes none. */
export const inkOf = ({ hollow }: Pick<Paint, 'hollow'>, step: Step) => (hollow ? 0 : INK.least + INK.more * step);

const round = (value: number) => String(Math.round(value * 100) / 100);
/** All the same way round: of two in one path that lie over each other a hair, each one's way, neither would hollow the
 * other. */
const pathOf = (points: readonly Point[]) =>
    `M${clockwise(points)
        .map(([x, y]) => `${round(x)} ${round(y)}`)
        .join('L')}z`;

/** A face's points, and the box round them: its left, its top, its right and its foot. */
interface Shape {
    points: readonly Point[];
    box: readonly [number, number, number, number];
}

function boxOf(points: readonly Point[]): Shape['box'] {
    let [left, top, right, foot] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of points) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > foot) foot = y;
    }
    return [left, top, right, foot];
}

/** Whether two faces lie over each other: asked of every two in a drawing, their boxes tell most apart. */
const isOver = (a: Shape, b: Shape) =>
    a.box[0] < b.box[2] &&
    b.box[0] < a.box[2] &&
    a.box[1] < b.box[3] &&
    b.box[1] < a.box[3] &&
    overlap(a.points, b.points);

/** Faces of one colour at one tone, as one SVG path; whether they are the jaw's. */
interface Layer<Colour> {
    d: string;
    colour: Colour;
    step: Step;
    jaw: boolean;
}

/** These faces, each at the tone this light gives it unless its colour holds it, in the order they are painted: a face
 * joins the last path of its colour and tone, unless something painted since lies under it. */
export function layersOf<Colour extends string>(
    faces: readonly Face<Colour>[],
    held: Readonly<Record<Colour, Pick<Paint, 'flat' | 'calm'>>>,
    light: Light
): Layer<Colour>[] {
    const layers: { colour: Colour; step: Step; jaw: boolean; shapes: Shape[] }[] = [];
    for (const { points, colour, jaw = false } of faces) {
        const { flat, calm } = held[colour];
        const step = flat ?? stepOf(points, light, calm);
        const shape = { points, box: boxOf(points) };
        const at = layers.findLastIndex((layer) => layer.colour === colour && layer.step === step && layer.jaw === jaw);
        const joined = layers[at];
        if (joined && !layers.slice(at + 1).some(({ shapes }) => shapes.some((other) => isOver(other, shape))))
            joined.shapes.push(shape);
        else layers.push({ colour, step, jaw, shapes: [shape] });
    }
    return layers.map(({ colour, step, jaw, shapes }) => ({
        d: shapes.map(({ points }) => pathOf(points)).join(''),
        colour,
        step,
        jaw
    }));
}

/** These faces in this light and these paints, as they are painted. */
export function facetsOf<Colour extends string>(
    faces: readonly Face<Colour>[],
    paints: Readonly<Record<Colour, Paint>>,
    light: Light
): Facet[] {
    return layersOf(faces, paints, light).map(({ d, colour, step, jaw }) => {
        const paint = paints[colour];
        const { night, day, deep } = paint;
        return {
            d,
            night: toned(night, step, light.warm, deep),
            day: toned(day, step, light.warm, deep),
            ink: inkOf(paint, step),
            jaw
        };
    });
}
