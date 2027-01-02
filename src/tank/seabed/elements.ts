// The seabed's characters and drawings as elements of the page (docs/adr/0028-the-seabed-is-drawn-at-random.md): a
// block of text, a thing in its style, a solid shape cut to its outline, each stood on the floor by its column and its
// row. Every style goes through the CSSOM and every character through textContent (docs/architecture.md#rules); the
// classes are in src/styles/seabed.css.
import { facetArt, motifFacets, reliefArt } from '../low-poly/svg.ts';
import { motifArt, pixelArt } from '../pixel-art/svg.ts';
import { GRID } from './grid.ts';
import type { Cell, CellMotif, Sprite } from './grid.ts';
import { pose } from './looks.ts';
import type { Look, Painted, Shaded } from './looks.ts';

/** An element the code styles: text, or a drawing. */
export type Styled = HTMLElement | SVGSVGElement;

/** Where things are stood: the layer they go in, and its columns' width, in pixels. */
export interface Ground {
    layer: HTMLElement;
    cell: number;
}

/** Where a thing stands: columns from the plane's left, rows from the floor's foot. */
interface Spot {
    col: number;
    row: number;
}

/** Stands an element on its spot, its foot `lift` pixels higher. */
export function stand(element: Styled, cell: number, { col, row }: Spot, lift = 0): void {
    element.style.left = `${(col * cell).toFixed(1)}px`;
    element.style.bottom = `${GRID.base + row * GRID.line + lift}px`;
}

/** An element of these classes on its spot. */
export function placed(tag: string, cls: string, { layer, cell }: Ground, spot: Spot, lift = 0): HTMLElement {
    const element = document.createElement(tag);
    element.className = cls;
    stand(element, cell, spot, lift);
    layer.append(element);
    return element;
}

/** A motif in its style. */
function motifOf(motif: CellMotif): SVGSVGElement {
    return 'faces' in motif ? motifFacets(motif) : motifArt(motif);
}

/** A pose of a thing, in its style. */
export function art(look: Look, index = 0): SVGSVGElement {
    const drawn = pose(look, index);
    return 'palette' in drawn ? pixelArt(drawn) : litArt(drawn);
}

/** A drawing in the visit's light: in pixels, or in low poly. */
export const litArt = (drawn: Shaded | Painted): SVGSVGElement =>
    'relief' in drawn ? reliefArt(drawn.relief, drawn.paints) : facetArt(drawn.solid, drawn.paints, 'seabed-facets');

/** Writes a drawing into a block of text: a span per run of characters that share their classes and hue, and one for
 * each motif, drawn in its character's place and colour. A tint cell's hue goes in --hue, which .sb-tint colours it by
 * (src/styles/seabed.css). */
export function fill(pre: HTMLElement, sprite: Sprite): HTMLElement {
    sprite.forEach((line, row) => {
        let start = 0;
        for (let col = 1; col <= line.length; col++) {
            const first = line[start]!;
            const cell = line[col];
            if (cell && !cell.motif && !first.motif && cell.cls === first.cls && cell.hue === first.hue) continue;
            const text = line
                .slice(start, col)
                .map(({ ch }) => ch)
                .join('');
            if (first.cls) {
                const span = document.createElement('span');
                span.className = first.cls
                    .split(' ')
                    .map((name) => `sb-${name}`)
                    .join(' ');
                if (first.hue !== undefined) span.style.setProperty('--hue', String(first.hue));
                if (first.motif) {
                    span.classList.add('sb-motif');
                    span.style.width = `${Array.from(first.ch).length}ch`;
                    span.append(motifOf(first.motif));
                } else span.textContent = text;
                pre.append(span);
            } else pre.append(text);
            start = col;
        }
        if (row < sprite.length - 1) pre.append('\n');
    });
    return pre;
}

/** A solid shape under an outline: `heights` in rows, one per column from `col`, over `base` pixels of the plane's
 * foot; its top `lift` pixels under the outline. */
export function mass(cls: string, { layer, cell }: Ground, col: number, base: number, heights: number[], lift = 0) {
    const tall = (Math.max(...heights) + 1) * GRID.line + base;
    const wide = heights.length * cell;
    const top = (height: number) => (tall - base - height * GRID.line + lift).toFixed(1);
    const element = document.createElement('div');
    element.className = cls;
    element.style.left = `${(col * cell).toFixed(1)}px`;
    element.style.width = `${wide.toFixed(1)}px`;
    element.style.height = `${tall.toFixed(1)}px`;
    const outline = heights.map((height, j) => `${((j + 0.5) * cell).toFixed(1)}px ${top(height)}px`);
    const right = wide.toFixed(1);
    const corners = [`0px ${tall}px`, `0px ${top(heights[0]!)}px`, ...outline, `${right}px ${top(heights.at(-1)!)}px`];
    element.style.clipPath = `polygon(${[...corners, `${right}px ${tall}px`].join(', ')})`;
    layer.append(element);
    return element;
}

/** A pose of a thing on its spot. */
export function placedArt(look: Look, { layer, cell }: Ground, spot: Spot, index = 0): SVGSVGElement {
    const svg = art(look, index);
    stand(svg, cell, spot);
    layer.append(svg);
    return svg;
}

/** Two poses, one over the other, the first shown till the creature moves. */
export function firstShown<T extends Styled>(poses: [T, T]): [T, T] {
    poses[1].style.opacity = '0';
    return poses;
}

/** A creature's two steps, one over the other in `parent`, the first shown. */
export function stepsOf(look: Look, parent: HTMLElement): [Styled, Styled] {
    const steps = firstShown([art(look, 0), art(look, 1)]);
    parent.append(...steps);
    return steps;
}

/** One character, as a drawing, or a motif in its place. */
export function glyph(ch: string, cls: string, { hue, motif }: Pick<Cell, 'hue' | 'motif'> = {}): Sprite {
    return [[{ ch, cls, hue, motif }]];
}
