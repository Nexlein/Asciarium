// Downloading a fish's picture (docs/design.md, "Downloading a fish"; docs/adr/0037-download-a-fish-as-a-picture.md):
// the picture laid out by postcard.ts, painted on a canvas in the theme as it is, with the water, the ink and the
// fish's colours as the page shows them, in the page's mono font, then saved as a PNG through a link to it. Made in
// the browser: nothing is sent.
import type { FishParts } from '../../../shared/fish.ts';
import { isOwners, ownersTag } from '../../../shared/owner.ts';
import { SITE } from '../../../shared/site.ts';
import type { Lang } from '../../core/lang.ts';
import type { Member } from '../world/cast.ts';
import type { Crown } from '../draw/crown.ts';
import { crownPaints } from '../draw/faceted-crown.ts';
import { bonePaints } from '../draw/faceted-skeleton.ts';
import { inColour } from '../draw/hues.ts';
import { crownOf } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
import { bonesOf, lineOf, textOf } from '../draw/line.ts';
import type { Look, Run } from '../draw/line.ts';
import { facetsOf } from '../low-poly/facets.ts';
import type { Facet } from '../low-poly/facets.ts';
import { visitLight } from '../low-poly/light.ts';
import { pathsOf } from '../pixel-art/rows.ts';
import { charactersOf, MONO_BASELINE, paintBone, paintCrown, silhouette } from './king-picture.ts';
import type { CrownInks, Shape, Spot } from './king-picture.ts';
import { bubbles, fileName, LAYOUT, POSTCARD, TAG } from './postcard.ts';
import type { Bubble } from './postcard.ts';
import { fontIn } from '../font.ts';
import { numberText, sinceText } from '../words.ts';

/** The mono font's weights the picture takes: the words' and the fish's, and its name's. */
const WEIGHT = { regular: 400, medium: 500 } as const;

/** The glows: a fish's of its body's colour, as on its card (.card-specimen), a bubble's of --cold (.bubble); their
 * blur in CSS pixels and how much of the colour they take, a fish's more than the card's gradient as a blur spreads
 * it thinner. */
const GLOW = { fish: { blur: 36, share: 35 }, bubble: { blur: 8, share: 60 } } as const;

/** The tones of a drawn skeleton: how much of the colour each takes, and what it is mixed with, as on the tank
 * (.motif-light, .motif-dark and .motif-glow in src/styles/tank/creatures.css). */
export const TONED = {
    light: { share: 50, mixed: '#fff' },
    dark: { share: 60, mixed: '#000' },
    glow: { share: 28, mixed: 'transparent' }
} as const;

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
    /** The fish's runs of one colour, from its tail, each with the shapes drawn in its place, if it is the owner's. */
    fish: { glyphs: Run['glyphs']; colour: string; shapes: Shape[] }[];
    /** The crown of the owner's fish. */
    crown: CrownInks | undefined;
    /** The owner's tag: its gold, and the ink on it. */
    gold: string;
    goldInk: string;
}

/** The page's colours and font for this fish, as the browser works them out on an element out of sight: tokens, mixes,
 * and the fish's parts with their hues (.fish-part). Forced colours would turn every colour into the system's: the
 * element keeps the theme's. */
function readPalette(fish: Look): Palette {
    const probe = document.createElement('span');
    probe.hidden = true;
    probe.style.setProperty('forced-color-adjust', 'none');
    probe.style.fontFamily = 'var(--font-mono)';
    document.body.append(probe);
    try {
        return readFrom(probe, fish);
    } finally {
        probe.remove();
    }
}

