// The stars of a night's sky (docs/adr/0083-a-night-sky-never-twice-the-same.md): how large, how bright and what colour
// each is, whether it twinkles, and where the loose ones are, spread out or gathered in groups and trails, all drawn
// within ranges; each in characters, in pixels or in low poly by the visit's mix. Pure: star-view.ts draws one.
import { drawCount, drawOne, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { MOTIF_STYLES, styleOf } from '../mix.ts';
import type { Mix, MotifStyle } from '../mix.ts';

/** A place, across and down, in any unit. */
export type Place = readonly [x: number, y: number];

/** A star: its style; how wide it is, in pixels; how clear it is, from 0 to 1, at its clearest; its colour, a hue in
 * degrees and how much of it (oklch's chroma); and, if it twinkles, how clear it is at its dimmest, over how many
 * seconds, and how many seconds in it starts. */
export interface Star {
    style: MotifStyle;
    size: number;
    clear: number;
    hue: number;
    chroma: number;
    twinkle: { dim: number; took: number; wait: number } | undefined;
}

/** What a star is drawn within, from the faintest to the brightest: how wide, loose or in a constellation, in pixels,
 * and how clear; how much each strays from that; how many of them twinkle, down to which share of their light, over
 * how many seconds, starting when; how many lean to blue, the others to gold, and how much. */
export const STAR = {
    size: { loose: [2, 8], joined: [4, 13] },
    clear: [0.4, 1],
    stray: [0.75, 1.25],
    twinkles: 0.3,
    dim: [0.15, 0.7],
    took: [0.7, 3.2],
    wait: [0, 1.5],
    blue: 0.7,
    hues: { blue: [235, 285], gold: [45, 95] },
    chroma: [0, 0.07]
} as const;

/** A star as bright as `light`, from 0, the faintest, to 1. */
export function drawStar(random: Random, mix: Mix, light: number, kind: keyof typeof STAR.size): Star {
    const at = ([least, most]: Range) => least + light * (most - least);
    const clear = Math.min(at(STAR.clear) * within(random, STAR.stray), 1);
    return {
        style: styleOf(mix, random, MOTIF_STYLES),
        size: at(STAR.size[kind]) * within(random, STAR.stray),
        clear,
        hue: within(random, random() < STAR.blue ? STAR.hues.blue : STAR.hues.gold),
        chroma: within(random, STAR.chroma),
        twinkle:
            random() < STAR.twinkles
                ? {
                      dim: clear * within(random, STAR.dim),
                      took: within(random, STAR.took),
                      wait: within(random, STAR.wait)
                  }
                : undefined
    };
}

/** How a night's loose stars are spread: how many groups there are; the share of the stars in them; how far a group
 * goes along its own way and across it, shares of the sky, so round, or a trail, wide enough for its stars not to
 * heap; and how much fainter ones outnumber bright ones (the power a draw is raised to). */
const NIGHT = {
    groups: [0, 4],
    gathered: [0.15, 0.7],
    along: [0.12, 0.45],
    across: [0.04, 0.12],
    faint: [0.8, 4]
} as const;

/** `count` stars somewhere in the sky: how far across, and how high, both from 0 to 1. */
export function drawStars(random: Random, mix: Mix, count: number): (Star & { across: number; up: number })[] {
    const faint = within(random, NIGHT.faint);
    const gathered = within(random, NIGHT.gathered);
    const groups = Array.from({ length: drawCount(random, NIGHT.groups) }, () => {
        const [across, up, way] = [random(), random(), random() * Math.PI];
        return { across, up, way, along: within(random, NIGHT.along), aside: within(random, NIGHT.across) };
    });
    const place = () => {
        const group = random() < gathered ? drawOne(random, groups) : undefined;
        if (group) {
            // Thicker toward its middle: two draws, one against the other
            const along = (random() - random()) * group.along;
            const aside = (random() - random()) * group.aside;
            const across = group.across + along * Math.cos(group.way) - aside * Math.sin(group.way);
            const up = group.up + along * Math.sin(group.way) + aside * Math.cos(group.way);
            if (Math.min(across, up) >= 0 && Math.max(across, up) <= 1) return { across, up };
        }
        return { across: random(), up: random() };
    };
    return Array.from({ length: count }, () =>
        Object.assign(drawStar(random, mix, random() ** faint, 'loose'), place())
    );
}
