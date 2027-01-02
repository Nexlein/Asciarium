// The colours of low poly things (docs/adr/0075-low-poly.md): each has six tones, three in shade, itself, two in the
// light. A shade turns toward the blue of the water and a light toward the yellow of the sun, as vivid as the colour
// is: mixed with blue or black, a warm one would go to mud. A theme has colours of its own, so a tone is written for
// both and the styles take one (.facet in src/styles/tank/low-poly.css). Pure: no page.
import { vividChroma } from '../colours/chroma.ts';

/** A colour in oklch: lightness and chroma, from 0 to 1, hue in degrees; how solid, 1 unless told. */
export interface Lch {
    l: number;
    c: number;
    h: number;
    a?: number;
}

/** A tone of a colour: from the deepest shade to the brightest light. */
export type Step = 0 | 1 | 2 | 3 | 4 | 5;

/** What a face is painted with, in each theme. Its light gives it its tone, unless it is `flat`, held at one: a pupil,
 * the inside of a shell. `calm`, under 1, keeps its tones near one another, as a rock's; `deep` sets them further
 * apart, or nearer, than most. `hollow`, a hole: the window's colour in forced colours. */
export interface Paint {
    night: Lch;
    day: Lch;
    flat?: Step;
    calm?: number;
    deep?: number;
    hollow?: boolean;
}

/** The tones: how much lighter than the colour each is, how far it turns in degrees, toward blue in shade and away from
 * it in light, and how much of its chroma it keeps. */
export const STEPS = [
    { light: -0.25, turn: 30, vivid: 0.85 },
    { light: -0.17, turn: 22, vivid: 0.9 },
    { light: -0.085, turn: 12, vivid: 0.95 },
    { light: 0, turn: 0, vivid: 1 },
    { light: 0.06, turn: -9, vivid: 0.9 },
    { light: 0.125, turn: -17, vivid: 0.74 }
] as const;
/** The step a colour is itself at. */
const ITSELF = 3;
/** The hue shades turn toward, and where the hues turn to it the other way round: from yellow up to it, else down. A
 * shade past it stops there. */
const BLUE = { hue: 270, from: 100 } as const;
/** Under this chroma a colour is a grey, with no hue to turn: it takes the blue's in shade, more of it at each step,
 * and the sun's in the light, with this much of its own chroma. */
const GREY = { under: 0.05, more: 0.007, sun: 85, kept: 0.4 } as const;
/** The lightest a tone gets; and how light a colour must be for its shades to go down whole: a dark one has less far to
 * go. */
const MOST = 0.985;
const WHOLE_FROM = 0.75;

/** The hue `turn` degrees nearer the blue, or further from it under 0. */
function turned(hue: number, turn: number): number {
    const up = hue > BLUE.from && hue < BLUE.hue;
    if (turn < 0) return up ? hue + turn : hue - turn;
    return up ? Math.min(BLUE.hue, hue + turn) : hue >= BLUE.hue ? Math.max(BLUE.hue, hue - turn) : hue - turn;
}

const written = ({ l, c, h, a }: Lch) =>
    `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${((h + 360) % 360).toFixed(1)}${a === undefined ? '' : ` / ${a}`})`;

/** A colour at this tone, in a light this warm, as sRGB holds it. */
export function toned(colour: Lch, step: Step, warm: number, deep = 1): string {
    const { light, turn, vivid } = STEPS[step];
    const dark = light < 0;
    const l = Math.min(MOST, colour.l + light * deep * (dark ? Math.min(1, colour.l + 1 - WHOLE_FROM) : 1));
    if (step !== ITSELF && colour.c < GREY.under) {
        const c = dark ? colour.c + GREY.more * (ITSELF - step) : colour.c * GREY.kept;
        const h = dark ? BLUE.hue : GREY.sun;
        return written({ ...colour, l, c: vividChroma(l, c, h), h });
    }
    const h = (turned((colour.h + 360) % 360, dark ? turn : turn * warm) + 360) % 360;
    return written({ ...colour, l, c: vividChroma(l, colour.c * vivid, h), h });
}
