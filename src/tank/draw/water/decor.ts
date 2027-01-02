// The decor (docs/adr/0018-tank-engine.md): the far and front stalks, the rays and the surface are HTML in index.html,
// still without JavaScript. With it, each visit draws their looks anew
// (docs/adr/0030-the-decor-is-generated-from-rules.md) and sets them moving by Web Animations with concrete keyframes,
// which the compositor runs (CSS keyframes that read var() ran on the main thread). The floor is the seabed's, which
// moves its own (src/tank/seabed/). The marine snow is made here: it is motion only. Reduced motion leaves the decor
// still as drawn; the pause holds every animation where it is.
import { endless, holdAll, motionPaused, prefersReducedMotion } from '../../../ui/motion.ts';
import { OVERHANG } from '../../screen/bounds.ts';
import { GLYPHS, glyph } from '../../world/glyphs.ts';
import * as motifs from '../../pixel-art/motifs.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import { motifArt } from '../../pixel-art/svg.ts';
import { screen } from '../../screen/screen.ts';
import { GRID } from '../../seabed/grid.ts';
import { art } from '../../seabed/elements.ts';
import type { Leaning } from '../../seabed/drawn.ts';
import { dress as dressed, sizeOf } from '../../seabed/looks.ts';
import * as landscape from '../../seabed/low-poly/landscape.ts';
import { stalk, turns } from '../../seabed/pieces.ts';
import * as pixelLandscape from '../../seabed/relief/landscape.ts';
import { between, drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { MOTIF_STYLES, styleOf } from '../../world/mix.ts';
import type { Mix } from '../../world/mix.ts';
import type { Falling } from './current-view.ts';
import { waterLine } from './sea-view.ts';

/** How many snow specks fall, on a wide screen and on a phone, drawn once a visit, so a resize keeps them; a third of
 * them in front, big and out of focus. */
const SNOW = { wide: [22, 30], phone: [9, 15] } as const;

/** What each visit draws the decor's looks from. Stalks: how many rows high, and where they stand: the far ones each
 * in its part of the width, in percent, the near ones each this many pixels in from its side; how many times as
 * large as the seabed's they come drawn, as their characters do. Rays: the first `first` percent in, each next
 * `gap` further, as the page places them (src/styles/tank/water.css), up to `stray` percent off its place, slanted
 * and as wide as drawn; on half of the visits, all of them mirrored. The surface: one length of its wave, in
 * characters, which it drifts by (`startStill`), and how many times it comes, past the widest screen; how large they
 * are, in pixels, as its font is; a run of `~` is drawn at `runs` of the draws, else a ripple on its own, and a gap
 * of spaces after each, as long as drawn. */
export const DRAWN = {
    far: {
        rows: [9, 16],
        within: [
            [8, 42],
            [58, 92]
        ],
        scale: 1.08
    },
    front: { rows: [8, 13], inset: [8, 70], scale: 2.6 },
    ray: { first: 10, gap: 17, stray: 5, slant: [8, 20], width: [160, 260] },
    wave: { length: 77, times: 9, size: 15, runs: 0.75, run: [1, 3], gap: [1, 2] }
} as const;

/** How the decor moves, drawn for each piece as it starts: kelp leans and rays swing either way by `swing` degrees,
 * a ray from dim to bright, each over its own `period` each way, in milliseconds, from anywhere in its round trip;
 * the surface drifts its wave's length in `period`, either way. Snow falls at `near` or `far` pixels a second, from
 * `above` pixels over the tank to `below` pixels under it, and drifts across by `drift` pixels, each speck `size`
 * times as large as usual and as clear as `clear`. */
const MOTION = {
    kelp: { swing: [5, 10], period: [4500, 6900] },
    ray: { swing: [3, 5], dim: 0.35, bright: 0.9, period: [14_000, 24_000] },
    surface: { period: [60_000, 105_000] },
    snow: { near: [9, 14], far: [5, 10], above: 30, below: 60, drift: [-20, 20], size: [0.75, 1.3], clear: [0.55, 1] }
} as const;

/** A swaying piece's motion, drawn within MOTION: how far it leans or swings either way, in degrees, how long each
 * way takes, in milliseconds, and its start, anywhere in its round trip (a delay of none down to two ways). */
export function swayOf(random: Random, kind: 'kelp' | 'ray'): { angle: number; duration: number; delay: number } {
    const { swing, period } = MOTION[kind];
    const angle = within(random, swing);
    const duration = within(random, period);
    return { angle, duration, delay: -between(random, 0, 2 * duration) };
}

/** A snow speck's fall down a tank `height` pixels high, drawn within MOTION: how long it takes, in milliseconds, how
 * far it drifts across, in pixels, how large it is, times its usual size, and how clear. */
export function fallOf(
    random: Random,
    near: boolean,
    height: number
): Record<'duration' | 'drift' | 'size' | 'clear', number> {
    const { snow } = MOTION;
    return {
        duration: ((height + snow.below) / within(random, near ? snow.near : snow.far)) * 1000,
        drift: within(random, snow.drift),
        size: within(random, snow.size),
        clear: within(random, snow.clear)
    };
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

/** Draws the decor's looks over the page's own: each stalk's style, height, turns and place, each ray's place, slant
 * and width, the surface's wave. */
function dress(tank: HTMLElement, random: Random, mix: Mix): void {
    [...tank.querySelectorAll('.kelp-far')]
        .filter((kelp) => kelp instanceof HTMLElement)
        .forEach((kelp, i) => {
            drawStalk(kelp, random, mix, drawCount(random, DRAWN.far.rows), DRAWN.far.scale);
            kelp.style.left = `${within(random, DRAWN.far.within[i % DRAWN.far.within.length]!).toFixed(1)}%`;
        });
    [...tank.querySelectorAll('.kelp-front')]
        .filter((kelp) => kelp instanceof HTMLElement)
        .forEach((kelp, i) => {
            drawStalk(kelp, random, mix, drawCount(random, DRAWN.front.rows), DRAWN.front.scale);
            const inset = within(random, DRAWN.front.inset).toFixed(0);
            // The first at the left side, the second at the right, its own width in from it
            kelp.style.left = i === 0 ? `${inset}px` : `calc(100% - ${inset}px - 1ch)`;
        });
    const isMirrored = random() < 0.5;
    [...tank.querySelectorAll('.ray')]
        .filter((ray) => ray instanceof HTMLElement)
        .forEach((ray, i) => {
            const { first, gap, stray } = DRAWN.ray;
            const inset = `${(first + gap * i + between(random, -stray, stray)).toFixed(1)}%`;
            Object.assign(ray.style, isMirrored ? { left: 'auto', right: inset } : { left: inset });
            ray.style.rotate = `${(within(random, DRAWN.ray.slant) * (isMirrored ? -1 : 1)).toFixed(1)}deg`;
            ray.style.width = `${within(random, DRAWN.ray.width).toFixed(0)}px`;
        });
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
    let snow: (Falling & { animation: Animation })[] = [];
    const stalks = [...tank.querySelectorAll('.kelp-far, .kelp-front')].filter((kelp) => kelp instanceof HTMLElement);
    const snowCount = { wide: drawCount(Math.random, SNOW.wide), phone: drawCount(Math.random, SNOW.phone) };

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
        const { dim, bright } = MOTION.ray;
        for (const ray of tank.querySelectorAll('.ray')) {
            const { angle, duration, delay } = swayOf(Math.random, 'ray');
            still.push(
                endless(
                    ray,
                    [
                        { transform: `rotate(${(-angle).toFixed(1)}deg)`, opacity: dim },
                        { transform: `rotate(${angle.toFixed(1)}deg)`, opacity: bright }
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

    const stopSnow = () => {
        for (const { element, animation } of snow) {
            animation.cancel();
            element.remove();
        }
        snow = [];
    };

    const startSnow = () => {
        const mid = tank.querySelector('.plane-mid');
        const front = tank.querySelector('.plane-front');
        if (!mid || !front) return;
        const count = snowCount[screen()];
        const { above, below } = MOTION.snow;
        for (let i = 0; i < count; i++) {
            const near = i % 3 === 0;
            const element = document.createElement('span');
            element.className = 'snow';
            // Near, a round speck; further, any speck, in characters or now and then in pixels, by the visit's share
            if (!near && styleOf(mix, Math.random, ['ascii', 'pixel']) === 'pixel')
                element.append(motifArt(motifs.speck(Math.random)));
            else element.textContent = glyph(Math.random, near ? GLYPHS.bead : GLYPHS.speck);
            (near ? front : mid).append(element);
            // Across the tank's width, in its plane, which overhangs the tank
            const x = OVERHANG + between(Math.random, 0, width);
            // The near specks fall faster
            const { duration, drift, size, clear } = fallOf(Math.random, near, height);
            const large = `scale(${size.toFixed(2)})`;
            element.style.opacity = clear.toFixed(2);
            const animation = endless(
                element,
                [
                    { transform: `translate(${x.toFixed(0)}px, -${above}px) ${large}` },
                    { transform: `translate(${(x + drift).toFixed(0)}px, ${height + below}px) ${large}` }
                ],
                { duration, delay: -between(Math.random, 0, duration) }
            );
            snow.push({ element, x: x - OVERHANG, animation });
        }
    };

    const stopAll = () => {
        for (const animation of still) animation.cancel();
        still = [];
        stopSnow();
    };

    const sync = () => {
        if (prefersReducedMotion()) return stopAll();
        if (still.length === 0) {
            startStill();
            startSnow();
        }
        holdAll([...still, ...snow.map(({ animation }) => animation)], motionPaused());
    };

    dress(tank, Math.random, mix);
    sync();
    return {
        resize(nextWidth, nextHeight) {
            if (nextWidth === width && nextHeight === height) return;
            width = nextWidth;
            height = nextHeight;
            if (still.length === 0) return;
            stopSnow();
            startSnow();
        },
        sync,
        leaning: () => stalks.map((kelp) => ({ elements: [kelp], kind: 'kelp', x: kelp.offsetLeft - OVERHANG })),
        falling: () => snow
    };
}
