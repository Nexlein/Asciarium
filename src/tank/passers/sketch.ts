// A creature that passes by, or its ink, in the page (docs/adr/0077-passers-by.md): an SVG in one of the three styles,
// its shapes changed in place at each pose, its middle on its element's corner. Built through the DOM
// (docs/architecture.md#rules).
import { facetsOf, inkOf } from '../low-poly/facets.ts';
import { visitLight } from '../low-poly/light.ts';
import { toned } from '../low-poly/tones.ts';
import type { Step } from '../low-poly/tones.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import { drawUpTo, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { MotifStyle } from '../world/mix.ts';
import { TONES, glyphsOfCreature } from './characters.ts';
import type { Glyph } from './characters.ts';
import type { Paints } from './dye.ts';
import { facesOfCreature } from './facets.ts';
import type { Creature, Moment } from './parts.ts';
import { pixelsOf, runsOf } from './pixels.ts';
import { whole } from './whole.ts';

const SVG = 'http://www.w3.org/2000/svg';
/** One seed among so many. */
const SEEDS = 2 ** 31;

/** Draws a creature as it is at this moment, in these colours. */
type Sketch = (moment: Moment, paints: Paints) => void;

/** A shape's colour in each theme, and its share of the text's in forced colours, in percent; none of the three for
 * the page's own. */
interface Colours {
    night: string;
    day: string;
    ink: number;
}

/** So many shapes of one kind in a drawing, kept from one pose to the next, each written only where it changes. */
function shapesIn(into: SVGElement, name: 'path' | 'text') {
    const shapes: { element: SVGElement; was: Record<string, string> }[] = [];
    const write = (at: number, key: string, value: string, to: (element: SVGElement) => void) => {
        const shape = shapes[at]!;
        if (shape.was[key] === value) return;
        to(shape.element);
        shape.was[key] = value;
    };
    return {
        /** There are so many. */
        count(count: number) {
            while (shapes.length < count) {
                const element = document.createElementNS(SVG, name);
                into.append(element);
                shapes.push({ element, was: {} });
            }
            for (const { element } of shapes.splice(count)) element.remove();
        },
        set(at: number, attribute: string, value: string) {
            write(at, attribute, value, (element) => element.setAttribute(attribute, value));
        },
        say(at: number, text: string) {
            write(at, 'text', text, (element) => (element.textContent = text));
        },
        colour(at: number, colours: Colours | undefined) {
            write(at, 'colour', colours ? `${colours.night} ${colours.day}` : '', ({ style }) => {
                if (!colours) for (const each of ['--night', '--day', '--text-share']) style.removeProperty(each);
                else {
                    style.setProperty('--night', colours.night);
                    style.setProperty('--day', colours.day);
                    style.setProperty('--text-share', `${colours.ink}%`);
                }
            });
        }
    };
}

/** A colour of these at a tone, or at one in each theme. */
function coloured(
    paints: Paints,
    tint: keyof Paints,
    step: Step | Readonly<Record<'night' | 'day', Step>>,
    warm: number
) {
    const paint = paints[tint];
    const { night, day } = typeof step === 'number' ? { night: step, day: step } : step;
    return {
        night: toned(paint.night, night, warm, paint.deep),
        day: toned(paint.day, day, warm, paint.deep),
        ink: inkOf(paint, night)
    };
}

/** How large a disc on its middle a pointer takes a creature by, its half in pixels: at least a finger's, and more for
 * a large one. */
const GRIP = { least: 22, more: 40 } as const;

const tenth = (value: number) => String(Math.round(value * 10) / 10);
/** Where a character stands: its middle, turned about it, its foot a third of its size under it. */
const standing = ({ x, y, turn }: Glyph) =>
    `translate(${tenth(x)} ${tenth(y)}) rotate(${tenth((turn * 180) / Math.PI)})`;
const FOOT = 0.33;

