// A fish's picture (docs/design/card-and-list.md, "Downloading a fish"; docs/adr/0037-download-a-fish-as-a-picture.md,
// docs/adr/0087-share-and-take-a-fish-away.md), laid out by postcard.ts: painted on a canvas in the theme as it is,
// with the water, a decor of its own (scenery.ts), the ink and the fish's colours as the page shows them, in the page's
// mono font. Made in the browser: nothing is sent.
import type { Fish } from '../../../shared/fish.ts';
import { isOwners, ownersTag } from '../../../shared/owner.ts';
import { SITE } from '../../../shared/site.ts';
import type { Lang } from '../../core/lang.ts';
import { inColour } from '../colours/hues.ts';
import { widthOf } from '../draw/fish/line.ts';
import type { Facing, Look } from '../draw/fish/line.ts';
import { drawSeed, within } from '../world/chance.ts';
import { mixOf } from '../world/mix.ts';
import { numberText, sinceText } from '../words.ts';
import { paintBubbles, paintedBubble } from './bubble-picture.ts';
import type { PaintedBubble } from './bubble-picture.ts';
import { canvasOf, gradientOf, silhouette, turnAbout } from './canvas.ts';
import { charactersIn, fontOf, fontsIn, inked, paintLine, WEIGHT } from './fish-picture.ts';
import type { Inked, Inks } from './fish-picture.ts';
import { BUBBLE_INK, bubbles, clearOf, drawPose, FISH_GLOW, LAYOUT, POSTCARD, TAG } from './postcard.ts';
import type { Bubble, Pose, Words } from './postcard.ts';
import { withProbe } from './probe.ts';
import { paintScenery } from './scenery.ts';

/** The glows: a fish's of its body's colour, as on its card (.card-specimen), a bubble's of --cold (.bubble); their
 * blur in CSS pixels, a fish's drawn for each picture, and how much of the colour they take, a fish's more than the
 * card's gradient as a blur spreads it thinner. */
const GLOW = { fish: { blur: [28, 44], share: FISH_GLOW }, bubble: { blur: 8, share: 60 } } as const;

/** The water's colours from the top down, and where each sits, as on the tank (.tank in src/styles/tank/water.css). The
 * page mixes them in oklab, a canvas in sRGB: each stretch between two is cut in this many steps, mixed by the page. */
export const WATER = [
    { token: '--water-top', at: 0 },
    { token: '--water-mid', at: 0.55 },
    { token: '--water-deep', at: 1 }
] as const;
const WATER_STEPS = 4;

interface Palette {
    /** The mono font's family, as the page names it. */
    mono: string;
    /** The water's gradient: where each colour sits, from 0 at the top to 1 at the bottom. */
    water: { at: number; colour: string }[];
    ink: string;
    onWater: string;
    bubble: string;
    bubbleGlow: string;
    bubbles: PaintedBubble[];
    fishGlow: string;
    fish: Inked;
    /** The owner's tag: its gold, and the ink on it. */
    gold: string;
    goldInk: string;
}

/** The page's colours and font for this fish: tokens, mixes, and the fish's parts with their hues (.fish-part). */
const readPalette = (fish: Look, facing: Facing, drawn: readonly Bubble[]): Palette =>
    withProbe(({ probe, mono, read, mixed }) => {
        const part: Inks['part'] = (colour, share, other) => {
            probe.className = '';
            inColour(probe, colour);
            return mixed('var(--tone)', share, other);
        };
        // Each stretch from one end to the other: where two meet, the same colour twice
        const water = WATER.slice(1).flatMap((to, at) => {
            const from = WATER[at] ?? to;
            return Array.from({ length: WATER_STEPS + 1 }, (_, step) => {
                const share = step / WATER_STEPS;
                return {
                    at: from.at + (to.at - from.at) * share,
                    colour: read(`color-mix(in oklab, var(${from.token}), var(${to.token}) ${share * 100}%)`)
                };
            });
        });
        const bubble = mixed('var(--ink)', BUBBLE_INK);
        return {
            mono,
            water,
            ink: read('var(--ink)'),
            onWater: read('var(--on-water)'),
            bubble,
            bubbles: drawn.map((each) => paintedBubble(each, (share, other) => mixed(bubble, share, other))),
            bubbleGlow: mixed('var(--cold)', GLOW.bubble.share),
            fishGlow: isOwners(fish) ? mixed('var(--gold)', GLOW.fish.share) : part(fish.colours.body, GLOW.fish.share),
            fish: inked(fish, facing, {
                part,
                facet: ({ night, day }) => {
                    probe.className = 'facet';
                    probe.style.setProperty('--night', night);
                    probe.style.setProperty('--day', day);
                    return read('var(--tone)');
                },
                // The gold of a crown's characters (src/styles/tank/king.css)
                gold: (hue) => {
                    probe.className = 'crown-gold';
                    probe.style.setProperty('--gold-hue', hue.toFixed(1));
                    return read('var(--tone)');
                }
            }),
            gold: read('var(--gold)'),
            goldInk: read('var(--gold-ink)')
        };
    });

/** A glow under what is drawn next, its blur in CSS pixels: a canvas's shadow ignores its scale. */
function glow(context: CanvasRenderingContext2D, colour: string, blur: number): void {
    context.shadowColor = colour;
    context.shadowBlur = blur * POSTCARD.scale;
}

