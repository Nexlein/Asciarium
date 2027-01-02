// The plankton that glows, in the page (docs/adr/0086-the-water-is-alive.md): each spark (src/tank/world/plankton.ts)
// in characters, in pixels or in low poly by the visit's mix, over a halo of its hue; it lights, drifts and fades by a
// Web Animation, and is gone. In a dark theme alone: by day the water is too bright for it.
import { THEME_EVENT } from '../../../ui/themes.ts';
import { OVERHANG } from '../../screen/bounds.ts';
import * as facetMotifs from '../../low-poly/motifs.ts';
import { motifFacets } from '../../low-poly/svg.ts';
import * as motifs from '../../pixel-art/motifs.ts';
import { motifArt } from '../../pixel-art/svg.ts';
import { device } from '../../screen/screen.ts';
import { drawUpTo, within } from '../../world/chance.ts';
import { GLYPHS, glyph } from '../../world/glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../../world/mix.ts';
import type { Mix, MotifStyle } from '../../world/mix.ts';
import { drawGlow, sparksAlong, sparksRound } from '../../world/plankton.ts';
import type { Spark } from '../../world/plankton.ts';
import { clamp } from '../../world/geometry.ts';
import type { Box } from '../../world/sim.ts';

/** How many sparks glow at once, at most: past it, the oldest goes out as a new one lights. */
const MOST = { wide: 80, phone: 45 } as const;
/** Still for this long, in milliseconds, what stirs the water starts a new way. */
const STOPPED = 250;
/** How large a spark's star is, in pixels of its drawing, from its middle to its tips, none for a point; and in low
 * poly, in pixels. */
const STAR = { arms: 2, radius: [1.8, 4.4] } as const;

const DRAWINGS: Record<MotifStyle, () => SVGSVGElement | string> = {
    ascii: () => glyph(Math.random, GLYPHS.spark),
    pixel: () => motifArt(motifs.star(Math.random, drawUpTo(Math.random, STAR.arms))),
    facets: () => motifFacets(facetMotifs.star(Math.random, within(Math.random, STAR.radius)))
};

/** Whether the page's theme is a dark one, now. */
const isDark = () => getComputedStyle(document.documentElement).colorScheme === 'dark';

export interface Plankton {
    /** `by` moves through the water here, in the tank's pixels: sparks light along its way since the last time. */
    stir(by: object, x: number, y: number): void;
    /** The water is pressed here: sparks light all round. */
    press(x: number, y: number): void;
    /** Puts every spark out. */
    clear(): void;
}

/** The water it glows in: how far its plane has drifted, in pixels, how far down the bar comes over it, where the words
 * are, and the visit's mix of styles. */
interface Night {
    shift: () => { x: number; y: number };
    size: { top: number };
    words: () => Box | undefined;
    mix: Mix;
}

/** The plankton in `plane`, but for behind the words and the bar's. */
export function createPlankton(plane: HTMLElement, { shift, size: tank, words, mix }: Night): Plankton {
    const random = Math.random;
    const glow = drawGlow(random);
    const lit = new Set<HTMLElement>();
    const ways = new WeakMap<object, { x: number; y: number; until: number; at: number }>();
    let isNight = isDark();

    /** Whether what glows so far round there shows behind the words. */
    const isBehindWords = ({ x, y }: Spark['from'], round: number) => {
        const box = words();
        if (!box) return false;
        const [offX, offY] = [
            x - clamp(x, box.left, box.left + box.width),
            y - clamp(y, box.top, box.top + box.height)
        ];
        return Math.hypot(offX, offY) < round;
    };

    const putOut = (element: HTMLElement) => {
        element.remove();
        lit.delete(element);
    };

    const light = ({ from, to, hue, size, halo, clear, wait, lasts, peak }: Spark) => {
        const round = (halo * size) / 2;
        if (Math.min(from.y, to.y) - round < tank.top) return;
        if (isBehindWords(from, round) || isBehindWords(to, round)) return;
        const [oldest] = lit;
        if (oldest && lit.size >= MOST[device()]) putOut(oldest);
        const element = document.createElement('span');
        element.className = 'spark';
        element.style.setProperty('--hue', hue.toFixed(0));
        element.style.setProperty('--halo', `${halo.toFixed(0)}px`);
        element.append(DRAWINGS[styleOf(mix, random, MOTIF_STYLES)]());
        plane.append(element);
        lit.add(element);
        const { x, y } = shift();
        const at = (place: Spark['from'], scale: number) =>
            `translate(${(place.x - x + OVERHANG).toFixed(1)}px, ${(place.y - y + OVERHANG).toFixed(1)}px) scale(${scale.toFixed(2)})`;
        element.animate(
            [
                { transform: at(from, size / 3), opacity: 0 },
                { transform: at(from, size), opacity: clear, offset: peak },
                { transform: at(to, size / 2), opacity: 0 }
            ],
            { delay: wait * 1000, duration: lasts * 1000, easing: 'ease-out', fill: 'backwards' }
        ).onfinish = () => putOut(element);
    };

    const putAllOut = () => lit.forEach(putOut);
    window.addEventListener(THEME_EVENT, () => {
        isNight = isDark();
        if (!isNight) putAllOut();
    });

    return {
        stir(by, x, y) {
            if (!isNight) return;
            const now = performance.now();
            const last = ways.get(by);
            const isOnItsWay = last && now - last.at < STOPPED;
            const { sparks, until } = isOnItsWay
                ? sparksAlong(random, glow, last, { x, y }, last.until)
                : { sparks: [], until: 0 };
            ways.set(by, { x, y, until, at: now });
            for (const spark of sparks) light(spark);
        },
        press(x, y) {
            if (isNight) for (const spark of sparksRound(random, glow, { x, y })) light(spark);
        },
        clear: putAllOut
    };
}
