// The decor (docs/adr/0018-tank-engine.md): the far and front stalks, the rays and the surface are HTML in index.html,
// still without JavaScript. With it, each visit draws their looks anew
// (docs/adr/0030-the-decor-is-generated-from-rules.md) and sets them moving by Web Animations with concrete keyframes,
// which the compositor runs (CSS keyframes that read var() ran on the main thread). The floor is the seabed's, which
// moves its own (src/tank/seabed/). The marine snow is made here: it is motion only. Reduced motion leaves the decor
// still as drawn; the pause holds every animation where it is.
import { motionPaused, prefersReducedMotion } from '../../ui/motion.ts';
import { OVERHANG } from '../bounds.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import * as motifs from '../pixel-art/motifs.ts';
import { motifArt } from '../pixel-art/svg.ts';
import { screen } from '../screen.ts';
import { stalk, turns } from '../seabed/pieces.ts';
import { between } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';

/** Snow specks on a wide screen and on a phone; a third of them in front, big and out of focus. */
const SNOW = { wide: 26, phone: 12 } as const;

/** What each visit draws the decor's looks from. Stalks: how many rows high, and where they stand: the far ones each
 * in its part of the width, in percent, the near ones each this many pixels in from its side. Rays: the first `first`
 * percent in, each next `gap` further, as the page places them (src/styles/tank/water.css), up to `stray` percent off
 * its place, slanted and as wide as drawn. The surface: one length of
 * its wave, in characters, which it drifts by (`startStill`). */
const DRAWN = {
    far: {
        rows: { least: 9, most: 16 },
        within: [
            { least: 8, most: 42 },
            { least: 58, most: 92 }
        ]
    },
    front: { rows: { least: 8, most: 13 }, inset: { least: 8, most: 70 } },
    ray: { first: 10, gap: 17, stray: 5, slant: { least: 8, most: 20 }, width: { least: 160, most: 260 } },
    wave: 28
} as const;

/** One length of the surface's wave: runs of one to three `~`, now and then another ripple on its own, a space or two
 * between them. */
export function wave(random: Random): string {
    let drawn = '';
    while (drawn.length < DRAWN.wave) {
        const run = random() < 0.75 ? '~'.repeat(1 + Math.floor(random() * 3)) : glyph(random, GLYPHS.wave);
        drawn += run + ' '.repeat(1 + Math.floor(random() * 2));
    }
    return drawn.slice(0, DRAWN.wave - 1) + ' ';
}

/** Draws the decor's looks over the page's own: each stalk's height, turns and place, each ray's place, slant and
 * width, the surface's wave. */
function dress(tank: HTMLElement, random: Random): void {
    const range = ({ least, most }: { least: number; most: number }) => between(random, least, most);
    [...tank.querySelectorAll('.kelp-far')]
        .filter((kelp) => kelp instanceof HTMLElement)
        .forEach((kelp, i) => {
            kelp.textContent = stalk(Math.round(range(DRAWN.far.rows)), turns(random));
            kelp.style.left = `${range(DRAWN.far.within[i % DRAWN.far.within.length]!).toFixed(1)}%`;
        });
    [...tank.querySelectorAll('.kelp-front')]
        .filter((kelp) => kelp instanceof HTMLElement)
        .forEach((kelp, i) => {
            kelp.textContent = stalk(Math.round(range(DRAWN.front.rows)), turns(random));
            const inset = range(DRAWN.front.inset).toFixed(0);
            // The first at the left side, the second at the right, its own width in from it
            kelp.style.left = i === 0 ? `${inset}px` : `calc(100% - ${inset}px - 1ch)`;
        });
    [...tank.querySelectorAll('.ray')]
        .filter((ray) => ray instanceof HTMLElement)
        .forEach((ray, i) => {
            const { first, gap, stray } = DRAWN.ray;
            ray.style.left = `${(first + gap * i + between(random, -stray, stray)).toFixed(1)}%`;
            ray.style.rotate = `${range(DRAWN.ray.slant).toFixed(1)}deg`;
            ray.style.width = `${range(DRAWN.ray.width).toFixed(0)}px`;
        });
    const surface = tank.querySelector('.tank-wave');
    if (surface?.textContent)
        surface.textContent = wave(random).repeat(Math.round(surface.textContent.length / DRAWN.wave));
}

