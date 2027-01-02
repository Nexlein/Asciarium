// The decor (docs/adr/0018-tank-engine.md): the far and front stalks, the rays and the surface are HTML in index.html,
// still without JavaScript. With it, each visit draws their looks anew
// (docs/adr/0030-the-decor-is-generated-from-rules.md) and sets them moving by Web Animations with concrete keyframes,
// which the compositor runs (CSS keyframes that read var() ran on the main thread). The floor is the seabed's, which
// moves its own (src/tank/seabed/). Reduced motion leaves the decor still as drawn, and no marine snow
// (marine-snow.ts); the pause holds every animation where it is.
import { endless, holdAll, motionPaused, prefersReducedMotion } from '../../../ui/motion.ts';
import { OVERHANG } from '../../screen/bounds.ts';
import { GLYPHS, glyph } from '../../world/glyphs.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import { GRID } from '../../seabed/grid.ts';
import { art } from '../../seabed/elements.ts';
import type { Leaning } from '../../seabed/drawn.ts';
import { dress as dressed, sizeOf } from '../../seabed/looks.ts';
import * as landscape from '../../seabed/low-poly/landscape.ts';
import { stalk, turns } from '../../seabed/pieces.ts';
import * as pixelLandscape from '../../seabed/relief/landscape.ts';
import { between, drawCount, drawSome, within } from '../../world/chance.ts';
import type { Random, Range } from '../../world/chance.ts';
import { MOTIF_STYLES, styleOf } from '../../world/mix.ts';
import type { Mix } from '../../world/mix.ts';
import type { Falling } from './current-view.ts';
import { createMarineSnow } from './marine-snow.ts';
import { waterLine } from './sea-view.ts';

/** What each visit draws the decor's looks from. Stalks: how many of the page's it keeps, which ones by chance; how
 * many rows high, and where they stand: the far ones each in its part of the width, in percent, the near ones each this
 * many pixels in from its side; how many times as large as the seabed's they come drawn, as their characters do. Rays:
 * how many of the page's a wide screen keeps, and a phone of those; the first `first` percent in, each next `gap`
 * further, as the page places them (src/styles/tank/water.css), up to `stray` percent off its place, slanted and as
 * wide as drawn; on half of the visits, all of them mirrored. The surface: one length of its wave, in characters, which
 * it drifts by (`startStill`), and how many times it comes, past the widest screen; how large they are, in pixels, as
 * its font is; a run of `~` is drawn at `runs` of the draws, else a ripple on its own, and a gap of spaces after each,
 * as long as drawn. */
export const DRAWN = {
    far: {
        count: [1, 2],
        rows: [9, 16],
        within: [
            [8, 42],
            [58, 92]
        ],
        scale: 1.08
    },
    front: { count: [1, 2], rows: [8, 13], inset: [8, 70], scale: 2.6 },
    ray: {
        count: { wide: [3, 5], phone: [1, 2] },
        first: 10,
        gap: 17,
        stray: 5,
        slant: [8, 20],
        width: [160, 260],
        bright: [0.7, 0.9]
    },
    wave: { length: 77, times: 9, size: 15, runs: 0.75, run: [1, 3], gap: [1, 2] }
} as const;

/** How the decor moves, drawn for each piece as it starts: kelp leans and rays swing either way by `swing` degrees, a
 * ray from dim to bright, its own too, each over its own `period` each way, in milliseconds, from anywhere in its round
 * trip; the surface drifts its wave's length in `period`, either way. */
const MOTION = {
    kelp: { swing: [5, 10], period: [4500, 6900] },
    ray: { swing: [3, 5], dim: [0.2, 0.45], period: [14_000, 24_000] },
    surface: { period: [60_000, 105_000] }
} as const;

/** A swaying piece's motion, drawn within MOTION: how far it leans or swings either way, in degrees, how long each
 * way takes, in milliseconds, and its start, anywhere in its round trip (a delay of none down to two ways). */
