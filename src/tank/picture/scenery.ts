// The decor behind a fish on its picture (docs/adr/0087-share-and-take-a-fish-away.md): the tank's own, drawn again for
// each picture, so that no two are the same. Rays of light from the surface, the water's light in characters
// (src/tank/draw/water/light.ts), and a floor composed and drawn as the tank's (src/tank/seabed/), in its three styles,
// on a stage out of sight that the canvas is painted from (element-picture.ts).
import { createLight } from '../draw/water/light.ts';
import { composeSeabed } from '../seabed/compose.ts';
import { drawSeabed } from '../seabed/draw.ts';
import type { DrawnSeabed } from '../seabed/drawn.ts';
import { GRID } from '../seabed/grid.ts';
import { measureCell } from '../seabed/seabed.ts';
import type { Seabed } from '../seabed/types.ts';
import { drawOne } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Mix } from '../world/mix.ts';
import type { Screen } from '../world/screen-kind.ts';
import type { Box } from '../world/sim.ts';
import { canvasOf, gradientOf } from './canvas.ts';
import { paintElement } from './element-picture.ts';
import { POSTCARD, drawScenery, shownFrom } from './postcard.ts';
import type { Scenery } from './postcard.ts';
import { withProbe } from './probe.ts';

/** How much wider than the picture its floor is drawn: the picture shows a part of it where nothing tall stands behind
 * the words. */
const WIDER = 1.6;
/** The most floors drawn for one picture, in search of one with such a part: nearly all have one. Past it, the last
 * stays as it is, behind the words. */
const FLOORS = 8;
/** What stands on a floor (src/tank/seabed/draw.ts): its drawings, and its plants and creatures in characters. Not the
 * rows of characters of its ground, one block as wide as it. */
const STANDING = 'svg, .anemone, pre:not(.seabed-grid, .seabed-sediment)';
/** A ray's own canvas, this many pixels across and down, stretched to the ray's size. */
const RAY = 128;

/** An empty layer of the stage, over those before it. */
function layerOf(stage: HTMLElement): HTMLElement {
    const layer = document.createElement('div');
    stage.append(layer);
    return layer;
}

/** What stands on this floor and, column by column, its ground with what its rows of characters hold, each in its box,
 * in the stage's pixels. */
function thingsOn(seabed: Seabed, { sand }: DrawnSeabed): Box[] {
    const { layer, cell, tops } = sand;
    const foot = layer.clientHeight - GRID.base;
    const pieces = layer.querySelectorAll(STANDING);
    return [
        ...Array.from(pieces, (piece) => piece.getBoundingClientRect()),
        ...tops.map((rows, column) => {
            const top = seabed.grid.findIndex((line) => (line[column]?.ch ?? ' ') !== ' ');
            const high = Math.max(rows, top < 0 ? 0 : seabed.grid.length - top) * GRID.line;
            return { left: column * cell, top: foot - high, width: cell, height: high };
        })
    ];
}

/** A ray of this colour, fading down, this share of its width soft on each side, to be stretched and turned. */
function rayOf(colour: string, soft: number): HTMLCanvasElement | undefined {
    const context = canvasOf(RAY, RAY);
    if (!context) return undefined;
    const fade = (across: number, down: number, stops: readonly { at: number; colour: string }[]) => {
        context.fillStyle = gradientOf(context, [0, 0, across, down], stops);
        context.fillRect(0, 0, RAY, RAY);
    };
    context.fillStyle = colour;
    context.fillRect(0, 0, RAY, RAY);
    context.globalCompositeOperation = 'destination-in';
    fade(0, RAY, [
        { at: 0, colour: '#000' },
        { at: 1, colour: 'transparent' }
    ]);
    fade(RAY, 0, [
        { at: 0, colour: 'transparent' },
        { at: soft, colour: '#000' },
        { at: 1 - soft, colour: '#000' },
        { at: 1, colour: 'transparent' }
    ]);
    return context.canvas;
}

