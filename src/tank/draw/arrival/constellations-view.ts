// The constellations of the arrival's sky (src/tank/world/sky/constellations.ts), in the page, behind the moon and the
// loose stars. Loaded only on a night with some: their rules and the atlas of the real ones come with them
// (docs/adr/0083-a-night-sky-never-twice-the-same.md).
import { drawing } from '../../pixel-art/svg.ts';
import { seeded, within } from '../../world/chance.ts';
import { constellations } from '../../world/sky/constellations.ts';
import type { Lines } from '../../world/sky/constellations.ts';
import type { Mix } from '../../world/mix.ts';
import type { SkyPlan } from '../../world/sky/sky.ts';
import { percent } from '../put.ts';
import { putStar } from './star-view.ts';

/** How clear a constellation's lines come; how long before and in how long, shares of the time the camera holds above
 * the water, short on a second visit: all there as it starts down. */
const LINES = { clear: [0.35, 0.8], wait: [0, 0.35], took: [0.3, 0.65] } as const;

/** How far over the line it is written on the middle of a dot is, a share of its character's size, in --font-mono. */
const DOT_OVER = 0.3;

/** Lengths, as an SVG text's places. */
const list = (lengths: number[]) => lengths.map((length) => length.toFixed(1)).join(' ');

/** A constellation's lines, in its box: a path, or a line of text whose characters each have a place of their own. */
function linesArt(lines: Lines, wide: number, high: number): SVGSVGElement {
    const shapes = lines.style === 'ascii' ? [] : [{ d: lines.path }];
    const art = drawing({ wide, high, shapes, unit: 1 }, '', (path) => path.setAttribute('fill', 'currentColor'));
    if (lines.style !== 'ascii') return art;
    const { dot, size, middles } = lines;
    const text = document.createElementNS(art.namespaceURI, 'text');
    text.textContent = dot.repeat(middles.length);
    text.setAttribute('x', list(middles.map(([x]) => x)));
    text.setAttribute('y', list(middles.map(([, y]) => y + DOT_OVER * size)));
    text.setAttribute('font-size', size.toFixed(1));
    text.setAttribute('fill', 'currentColor');
    text.setAttribute('text-anchor', 'middle');
    art.append(text);
    return art;
}

/** Paints a night's constellations in `sky`, their stars out at once, the lines that join them coming in within
 * `held` seconds, as long as the camera holds above the water, or nearly; what moves, to cancel once under it. */
export function paintConstellations(
    sky: HTMLElement,
    { count, seed }: NonNullable<SkyPlan['constellations']>,
    mix: Mix,
    held: number
): Animation[] {
    const random = seeded(seed);
    const size = { wide: sky.clientWidth, high: sky.clientHeight };
    return constellations(random, count, size, mix).flatMap(({ left, top, wide, high, lines, stars }) => {
        const figure = document.createElement('div');
        figure.className = 'sky-figure';
        // Its place by shares of the sky, as the loose stars': a phone turned on the way down keeps it in sight
        Object.assign(figure.style, {
            left: percent(left / size.wide),
            top: percent(top / size.high),
            width: `${wide.toFixed(1)}px`,
            height: `${high.toFixed(1)}px`
        });
        const joined = document.createElement('div');
        joined.className = 'sky-lines';
        joined.append(linesArt(lines, wide, high));
        figure.append(joined);
        sky.prepend(figure);
        const coming = joined.animate([{ opacity: 0 }, { opacity: within(random, LINES.clear) }], {
            duration: within(random, LINES.took) * held * 1000,
            delay: within(random, LINES.wait) * held * 1000,
            fill: 'both'
        });
        return [coming].concat(
            stars.flatMap((star) => putStar(figure, star, `${star.x.toFixed(1)}px`, `${star.y.toFixed(1)}px`, random))
        );
    });
}