function drawWater(context: CanvasRenderingContext2D, { water }: Palette): void {
    context.fillStyle = gradientOf(context, [0, 0, 0, POSTCARD.height], water);
    context.fillRect(0, 0, POSTCARD.width, POSTCARD.height);
}

/** The fish on its glow, then once more without: the glow of a character would tint the one before it. What is drawn
 * glows as one shape: a blur for each of its shapes would take a phone seconds. What is thin, as the light in an eye's
 * socket, is drawn the second time only: twice, it would be as good as solid. */
function drawFish(context: CanvasRenderingContext2D, { mono, fish, fishGlow }: Palette, pose: Pose): void {
    context.save();
    turnAbout(context, pose.lean, pose.x, pose.y);
    const { runs, crown } = fish;
    glow(context, fishGlow, within(Math.random, GLOW.fish.blur));
    const solid = {
        runs: runs.map(({ glyphs, colour, shapes }) => ({ glyphs, colour, shapes: silhouette(shapes) })),
        crown: crown && { ...crown, shapes: silhouette(crown.shapes) }
    };
    paintLine(context, solid, mono, pose);
    glow(context, 'transparent', 0);
    paintLine(context, fish, mono, pose);
    context.restore();
}

/** The owner's tag, a gold pill `wide` pixels wide from `left`, beside the name. */
function drawTag(
    context: CanvasRenderingContext2D,
    { mono, gold, goldInk }: Palette,
    tag: string,
    left: number,
    wide: number
): void {
    const middle = LAYOUT.name.baseline - TAG.up;
    context.fillStyle = gold;
    context.beginPath();
    context.roundRect(left, middle - TAG.height / 2, wide, TAG.height, TAG.height / 2);
    context.fill();
    context.font = fontOf(mono, WEIGHT.medium, TAG.size);
    context.fillStyle = goldInk;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(tag, left + wide / 2, middle);
    context.textBaseline = 'alphabetic';
}

/** Its name in ink and its number dim, as on its card, and the owner's tag, together in the middle; then the day it
 * came, and the site's address in the corner, in ink: it lies on the sand. */
function drawWords(context: CanvasRenderingContext2D, palette: Palette, words: Words): void {
    const { mono } = palette;
    const named = `${words.name} `;
    const nameFont = fontOf(mono, WEIGHT.medium, LAYOUT.name.size);
    context.font = nameFont;
    const nameWidth = context.measureText(named).width;
    context.font = fontOf(mono, WEIGHT.regular, LAYOUT.name.size);
    const numberWidth = context.measureText(words.number).width;
    context.font = fontOf(mono, WEIGHT.medium, TAG.size);
    const tagWidth = words.tag ? context.measureText(words.tag).width + 2 * TAG.padding : 0;
    const left = (POSTCARD.width - nameWidth - numberWidth - (tagWidth && TAG.gap + tagWidth)) / 2;
    if (words.tag) drawTag(context, palette, words.tag, left + nameWidth + numberWidth + TAG.gap, tagWidth);
    context.font = fontOf(mono, WEIGHT.regular, LAYOUT.name.size);
    context.textAlign = 'left';
    context.fillStyle = palette.onWater;
    context.fillText(words.number, left + nameWidth, LAYOUT.name.baseline);
    context.font = nameFont;
    context.fillStyle = palette.ink;
    context.fillText(named, left, LAYOUT.name.baseline);

    context.textAlign = 'center';
    context.font = fontOf(mono, WEIGHT.regular, LAYOUT.since.size);
    context.fillStyle = palette.onWater;
    context.fillText(words.since, POSTCARD.width / 2, LAYOUT.since.baseline);

    context.textAlign = 'right';
    context.font = fontOf(mono, WEIGHT.regular, LAYOUT.site.size);
    context.fillStyle = palette.ink;
    context.fillText(words.site, POSTCARD.width - LAYOUT.site.inset, POSTCARD.height - LAYOUT.site.inset);
}

/** The picture of this fish on a canvas, once the font has come; none if the browser gives no canvas to draw on. A
 * face of the font that cannot come (offline, a letter of a subset never fetched), or not in time, leaves its
 * fallback. */
export async function paintPicture(fish: Fish, lang: Lang): Promise<HTMLCanvasElement | undefined> {
    const mix = mixOf(drawSeed(Math.random));
    const drawn = bubbles(Math.random, mix);
    const pose = drawPose(Math.random, fish);
    const palette = readPalette(fish, pose.facing, drawn);
    const [tag = ''] = ownersTag(fish);
    const words = {
        name: fish.name,
        number: numberText(fish.number, lang),
        tag,
        since: sinceText(fish.createdAt, lang),
        site: new URL(SITE).host
    };
    const text = [charactersIn(palette.fish), ...drawn.map(({ glyph }) => glyph), ...Object.values(words)].join('');
    await fontsIn(palette.mono, text);
    const context = canvasOf(POSTCARD.width * POSTCARD.scale, POSTCARD.height * POSTCARD.scale);
    if (!context) return undefined;
    context.scale(POSTCARD.scale, POSTCARD.scale);
    drawWater(context, palette);
    paintScenery(context, { random: Math.random, mix, clear: clearOf(widthOf(fish) * pose.size, words) });
    glow(context, palette.bubbleGlow, GLOW.bubble.blur);
    paintBubbles(context, palette.bubbles, palette.bubble, (size) => fontOf(palette.mono, WEIGHT.regular, size));
    glow(context, 'transparent', 0);
    drawFish(context, palette, pose);
    drawWords(context, palette, words);
    return context.canvas;
}
