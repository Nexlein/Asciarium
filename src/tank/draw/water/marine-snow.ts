// The marine snow (docs/adr/0018-tank-engine.md): specks that sink through the water, most of them far, some close by
// and out of focus, each falling its own way by Web Animations the compositor runs. Made here, not in index.html: it is
// motion only.
import { endless } from '../../../ui/motion.ts';
import { OVERHANG } from '../../screen/bounds.ts';
import { GLYPHS, glyph } from '../../world/glyphs.ts';
import * as motifs from '../../pixel-art/motifs.ts';
import { motifArt } from '../../pixel-art/svg.ts';
import { screen } from '../../screen/screen.ts';
import { between, drawCount, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { styleOf } from '../../world/mix.ts';
import type { Mix } from '../../world/mix.ts';
import type { Falling } from './current-view.ts';

/** How many specks fall, on a wide screen and on a phone, drawn once a visit, so a resize keeps them; and the share of
 * them in front, big and out of focus, drawn once too. */
const COUNT = { wide: [22, 30], phone: [9, 15] } as const;
const CLOSE = [0.2, 0.45] as const;

/** How a speck falls, drawn for each: at `near` or `far` pixels a second, from `above` pixels over the tank to `below`
 * pixels under it, drifting across by `drift` pixels, `size` times as large as usual and as clear as `clear`. */
const MOTION = {
    near: [9, 14],
    far: [5, 10],
    above: 30,
    below: 60,
    drift: [-20, 20],
    size: [0.75, 1.3],
    clear: [0.55, 1]
} as const;

/** A speck's fall down a tank `height` pixels high, drawn within MOTION: how long it takes, in milliseconds, how
 * far it drifts across, in pixels, how large it is, times its usual size, and how clear. */
export function fallOf(
    random: Random,
    near: boolean,
    height: number
): Record<'duration' | 'drift' | 'size' | 'clear', number> {
    return {
        duration: ((height + MOTION.below) / within(random, near ? MOTION.near : MOTION.far)) * 1000,
        drift: within(random, MOTION.drift),
        size: within(random, MOTION.size),
        clear: within(random, MOTION.clear)
    };
}

/** The snow of a tank this size: its specks falling now, each with its animation; and how it starts, and stops. */
export interface MarineSnow {
    specks(): readonly (Falling & { animation: Animation })[];
    start(width: number, height: number): void;
    stop(): void;
}

export function createMarineSnow(tank: HTMLElement, mix: Mix): MarineSnow {
    let specks: (Falling & { animation: Animation })[] = [];
    const counts = { wide: drawCount(Math.random, COUNT.wide), phone: drawCount(Math.random, COUNT.phone) };
    const close = within(Math.random, CLOSE);

    const stop = () => {
        for (const { element, animation } of specks) {
            animation.cancel();
            element.remove();
        }
        specks = [];
    };

    const start = (width: number, height: number) => {
        const mid = tank.querySelector('.plane-mid');
        const front = tank.querySelector('.plane-front');
        if (!mid || !front) return;
        const count = counts[screen()];
        const { above, below } = MOTION;
        for (let i = 0; i < count; i++) {
            const near = Math.random() < close;
            const element = document.createElement('span');
            element.className = 'snow';
            // Near, a round speck, in characters alone: so blurred, its style would not show; further, any speck, in
            // characters or now and then in pixels, by the visit's share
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
            specks.push({ element, x: x - OVERHANG, animation });
        }
    };
    return { specks: () => specks, start, stop };
}
