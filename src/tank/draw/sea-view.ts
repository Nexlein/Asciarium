// The water's lines (docs/adr/0084-the-whole-sky-in-three-styles.md), in characters, in pixels or in low poly: the
// arrival's sea seen from above, rows of waves with a glint under the sun or the moon
// (docs/adr/0036-the-page-arrives-from-above-the-water.md); and the drawing of a line of water, the tank's surface's
// too (decor.ts).
import { drawing } from '../pixel-art/svg.ts';
import { between, drawNear, drawOne, within } from '../world/chance.ts';
import type { MotifStyle } from '../world/mix.ts';
import type { Screen } from '../world/screen-kind.ts';
import { wavesPath } from '../world/sky-shapes.ts';
import type { SkyPlan } from '../world/sky.ts';
import { put } from './put.ts';
import type { Drawing } from './put.ts';

/** The sea seen from above: rows of waves, nearer and larger toward the camera. Their font size in pixels, farthest
 * and nearest, and how many rows a wide screen or a phone has, each starting a share of the screen past its left edge,
 * so its sway never shows its end; how the rows crowd toward the horizon (the power of their spacing) and how far down
 * the nearest stands, percent; how long a row is, in pixels at the least and as a share of the screen's width, past
 * its right edge on the widest; how many draws of its waves come again and again, in pixels or in low poly;
 * how faint the farthest row is and how much nearer ones gain; how wide the nearest row's letters spread, em; how far
 * and how fast a row sways, in pixels and seconds, and how much of it the visit's sea does (`swell`: nearly flat, or
 * all of it); the characters of a wave and of the glint under the sun or the moon. */
const SEA = {
    size: { far: 7, near: { wide: 23, phone: 19 } },
    rows: { wide: 14, phone: 10 },
    overhang: 0.1,
    crowd: 1.7,
    nearest: 92,
    length: { least: 2600, share: 1.4 },
    again: 36,
    faint: { far: 0.25, gain: 0.6 },
    spread: 0.25,
    sway: { far: 8, near: 38 },
    swell: [0.3, 1],
    swayFor: [1.6, 2.6],
    waves: ['~', '~', '-', '~ ', ' ', '~~', ' -', '  '],
    glint: ['=', '-', '~', '-', ' '],
    /** A glint's width in characters on the nearest row, how far it strays across the sky's width, how dim it gets
     * as it flickers, and how long a flicker takes, in seconds. */
    glintWide: [3, 6],
    glintStray: 0.015,
    glintDim: [0.3, 0.6],
    flickerFor: [0.25, 0.7]
} as const;

/** How wide a character is, a share of its size (--font-mono, src/styles/tokens.css). */
const COLUMN = 0.6;

/** A line of water of these characters, `size` pixels high and spread by a share of it: as it is, or drawn, again and
 * again to reach as far as `times` of it. */
export function waterLine(text: string, style: MotifStyle, size: number, times = 1, spread = 0): Drawing[] {
    if (style === 'ascii') return [text.repeat(times)];
    const wide = (COLUMN + spread) * size;
    const shapes = [{ d: wavesPath(text, style, wide, size) }];
    return Array.from({ length: times }, () =>
        drawing({ wide: text.length * wide, high: size, shapes, unit: 1 }, 'water-line', (path) =>
            path.setAttribute('fill', 'currentColor')
        )
    );
}

/** Paints the sea under the sky, a glint under the sun or the moon `across` the sky unless it is veiled; the
 * animations of its rows. */
export function paintSea(element: HTMLElement, { sea, body }: SkyPlan, screen: Screen): Animation[] {
    const { random } = Math;
    const rows = SEA.rows[screen];
    const swell = within(random, SEA.swell);
    const length = Math.max(SEA.length.least, SEA.length.share * element.clientWidth);
    const moving: Animation[] = [];
    for (let row = 0; row < rows; row++) {
        const near = row / (rows - 1);
        const size = SEA.size.far + near * (SEA.size.near[screen] - SEA.size.far);
        const top = near ** SEA.crowd * SEA.nearest;
        const spread = near * SEA.spread;
        const draws = sea === 'ascii' ? Math.round(length / size) : SEA.again;
        const waves = Array.from({ length: draws }, () => drawOne(random, SEA.waves)).join('');
        const times = Math.ceil(length / (waves.length * (COLUMN + spread) * size));
        const line = put(element, 'sea-row', -SEA.overhang, top, ...waterLine(waves, sea, size, times, spread));
        line.style.fontSize = `${size.toFixed(1)}px`;
        line.style.opacity = (SEA.faint.far + near * SEA.faint.gain).toFixed(2);
        line.style.letterSpacing = `${spread.toFixed(2)}em`;
        const sway = swell * (SEA.sway.far + near * (SEA.sway.near - SEA.sway.far)) * (row % 2 ? 1 : -1);
        moving.push(
            line.animate([{ translate: '0 0' }, { translate: `${sway.toFixed(1)}px 0` }], {
                duration: within(random, SEA.swayFor) * 1000,
                direction: 'alternate',
                iterations: Infinity,
                easing: 'ease-in-out'
            })
        );
        if (body.veiled) continue;
        const wide = drawNear(random, [1 + near * SEA.glintWide[0], 1 + near * SEA.glintWide[1]]);
        const glint = Array.from({ length: wide }, () => drawOne(random, SEA.glint)).join('');
        const across = body.across + between(random, -SEA.glintStray, SEA.glintStray);
        const shine = put(element, 'sea-glint', across, top, ...waterLine(glint, sea, size));
        shine.style.fontSize = line.style.fontSize;
        moving.push(
            shine.animate([{ opacity: within(random, SEA.glintDim) }, { opacity: 1 }], {
                duration: within(random, SEA.flickerFor) * 1000,
                direction: 'alternate',
                iterations: Infinity
            })
        );
    }
    return moving;
}
