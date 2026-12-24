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

const round = (value: number) => String(Math.round(value * 100) / 100);
/** All the same way round: of two in one path that lie over each other a hair, each one's way, neither would hollow the
 * other. */
const pathOf = (points: readonly Point[]) =>
    `M${clockwise(points)
        .map(([x, y]) => `${round(x)} ${round(y)}`)
        .join('L')}z`;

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
    const layers: { colour: Colour; step: Step; jaw: boolean; shapes: (readonly Point[])[] }[] = [];
    for (const { points, colour, jaw = false } of faces) {
        const { flat, calm } = held[colour];
        const step = flat ?? stepOf(points, light, calm);
        const at = layers.findLastIndex((layer) => layer.colour === colour && layer.step === step && layer.jaw === jaw);
        const since = layers.slice(at + 1).flatMap(({ shapes }) => shapes);
        if (at < 0 || since.some((shape) => overlap(shape, points)))
            layers.push({ colour, step, jaw, shapes: [points] });
        else layers[at]!.shapes.push(points);
    }
    return layers.map(({ colour, step, jaw, shapes }) => ({ d: shapes.map(pathOf).join(''), colour, step, jaw }));
}

/** These faces in this light and these paints, as they are painted. */
export function facetsOf<Colour extends string>(
    faces: readonly Face<Colour>[],
    paints: Readonly<Record<Colour, Paint>>,
    light: Light
): Facet[] {
    return layersOf(faces, paints, light).map(({ d, colour, step, jaw }) => {
        const { night, day, deep, hollow } = paints[colour];
        return {
            d,
            night: toned(night, step, light.warm, deep),
            day: toned(day, step, light.warm, deep),
            ink: hollow ? 0 : INK.least + INK.more * step,
            jaw
        };
    });
}
