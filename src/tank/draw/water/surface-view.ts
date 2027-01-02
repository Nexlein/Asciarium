// The weather at the water's surface (docs/adr/0082-weather-at-the-surface.md), in the page: the rain's rings, the
// snowflakes that melt and the ice (src/tank/world/sky/surface.ts), each in characters, in pixels or in low poly by the
// visit's mix. Loaded only under rain or snow. It moves with the tank's frames alone, so it holds as the tank does;
// looks only, hidden from assistive technology.
import { flake } from '../../low-poly/motifs.ts';
import { motifFacets } from '../../low-poly/svg.ts';
import * as facets from '../../low-poly/weather.ts';
import { starRound } from '../../pixel-art/motifs.ts';
import { PIXEL } from '../../pixel-art/rows.ts';
import { motifArt } from '../../pixel-art/svg.ts';
import * as pixels from '../../pixel-art/weather.ts';
import { drawCount, drawUpTo, seeded } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { COLUMN, GLYPHS, glyph, glyphs } from '../../world/glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../../world/mix.ts';
import type { Mix, MotifStyle } from '../../world/mix.ts';
import { MAX_GAP } from '../../world/sim.ts';
import type { Fall } from '../../world/sky/sky.ts';
import { createSurface } from '../../world/sky/surface.ts';
import type { Piece } from '../../world/sky/surface.ts';
import { keyedDrawer } from './by-id.ts';
import { clamp } from '../../world/geometry.ts';

/** Sets the weather's sequence apart from any other drawn from the visit's seed. */
const SALT = 0x5e_a5_1d_e5;
/** A character's width in the weather's font, 13 pixels high (.tank-weather in src/styles/tank/water.css). */
const LETTER = 13 * COLUMN;
/** How often a ring still shows the drop in its middle, in characters. */
const DROP_SHOWS = 0.3;
/** A floe in characters: how far in its foot starts, in columns, and the line of its foot, from its highest to its
 * lowest. Drawn: how high it is, in pixels. */
const FOOT_IN = [1, 2] as const;
const FOOT_LINE = ['-', '.', '_'] as const;
const ICE_HIGH = [11, 20] as const;

/** How far a flake's arms reach, and how large its character is, as many times its width. */
const FLAKE = { round: 1 / 3, font: 1.15 } as const;

/** A ring of so many columns: its two sides, and maybe the drop between them. */
export function ringText(random: Random, columns: number): string {
    const room = Math.max(1, columns - 2);
    const middle = random() < DROP_SHOWS ? glyph(random, GLYPHS.speck) : ' ';
    return `(${middle.padStart(Math.ceil(room / 2)).padEnd(room)})`;
}

/** A floe of so many columns: its top over the water, sloped as nothing to press is, and its foot under it, further in,
 * uneven: each character of it as low as the one before, or a step off. */
export function floeText(random: Random, columns: number): string {
    const inset = drawCount(random, FOOT_IN);
    const wide = columns - inset - drawCount(random, FOOT_IN) - 2;
    let low = drawUpTo(random, FOOT_LINE.length - 1);
    const foot = Array.from({ length: wide }, () => {
        low = clamp(low + drawCount(random, [-1, 1]), 0, FOOT_LINE.length - 1);
        return FOOT_LINE[low];
    }).join('');
    return `/${glyphs(random, GLYPHS.ice, columns - 2)}\\\n${' '.repeat(inset)}\\${foot}/`;
}

/** Each kind of piece as wide as it is, in each style. */
const DRAWINGS: Record<Piece['kind'], Record<MotifStyle, (random: Random, wide: number) => SVGSVGElement | string>> = {
    ring: {
        ascii: (random, wide) => ringText(random, Math.round(wide / LETTER)),
        pixel: (_random, wide) => motifArt(pixels.ring(Math.round(wide / PIXEL / 2))),
        facets: (random, wide) => motifFacets(facets.ripple(random, wide / 2))
    },
    flake: {
        ascii: (random) => glyph(random, GLYPHS.flake),
        pixel: (random, wide) => motifArt(starRound(random, wide * FLAKE.round)),
        facets: (random, wide) => motifFacets(flake(random, wide * FLAKE.round))
    },
    floe: {
        ascii: (random, wide) => floeText(random, Math.round(wide / LETTER)),
        pixel: (random, wide) =>
            motifArt(pixels.floe(random, Math.round(wide / PIXEL), Math.round(drawCount(random, ICE_HIGH) / PIXEL))),
        facets: (random, wide) => motifFacets(facets.floe(random, wide, drawCount(random, ICE_HIGH)))
    }
};

export interface SurfaceView {
    /** Moves it on, over water this wide: once a frame, or by no time at all as the width changes. */
    frame(seconds: number, width: number): void;
    /** Takes away what moves, for a visitor who asked for less motion. */
    clear(): void;
}

/** Shows what falls from the sky at the surface of water this wide, in `layer`, drawn from the visit's seed: the same
 * whenever its script comes. */
export function startSurface(seed: number, layer: HTMLElement, fall: Fall, mix: Mix, width: number): SurfaceView {
    const random = seeded(seed ^ SALT);
    const surface = createSurface(random, fall, width);
    const draw = keyedDrawer<Piece, { element: HTMLElement }>(
        layer,
        ({ kind, wide }) => {
            const element = document.createElement('span');
            const drawing = DRAWINGS[kind][styleOf(mix, random, MOTIF_STYLES)](random, wide);
            element.className = `weather-${kind}`;
            if (kind === 'flake') element.style.fontSize = `${(wide * FLAKE.font).toFixed(1)}px`;
            element.classList.toggle('weather-text', typeof drawing === 'string');
            element.append(drawing);
            return { element };
        },
        ({ element }, { x, y, scale, opacity, lean }) => {
            element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${lean.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
            element.style.opacity = opacity.toFixed(2);
        }
    );
    const show = () => draw(surface.pieces());
    show();
    return {
        frame(seconds, wide) {
            surface.advance(Math.min(seconds, MAX_GAP), wide);
            show();
        },
        clear() {
            surface.clear();
            show();
        }
    };
}
