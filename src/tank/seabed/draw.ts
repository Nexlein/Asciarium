// Puts a composed seabed (compose.ts) in the page (docs/adr/0028-the-seabed-is-drawn-at-random.md): the still
// characters as one block of text, the solid sand and rock under them as shapes cut to their outline, the far dunes
// in the far plane, the living things each in an element of their own for src/tank/seabed/life.ts to move, and the
// sediment under the footer's links. Every style goes through the CSSOM and every character through textContent
// (docs/architecture.md#rules); the classes are in src/styles/seabed.css.
import { EYES, PLUME, clam, crab, seahorse, snail } from './creatures.ts';
import type { Living, Seabed } from './compose.ts';
import type { Sprite } from './grid.ts';

/** The grid's type: 15 px characters on 16 px rows, its foot this far over its plane's. */
export const GRID = { font: 15, line: 16, base: 20 } as const;

/** How far a solid mass keeps under its characters' outline, in pixels: the outline stays drawn over it. */
const LIFT = { rock: 3, ground: 4 } as const;
/** The far dunes stand this many rows over the floor's foot. */
const BACK_RISE = 3;

/** Something that shows one of its poses at a time: a worm's plume out or in, a clam shut or open, eyes open or
 * blinking. */
export interface Posed {
    kind: 'plume' | 'clam' | 'eyes';
    living: Living;
    poses: [HTMLElement, HTMLElement];
}

/** The seabed in the page: what moves, by how it moves, and how to take it all out. */
export interface DrawnSeabed {
    /** Kelp and grass, which lean from their foot; `lean` the most, in degrees. */
    sways: { living: Living; element: HTMLElement; lean: number }[];
    anemones: { living: Living; tentacles: HTMLElement[] }[];
    posed: Posed[];
    snails: { living: Living; element: HTMLElement; reach: number }[];
    seahorses: { living: Living; element: HTMLElement }[];
    /** The crab, its two steps, and its way across: a point per few columns, in pixels from the floor's foot. */
    crab?: {
        element: HTMLElement;
        steps: [HTMLElement, HTMLElement];
        path: { x: number; y: number }[];
        tempo: number;
    };
    remove(): void;
}

/** Where the seabed goes: the floor's plane, the far plane, and the footer if the page has one. */
export interface SeabedParts {
    floor: HTMLElement;
    far: HTMLElement;
    foot: HTMLElement | null;
}

/** An element of these classes, `col` columns and `row` rows from the floor's foot, `cell` pixels a column. */
function placed(
    tag: string,
    cls: string,
    parent: HTMLElement,
    cell: number,
    col: number,
    row: number,
    lift = 0
): HTMLElement {
    const element = document.createElement(tag);
    element.className = cls;
    element.style.left = `${(col * cell).toFixed(1)}px`;
    element.style.bottom = `${GRID.base + row * GRID.line + lift}px`;
    parent.append(element);
    return element;
}

/** Writes a drawing into a block of text: a span per run of characters that share their classes and hue. A tint
 * cell's hue goes in --hue, which .sb-tint colours it by (src/styles/seabed.css). */
