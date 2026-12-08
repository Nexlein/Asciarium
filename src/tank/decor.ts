// The decor's motion (docs/adr/0018-tank-engine.md): the stalks, tentacles, rays and surface are HTML in index.html,
// still without JavaScript; this sets them moving by Web Animations with concrete keyframes, which the compositor runs
// (CSS keyframes that read var() ran on the main thread). The marine snow is made here: it is motion only. Reduced
// motion leaves the decor as the HTML draws it; the pause holds every animation where it is.
import { motionPaused, prefersReducedMotion } from '../ui/motion.ts';
import { OVERHANG } from './render.ts';
import { screen } from './screen.ts';
import { between } from './sim.ts';

/** The surface's height, in pixels from the tank's top (.tank-surface in src/styles/tank.css): bubbles pop under it,
 * and the light keeps off it. */
export const SURFACE = 26;
/** Snow specks on a wide screen and on a phone; a third of them in front, big and out of focus. */
const SNOW = { wide: 26, phone: 12 } as const;

/** An endless animation, started paused while the visitor holds animations paused. */
function endless(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation {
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

export function startDecor(tank: HTMLElement): Decor {
    let width = tank.clientWidth;
    let height = tank.clientHeight;
    let still: Animation[] = [];
    let snow: { element: HTMLElement; animation: Animation }[] = [];

    const startStill = () => {
        // Kelp leans from its foot, each stalk at its own pace
        for (const stalk of tank.querySelectorAll('.kelp')) {
            const lean = between(Math.random, 5, 10);
            still.push(
                endless(stalk, [{ transform: `skewX(${-lean}deg)` }, { transform: `skewX(${lean}deg)` }], {
                    duration: 5700,
                    delay: -between(Math.random, 0, 11_400),
                    direction: 'alternate',
                    easing: 'ease-in-out'
                })
            );
        }
        // Tentacles sway from their foot, a wave running along each anemone
        for (const anemone of tank.querySelectorAll('.anemone')) {
            const phase = between(Math.random, 0, 7000);
            anemone.querySelectorAll('.tentacle').forEach((tentacle, i) => {
                still.push(
                    endless(tentacle, [{ transform: 'rotate(-9deg)' }, { transform: 'rotate(9deg)' }], {
                        duration: 3500,
                        delay: -(phase + i * 670),
                        direction: 'alternate',
                        easing: 'ease-in-out'
                    })
                );
            });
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
        // The surface drifts by one length of its wave (28 characters), then starts again
        const wave = tank.querySelector('.tank-wave');
        if (wave)
            still.push(
                endless(wave, [{ transform: 'translateX(0)' }, { transform: 'translateX(-28ch)' }], {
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
            element.textContent = near ? '•' : '·';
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