function paintRays(
    context: CanvasRenderingContext2D,
    { rays, soft }: Pick<Scenery, 'rays' | 'soft'>,
    colour: string
): void {
    const drawn = rayOf(colour, soft);
    if (!drawn) return;
    for (const { x, slant, wide, long, light } of rays) {
        context.save();
        context.globalAlpha = light;
        context.translate(x, 0);
        context.rotate((slant * Math.PI) / 180);
        // From over the surface, so that no corner of it shows
        context.drawImage(drawn, -wide / 2, -wide / 2, wide, long);
        context.restore();
    }
}

/** The stage, and what the decor is drawn on it with: the picture's own draw, and the words' place, which it keeps
 * clear, both in the stage's pixels. */
interface Stage {
    stage: HTMLElement;
    zoom: number;
    clear: Box;
}

/** The water's light, in characters, none of it behind the words. */
function paintLight(context: CanvasRenderingContext2D, { stage, zoom, clear }: Stage): void {
    const canvas = document.createElement('canvas');
    canvas.className = 'tank-light';
    stage.append(canvas);
    const light = createLight(canvas, POSTCARD.scale * zoom);
    light?.layout(POSTCARD.width / zoom, POSTCARD.height / zoom, clear);
    light?.draw({ t: 0, ripples: [] });
    context.drawImage(canvas, 0, 0, POSTCARD.width, POSTCARD.height);
    canvas.remove();
    // As large as the picture: Safari would keep it a while
    canvas.width = 0;
}

/** Paints the floor, the part of it that leaves the words clear. */
function paintFloor(
    context: CanvasRenderingContext2D,
    { stage, zoom, clear }: Stage,
    { screen, random, mix }: { screen: Screen; random: Random; mix: Mix }
): void {
    const [far, floor] = [layerOf(stage), layerOf(stage)];
    const cell = measureCell(floor) || GRID.narrowest;
    const columns = Math.ceil(stage.clientWidth / cell);
    let from: number | undefined;
    for (let left = FLOORS; left > 0 && from === undefined; left--) {
        for (const layer of [far, floor]) layer.replaceChildren();
        const seabed = composeSeabed(columns, screen, random, cell, mix);
        const drawn = drawSeabed(seabed, { floor, far, foot: null }, cell);
        const floorOf = { wide: stage.clientWidth, cell };
        from = drawOne(random, shownFrom(floorOf, thingsOn(seabed, drawn), clear, POSTCARD.width / zoom));
    }
    context.save();
    context.scale(zoom, zoom);
    context.translate(-(from ?? 0), 0);
    paintElement(context, stage);
    context.restore();
}

/** Paints the decor of one picture, drawn with `random` in this mix, on the water already there, `clear` the words'
 * place. None in forced colours, which take the floor's own away. */
export function paintScenery(
    context: CanvasRenderingContext2D,
    { random, mix, clear: { left, top, width, height } }: { random: Random; mix: Mix; clear: Box }
): void {
    if (window.matchMedia('(forced-colors: active)').matches) return;
    const scenery = drawScenery(random);
    const { zoom, foot, screen } = scenery;
    const [ray, ground, deep] = withProbe(({ read }) => [
        read('var(--ray)'),
        read('var(--ground)'),
        read('var(--ground-deep)')
    ]);
    const stage = document.createElement('div');
    stage.className = 'picture-stage';
    stage.style.width = `${(POSTCARD.width / zoom) * WIDER}px`;
    stage.style.height = `${foot / zoom}px`;
    document.body.append(stage);
    const clear = { left: left / zoom, top: top / zoom, width: width / zoom, height: height / zoom };
    const set = { stage, zoom, clear };
    try {
        paintRays(context, scenery, ray);
        paintLight(context, set);
        // The sand goes on under the floor's foot, as the footer under the tank
        context.fillStyle = gradientOf(
            context,
            [0, foot, 0, POSTCARD.height],
            [
                { at: 0, colour: ground },
                { at: 1, colour: deep }
            ]
        );
        context.fillRect(0, foot, POSTCARD.width, POSTCARD.height - foot);
        paintFloor(context, set, { screen, random, mix });
    } finally {
        stage.remove();
    }
}
