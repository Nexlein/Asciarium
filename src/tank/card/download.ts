// Downloading a fish's picture (docs/design.md, "Downloading a fish"; docs/adr/0037-download-a-fish-as-a-picture.md):
// the picture laid out by postcard.ts, painted on a canvas in the theme as it is, with the water, the ink and the
// fish's colours as the page shows them, in the page's mono font, then saved as a PNG through a link to it. Made in
// the browser: nothing is sent.
import type { FishParts } from '../../../shared/fish.ts';
import { fishSegments } from '../../../shared/fish.ts';
import { SITE } from '../../../shared/site.ts';
import type { Lang } from '../../core/lang.ts';
import type { Member } from '../world/cast.ts';
import { tint } from '../draw/hues.ts';
import { bubbles, fileName, LAYOUT, POSTCARD } from './postcard.ts';
import type { Bubble } from './postcard.ts';
import { numberText, sinceText } from '../words.ts';

/** The mono font's weights the picture takes: the words' and the fish's, and its name's. */
const WEIGHT = { regular: 400, medium: 500 } as const;

/** The glows: a fish's of its body's colour, as on its card (.card-specimen), a bubble's of --cold (.bubble); their
 * blur in CSS pixels and how much of the colour they take, a fish's more than the card's gradient as a blur spreads
 * it thinner. */
const GLOW = { fish: { blur: 36, share: 35 }, bubble: { blur: 8, share: 60 } } as const;

/** How much of the ink a bubble takes, as on the tank (.bubble in src/styles/tank/creatures.css). */
export const BUBBLE_INK = 60;

/** The water's colours from the top down, and where each sits, as on the tank (.tank in src/styles/tank/water.css). The
 * page mixes them in oklab, a canvas in sRGB: each stretch between two is cut in this many steps, mixed by the page. */
export const WATER = [
    { token: '--water-top', at: 0 },
    { token: '--water-mid', at: 0.55 },
    { token: '--water-deep', at: 1 }
] as const;
const WATER_STEPS = 4;

/** How long a picture's address is kept: Safari fetches it only once the visitor allows the download, and a second
 * picture asked meanwhile has its own. */
const ADDRESS_KEPT_MS = 60_000;

interface Palette {
    /** The mono font's family, as the page names it. */
    mono: string;
    /** The water's gradient: where each colour sits, from 0 at the top to 1 at the bottom. */
    water: { at: number; colour: string }[];
    ink: string;
    onWater: string;
    bubble: string;
    bubbleGlow: string;
    fishGlow: string;
    /** The fish's runs of one colour, from its tail. */
    fish: { text: string; colour: string }[];
}

/** The page's colours and font for this fish, as the browser works them out on an element out of sight: tokens, mixes,
 * and the fish's parts with their hues (.fish-part). Forced colours would turn every colour into the system's: the
 * element keeps the theme's. */
function readPalette(parts: FishParts): Palette {
    const probe = document.createElement('span');
    probe.hidden = true;
    probe.style.setProperty('forced-color-adjust', 'none');
    probe.style.fontFamily = 'var(--font-mono)';
    document.body.append(probe);
    try {
        return readFrom(probe, parts);
    } finally {
        probe.remove();
    }
}

