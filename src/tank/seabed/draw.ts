// Puts a composed seabed (compose.ts) in the page (docs/adr/0028-the-seabed-is-drawn-at-random.md): the still
// characters as one block of text, the solid sand and rock under them as shapes cut to their outline, the far dunes
// in the far plane, the living things each in an element of their own for src/tank/seabed/life/life.ts to move, and the
// sediment under the footer's links. Every style goes through the CSSOM and every character through textContent
// (docs/architecture.md#rules); the classes are in src/styles/seabed.css.
import { OVERHANG } from '../screen/bounds.ts';
import type { Creature, Living, Seabed } from './types.ts';
import type { Crawling } from './life/crawler.ts';
import type { Way } from './life/grazing.ts';
import { GRID } from './grid.ts';
import { PLUME_IN, anglesOf, stalk } from './pieces.ts';
import type { AnemoneShape } from './pieces.ts';
import type { AnemoneDrawing } from './twins.ts';
import type { Cell, CellMotif, Sprite } from './grid.ts';
import { ROAM, cellsOf, facesLeft, pose, sizeOf } from './looks.ts';
import type { Look, Painted, Shaded } from './looks.ts';
import { facetArt, motifFacets, reliefArt } from '../low-poly/svg.ts';
import { motifArt, pixelArt } from '../pixel-art/svg.ts';
import { clamp } from '../world/sim.ts';

/** How far a rock's solid mass keeps under its characters' outline, in pixels: the outline stays drawn over it. The
 * sand's meets its line, where the rocks and the creatures stand and the crumbs rest (sand() in seabed.ts): lower, a
 * strip of water would show under them. */
const ROCK_LIFT = 3;
/** The far dunes stand this many rows over the floor's foot. */
const BACK_RISE = 3;

/** Something that shows one of its poses at a time: a worm's plume out or in, a clam shut or open, eyes open or
 * blinking, sea flowers open or shut, a hermit crab out of its shell or in it, a chest shut or open. */
export interface Posed {
    kind: 'plume' | 'clam' | 'eyes' | 'bloom' | 'hermit' | 'chest';
    living: Living;
    poses: [Styled, Styled];
}

/** An element the code styles: text, or a drawing. */
type Styled = HTMLElement | SVGSVGElement;

/** What crawls on the sand. */
interface Crawler extends Crawling {
    living: Living;
}

/** The seabed in the page: what moves, by how it moves, and how to take it all out. */
export interface DrawnSeabed {
    /** Kelp and grass, which lean from their foot. */
    sways: { living: Living; element: Styled; kind: 'kelp' | 'grass' }[];
    anemones: { living: Living; tentacles: Styled[] }[];
    posed: Posed[];
    snails: Crawler[];
    seahorses: { living: Living; element: Styled }[];
    /** Shrimps, their legs one way then the other. */
    shrimps: (Crawler & { steps: [Styled, Styled] })[];
    /** What drifts through hues: a garden's corals, sea flowers. */
    glows: { living: Living; elements: Styled[] }[];
    /** The crab, its two steps, its stop with claws up, and the ways it may cross: along the sand line and, if the
     * floor has rocks, over them; a point per column, in pixels from the floor's foot. */
    crab?: {
        element: HTMLElement;
        walk: HTMLElement;
        halt: Styled;
        steps: [Styled, Styled];
        ways: [Way, ...Way[]];
        /** How wide it is, in pixels. */
        wide: number;
        tempo: number;
    };
    /** The top of what stands on the floor, sand or rock, in rows over the floor's foot, a column each from the
     * plane's left; the layer they stand in, and its columns' width: crumbs of food rest there (world/sim/meals.ts). */
    sand: { layer: HTMLElement; cell: number; tops: number[] };
    /** What leans in a current (src/tank/draw/water/current-view.ts). */
    leaning: Leaning[];
    remove(): void;
}

/** What stands and leans from its foot, all its poses alike: its kind, which says how supple it is, and where it is
 * across the tank, in pixels. */
export interface Leaning {
    elements: readonly (HTMLElement | SVGElement)[];
    kind: 'kelp' | 'grass' | 'bloom' | 'plume' | 'anemone' | 'seahorse';
    x: number;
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
    stand(element, cell, col, row, lift);
    parent.append(element);
    return element;
}