export function swayOf(random: Random, kind: 'kelp' | 'ray'): { angle: number; duration: number; delay: number } {
    const { swing, period } = MOTION[kind];
    const angle = within(random, swing);
    const duration = within(random, period);
    return { angle, duration, delay: -between(random, 0, 2 * duration) };
}

/** One length of the surface's wave: runs of one to three `~`, now and then another ripple on its own, a space or two
 * between them. */
export function wave(random: Random): string {
    const { length, runs, run, gap } = DRAWN.wave;
    let drawn = '';
    while (drawn.length < length) {
        drawn += random() < runs ? '~'.repeat(drawCount(random, run)) : glyph(random, GLYPHS.wave);
        drawn += ' '.repeat(drawCount(random, gap));
    }
    return drawn.slice(0, length - 1) + ' ';
}

/** Draws a stalk of kelp `rows` rows high in place of the page's own, in characters, in pixels or in low poly, as the
 * visit's mix has it: drawn, `scale` times as large as one on the seabed, its pixels each a whole number of the page's,
 * its foot in the middle of its characters' column. */
function drawStalk(kelp: HTMLElement, random: Random, mix: Mix, rows: number, scale: number): void {
    const style = styleOf(mix, random, MOTIF_STYLES);
    if (style === 'ascii') {
        kelp.textContent = stalk(rows, turns(random));
        return;
    }
    const times = style === 'pixel' ? Math.round(PIXEL * scale) / PIXEL : scale;
    const plant = (style === 'pixel' ? pixelLandscape : landscape).kelp(
        random,
        (rows * GRID.line * scale) / times,
        true
    );
    const drawn = art(dressed(plant, random));
    const { wide, high } = sizeOf(plant);
    drawn.setAttribute('width', (wide * times).toFixed(1));
    drawn.setAttribute('height', (high * times).toFixed(1));
    drawn.style.marginLeft = `calc((1ch - ${(wide * times).toFixed(1)}px) / 2)`;
    kelp.replaceChildren(drawn);
}

/** The pieces of the page's own that a visit keeps, as many as drawn within `count`, each with its `place` among them
 * all; the others leave the page. */
function keepSome(tank: HTMLElement, random: Random, kind: string, count: Range) {
    const all = [...tank.querySelectorAll(kind)]
        .filter((piece) => piece instanceof HTMLElement)
        .map((piece, place) => ({ piece, place }));
    const kept = drawSome(random, all, count);
    for (const entry of all) if (!kept.includes(entry)) entry.piece.remove();
    return kept;
}

/** Draws the stalks: which ones, and each one's style, height, turns and place. */
function dressStalks(tank: HTMLElement, random: Random, mix: Mix): void {
    const { far, front } = DRAWN;
    for (const { piece: kelp, place } of keepSome(tank, random, '.kelp-far', far.count)) {
        drawStalk(kelp, random, mix, drawCount(random, far.rows), far.scale);
        kelp.style.left = `${within(random, far.within[place % far.within.length]!).toFixed(1)}%`;
    }
    for (const { piece: kelp, place } of keepSome(tank, random, '.kelp-front', front.count)) {
        drawStalk(kelp, random, mix, drawCount(random, front.rows), front.scale);
        const inset = within(random, front.inset).toFixed(0);
        // The first at the left side, the second at the right, its own width in from it
        kelp.style.left = place === 0 ? `${inset}px` : `calc(100% - ${inset}px - 1ch)`;
    }
}

/** Draws the rays: which ones, which of them a phone shows, and each one's place, slant, width and brightness. */
function dressRays(tank: HTMLElement, random: Random): void {
    const { count, first, gap, stray, slant, width, bright } = DRAWN.ray;
    const isMirrored = random() < 0.5;
    const rays = keepSome(tank, random, '.ray', count.wide);
    const narrow = drawSome(random, rays, count.phone);
    for (const ray of rays) {
        const { style, classList } = ray.piece;
        classList.toggle('ray-wide', !narrow.includes(ray));
        const inset = `${(first + gap * ray.place + between(random, -stray, stray)).toFixed(1)}%`;
        Object.assign(style, isMirrored ? { left: 'auto', right: inset } : { left: inset });
        style.rotate = `${(within(random, slant) * (isMirrored ? -1 : 1)).toFixed(1)}deg`;
        style.width = `${within(random, width).toFixed(0)}px`;
        style.opacity = within(random, bright).toFixed(2);
    }
}

