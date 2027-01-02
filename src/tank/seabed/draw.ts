// Puts a composed seabed (compose.ts) in the page (docs/adr/0028-the-seabed-is-drawn-at-random.md): the still
// characters as one block of text, the solid sand and rock under them as shapes cut to their outline, the far dunes
// in the far plane, the living things each in an element of their own (elements.ts) for src/tank/seabed/life/life.ts to
// move, and the sediment under the footer's links. Every style goes through the CSSOM and every character through
// textContent (docs/architecture.md#rules).
import { OVERHANG } from '../screen/bounds.ts';
import { facetArt } from '../low-poly/svg.ts';
import { motifArt } from '../pixel-art/svg.ts';
import { clamp } from '../world/sim.ts';
import { art, fill, firstShown, glyph, litArt, mass, placed, placedArt, stand, stepsOf } from './elements.ts';
import type { Place, Styled } from './elements.ts';
import { GRID } from './grid.ts';
import type { Sprite } from './grid.ts';
import type { Crawling } from './life/crawler.ts';
import type { Way } from './life/grazing.ts';
import { ROAM, cellsOf, facesLeft, sizeOf } from './looks.ts';
import { PLUME_IN, anglesOf, stalk } from './pieces.ts';
import type { AnemoneShape } from './pieces.ts';
import type { AnemoneDrawing } from './twins.ts';
import type { Creature, Living, Seabed } from './types.ts';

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

/** Draws a rock: in pixels, cut for the page's own columns; in low poly over them, whatever their width; or the solid
 * mass under its characters. */
function rockOf({ col, row, profile, cut }: Seabed['rocks'][number], place: Place): void {
    if (!cut) {
        const foot = `${GRID.base + row * GRID.line}px`;
        mass('seabed-rock', place, col, 0, profile, ROCK_LIFT).style.bottom = foot;
        return;
    }
    const svg = litArt(cut);
    // Named for the browser tests alone (e2e/tank-seabed.spec.ts)
    svg.classList.add('seabed-cut');
    if ('solid' in cut) {
        svg.setAttribute('width', (profile.length * place.cell).toFixed(1));
        svg.setAttribute('preserveAspectRatio', 'none');
    }
    stand(svg, place.cell, { col, row });
    place.layer.append(svg);
}

/** What sways from its foot: a drawing in its style, or a stalk of kelp or a tuft of grass in characters. */
function swaying(place: Place, living: Seabed['kelp'][number] | Seabed['grass'][number]): Styled {
    if ('look' in living) {
        const element = placedArt(living.look, place, living);
        element.classList.add('sb-sway');
        return element;
    }
    if ('sprite' in living) return fill(placed('pre', 'sb-sway', place, living), living.sprite);
    const element = placed('pre', living.far ? 'sb-kelp sb-kelp-far' : 'sb-kelp', place, living);
    element.textContent = stalk(living.height, living.turns);
    return element;
}

/** An anemone, as the page draws its own (index.html) but in a shape of its own: its tentacles fanned out from its
 * core, in its hues. In pixels or in low poly, each tentacle drawn at its angle over its core; mixed, some beads in
 * pixels. */