function fill(pre: HTMLElement, sprite: Sprite): HTMLElement {
    sprite.forEach((line, row) => {
        let start = 0;
        for (let col = 1; col <= line.length; col++) {
            const first = line[start]!;
            const cell = line[col];
            if (cell && cell.cls === first.cls && cell.hue === first.hue) continue;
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
                span.textContent = text;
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
function mass(
    cls: string,
    parent: HTMLElement,
    cell: number,
    col: number,
    base: number,
    heights: number[],
    lift: number
) {
    const tall = (Math.max(...heights) + 1) * GRID.line + base;
    const wide = heights.length * cell;
    const top = (height: number) => (tall - base - height * GRID.line + lift).toFixed(1);
    const element = document.createElement('div');
    element.className = cls;
    element.style.left = `${(col * cell).toFixed(1)}px`;
    element.style.width = `${wide.toFixed(1)}px`;
    element.style.height = `${tall.toFixed(1)}px`;
    const outline = heights.map((height, j) => `${((j + 0.5) * cell).toFixed(1)}px ${top(height)}px`);
    element.style.clipPath = `polygon(0px ${tall}px, 0px ${top(heights[0]!)}px, ${outline.join(', ')}, ${wide.toFixed(1)}px ${top(heights.at(-1)!)}px, ${wide.toFixed(1)}px ${tall}px)`;
    parent.append(element);
    return element;
}

/** One character, as a drawing. */
function glyph(ch: string, cls: string, hue?: number): Sprite {
    return [[{ ch, cls, hue }]];
}

/** A stalk of kelp, `height` characters that wind as they rise. */
function stalk(height: number, col: number): string {
    return Array.from({ length: height }, (_, i) => ((i + col) % 2 ? ')' : '(')).join('\n');
}

/** An anemone, as the page draws its own (index.html): seven tentacles fanned out from its core, in its hues. */
function anemone(parent: HTMLElement, cell: number, col: number, row: number, hue: number, tip: number) {
    // Its core sits on the sand line
    const element = placed('div', 'anemone', parent, cell, col, row, 2);
    element.style.setProperty('--hue', String(hue));
    element.style.setProperty('--tip', String(tip));
    const tentacles = Array.from({ length: 7 }, () => {
        const tentacle = document.createElement('pre');
        tentacle.className = 'tentacle';
        const bead = document.createElement('span');
        bead.className = 'tentacle-tip';
        bead.textContent = '°';
        tentacle.append(bead, '\n|\n|\n|');
        return tentacle;
    });
    const core = document.createElement('span');
    core.className = 'anemone-core';
    core.textContent = '@';
    element.append(...tentacles, core);
    return tentacles;
}

/** Draws the seabed `cell` pixels a column, in place of what the floor held: the page's own drawing, still without
 * JavaScript, or the seabed drawn before. */
export function drawSeabed(seabed: Seabed, { floor, far, foot }: SeabedParts, cell: number): DrawnSeabed {
    const layer = document.createElement('div');
    layer.className = 'seabed';
    floor.replaceChildren(layer);
    const back = document.createElement('div');
    back.className = 'seabed-back';
    far.append(back);
    mass('seabed-dunes', back, cell, 0, GRID.base + BACK_RISE * GRID.line, seabed.back, 0);

    // Back to front: kelp behind the rocks, the rocks' and the sand's solid shapes, the characters, the living things
    const sways: DrawnSeabed['sways'] = seabed.kelp.map((living) => {
        const element = placed('pre', 'sb-kelp', layer, cell, living.col, living.row);
        element.textContent = stalk(living.height, living.col);
        return { living, element, lean: 4 };
    });
    for (const rock of seabed.rocks)
        mass('seabed-rock', layer, cell, rock.col, 0, rock.profile, LIFT.rock).style.bottom =
            `${GRID.base + rock.row * GRID.line}px`;
    mass('seabed-ground', layer, cell, 0, GRID.base, seabed.level, LIFT.ground).style.bottom = '0px';
    fill(placed('pre', 'seabed-grid', layer, cell, 0, 0), seabed.grid);

    for (const living of seabed.grass)
        sways.push({
            living,
            element: fill(placed('pre', 'sb-sway', layer, cell, living.col, living.row), living.sprite),
            lean: 7
        });
    const anemones = seabed.anemones.map((living) => ({
        living,
        tentacles: anemone(layer, cell, living.col, living.row, living.hue, living.tip)
    }));
    const pose = (living: Living, kind: Posed['kind'], [first, second]: [Sprite, Sprite]) =>
        ({
            kind,
            living,
            poses: [first, second].map((sprite) =>
                fill(placed('pre', 'seabed-pose', layer, cell, living.col, living.row), sprite)
            ) as [HTMLElement, HTMLElement]
        }) satisfies Posed;
    const { shut, open } = clam();
    const posed = [
        ...seabed.plumes.map((living) =>
            pose(living, 'plume', [glyph(living.ch, 'plume tint', living.hue), glyph(PLUME.in, 'worm')])
        ),
        ...seabed.clams.map((living) => pose(living, 'clam', [shut, open])),
        ...seabed.eyes.map((living) => pose(living, 'eyes', [glyph(EYES.open, 'eyes'), glyph(EYES.shut, 'eyes')]))
    ];
    // Each shows its first pose until it moves
    for (const { poses } of posed) poses[1].style.opacity = '0';

    const snails = seabed.snails.map((living) => ({
        living,
        element: fill(placed('pre', 'seabed-pose', layer, cell, living.col, living.row), snail()),
        reach: 2 * cell
    }));
    const seahorses = seabed.seahorses.map((living) => ({
        living,
        element: fill(placed('pre', 'seabed-pose', layer, cell, living.col, living.row), seahorse())
    }));

    let walker: DrawnSeabed['crab'];
    if (seabed.crab) {
        const element = placed('div', 'seabed-crab', layer, cell, 0, 0);
        element.hidden = true;
        const steps = crab().map((sprite) => {
            const pre = fill(document.createElement('pre'), sprite);
            pre.className = 'seabed-pose';
            element.append(pre);
            return pre;
        }) as [HTMLElement, HTMLElement];
        steps[1].style.opacity = '0';
        // From just off one side to just off the other, along the sand line
        const span = 11;
        const cols = Array.from({ length: Math.ceil((seabed.cols + 2 * span) / 2) + 1 }, (_, i) => i * 2 - span);
        if (seabed.crab.leftward) cols.reverse();
        const path = cols.map((col) => {
            const under = Math.min(seabed.cols - 1, Math.max(0, col + 5));
            return { x: col * cell, y: -Math.floor(seabed.level[under]!) * GRID.line };
        });
        walker = { element, steps, path, tempo: seabed.crab.tempo };
    }

    let sediment: HTMLElement | undefined;
    if (foot) {
        sediment = fill(document.createElement('pre'), seabed.sediment);
        sediment.className = 'seabed-sediment';
        sediment.setAttribute('aria-hidden', 'true');
        foot.prepend(sediment);
    }

    return {
        sways,
        anemones,
        posed,
        snails,
        seahorses,
        crab: walker,
        remove() {
            layer.remove();
            back.remove();
            sediment?.remove();
        }
    };
}
