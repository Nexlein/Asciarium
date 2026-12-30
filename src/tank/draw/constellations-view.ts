// The constellations of the arrival's sky (src/tank/world/constellations.ts), in the page, behind the moon and the
// loose stars. Loaded only on a night with some: their rules and the atlas of the real ones come with them
// (docs/adr/0083-a-night-sky-never-twice-the-same.md).
import { drawing } from '../pixel-art/svg.ts';
import { seeded, within } from '../world/chance.ts';
import { constellations } from '../world/constellations.ts';
import type { Mix } from '../world/mix.ts';
import type { SkyPlan } from '../world/sky.ts';
import { putStar } from './star-view.ts';

/** How clear a constellation's lines come; how long before and in how long, shares of the time the camera holds above
 * the water, short on a second visit: all there before it starts down. */
const LINES = { clear: [0.35, 0.8], wait: [0, 0.35], took: [0.3, 0.65] } as const;

/** Paints a night's constellations in `sky`, their stars out at once, the lines that join them coming in within
 * `held`, the seconds the camera still holds above the water; what moves, to cancel once under it. */
export function paintConstellations(
    sky: HTMLElement,
    { count, seed }: NonNullable<SkyPlan['constellations']>,
    mix: Mix,
    held: number
): Animation[] {
    const random = seeded(seed);
    const size = { wide: sky.clientWidth, high: sky.clientHeight };
    return constellations(random, count, size, mix).flatMap(({ left, top, wide, high, style, lines, stars }) => {
        const figure = document.createElement('div');
        figure.className = 'sky-figure';
        Object.assign(figure.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${high}px` });
        const joined = document.createElement('div');
        joined.className = 'sky-lines';
        joined.append(
            style === 'ascii'
                ? lines
                : drawing({ wide, high, shapes: [{ d: lines }], unit: 1 }, '', (path) =>
                      path.setAttribute('fill', 'currentColor')
                  )
        );
        figure.append(joined);
        sky.prepend(figure);
        const coming = joined.animate([{ opacity: 0 }, { opacity: within(random, LINES.clear) }], {
            duration: within(random, LINES.took) * held * 1000,
            delay: within(random, LINES.wait) * held * 1000,
            fill: 'both'
        });
        return [coming].concat(stars.flatMap((star) => putStar(figure, star, `${star.x}px`, `${star.y}px`, random)));
    });
}
