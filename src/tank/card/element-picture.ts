// An element of the page painted on a canvas as the page lays it out and styles it: what a fish's picture takes its
// floor from (scenery.ts), so that whatever the tank's seabed draws, in any style, the picture draws too. What the
// seabed is made of, and no more: blocks of characters, shapes cut to an outline, drawings (src/tank/pixel-art/svg.ts,
// src/tank/low-poly/svg.ts).
import type { Box } from '../world/sim.ts';
import { gradientOf, paintShapes, turnAbout } from './canvas.ts';
import { MONO_BASELINE } from './postcard.ts';

/** A colour in a computed gradient, and how many pixels down it sits, if it says. */
const STOP = /([a-z]+\([^()]*\))(?:\s+([\d.]+)px)?/g;
/** A background of no colour, as a browser computes it. */
const CLEAR = 'rgba(0, 0, 0, 0)';

const numbers = (text: string): number[] => Array.from(text.matchAll(/-?[\d.]+/g), ([each]) => Number(each));

/** The canvas, and where an element stands on it, in its units, from the painted element's top left corner. */
interface Easel {
    context: CanvasRenderingContext2D;
    boxOf: (target: Element | Range) => Box;
}

/** An element's background, a colour or a gradient from its top down, cut to its outline. */
function paintGround({ context, boxOf }: Easel, element: HTMLElement, style: CSSStyleDeclaration): void {
    const { left, top, width, height } = boxOf(element);
    const stops = Array.from(style.backgroundImage.matchAll(STOP));
    context.fillStyle = style.backgroundColor;
    if (stops.length > 0)
        context.fillStyle = gradientOf(
            context,
            [0, top, 0, top + height],
            stops.map(([, colour = '', at], i) => ({
                at: Math.min(1, at ? Number(at) / height : i / (stops.length - 1)),
                colour
            }))
        );
    const outline = style.clipPath.startsWith('polygon')
        ? numbers(style.clipPath)
        : [0, 0, width, 0, width, height, 0, height];
    context.beginPath();
    for (let i = 0; i < outline.length; i += 2) context.lineTo(left + outline[i]!, top + outline[i + 1]!);
    context.fill();
}

/** A text's characters, each in its own column, as the mono font sets them. */
function paintText({ context, boxOf }: Easel, text: Text, style: CSSStyleDeclaration): void {
    context.fillStyle = style.color;
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const range = document.createRange();
    let from = 0;
    for (const line of text.data.split('\n')) {
        if (line.trim()) {
            range.setStart(text, from);
            range.setEnd(text, from + line.length);
            const { left, top, width, height } = boxOf(range);
            const foot = top + height / 2 + MONO_BASELINE * Number.parseFloat(style.fontSize);
            const characters = Array.from(line);
            for (const [column, character] of characters.entries())
                if (character !== ' ') context.fillText(character, left + (column * width) / characters.length, foot);
        }
        from += line.length + 1;
    }
}

/** A drawing, its paths in their colours. One in pixels starts on a whole pixel of the canvas: they stay sharp. */
function paintDrawing({ context, boxOf }: Easel, svg: SVGSVGElement, style: CSSStyleDeclaration): void {
    const { left, top, width } = boxOf(svg);
    const [, , wide = 1] = numbers(svg.getAttribute('viewBox') ?? '');
    const { a: scale, e: along, f: down } = context.getTransform();
    const snap = (at: number, from: number) =>
        style.shapeRendering === 'crispedges' ? (Math.round(at * scale + from) - from) / scale : at;
    const shapes = Array.from(svg.children, (path) => {
        const { fill, stroke, strokeWidth } = getComputedStyle(path);
        return {
            d: path.getAttribute('d') ?? '',
            colour: fill,
            seam: stroke === 'none' ? undefined : Number.parseFloat(strokeWidth)
        };
    });
    paintShapes(context, shapes, { x: snap(left, along), y: snap(top, down), unit: width / wide });
}

/** Turns the canvas as this element is, about its own point: the page lays it out upright (.picture-stage in
 * src/styles/tank/card.css), for its box to be its own. */
function turnAs({ context, boxOf }: Easel, element: HTMLElement, style: CSSStyleDeclaration): void {
    const turn = Number.parseFloat(element.style.rotate);
    if (!turn) return;
    const { left, top } = boxOf(element);
    const [across = 0, down = 0] = numbers(style.transformOrigin);
    turnAbout(context, turn, left + across, top + down);
}

function paint(easel: Easel, element: Element): void {
    const style = getComputedStyle(element);
    if (style.display === 'none') return;
    const { context } = easel;
    context.save();
    context.globalAlpha *= Number(style.opacity);
    if (element instanceof SVGSVGElement) paintDrawing(easel, element, style);
    else if (element instanceof HTMLElement) {
        turnAs(easel, element, style);
        if (style.backgroundImage !== 'none' || style.backgroundColor !== CLEAR) paintGround(easel, element, style);
        for (const child of element.childNodes) {
            if (child instanceof Text) paintText(easel, child, style);
            else if (child instanceof Element) paint(easel, child);
        }
    }
    context.restore();
}

/** Paints `root` and what it holds, each where it stands from the root's top left corner, in the canvas's units. */
export function paintElement(context: CanvasRenderingContext2D, root: HTMLElement): void {
    const origin = root.getBoundingClientRect();
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    paint(
        {
            context,
            boxOf(target) {
                const { left, top, width, height } = target.getBoundingClientRect();
                return { left: left - origin.left, top: top - origin.top, width, height };
            }
        },
        root
    );
}
