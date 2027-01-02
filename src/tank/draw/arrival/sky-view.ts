// The arrival's sky (src/tank/world/sky/sky.ts), in the page: its stars, the sun or the moon, clouds, birds, what
// falls, a rainbow or a shooting star now and then, each in characters, in pixels or in low poly
// (docs/adr/0084-the-whole-sky-in-three-styles.md). The camera's part: descent-view.ts; the constellations', loaded on
// a night with some: constellations-view.ts.
import * as facetMotifs from '../../low-poly/motifs.ts';
import * as facets from '../../low-poly/sky.ts';
import { motifFacets } from '../../low-poly/svg.ts';
import * as pixelMotifs from '../../pixel-art/motifs.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import * as pixels from '../../pixel-art/sky.ts';
import { drawing, motifArt } from '../../pixel-art/svg.ts';
import { within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { COLUMN, GLYPHS, glyph } from '../../world/glyphs.ts';
import type { MotifStyle } from '../../world/mix.ts';
import type { Screen } from '../../world/screen-kind.ts';
import {
    RAINBOW,
    birdText,
    cloudText,
    drawBird,
    drawCloud,
    drawCraters,
    drawSun,
    dropGlyph,
    inCharacters,
    meteorText,
    moonShape,
    sunShape
} from '../../world/sky/sky-shapes.ts';
import type { Shape } from '../../world/sky/sky-shapes.ts';
import type { Fall, Look, SkyPiece, SkyPlan } from '../../world/sky/sky.ts';
import { percent, put } from '../put.ts';
import type { Drawing } from '../put.ts';
import { putStar } from './star-view.ts';
import { clamp } from '../../world/geometry.ts';

/** How far down the sky its stars go, a share of its height, over the horizon's haze. */
const STARS_OVER = 0.9;

/** Where the sky's pieces stand, percent from its top: the highest, and how far below it the horizon's lie. */
const HEIGHTS = { top: 16, span: 72 } as const;

/** Where a piece of the sky stands, in percent from the sky's top: `up` 1 at the top, 0 on the horizon. */
const skyTop = (up: number) => (1 - up) * HEIGHTS.span + HEIGHTS.top;

/** How long a cloud or a bird drifts, seconds, and how much a bird climbs or sinks meanwhile, pixels; how long a
 * rain drop or a snowflake falls, seconds, where it starts (percent down, above the sky's top) and how far it falls
 * (a share of the sky's height); how far a flake sways either way, pixels, how many times, and how far it turns,
 * degrees; where a shooting star starts (a share across from the side it leaves, percent down), its wait and its
 * flight, seconds, how far it goes across and down, in rem (`meteorFlight`), a phone's sky narrower: it starts nearer
 * its side and flies less far, so it fades in sight. */
const MOTION = {
    drift: 6,
    climb: [-12, 6],
    fall: { rain: [0.45, 0.8], snow: [2.8, 6] },
    fallFrom: -8,
    fallPast: 1.1,
    flake: { sway: [3, 16], sways: [1, 2.5], steps: 8, turn: [-90, 90] },
    meteor: {
        across: { wide: [0.1, 0.6], phone: [0.1, 0.5] },
        top: [8, 30],
        wait: [0.3, 1.1],
        took: [0.6, 1],
        length: { wide: [10, 18], phone: [6, 10] },
        slant: [2, 6]
    }
} as const;

/** How large each piece's characters are, in pixels, when it is as large as is usual; the sun, the moon and a rainbow
 * are made of many small ones. */
const FONT = { cloud: 17, bird: 15, drop: 13, flake: 14, meteor: 15, body: 7, rainbow: 11 } as const;
/** How far the sun's rays reach, and the moon's edge, in pixels from their middle; how far the sun's glow does, as
 * many times as its rays; how much of the sun is its brighter heart. */
const BODY = { sun: 34, moon: 20, glow: 2.1, heart: 0.7 } as const;
/** How far a snowflake's arms reach, in pixels. */
const FLAKE = 5;
/** A rainbow: how far its outer edge is from its middle, a share of the sky's width, and at most, of its height; how
 * wide each of its colours is, a share of that; how much of it lies under the horizon; how large its pixels are, and
 * the least its characters are, as high as a colour is wide on a phone, or two would share their places. */
const BOW = { round: 0.24, most: 1.1, thick: [0.03, 0.055], sunk: [0.15, 0.5], pixel: 2 * PIXEL, small: 6 } as const;

/** A piece's drawing, in the style it looks. */
const inStyle = ({ style }: Look, ways: Record<MotifStyle, () => Drawing>): Drawing => ways[style]();

/** Puts a piece in the sky, as clear as it looks, its characters as large. */
function show(
    sky: HTMLElement,
    kind: keyof typeof FONT,
    { size, clear }: Look,
    [across, top]: readonly [across: number, top: number],
    piece: Drawing
): HTMLElement {
    const element = put(sky, `sky-${kind}`, across, top, piece);
    element.style.opacity = clear.toFixed(2);
    element.style.fontSize = `${(FONT[kind] * size).toFixed(1)}px`;
    return element;
}

/** A shape 1 round, `radius` pixels to either side, in the characters of the sun and the moon. */
const roundText = (isIn: Shape, radius: number): string =>
    inCharacters((x, y) => isIn(x / radius - 1, y / radius - 1), 2 * radius, 2 * radius, {
        wide: FONT.body * COLUMN,
        high: FONT.body
    });

/** The sun, as far as its rays reach. */
function sunArt(random: Random, look: Look, radius: number): Drawing {
    const sun = drawSun(random);
    const isIn = sunShape(sun);
    const isHeart: Shape = (x, y) => Math.hypot(x, y) < sun.disc * BODY.heart;
    return inStyle(look, {
        ascii: () => roundText(isIn, radius),
        pixel: () => motifArt(pixels.round(isIn, radius, { isIn: isHeart, tone: 'l' })),
        facets: () => motifFacets(facets.sun(random, sun, radius))
    });
}

/** What is lit of the moon. */
function moonArt(random: Random, look: Look, { moon, southern }: SkyPlan, radius: number): Drawing {
    const isLit = moonShape(moon, southern);
    const isCrater = drawCraters(random);
    return inStyle(look, {
        ascii: () => roundText((x, y) => isLit(x, y) && !isCrater(x, y), radius),
        pixel: () => motifArt(pixels.round(isLit, radius, { isIn: isCrater, tone: 'd' })),
        facets: () => motifFacets(facets.moon(random, moon, southern, radius))
    });
}

/** Paints the sun in its glow, or the moon, whose dark side hides the stars behind it (src/styles/descent.css). */
function paintBody(sky: HTMLElement, plan: SkyPlan, random: Random): void {
    const { body } = plan;
    const radius = BODY[body.kind] * body.size;
    const isSun = body.kind === 'sun';
    const art = isSun ? sunArt(random, body, radius) : moonArt(random, body, plan, radius);
    const top = skyTop(body.up);
    // Its drawing alone is as clear as it looks: what is behind the moon stays hidden
    const disc = document.createElement('span');
    disc.append(art);
    disc.style.opacity = body.clear.toFixed(2);
    const element = put(sky, `sky-body sky-${body.kind}`, body.across, top);
    element.append(disc);
    element.classList.toggle('veiled', body.veiled);
    element.style.setProperty('--round', `${(isSun ? radius * BODY.glow : radius).toFixed(1)}px`);
    element.style.setProperty('--down', (top / 100).toFixed(3));
    element.style.fontSize = `${FONT.body}px`;
}

/** What falls: its element, and how far aside the wind's way it is at each step down, in pixels, and how far it has
 * turned by its last, in degrees. */
interface Falling {
    element: HTMLElement;
    asides: number[];
    turn: number;
}

/** A drop of rain, straight down the wind and leaning with it. */
function rainDrop(sky: HTMLElement, look: Look & { across: number }, slant: number, random: Random): Falling {
    const art = inStyle(look, {
        ascii: () => dropGlyph(slant),
        pixel: () => motifArt(pixels.drop(random, look.size, slant)),
        facets: () => {
            const drop = motifFacets(facets.drop(random, look.size));
            drop.style.rotate = `${Math.atan(-slant).toFixed(3)}rad`;
            return drop;
        }
    });
    return { element: show(sky, 'drop', look, [look.across, MOTION.fallFrom], art), asides: [0, 0], turn: 0 };
}

/** A snowflake, swaying and turning as it falls. */
function snowflake(sky: HTMLElement, look: Look & { across: number }, random: Random): Falling {
    const { sway, sways, steps, turn } = MOTION.flake;
    const radius = FLAKE * look.size;
    const art = inStyle(look, {
        ascii: () => glyph(random, GLYPHS.flake),
        pixel: () => motifArt(pixelMotifs.starRound(random, radius)),
        facets: () => motifFacets(facetMotifs.flake(random, radius))
    });
    const far = within(random, sway);
    const turns = within(random, sways) * 2 * Math.PI;
    return {
        element: show(sky, 'flake', look, [look.across, MOTION.fallFrom], art),
        asides: Array.from({ length: steps + 1 }, (_, step) => far * Math.sin((step / steps) * turns)),
        turn: within(random, turn)
    };
}

/** Paints what falls, over and over, slanted by the wind: rain fast, snow slow. */
function paintFall(sky: HTMLElement, { kind, slant, pieces }: Fall, random: Random): Animation[] {
    const fall = sky.clientHeight * MOTION.fallPast;
    return pieces.map((piece) => {
        const { element, asides, turn } =
            kind === 'rain' ? rainDrop(sky, piece, slant, random) : snowflake(sky, piece, random);
        const frames = asides.map((aside, step) => {
            const done = step / (asides.length - 1);
            const down = fall * done;
            const frame: Keyframe = { translate: `${(down * slant + aside).toFixed(1)}px ${down.toFixed(1)}px` };
            // A drop never turns: told to, by nothing, it would still cost the browser
            if (turn !== 0) frame['rotate'] = `${(turn * done).toFixed(0)}deg`;
            return frame;
        });
        return element.animate(frames, {
            duration: within(random, MOTION.fall[kind]) * 1000,
            delay: piece.delay * 1000,
            iterations: Infinity
        });
    });
}

/** Paints a rainbow opposite the sun, its foot under the horizon. */
function paintRainbow(sky: HTMLElement, look: Look, across: number, random: Random): void {
    const radius = Math.min(sky.clientWidth * BOW.round * look.size, sky.clientHeight * BOW.most);
    const thick = radius * within(random, BOW.thick);
    const box = { wide: 2 * radius, high: radius };
    const bow = (shapes: { d: string; colour: string; light?: number }[], unit = 1) =>
        drawing({ wide: box.wide / unit, high: box.high / unit, shapes, unit }, '', (path, { d, colour, light }) => {
            path.setAttribute('d', d);
            path.setAttribute('fill', colour);
            if (light) path.setAttribute('opacity', light.toFixed(2));
        });
    const inside = radius - thick * RAINBOW.length;
    const high = clamp(thick, BOW.small, FONT.rainbow);
    const cell = { wide: high * COLUMN, high };
    const bands = () =>
        RAINBOW.map((colour, band) => {
            const text = document.createElement('div');
            text.style.color = colour;
            const isIn: Shape = (x, y) => {
                const out = (Math.hypot(x - radius, y - radius) - inside) / thick;
                return out >= band && out < band + 1;
            };
            text.textContent = inCharacters(isIn, box.wide, box.high, cell);
            return text;
        });
    const element = put(sky, 'sky-rainbow', across, 100);
    element.append(
        ...{
            ascii: bands,
            pixel: () => {
                const round = Math.round(radius / BOW.pixel);
                return [bow(pixels.rainbow(round, thick / BOW.pixel), radius / round)];
            },
            facets: () => [bow(facets.rainbow(random, radius, thick))]
        }[look.style]()
    );
    Object.assign(element.style, {
        width: `${box.wide.toFixed(1)}px`,
        height: `${box.high.toFixed(1)}px`,
        fontSize: `${high.toFixed(1)}px`,
        opacity: look.clear.toFixed(2),
        translate: `-50% ${(-100 * (1 - within(random, BOW.sunk))).toFixed(0)}%`
    });
}

/** A shooting star's flight on this screen, drawn within `MOTION.meteor`: either way, `left` when to the left, the
 * start mirrored to the side it leaves; where its tail's end starts, as `put` takes it; how long it waits and flies,
 * seconds; how far it goes, as a CSS `translate`; its slant to match, in degrees. */
export function meteorFlight(
    random: Random,
    screen: Screen
): { left: boolean; across: number; top: number; wait: number; took: number; translate: string; rotate: number } {
    const { across, top, wait, took, length, slant } = MOTION.meteor;
    // Rightward at a draw of a half and above, as it always flew
    const way = random() < 0.5 ? -1 : 1;
    const start = within(random, across[screen]);
    const along = within(random, length[screen]);
    const down = within(random, slant);
    return {
        left: way < 0,
        across: way > 0 ? start : 1 - start,
        top: within(random, top),
        wait: within(random, wait),
        took: within(random, took),
        translate: `${(way * along).toFixed(2)}rem ${down.toFixed(2)}rem`,
        rotate: (way * Math.atan2(down, along) * 180) / Math.PI
    };
}

/** Paints a shooting star, once across the sky: drawn flying right, turned over to fly left. */
function paintMeteor(sky: HTMLElement, look: Look, screen: Screen, random: Random): Animation {
    const { left, across, top, wait, took, translate, rotate } = meteorFlight(random, screen);
    const art = inStyle(look, {
        ascii: () => meteorText(random),
        pixel: () => motifArt(pixels.meteor(random, look.size)),
        facets: () => motifFacets(facets.meteor(random, look.size))
    });
    const meteor = show(sky, 'meteor', look, [across, top], art);
    meteor.style.rotate = `${rotate.toFixed(1)}deg`;
    if (left) meteor.style.scale = '-1 1';
    return meteor.animate(
        [
            { translate: '0 0', opacity: 0 },
            { opacity: look.clear, offset: 0.2 },
            { translate, opacity: 0 }
        ],
        { duration: took * 1000, delay: wait * 1000, fill: 'both' }
    );
}

/** Paints the sky; the animations of its pieces, every one to cancel once under the water. */
export function paintSky(sky: HTMLElement, plan: SkyPlan, screen: Screen): Animation[] {
    const { random } = Math;
    // The stars first: the moon and the clouds hide those behind them
    const moving = plan.stars.flatMap((star) =>
        putStar(sky, star, percent(star.across), percent((1 - star.up) * STARS_OVER), random)
    );
    paintBody(sky, plan, random);
    const drift = (piece: SkyPiece, kind: 'cloud' | 'bird', art: Drawing, climb = 0) =>
        show(sky, kind, piece, [piece.across, skyTop(piece.up)], art).animate(
            [{ translate: '0 0' }, { translate: `${piece.drift.toFixed(1)}px ${climb.toFixed(1)}px` }],
            { duration: MOTION.drift * 1000, fill: 'forwards' }
        );
    for (const cloud of plan.clouds) {
        const shape = () => drawCloud(random, cloud.bumps, cloud.size);
        const art = inStyle(cloud, {
            ascii: () => cloudText(random, cloud.bumps),
            pixel: () => motifArt(pixels.cloud(shape())),
            facets: () => motifFacets(facets.cloud(random, shape()))
        });
        moving.push(drift(cloud, 'cloud', art));
    }
    for (const bird of plan.birds) {
        const shape = () => drawBird(random, bird.size);
        const art = inStyle(bird, {
            ascii: () => birdText(random),
            pixel: () => motifArt(pixels.bird(shape())),
            facets: () => motifFacets(facets.bird(shape()))
        });
        moving.push(drift(bird, 'bird', art, within(random, MOTION.climb)));
    }
    if (plan.fall) moving.push(...paintFall(sky, plan.fall, random));
    if (plan.rare?.kind === 'rainbow') paintRainbow(sky, plan.rare, 1 - plan.body.across, random);
    if (plan.rare?.kind === 'shooting-star') moving.push(paintMeteor(sky, plan.rare, screen, random));
    return moving;
}