/** An endless animation, started paused while the visitor holds animations paused: the seabed's life runs on it too
 * (src/tank/seabed/life.ts). */
export function endless(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation {
    const animation = element.animate(keyframes, { iterations: Infinity, ...options });
    if (motionPaused()) animation.pause();
    return animation;
}

export interface Decor {
    /** The tank's new size: the snow falls all the way down, across the whole width. */
    resize(width: number, height: number): void;
    /** Follows the pause and reduced motion: call it when either changes. */
    sync(): void;
}

export function startDecor(tank: HTMLElement, pixelShare: number): Decor {
    let width = tank.clientWidth;
    let height = tank.clientHeight;
    let still: Animation[] = [];
    let snow: { element: HTMLElement; animation: Animation }[] = [];

    const startStill = () => {
        // Kelp leans from its foot, each stalk at its own pace
        for (const kelp of tank.querySelectorAll('.kelp')) {
            const lean = between(Math.random, 5, 10);
            still.push(
                endless(kelp, [{ transform: `skewX(${-lean}deg)` }, { transform: `skewX(${lean}deg)` }], {
                    duration: 5700,
                    delay: -between(Math.random, 0, 11_400),
                    direction: 'alternate',
                    easing: 'ease-in-out'
                })
            );
        }
        for (const ray of tank.querySelectorAll('.ray')) {
            still.push(
                endless(
                    ray,
                    [
                        { transform: 'rotate(-4deg)', opacity: 0.35 },
                        { transform: 'rotate(4deg)', opacity: 0.9 }
                    ],
                    {
                        duration: between(Math.random, 14_000, 24_000),
                        delay: -between(Math.random, 0, 20_000),
                        direction: 'alternate',
                        easing: 'ease-in-out'
                    }
                )
            );
        }
        // The surface drifts by one length of its wave, then starts again
        const surface = tank.querySelector('.tank-wave');
        if (surface)
            still.push(
                endless(surface, [{ transform: 'translateX(0)' }, { transform: `translateX(-${DRAWN.wave}ch)` }], {
                    duration: 30_000
                })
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
        const count = SNOW[screen()];
        for (let i = 0; i < count; i++) {
            const near = i % 3 === 0;
            const element = document.createElement('span');
            element.className = 'snow';
            // Near, a round speck; further, any speck, in characters or now and then in pixels, by the visit's share
            if (!near && Math.random() < pixelShare) element.append(motifArt(motifs.speck(Math.random)));
            else element.textContent = glyph(Math.random, near ? GLYPHS.bead : GLYPHS.speck);
            (near ? front : mid).append(element);
            // Across the tank's width, in its plane, which overhangs the tank
            const x = OVERHANG + between(Math.random, 0, width);
            // Pixels per second: the near specks fall faster
            const duration =
                ((height + 60) / (near ? between(Math.random, 9, 14) : between(Math.random, 5, 10))) * 1000;
            const animation = endless(
                element,
                [
                    { transform: `translate(${x.toFixed(0)}px, -30px)` },
                    { transform: `translate(${(x + between(Math.random, -20, 20)).toFixed(0)}px, ${height + 60}px)` }
                ],
                { duration, delay: -between(Math.random, 0, duration) }
            );
            snow.push({ element, animation });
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
        const paused = motionPaused();
        for (const running of [...still, ...snow.map((speck) => speck.animation)])
            if (paused) running.pause();
            else running.play();
    };

    dress(tank, Math.random);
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
        sync
    };
}