function anemone(place: Place, living: Seabed['anemones'][number]) {
    const { hue, tip, shape, drawing } = living;
    // Its core sits on the sand line
    const element = placed('div', 'anemone', place, living, 2);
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
    return { living, element, tentacles };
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

/** What shows one of its poses at a time, each pose over the other. */
function posedOf(place: Place, seabed: Seabed): Posed[] {
    const inText = (kind: Posed['kind'], living: Living, sprites: [Sprite, Sprite]): Posed => {
        const posedAs = (sprite: Sprite) => fill(placed('pre', 'seabed-pose', place, living), sprite);
        return { kind, living, poses: firstShown([posedAs(sprites[0]), posedAs(sprites[1])]) };
    };
    const inArt = (kind: Posed['kind'], living: Creature): Posed => {
        const posedAs = (index: number) => placedArt(living.look, place, living, index);
        return { kind, living, poses: firstShown([posedAs(0), posedAs(1)]) };
    };
    // A chest's poses in a box of their size, which the tank finds to let bubbles out from (src/tank/screen/measure.ts)
    const chest = (living: Creature): Posed => {
        const box = placed('div', 'seabed-chest', place, living);
        const poses = stepsOf(living.look, box);
        box.style.width = `${poses[0].getAttribute('width')}px`;
        box.style.height = `${poses[0].getAttribute('height')}px`;
        return { kind: 'chest', living, poses };
    };
    return [
        ...seabed.plumes.map((living) =>
            'look' in living
                ? inArt('plume', living)
                : inText('plume', living, [
                      glyph(living.ch, 'plume tint', { hue: living.hue, motif: living.motifs?.open }),
                      // Drawn in, in pixels too: its stem's foot, where it stood
                      glyph(PLUME_IN, 'worm', { motif: living.motifs?.shut })
                  ])
        ),
        ...seabed.clams.map((living) => inArt('clam', living)),
        ...seabed.eyes.map((living) =>
            inText('eyes', living, [
                glyph(living.open, 'eyes', { motif: living.motifs?.open }),
                glyph(living.shut, 'eyes', { motif: living.motifs?.shut })
            ])
        ),
        ...seabed.blooms.map((living) =>
            'look' in living ? inArt('bloom', living) : inText('bloom', living, [living.open, living.shut])
        ),
        ...seabed.hermits.map((living) => inArt('hermit', living)),
        ...seabed.chests.map(chest)
    ];
}

/** The way from past one side to past the other, a column a step, as high over the solid sand as what is so many
 * columns wide stands on level sand: its middle on the sand line, or on the higher of the sand and a rock's top. */
function across(heights: number[], wide: number, cell: number): Way {
    return Array.from({ length: heights.length + 4 * wide + 1 }, (_, i) => {
        const col = i - 2 * wide;
        const under = clamp(col + Math.floor(wide / 2), 0, heights.length - 1);
        return { x: col * cell, y: -heights[under]! * GRID.line };
    });
}

/** What crawls on the sand, in its element: where it stands, and the way it may take. */
function crawling({ cell }: Place, { level, column }: Seabed, living: Creature, element: Styled): Crawler {
    const { thing } = living.look;
    const { wide } = sizeOf(thing);
    const [left, right] = [OVERHANG, level.length * cell - OVERHANG];
    element.classList.add('seabed-crawler');
    return {
        living,
        element,
        foot: { x: living.col * cell, y: -living.row * GRID.line },
        isLeftward: facesLeft(living.look),
        wide,
        reach: ROAM * cell,
        way: across(level, cellsOf(thing, column).cols, cell).filter(({ x }) => x >= left && x + wide <= right)
    };
}

/** The crab, out of sight till it crosses: its two steps, its stop, and the ways it may take, over rocks `tops` high if
 * the floor has some. */
function crabOf(place: Place, seabed: Seabed, tops: number[]): DrawnSeabed['crab'] {
    if (!seabed.crab) return undefined;
    const element = placed('div', 'seabed-crab', place, { col: 0, row: 0 });
    element.hidden = true;
    const walk = document.createElement('div');
    walk.className = 'seabed-walk';
    const { look, tempo } = seabed.crab;
    const steps = stepsOf(look, walk);
    const halt = art(look, 2);
    halt.style.opacity = '0';
    element.append(walk, halt);
    const { cols: wide } = cellsOf(look.thing, seabed.column);
    const ways: [Way, ...Way[]] = [across(seabed.level, wide, place.cell)];
    if (seabed.rocks.length) ways.push(across(tops, wide, place.cell));
    return { element, walk, halt, steps, ways, wide: wide * place.cell, tempo };
}

/** What was drawn of what stands by its foot, flowers and plumes among what is posed. */
type Rooted = Pick<DrawnSeabed, 'sways' | 'posed' | 'seahorses'> & { anemones: ReturnType<typeof anemone>[] };

/** What leans in a current, each rooted at its foot. */
function leaningOf({ sways, posed, anemones, seahorses }: Rooted, cell: number): Leaning[] {
    const leans = (kind: Leaning['kind'], elements: readonly Styled[], { col }: Living): Leaning => {
        for (const element of elements) element.classList.add('sb-rooted');
        return { kind, elements, x: col * cell - OVERHANG };
    };
    return [
        ...sways.map(({ kind, element, living }) => leans(kind, [element], living)),
        ...posed.flatMap(({ kind, living, poses }) =>
            kind === 'bloom' || kind === 'plume' ? [leans(kind, poses, living)] : []
        ),
        ...anemones.map(({ element, living }) => leans('anemone', [element], living)),
        ...seahorses.map(({ element, living }) => leans('seahorse', [element], living))
    ];
}

/** The top of what stands on the floor, a column each: the sand, or a rock's top where it is higher. */
function topsOf({ level, rocks }: Seabed): number[] {
    const tops = [...level];
    for (const { col, row, profile } of rocks)
        profile.forEach((rows, i) => (tops[col + i] = Math.max(tops[col + i]!, row + rows)));
    return tops;
}

/** The sediment's characters under the footer's links. */
function sedimentIn(foot: HTMLElement, sprite: Sprite): HTMLElement {
    const sediment = fill(document.createElement('pre'), sprite);
    sediment.className = 'seabed-sediment';
    sediment.setAttribute('aria-hidden', 'true');
    foot.prepend(sediment);
    return sediment;
}

/** Draws the seabed `cell` pixels a column, in place of what the floor held: the page's own drawing, still without
 * JavaScript, or the seabed drawn before. */
export function drawSeabed(seabed: Seabed, { floor, far, foot }: SeabedParts, cell: number): DrawnSeabed {
    const tops = topsOf(seabed);
    const layer = document.createElement('div');
    layer.className = 'seabed';
    floor.replaceChildren(layer);
    const place: Place = { layer, cell };
    const back = document.createElement('div');
    back.className = 'seabed-back';
    // Over the far kelp, under the far fish
    far.insertBefore(back, far.querySelector('.fish'));
    mass('seabed-dunes', { layer: back, cell }, 0, GRID.base + BACK_RISE * GRID.line, seabed.back);

    // Back to front, each drawn over those before: kelp behind the rocks, the rocks' and the sand's solid shapes, the
    // characters, the living things
    const kelp = seabed.kelp.map((living) => ({ living, element: swaying(place, living), kind: 'kelp' as const }));
    for (const rock of seabed.rocks) rockOf(rock, place);
    mass('seabed-ground', place, 0, GRID.base, seabed.level).style.bottom = '0px';
    fill(placed('pre', 'seabed-grid', place, { col: 0, row: 0 }), seabed.grid);
    const grass = seabed.grass.map((living) => ({ living, element: swaying(place, living), kind: 'grass' as const }));
    const anemones = seabed.anemones.map((living) => anemone(place, living));
    const posed = posedOf(place, seabed);
    const corals = seabed.corals.map((living) => ({
        living,
        elements: [
            'sprite' in living
                ? fill(placed('pre', 'seabed-pose', place, living), living.sprite)
                : placedArt(living.look, place, living)
        ]
    }));
    const snails = seabed.snails.map((living) =>
        crawling(place, seabed, living, placedArt(living.look, place, living))
    );
    const seahorses = seabed.seahorses.map((living) => {
        const element = placedArt(living.look, place, living);
        element.classList.add('seabed-seahorse');
        return { living, element };
    });
    for (const prop of seabed.props) placedArt(prop.look, place, prop);
    const shrimps = seabed.shrimps.map((living) => {
        const element = placed('div', 'seabed-shrimp', place, living);
        return { ...crawling(place, seabed, living, element), steps: stepsOf(living.look, element) };
    });
    const crab = crabOf(place, seabed, tops);
    const sediment = foot && sedimentIn(foot, seabed.sediment);
    const flowers = posed.filter(({ kind }) => kind === 'bloom');
    const rooted = { sways: [...kelp, ...grass], anemones, posed, seahorses };

    return {
        ...rooted,
        snails,
        shrimps,
        glows: [...corals, ...flowers.map(({ living, poses }) => ({ living, elements: poses }))],
        crab,
        sand: { layer, cell, tops },
        leaning: leaningOf(rooted, cell),
        remove() {
            layer.remove();
            back.remove();
            sediment?.remove();
        }
    };
}
