// A fish's sticker (docs/adr/0087-share-and-take-a-fish-away.md): the fish alone on a clear ground, in the same colours
// whatever the page's theme, with the white outline of a sticker cut out, so that it reads on a light chat, a dark one
// or a photo. Leaning as it falls, with a few bubbles from its mouth, in the three styles: no two are the same. Made in
// the browser, as its picture (picture.ts).
import { hueColour } from '../colours/chroma.ts';
import { drawFacing, widthOf } from '../draw/fish/line.ts';
import type { Look } from '../draw/fish/line.ts';
import { drawCount, drawSeed, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import { glyph } from '../world/glyphs.ts';
import { MOTIF_STYLES, mixOf, styleOf } from '../world/mix.ts';
import type { Box } from '../world/sim.ts';
import { paintBubbles, paintedBubble } from './bubble-picture.ts';
import { canvasOf, turnAbout } from './canvas.ts';
import { charactersIn, fontOf, fontsIn, inked, paintLine, WEIGHT } from './fish-picture.ts';
import type { Bubble, Pose } from './postcard.ts';
import { withProbe } from './probe.ts';

/** How large a character is, in the sticker's pixels: the longest fish about a thousand wide. */
const SIZE = 180;
/** The room round the line, in em, for a crown, the lean and the bubbles. */
const ROOM = 2.5;
/** A fish's ink, on white. */
const INK = '#1b2433';
/** What each sticker draws: how far it leans, in degrees; its outline's width; its colours, each part's hue at this
 * lightness with up to so much chroma, dark enough to read on white, its bubbles' hue from green to violet; the shadow
 * that lifts it off a white ground, how dark of 1, how soft and how far down; its bubbles, how many, each so large and
 * so far over and past the one before, in em of the fish, from just past its mouth. */
const DRAWN = {
    lean: [-9, 9],
    outline: [9, 14],
    fish: { lightness: [0.5, 0.55], vivid: [0.16, 0.22] },
    gold: { lightness: [0.57, 0.63], vivid: [0.11, 0.14] },
    bubble: { lightness: [0.46, 0.56], vivid: [0.05, 0.1] },
    hue: [180, 300],
    shadow: { dark: [0.22, 0.36], blur: [8, 14], down: [2, 5] },
    bubbles: {
        count: [1, 4],
        size: [0.16, 0.34],
        up: [0.2, 0.36],
        along: [-0.06, 0.16],
        from: [0.06, 0.18],
        glyphs: '°ºo'
    }
} as const;
/** How many times the fish is stamped round itself for its outline: enough that the steps do not show. */
const STAMPS = 48;

/** The colour of a hue at this lightness, with up to so much chroma. */
type Tint = (hue: number) => string;

/** One of these colours, drawn for a sticker. */
function tintOf(random: Random, { lightness, vivid }: { lightness: Range; vivid: Range }): Tint {
    const [light, most] = [within(random, lightness), within(random, vivid)];
    return (hue) => `rgb(${hueColour(light, most, hue).join(' ')})`;
}

/** The bubbles out of its mouth, at this point, going on its way, each in a style of its own. */
function bubblesFrom(random: Random, { x, y, facing }: Pick<Pose, 'x' | 'y' | 'facing'>): Bubble[] {
    const ahead = facing === 'left' ? -SIZE : SIZE;
    const { count, size, up, along, from, glyphs } = DRAWN.bubbles;
    const mix = mixOf(drawSeed(random));
    let at = { x: x + within(random, from) * ahead, y };
    return Array.from({ length: drawCount(random, count) }, () => {
        at = { x: at.x + within(random, along) * ahead, y: at.y - within(random, up) * SIZE };
        return {
            ...at,
            size: within(random, size) * SIZE,
            glyph: glyph(random, glyphs),
            style: styleOf(mix, random, MOTIF_STYLES)
        };
    });
}

/** How a sticker is laid out, in its pixels: as large as it may be, cut at the end to what is drawn; the fish, whose
 * middle all of it leans about, its outline's width, its colours, its shadow and its bubbles. */
export function layOut(random: Random, fish: Look) {
    const line = widthOf(fish) * SIZE;
    const [width, height] = [line + 2 * ROOM * SIZE, 2 * ROOM * SIZE];
    const [x, y] = [width / 2, height / 2];
    const facing = drawFacing(random);
    const mouth = x + (facing === 'left' ? -line : line) / 2;
    const pose: Pose = { facing, x, y, size: SIZE, lean: within(random, DRAWN.lean) };
    const { dark, blur, down } = DRAWN.shadow;
    return {
        width,
        height,
        pose,
        outline: within(random, DRAWN.outline),
        colours: {
            fish: tintOf(random, DRAWN.fish),
            gold: tintOf(random, DRAWN.gold),
            bubble: tintOf(random, DRAWN.bubble)(within(random, DRAWN.hue))
        },
        shadow: { dark: within(random, dark), blur: within(random, blur), down: within(random, down) },
        bubbles: bubblesFrom(random, { x: mouth, y, facing })
    };
}

type Layout = ReturnType<typeof layOut>;

/** Where the fish is stamped round itself for an outline so wide, from its place: on two rings, the inner one for a
 * bubble narrower than the outline, round which a clear line would show between it and the outer one. */
export const stampsOf = (outline: number): { x: number; y: number }[] =>
    [1, 0.5].flatMap((ring) =>
        Array.from({ length: STAMPS * ring }, (_, stamp) => {
            const turn = (stamp / (STAMPS * ring)) * 2 * Math.PI;
            return { x: Math.cos(turn) * outline * ring, y: Math.sin(turn) * outline * ring };
        })
    );

/** What is drawn on this canvas in white on another, so much wider all round. */
function outlineOf({ canvas }: CanvasRenderingContext2D, wide: number): CanvasRenderingContext2D | undefined {
    const outlined = canvasOf(canvas.width, canvas.height);
    if (!outlined) return undefined;
    for (const { x, y } of stampsOf(wide)) outlined.drawImage(canvas, x, y);
    outlined.globalCompositeOperation = 'source-in';
    outlined.fillStyle = '#fff';
    outlined.fillRect(0, 0, canvas.width, canvas.height);
    return outlined;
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

/** The fish on its outline and its shadow, on a canvas cut to them. */
function cutOut(
    fish: CanvasRenderingContext2D,
    outlined: CanvasRenderingContext2D,
    { dark, blur, down }: Layout['shadow']
): HTMLCanvasElement | undefined {
    const { left, top, width, height } = drawnBox(outlined);
    const margin = Math.ceil(blur + down);
    const sticker = canvasOf(width + 2 * margin, height + 2 * margin);
    if (!sticker) return undefined;
    sticker.shadowColor = `rgb(0 0 0 / ${dark})`;
    sticker.shadowBlur = blur;
    sticker.shadowOffsetY = down;
    sticker.drawImage(outlined.canvas, margin - left, margin - top);
    sticker.shadowColor = 'transparent';
    sticker.drawImage(fish.canvas, margin - left, margin - top);
    return sticker.canvas;
}

/** The sticker of this fish on a canvas as large as it is, once the font has come; none if the browser gives no canvas
 * to draw on. */
export async function paintSticker(fish: Look): Promise<HTMLCanvasElement | undefined> {
    const { width, height, pose, outline, colours, shadow, bubbles: out } = layOut(Math.random, fish);
    const { mono, drawn, bubbles } = withProbe(({ mono: family, mixed }) => ({
        mono: family,
        drawn: inked(fish, pose.facing, {
            part: (colour, share, other) => mixed(colour === 'ink' ? INK : colours.fish(colour), share, other),
            facet: ({ day }) => day,
            gold: colours.gold
        }),
        bubbles: out.map((each) => paintedBubble(each, (share, other) => mixed(colours.bubble, share, other)))
    }));
    await fontsIn(mono, charactersIn(drawn) + out.map(({ glyph: each }) => each).join(''));
    const context = canvasOf(width, height);
    if (!context) return undefined;
    turnAbout(context, pose.lean, pose.x, pose.y);
    paintLine(context, drawn, mono, pose);
    paintBubbles(context, bubbles, colours.bubble, (size) => fontOf(mono, WEIGHT.medium, size));
    const outlined = outlineOf(context, outline);
    return outlined && cutOut(context, outlined, shadow);
}