/** The palette, read on this element out of sight. */
function readFrom(probe: HTMLElement, parts: FishParts): Palette {
    const read = (css: string) => {
        probe.style.color = css;
        return getComputedStyle(probe).color;
    };
    const part = (colour: FishParts['colours']['body'], share = 100) => {
        probe.className = colour === 'ink' ? 'fish-part fish-ink' : 'fish-part';
        if (colour === 'ink') delete probe.dataset.hue;
        else tint(probe, colour);
        return read(`color-mix(in oklab, var(--tone) ${share}%, transparent)`);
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
    return {
        mono: getComputedStyle(probe).fontFamily,
        water,
        ink: read('var(--ink)'),
        onWater: read('var(--on-water)'),
        bubble: read(`color-mix(in oklab, var(--ink) ${BUBBLE_INK}%, transparent)`),
        bubbleGlow: read(`color-mix(in oklab, var(--cold) ${GLOW.bubble.share}%, transparent)`),
        fishGlow: part(parts.colours.body, GLOW.fish.share),
        fish: fishSegments(parts, 'right').map(({ text, colour }) => ({ text, colour: part(colour) }))
    };
}

/** The canvas's font: this weight and size of the mono font. */
const fontOf = (mono: string, weight: number, size: number) => `${weight} ${size}px ${mono}`;

/** A glow under what is drawn next, its blur in CSS pixels: a canvas's shadow ignores its scale. */
function glow(context: CanvasRenderingContext2D, colour: string, blur: number): void {
    context.shadowColor = colour;
    context.shadowBlur = blur * POSTCARD.scale;
}

function drawWater(context: CanvasRenderingContext2D, { water }: Palette): void {
    const gradient = context.createLinearGradient(0, 0, 0, POSTCARD.height);
    for (const { at, colour } of water) gradient.addColorStop(at, colour);
    context.fillStyle = gradient;
    context.fillRect(0, 0, POSTCARD.width, POSTCARD.height);
}

function drawBubbles(context: CanvasRenderingContext2D, palette: Palette, drawn: Bubble[]): void {
    context.textAlign = 'center';
    context.fillStyle = palette.bubble;
    glow(context, palette.bubbleGlow, GLOW.bubble.blur);
    for (const { x, y, size, glyph } of drawn) {
        context.font = fontOf(palette.mono, WEIGHT.regular, size);
        context.fillText(glyph, x, y);
    }
}

/** The fish, its runs side by side from its tail, the whole line in the middle, on its glow. */
function drawFish(context: CanvasRenderingContext2D, palette: Palette): void {
    context.font = fontOf(palette.mono, WEIGHT.medium, LAYOUT.fish.size);
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    glow(context, palette.fishGlow, GLOW.fish.blur);
    const line = palette.fish.map(({ text }) => text).join('');
    let x = (POSTCARD.width - context.measureText(line).width) / 2;
    for (const { text, colour } of palette.fish) {
        context.fillStyle = colour;
        context.fillText(text, x, LAYOUT.fish.middle);
        x += context.measureText(text).width;
    }
    glow(context, 'transparent', 0);
    context.textBaseline = 'alphabetic';
}

/** Its name in ink and its number dim, as on its card, together in the middle; then the day it came, and the site's
 * address in the corner. */
function drawWords(
    context: CanvasRenderingContext2D,
    palette: Palette,
    words: { name: string; number: string; since: string; site: string }
): void {
    const { mono } = palette;
    const named = `${words.name} `;
    const nameFont = fontOf(mono, WEIGHT.medium, LAYOUT.name.size);
    context.font = nameFont;
    const nameWidth = context.measureText(named).width;
    context.font = fontOf(mono, WEIGHT.regular, LAYOUT.name.size);
    const left = (POSTCARD.width - nameWidth - context.measureText(words.number).width) / 2;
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
    context.fillText(words.site, POSTCARD.width - LAYOUT.site.inset, POSTCARD.height - LAYOUT.site.inset);
}

/** The picture of this fish on a canvas, once the font has come; none if the browser gives no canvas to draw on. A
 * face of the font that cannot come (offline, a letter of a subset never fetched) leaves its fallback. */
async function paint({ fish }: Member, lang: Lang): Promise<HTMLCanvasElement | undefined> {
    const palette = readPalette(fish);
    const drawn = bubbles(Math.random);
    const words = {
        name: fish.name,
        number: numberText(fish.number, lang),
        since: sinceText(fish.createdAt, lang),
        site: new URL(SITE).host
    };
    const text = [
        ...palette.fish.map(({ text: run }) => run),
        ...drawn.map(({ glyph }) => glyph),
        ...Object.values(words)
    ];
    await Promise.all(
        Object.values(WEIGHT).map((weight) =>
            document.fonts.load(fontOf(palette.mono, weight, LAYOUT.name.size), text.join('')).catch(() => [])
        )
    );
    const canvas = document.createElement('canvas');
    canvas.width = POSTCARD.width * POSTCARD.scale;
    canvas.height = POSTCARD.height * POSTCARD.scale;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.scale(POSTCARD.scale, POSTCARD.scale);
    drawWater(context, palette);
    drawBubbles(context, palette, drawn);
    drawFish(context, palette);
    drawWords(context, palette, words);
    return canvas;
}

/** A picture on its way: a second press waits for none. */
let painting = false;

/** Saves this fish's picture as a PNG, named after it, in the theme and the language of the page. A browser that gives
 * no canvas, or no picture out of it, or fails to paint it, saves nothing: none the site supports. Never rejects. */
export async function downloadFish(member: Member, lang: Lang): Promise<void> {
    if (painting) return;
    painting = true;
    try {
        const canvas = await paint(member, lang);
        const blob = canvas && (await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png')));
        if (!blob) return;
        const address = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = address;
        link.download = fileName(member.fish.name, member.fish.number);
        link.click();
        setTimeout(() => URL.revokeObjectURL(address), ADDRESS_KEPT_MS);
    } catch {
        // Not painted: nothing is saved, as in a browser with no canvas
    } finally {
        painting = false;
    }
}
