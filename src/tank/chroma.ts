// The chroma a fish's hue takes (docs/design.md, "Colours"; ADR 0025): every hue takes the theme's lightness (--fish-l),
// so each reads the same against the page, and as much chroma as sRGB holds it at that lightness, up to the theme's
// most (--fish-vivid). How much differs with the hue (a cyan at Midnight's lightness stops far sooner than a pink),
// which CSS cannot work out. sRGB only: Firefox matches color-gamut: p3 yet draws in sRGB, clipping each channel, which
// would take some Display P3 greens below AA (ADR 0025). No DOM here: tests/tokens.test.ts checks every hue at AA with
// it, in Node; hues.ts puts it in the page.
import { HUE_MAX } from '../../shared/fish.ts';

type Rgb = [number, number, number];

/** OKLCH as linear sRGB, unclipped (Björn Ottosson's OKLab, with the matrices of CSS Color 4). */
function linearSrgb(lightness: number, chroma: number, hue: number): Rgb {
    const angle = (hue * Math.PI) / 180;
    const a = chroma * Math.cos(angle);
    const b = chroma * Math.sin(angle);
    const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
    const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
    const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
    return [
        4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
        -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
        -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s
    ];
}

function shows(lightness: number, chroma: number, hue: number): boolean {
    return linearSrgb(lightness, chroma, hue).every((channel) => channel >= 0 && channel <= 1);
}

/** The most chroma a hue takes at this lightness, up to `most`: as far as sRGB holds it, to three decimals. */
export function vividChroma(lightness: number, most: number, hue: number): number {
    let shown = 0;
    let past = most;
    if (shows(lightness, most, hue)) shown = most;
    // Else out past sRGB's edge at `most`: halve the way to it, keeping the side sRGB holds
    else
        for (let step = 0; step < 24; step += 1) {
            const middle = (shown + past) / 2;
            if (shows(lightness, middle, hue)) shown = middle;
            else past = middle;
        }
    return Math.floor(shown * 1000) / 1000;
}

/** How many runs the maker's hue track is painted in: a stop every 30 degrees today. */
const TRACK_RUNS = 12;

/** The style sheet for a theme's lightness and most chroma: each hue's rule, for what carries its
 * data-hue, and the maker's hue track (tank.css, `--track`), every hue round to 0 again in explicit stops (a gradient
 * interpolates hues in oklch only from Firefox 127). */
export function hueSheet(lightness: number, most: number): string {
    const chroma = (hue: number) => vividChroma(lightness, most, hue % (HUE_MAX + 1));
    const rules = Array.from(
        { length: HUE_MAX + 1 },
        (_, hue) => `[data-hue='${hue}'] { --hue: ${hue}; --chroma: ${chroma(hue)}; }`
    );
    const stops = Array.from({ length: TRACK_RUNS + 1 }, (_, run) => {
        const hue = (run * (HUE_MAX + 1)) / TRACK_RUNS;
        return `oklch(var(--fish-l) ${chroma(hue)} ${hue}deg)`;
    });
    return [...rules, `.maker-hue { --track: linear-gradient(to right, ${stops.join(', ')}); }`].join('\n');
}