/** The palette, read on this element out of sight. */
function readFrom(probe: HTMLElement, fish: Look): Palette {
    const read = (css: string) => {
        probe.style.color = css;
        return getComputedStyle(probe).color;
    };
    const part = (colour: FishParts['colours']['body'], share = 100, mixed = 'transparent') => {
        probe.className = '';
        inColour(probe, colour);
        return read(`color-mix(in oklab, var(--tone) ${share}%, ${mixed})`);
    };
    // The gold of a crown's characters (src/styles/tank/king.css)
    const gold = (hue: number) => {
        probe.className = 'crown-gold';
        probe.style.setProperty('--gold-hue', hue.toFixed(1));
        return read('var(--tone)');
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
    const facet = ({ d, night, day }: Facet): Shape => {
        probe.className = 'facet';
        probe.style.setProperty('--night', night);
        probe.style.setProperty('--day', day);
        return { d, colour: read('var(--tone)'), isFacet: true };
    };
    // The page shows it facing right here: in the visit's light as it falls
    const drawnBone = (bone: Bone | undefined): Shape[] => {
        if (bone?.kind !== 'drawing') return [];
        const { drawing } = bone;
        if (drawing.style === 'facets')
            return facetsOf(drawing.faces, bonePaints(fish.colours), visitLight()).map(facet);
        return drawing.shapes.map(({ d, part: of, tone }) => {
            const { share, mixed } = tone ? TONED[tone] : {};
            return { d, colour: part(fish.colours[of], share, mixed), isThin: tone === 'glow' };
        });
    };
    const drawnCrown = ({ pixels, solid, gold: hue, jewel }: Crown): Shape[] => {
        if (solid) return facetsOf(solid.faces, crownPaints(hue, jewel), visitLight()).map(facet);
        // One path for each colour: no line shows between two of its pixels, leaning as they may
        return pixels
            ? Array.from(pathsOf(pixels.rows), ([letter, d]) => ({ d, colour: pixels.palette[letter]! }))
            : [];
    };
    const line = lineOf(fish, 'right');
    const [crown] = bonesOf(line).flatMap((bone) => crownOf(bone) ?? []);
    return {
        mono: getComputedStyle(probe).fontFamily,
        water,
        ink: read('var(--ink)'),
        onWater: read('var(--on-water)'),
        bubble: read(`color-mix(in oklab, var(--ink) ${BUBBLE_INK}%, transparent)`),
        bubbleGlow: read(`color-mix(in oklab, var(--cold) ${GLOW.bubble.share}%, transparent)`),
        fishGlow: isOwners(fish)
            ? read(`color-mix(in oklab, var(--gold) ${GLOW.fish.share}%, transparent)`)
            : part(fish.colours.body, GLOW.fish.share),
        // A character with a bone is a run of its own (line.ts)
        fish: line.map(({ glyphs, colour }) => ({ glyphs, colour: part(colour), shapes: drawnBone(glyphs[0]?.bone) })),
        crown: crown && { gold: gold(crown.gold), jewel: part(crown.jewel), shapes: drawnCrown(crown) },
        gold: read('var(--gold)'),
        goldInk: read('var(--gold-ink)')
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

/** The fish, its runs side by side from its tail, the whole line in the middle. */
function drawLine(context: CanvasRenderingContext2D, palette: Palette): void {
    context.font = fontOf(palette.mono, WEIGHT.medium, LAYOUT.fish.size);
    context.textAlign = 'left';
    const { width } = context.measureText(palette.fish.map(({ glyphs }) => textOf(glyphs)).join(''));
    let x = (POSTCARD.width - width) / 2;
    const { middle, size } = LAYOUT.fish;
    const font = (tall: number) => fontOf(palette.mono, WEIGHT.medium, tall);
    const crowns: { crown: Crown; spot: Spot }[] = [];
    for (const run of palette.fish) {
        const text = textOf(run.glyphs);
        const wide = context.measureText(text).width;
        // A drawn bone takes its character's place
        const bone = run.glyphs[0]?.bone;
        context.fillStyle = run.colour;
        if (bone?.kind !== 'drawing') context.fillText(text, x, middle + MONO_BASELINE * size);
        if (bone) {
            const spot = { x, wide, middle, size };
            paintBone(context, bone, run.shapes, spot, font);
            const crown = crownOf(bone);
            if (crown) crowns.push({ crown, spot });
        }
        x += wide;
    }
    if (palette.crown) for (const { crown, spot } of crowns) paintCrown(context, crown, spot, font, palette.crown);
}

/** The fish on its glow, then once more without: the glow of a character would tint the one before it. What is drawn
 * glows as one shape: a blur for each of its shapes would take a phone seconds. What is thin, as the light in an eye's
 * socket, is drawn the second time only: twice, it would be as good as solid. */
function drawFish(context: CanvasRenderingContext2D, palette: Palette): void {
    const { fish, crown } = palette;
    glow(context, palette.fishGlow, GLOW.fish.blur);
    drawLine(context, {
        ...palette,
        fish: fish.map(({ glyphs, colour, shapes }) => ({ glyphs, colour, shapes: silhouette(shapes) })),
        crown: crown && { ...crown, shapes: silhouette(crown.shapes) }
    });
    glow(context, 'transparent', 0);
    drawLine(context, palette);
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
 * came, and the site's address in the corner. */
function drawWords(
    context: CanvasRenderingContext2D,
    palette: Palette,
    words: { name: string; number: string; tag: string; since: string; site: string }
): void {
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
    context.fillText(words.site, POSTCARD.width - LAYOUT.site.inset, POSTCARD.height - LAYOUT.site.inset);
}

/** The picture of this fish on a canvas, once the font has come; none if the browser gives no canvas to draw on. A
 * face of the font that cannot come (offline, a letter of a subset never fetched), or not in time, leaves its
 * fallback. */
async function paint({ fish }: Member, lang: Lang): Promise<HTMLCanvasElement | undefined> {
    const palette = readPalette(fish);
    const [tag = ''] = ownersTag(fish);
    const drawn = bubbles(Math.random);
    const words = {
        name: fish.name,
        number: numberText(fish.number, lang),
        tag,
        since: sinceText(fish.createdAt, lang),
        site: new URL(SITE).host
    };
    const text = [
        ...palette.fish.map(({ glyphs }) => textOf(glyphs)),
        ...bonesOf(palette.fish).flatMap(charactersOf),
        ...drawn.map(({ glyph }) => glyph),
        ...Object.values(words)
    ];
    await Promise.all(
        Object.values(WEIGHT).map((weight) => fontIn(fontOf(palette.mono, weight, LAYOUT.name.size), text.join('')))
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