/** Draws the decor's looks over the page's own: the stalks, the rays, the surface's wave. */
function dress(tank: HTMLElement, random: Random, mix: Mix): void {
    dressStalks(tank, random, mix);
    dressRays(tank, random);
    const surface = tank.querySelector('.tank-wave');
    surface?.replaceChildren(
        ...waterLine(wave(random), styleOf(mix, random, MOTIF_STYLES), DRAWN.wave.size, DRAWN.wave.times)
    );
}

export interface Decor {
    /** The tank's new size: the snow falls all the way down, across the whole width. */
    resize(width: number, height: number): void;
    /** Follows the pause and reduced motion: call it when either changes. */
    sync(): void;
    /** The stalks, which lean in a current, and the snow, which it pushes. Reads where the stalks stand in the page. */
    leaning(): Leaning[];
    falling(): readonly Falling[];
}

export function startDecor(tank: HTMLElement, mix: Mix): Decor {
    let width = tank.clientWidth;
    let height = tank.clientHeight;
    let still: Animation[] = [];
    dress(tank, Math.random, mix);
    const stalks = [...tank.querySelectorAll('.kelp-far, .kelp-front')].filter((kelp) => kelp instanceof HTMLElement);
    const snow = createMarineSnow(tank, mix);

    const startStill = () => {
        // Kelp leans from its foot, each stalk at its own pace
        for (const kelp of stalks) {
            const { angle, duration, delay } = swayOf(Math.random, 'kelp');
            still.push(
                endless(kelp, [{ transform: `skewX(${-angle}deg)` }, { transform: `skewX(${angle}deg)` }], {
                    duration,
                    delay,
                    direction: 'alternate',
                    easing: 'ease-in-out'
                })
            );
        }
        for (const ray of tank.querySelectorAll<HTMLElement>('.ray')) {
            const dim = within(Math.random, MOTION.ray.dim).toFixed(2);
            const { angle, duration, delay } = swayOf(Math.random, 'ray');
            still.push(
                endless(
                    ray,
                    [
                        { transform: `rotate(${(-angle).toFixed(1)}deg)`, opacity: dim },
                        { transform: `rotate(${angle.toFixed(1)}deg)`, opacity: ray.style.opacity }
                    ],
                    { duration, delay, direction: 'alternate', easing: 'ease-in-out' }
                )
            );
        }
        // The surface drifts by one length of its wave, then starts again
        const surface = tank.querySelector('.tank-wave');
        if (surface)
            still.push(
                endless(
                    surface,
                    [{ transform: 'translateX(0)' }, { transform: `translateX(-${100 / DRAWN.wave.times}%)` }],
                    {
                        duration: within(Math.random, MOTION.surface.period),
                        direction: Math.random() < 0.5 ? 'reverse' : 'normal'
                    }
                )
            );
    };

    const stopAll = () => {
        for (const animation of still) animation.cancel();
        still = [];
        snow.stop();
    };

    const sync = () => {
        if (prefersReducedMotion()) return stopAll();
        if (still.length === 0) {
            startStill();
            snow.start(width, height);
        }
        holdAll([...still, ...snow.specks().map(({ animation }) => animation)], motionPaused());
    };

    sync();
    return {
        resize(nextWidth, nextHeight) {
            if (nextWidth === width && nextHeight === height) return;
            width = nextWidth;
            height = nextHeight;
            if (still.length === 0) return;
            snow.stop();
            snow.start(width, height);
        },
        sync,
        leaning: () => stalks.map((kelp) => ({ elements: [kelp], kind: 'kelp', x: kelp.offsetLeft - OVERHANG })),
        falling: () => snow.specks()
    };
}