/** Draws this creature into `element`, `size` times as large, in this style and in the visit's light. What its low
 * poly draws beside its parts comes from `seed`. */
function sketchIn(element: HTMLElement, style: MotifStyle, creature: Creature, size: number, seed: number): Sketch {
    const light = visitLight();
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', `passer-drawing passer-${style}`);
    // A pixel for each unit, whatever its size: the drawing hangs over its box, all round its corner
    svg.setAttribute('width', '1');
    svg.setAttribute('height', '1');
    const group = document.createElementNS(SVG, 'g');
    // What a pointer takes it by, between its arms too
    const grip = document.createElementNS(SVG, 'circle');
    grip.setAttribute('r', String(Math.round(Math.max(GRIP.least, GRIP.more * size))));
    grip.setAttribute('fill', 'transparent');
    svg.append(grip, group);
    element.append(svg);
    if (style === 'ascii') {
        const glyphsAt = glyphsOfCreature(whole(creature));
        const shapes = shapesIn(group, 'text');
        group.setAttribute('transform', `scale(${size.toFixed(3)})`);
        return (moment, paints) => {
            const glyphs = glyphsAt(moment);
            shapes.count(glyphs.length);
            for (const [at, glyph] of glyphs.entries()) {
                shapes.say(at, glyph.text);
                shapes.set(at, 'transform', standing(glyph));
                shapes.set(at, 'font-size', tenth(glyph.size));
                shapes.set(at, 'y', tenth(glyph.size * FOOT));
                shapes.colour(at, glyph.tint && coloured(paints, glyph.tint, TONES, light.warm));
            }
        };
    }
    const shapes = shapesIn(group, 'path');
    if (style === 'facets') {
        const facesAt = facesOfCreature(whole(creature, size), seed);
        return (moment, paints) => {
            const facets = facetsOf(facesAt(moment), paints, light);
            shapes.count(facets.length);
            for (const [at, facet] of facets.entries()) {
                shapes.set(at, 'd', facet.d);
                shapes.colour(at, facet);
            }
        };
    }
    // Its pixels are as large as any in the tank, however large it is
    const partsAt = whole(creature, size);
    return (moment, paints) => {
        const drawing = pixelsOf(partsAt(moment), paints, light);
        const runs = runsOf(drawing);
        group.setAttribute('transform', `scale(${PIXEL}) translate(${drawing.left} ${drawing.top})`);
        shapes.count(runs.length);
        for (const [at, { tint, step, d }] of runs.entries()) {
            shapes.set(at, 'd', d);
            shapes.colour(at, coloured(paints, tint, step, light.warm));
        }
    };
}

/** How many poses a second each is drawn in, in each style: it moves on at every frame between two. */
const POSES = { ascii: [12, 20], pixel: [9, 15], facets: [14, 22] } as const;

/** How a creature, or its ink, is drawn. */
export interface Look {
    style: MotifStyle;
    creature: Creature;
    /** How many times as large as drawn. */
    size: number;
}

/** A drawing in the tank, on an element of its own. */
export interface Drawing {
    readonly element: HTMLElement;
    /** Draws it as it is now, if it is time for its next pose, this many seconds on. Whether it did. */
    pose(seconds: number, now: () => Moment, paints: Paints): boolean;
}

/** Puts this creature into a plane, on an element of this class, its pace drawn with `random`. */
export function drawIn(plane: HTMLElement, name: string, { style, creature, size }: Look, random: Random): Drawing {
    const element = document.createElement('span');
    element.className = name;
    plane.append(element);
    const sketch = sketchIn(element, style, creature, size, drawUpTo(random, SEEDS));
    const every = 1 / within(random, POSES[style]);
    let due = 0;
    return {
        element,
        pose(seconds, now, paints) {
            due -= seconds;
            if (due > 0) return false;
            due = Math.max(due + every, 0);
            sketch(now(), paints);
            return true;
        }
    };
}
