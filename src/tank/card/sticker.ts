// A fish's sticker (docs/adr/0087-share-and-take-a-fish-away.md): the fish alone on a clear ground, in the same colours
// whatever the page's theme, with the white outline of a sticker cut out, so that it reads on a light chat, a dark one
// or a photo. Leaning as it falls, with a few bubbles from its mouth, in the three styles: no two are the same. Made in
// the browser, as its picture (picture.ts).
import type { FishSegment } from '../../../shared/fish.ts';
import { hueColour } from '../draw/chroma.ts';
import { lengthOf } from '../draw/line.ts';
import type { Look } from '../draw/line.ts';
import { drawCount, drawUpTo, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { COLUMN, glyph } from '../world/glyphs.ts';
import { MOTIF_STYLES, mixOf, styleOf } from '../world/mix.ts';
import type { Box } from '../world/sim.ts';
import { paintBubbles, paintedBubble } from './bubble-picture.ts';
import { canvasOf, turnAbout } from './canvas.ts';
import { charactersIn, fontOf, fontsIn, inked, paintLine, WEIGHT } from './fish-picture.ts';
import type { Bubble } from './postcard.ts';
import { withProbe } from './probe.ts';

/** How large a character is, in the sticker's pixels: the longest fish about a thousand wide. */
const SIZE = 180;
/** The room round the line, in em, for a crown, the lean and the bubbles. */
const ROOM = 2;
/** The colours, on white: the fish's hues at this lightness, each with up to so much chroma; its ink, a crown's gold
 * and the bubbles' blue. */
const COLOURS = {
    lightness: 0.55,
    vivid: 0.2,
    ink: '#1b2433',
    gold: (hue: number) => `oklch(62% 0.13 ${hue.toFixed(1)})`,
    bubble: '#4a6a8c'
} as const;
/** What each sticker draws: how far it leans, in degrees; its outline's width; how many bubbles, each so large and so
 * far over and past the one before, in em of the fish, from just past its mouth. */
const DRAWN = {
    lean: [-9, 9],
    outline: [9, 14],
    bubbles: {
        count: [1, 4],
        size: [0.16, 0.34],
        up: [0.2, 0.36],
        along: [-0.06, 0.16],
        from: [0.06, 0.18],
        glyphs: '°ºo'
    }
} as const;
/** The shadow that lifts it off a white ground. */
const SHADOW = { colour: 'rgb(0 0 0 / 30%)', blur: 10, down: 3 } as const;
/** How many times the fish is stamped round itself for its outline: enough that the steps do not show. */
const STAMPS = 48;

/** A part's colour on the sticker. */
const toned = (colour: FishSegment['colour']): string =>
    colour === 'ink' ? COLOURS.ink : `rgb(${hueColour(COLOURS.lightness, COLOURS.vivid, colour).join(' ')})`;

/** The bubbles out of its mouth, at this point, each in a style of its own. */
function bubblesFrom(random: Random, x: number, y: number): Bubble[] {
    const { count, size, up, along, from, glyphs } = DRAWN.bubbles;
    const mix = mixOf(drawUpTo(random, 2 ** 31));
    let at = { x: x + within(random, from) * SIZE, y };
    return Array.from({ length: drawCount(random, count) }, () => {
        at = { x: at.x + within(random, along) * SIZE, y: at.y - within(random, up) * SIZE };
        return {
            ...at,
            size: within(random, size) * SIZE,
            glyph: glyph(random, glyphs),
            style: styleOf(mix, random, MOTIF_STYLES)
        };
    });
}

/** How a sticker is laid out, in its pixels: as large as it may be, cut at the end to what is drawn; the fish's middle,
 * which all of it leans about, its outline's width and its bubbles. */
export function layOut(random: Random, fish: Look) {
    const line = lengthOf(fish) * COLUMN * SIZE;
    const [width, height] = [line + 2 * ROOM * SIZE, 2 * ROOM * SIZE];
    const middle = { x: width / 2, y: height / 2 };
    return {
        width,
        height,
        fish: { ...middle, size: SIZE },
        lean: within(random, DRAWN.lean),
        outline: within(random, DRAWN.outline),
        bubbles: bubblesFrom(random, middle.x + line / 2, middle.y)
    };
}

/** The box of what is drawn on this canvas, in its pixels. */
function drawnBox(context: CanvasRenderingContext2D): Box {
    const { width, height } = context.canvas;
    const { data } = context.getImageData(0, 0, width, height);
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (let at = 3; at < data.length; at += 4) {
        if (data[at] === 0) continue;
        const x = ((at - 3) / 4) % width;
        const y = Math.floor((at - 3) / 4 / width);
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
    }
    return { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

/** The sticker of this fish on a canvas as large as it is, once the font has come; none if the browser gives no canvas
 * to draw on. */
export async function paintSticker(fish: Look): Promise<HTMLCanvasElement | undefined> {
    const { width, height, fish: place, lean, outline, bubbles: out } = layOut(Math.random, fish);
    const { mono, drawn, bubbles } = withProbe(({ mono: family, mixed }) => ({
        mono: family,
        drawn: inked(fish, {
            part: (colour, share, other) => mixed(toned(colour), share, other),
            facet: ({ day }) => day,
            gold: COLOURS.gold
        }),
        bubbles: out.map((each) => paintedBubble(each, (share, other) => mixed(COLOURS.bubble, share, other)))
    }));
    await fontsIn(mono, charactersIn(drawn) + out.map(({ glyph: each }) => each).join(''));
    const fishOnly = canvasOf(width, height);
    const outlined = canvasOf(width, height);
    if (!fishOnly || !outlined) return undefined;
    turnAbout(fishOnly, lean, place.x, place.y);
    paintLine(fishOnly, drawn, mono, place);
    paintBubbles(fishOnly, bubbles, COLOURS.bubble, (size) => fontOf(mono, WEIGHT.medium, size));
    // The outline: the fish stamped all round itself, all of it white
    for (let stamp = 0; stamp < STAMPS; stamp++) {
        const turn = (stamp / STAMPS) * 2 * Math.PI;
        outlined.drawImage(fishOnly.canvas, Math.cos(turn) * outline, Math.sin(turn) * outline);
    }
    outlined.globalCompositeOperation = 'source-in';
    outlined.fillStyle = '#fff';
    outlined.fillRect(0, 0, width, height);
    const { left, top, width: wide, height: high } = drawnBox(outlined);
    const margin = SHADOW.blur + SHADOW.down;
    const sticker = canvasOf(wide + 2 * margin, high + 2 * margin);
    if (!sticker) return undefined;
    sticker.shadowColor = SHADOW.colour;
    sticker.shadowBlur = SHADOW.blur;
    sticker.shadowOffsetY = SHADOW.down;
    sticker.drawImage(outlined.canvas, margin - left, margin - top);
    sticker.shadowColor = 'transparent';
    sticker.drawImage(fishOnly.canvas, margin - left, margin - top);
    return sticker.canvas;
}