/** Stands an element `col` columns in, `cell` pixels a column, its foot on `row`, `lift` pixels higher. */
function stand(element: HTMLElement | SVGElement, cell: number, col: number, row: number, lift = 0): void {
    element.style.left = `${(col * cell).toFixed(1)}px`;
    element.style.bottom = `${GRID.base + row * GRID.line + lift}px`;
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
const litArt = (drawn: Shaded | Painted): SVGSVGElement =>
    'relief' in drawn ? reliefArt(drawn.relief, drawn.paints) : facetArt(drawn.solid, drawn.paints, 'seabed-facets');

/** Writes a drawing into a block of text: a span per run of characters that share their classes and hue, and one for
 * each motif, drawn in its character's place and colour. A tint cell's hue goes in --hue, which .sb-tint colours it by
 * (src/styles/seabed.css). */
function fill(pre: HTMLElement, sprite: Sprite): HTMLElement {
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
function mass(cls: string, parent: HTMLElement, cell: number, col: number, base: number, heights: number[], lift = 0) {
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
    parent.append(element);
    return element;
}

/** A pose of a thing standing at `col`, its foot on `row`. */
function placedArt(look: Look, parent: HTMLElement, cell: number, col: number, row: number, index = 0): SVGSVGElement {
    const svg = art(look, index);
    stand(svg, cell, col, row);
    parent.append(svg);
    return svg;
}

/** A creature's first two poses, one over the other at `col`, its foot on `row`. */
function posedArt(look: Look, parent: HTMLElement, cell: number, col: number, row: number): [Styled, Styled] {
    const place = (index: number) => placedArt(look, parent, cell, col, row, index);
    return firstShown([place(0), place(1)]);
}

/** Two poses, one over the other, the first shown till the creature moves. */
function firstShown<T extends Styled>(poses: [T, T]): [T, T] {
    poses[1].style.opacity = '0';
    return poses;
}

/** A creature's two steps, one over the other in `parent`, the first shown. */
function stepsOf(look: Look, parent: HTMLElement): [Styled, Styled] {
    const steps = firstShown([art(look, 0), art(look, 1)]);
    parent.append(...steps);
    return steps;
}

/** Draws a rock: in pixels, cut for the page's own columns; in low poly over them, whatever their width; or the solid
 * mass under its characters. */
function rockOf({ col, row, profile, cut }: Seabed['rocks'][number], parent: HTMLElement, cell: number): void {
    if (!cut) {
        const foot = `${GRID.base + row * GRID.line}px`;
        mass('seabed-rock', parent, cell, col, 0, profile, ROCK_LIFT).style.bottom = foot;
        return;
    }
    const svg = litArt(cut);
    // Named for the browser tests alone (e2e/tank-seabed.spec.ts)
    svg.classList.add('seabed-cut');
    if ('solid' in cut) {
        svg.setAttribute('width', (profile.length * cell).toFixed(1));
        svg.setAttribute('preserveAspectRatio', 'none');
    }
    stand(svg, cell, col, row);
    parent.append(svg);
}

/** One character, as a drawing, or a motif in its place. */
function glyph(ch: string, cls: string, { hue, motif }: Pick<Cell, 'hue' | 'motif'> = {}): Sprite {
    return [[{ ch, cls, hue, motif }]];
}

/** An anemone, as the page draws its own (index.html) but in a shape of its own: its tentacles fanned out from its
 * core, in its hues. In pixels or in low poly, each tentacle drawn at its angle over its core; mixed, some beads in
 * pixels. */
function anemone(
    parent: HTMLElement,
    cell: number,
    living: Seabed['anemones'][number]
): { element: HTMLElement; tentacles: Styled[] } {
    const { col, row, hue, tip, shape, drawing } = living;
    // Its core sits on the sand line
    const element = placed('div', 'anemone', parent, cell, col, row, 2);
    element.style.setProperty('--hue', String(hue));
    element.style.setProperty('--tip', String(tip));
    const tentacles = tentaclesOf(shape, drawing);
    const middle = document.createElement('span');
    middle.className = 'anemone-core';
    middle.append(
        drawing.style === 'pixel'
            ? motifArt(drawing.core)
            : drawing.style === 'facets'
              ? facetArt(drawing.body, drawing.paints, 'anemone-body')
              : shape.core
    );
    element.append(...tentacles, middle);
    return { element, tentacles };
}

/** An anemone's tentacles, in its style. */
function tentaclesOf(shape: AnemoneShape, drawing: AnemoneDrawing): Styled[] {
    // Each drawn at its angle, in pixels or in low poly: the page's own anemones' turns leave it (svg.tentacle in
    // src/styles/tank/water.css)
    if (drawing.style === 'pixel')
        return drawing.tentacles.map((rows) => {
            const drawn = motifArt(rows);
            drawn.classList.add('tentacle');
            return drawn;
        });
    if (drawing.style === 'facets')
        return drawing.tentacles.map(({ solid, at }) => {
            const drawn = facetArt(solid, drawing.paints, 'tentacle tentacle-facets');
            drawn.style.setProperty('--at', `${at.toFixed(1)}px`);
            return drawn;
        });
    return anglesOf(shape).map((angle, i) => {
        const pre = document.createElement('pre');
        pre.className = 'tentacle';
        pre.style.rotate = `${angle.toFixed(1)}deg`;
        const tipped = document.createElement('span');
        tipped.className = 'tentacle-tip';
        tipped.append(drawing.style === 'mixed' && drawing.beads[i] ? motifArt(drawing.bead) : shape.bead);
        pre.append(tipped, '\n|'.repeat(shape.length));
        return pre;
    });
}

/** The top of what stands on the floor, a column each: the sand, or a rock's top where it is higher. */
function topsOf({ level, rocks }: Seabed): number[] {
    const tops = [...level];
    for (const { col, row, profile } of rocks)
        profile.forEach((rows, i) => (tops[col + i] = Math.max(tops[col + i]!, row + rows)));
    return tops;
}

/** Draws the seabed `cell` pixels a column, in place of what the floor held: the page's own drawing, still without
 * JavaScript, or the seabed drawn before. */
export function drawSeabed(seabed: Seabed, { floor, far, foot }: SeabedParts, cell: number): DrawnSeabed {
    const tops = topsOf(seabed);
    const layer = document.createElement('div');
    layer.className = 'seabed';
    floor.replaceChildren(layer);
    const back = document.createElement('div');
    back.className = 'seabed-back';
    // Over the far kelp, under the far fish
    far.insertBefore(back, far.querySelector('.fish'));
    mass('seabed-dunes', back, cell, 0, GRID.base + BACK_RISE * GRID.line, seabed.back);

    // Back to front: kelp behind the rocks, the rocks' and the sand's solid shapes, the characters, the living things
    const swaying = (living: Creature) => {
        const element = placedArt(living.look, layer, cell, living.col, living.row);
        element.classList.add('sb-sway');
        return element;
    };
    const stalkOf = (living: Exclude<Seabed['kelp'][number], Creature>) => {
        const cls = living.far ? 'sb-kelp sb-kelp-far' : 'sb-kelp';
        const element = placed('pre', cls, layer, cell, living.col, living.row);
        element.textContent = stalk(living.height, living.turns);
        return element;
    };
    const sways: DrawnSeabed['sways'] = seabed.kelp.map((living) => ({
        living,
        element: 'look' in living ? swaying(living) : stalkOf(living),
        kind: 'kelp'
    }));
    for (const rock of seabed.rocks) rockOf(rock, layer, cell);
    mass('seabed-ground', layer, cell, 0, GRID.base, seabed.level).style.bottom = '0px';
    fill(placed('pre', 'seabed-grid', layer, cell, 0, 0), seabed.grid);

    for (const living of seabed.grass)
        sways.push({
            living,
            element:
                'look' in living
                    ? swaying(living)
                    : fill(placed('pre', 'sb-sway', layer, cell, living.col, living.row), living.sprite),
            kind: 'grass'
        });
    const anemones = seabed.anemones.map((living) => ({
        living,
        ...anemone(layer, cell, living)
    }));
    const posedText = (living: Living, kind: Posed['kind'], [first, second]: [Sprite, Sprite]) => {
        const posedAs = (sprite: Sprite) =>
            fill(placed('pre', 'seabed-pose', layer, cell, living.col, living.row), sprite);
        return { kind, living, poses: firstShown([posedAs(first), posedAs(second)]) } satisfies Posed;
    };
    // A chest's poses in a box of their size, which the tank finds to let bubbles out from (src/tank/screen/measure.ts)
    const chestOf = (living: Creature): Posed => {
        const box = placed('div', 'seabed-chest', layer, cell, living.col, living.row);
        const poses = stepsOf(living.look, box);
        box.style.width = `${poses[0].getAttribute('width')}px`;
        box.style.height = `${poses[0].getAttribute('height')}px`;
        return { kind: 'chest', living, poses };
    };
    const posedThing = (kind: 'plume' | 'clam' | 'bloom' | 'hermit') => (living: Creature) =>
        ({ kind, living, poses: posedArt(living.look, layer, cell, living.col, living.row) }) satisfies Posed;
    const posed = [
        ...seabed.plumes.map((living) =>
            'look' in living
                ? posedThing('plume')(living)
                : posedText(living, 'plume', [
                      glyph(living.ch, 'plume tint', { hue: living.hue, motif: living.motifs?.open }),
                      // Drawn in, in pixels too: its stem's foot, where it stood
                      glyph(PLUME_IN, 'worm', { motif: living.motifs?.shut })
                  ])
        ),
        ...seabed.clams.map(posedThing('clam')),
        ...seabed.eyes.map((living) =>
            posedText(living, 'eyes', [
                glyph(living.open, 'eyes', { motif: living.motifs?.open }),
                glyph(living.shut, 'eyes', { motif: living.motifs?.shut })
            ])
        ),
        ...seabed.blooms.map((living) =>
            'look' in living ? posedThing('bloom')(living) : posedText(living, 'bloom', [living.open, living.shut])
        ),
        ...seabed.hermits.map(posedThing('hermit')),
        ...seabed.chests.map(chestOf)
    ];
    const glows: DrawnSeabed['glows'] = [
        ...seabed.corals.map((living) => ({
            living,
            elements: [
                'sprite' in living
                    ? fill(placed('pre', 'seabed-pose', layer, cell, living.col, living.row), living.sprite)
                    : placedArt(living.look, layer, cell, living.col, living.row)
            ]
        })),
        ...posed.filter(({ kind }) => kind === 'bloom').map(({ living, poses }) => ({ living, elements: poses }))
    ];

    // From past one side to past the other, a column a step, as high over the solid sand as what is so many columns
    // wide stands on level sand: its middle on the sand line, or on the higher of the sand and a rock's top
    const across = (heights: number[], wide: number): Way =>
        Array.from({ length: seabed.cols + 4 * wide + 1 }, (_, i) => {
            const col = i - 2 * wide;
            const under = clamp(col + Math.floor(wide / 2), 0, seabed.cols - 1);
            return { x: col * cell, y: -heights[under]! * GRID.line };
        });
    const crawling = (living: Creature, element: Styled): Crawler => {
        const { thing } = living.look;
        const { wide } = sizeOf(thing);
        const [left, right] = [OVERHANG, seabed.cols * cell - OVERHANG];
        element.classList.add('seabed-crawler');
        return {
            living,
            element,
            foot: { x: living.col * cell, y: -living.row * GRID.line },
            isLeftward: facesLeft(living.look),
            wide,
            reach: ROAM * cell,
            way: across(seabed.level, cellsOf(thing, seabed.column).cols).filter(
                ({ x }) => x >= left && x + wide <= right
            )
        };
    };
    const snails = seabed.snails.map((living) =>
        crawling(living, placedArt(living.look, layer, cell, living.col, living.row))
    );
    const seahorses = seabed.seahorses.map((living) => {
        const element = placedArt(living.look, layer, cell, living.col, living.row);
        element.classList.add('seabed-seahorse');
        return { living, element };
    });
    for (const { col, row, look } of seabed.props) placedArt(look, layer, cell, col, row);
    const shrimps = seabed.shrimps.map((living) => {
        const element = placed('div', 'seabed-shrimp', layer, cell, living.col, living.row);
        return { ...crawling(living, element), steps: stepsOf(living.look, element) };
    });

    const leans = (kind: Leaning['kind'], elements: readonly Styled[], { col }: Living): Leaning => {
        for (const element of elements) element.classList.add('sb-rooted');
        return { kind, elements, x: col * cell - OVERHANG };
    };
    const leaning = [
        ...sways.map(({ kind, element, living }) => leans(kind, [element], living)),
        ...posed.flatMap(({ kind, living, poses }) =>
            kind === 'bloom' || kind === 'plume' ? [leans(kind, poses, living)] : []
        ),
        ...anemones.map(({ element, living }) => leans('anemone', [element], living)),
        ...seahorses.map(({ element, living }) => leans('seahorse', [element], living))
    ];

    let walker: DrawnSeabed['crab'];
    if (seabed.crab) {
        const element = placed('div', 'seabed-crab', layer, cell, 0, 0);
        element.hidden = true;
        const walk = document.createElement('div');
        walk.className = 'seabed-walk';
        const { look, tempo } = seabed.crab;
        const steps = stepsOf(look, walk);
        const halt = art(look, 2);
        halt.style.opacity = '0';
        element.append(walk, halt);
        const { cols: wide } = cellsOf(look.thing, seabed.column);
        const ways: [Way, ...Way[]] = [across(seabed.level, wide)];
        if (seabed.rocks.length) ways.push(across(tops, wide));
        walker = { element, walk, halt, steps, ways, wide: wide * cell, tempo };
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
        shrimps,
        glows,
        crab: walker,
        sand: { layer, cell, tops },
        leaning,
        remove() {
            layer.remove();
            back.remove();
            sediment?.remove();
        }
    };
}
