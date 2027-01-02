// The colours of what takes the visit's light on the seabed, in low poly (docs/adr/0076-low-poly-on-the-seabed.md) or
// in pixels (docs/adr/0085-the-whole-seabed-in-three-styles.md), drawn as the pixel creatures' are
// (docs/adr/0030-the-decor-is-generated-from-rules.md): each thing has a hue of its own and what goes with it; what
// comes in several, a shell, iron, glass, one of those; what has one in nature, a leaf, wood, a rock, strays from it.
// For both themes: the light gives each its tones (src/tank/low-poly/tones.ts). Pure: no page.
import { between, drawUpTo, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Lch, Paint } from './tones.ts';
import { drawHue } from '../pixel-art/dyes.ts';
import type { Hues } from '../pixel-art/dyes.ts';

type Theme = 'night' | 'day';

/** What has one colour in nature, in each theme, and how far its hue strays from it, in degrees. A rock at night is
 * a grey about two times in three, blue in shade and warm in the light (`GREY` in `tones.ts`), else all of its hue. */
const NATURE = {
    rock: { stray: 40, night: { l: 0.45, c: 0.045, h: 268 }, day: { l: 0.66, c: 0.066, h: 74 } },
    leaf: { stray: 26, night: { l: 0.626, c: 0.12, h: 162 }, day: { l: 0.54, c: 0.111, h: 160 } },
    farLeaf: { stray: 26, night: { l: 0.42, c: 0.07, h: 172 }, day: { l: 0.69, c: 0.066, h: 196 } },
    moss: { stray: 34, night: { l: 0.48, c: 0.075, h: 150 }, day: { l: 0.58, c: 0.09, h: 138 } },
    cork: { stray: 14, night: { l: 0.667, c: 0.09, h: 69 }, day: { l: 0.586, c: 0.092, h: 68 } },
    paper: { stray: 14, night: { l: 0.896, c: 0.064, h: 91 }, day: { l: 0.914, c: 0.064, h: 91 } },
    pearl: { stray: 60, night: { l: 0.95, c: 0.014, h: 308 }, day: { l: 0.981, c: 0.011, h: 308 } },
    wood: { stray: 16, night: { l: 0.5, c: 0.09, h: 48 }, day: { l: 0.46, c: 0.09, h: 48 } },
    gold: { stray: 8, night: { l: 0.8, c: 0.15, h: 84 }, day: { l: 0.75, c: 0.145, h: 84 } }
} as const satisfies Record<string, Record<Theme, Lch> & { stray: number }>;
/** What comes in several hues, the same in both themes: sand, sea green or mauve for a shell; rust, verdigris or steel;
 * amber, green or blue glass; any for a pebble, a ribbon and what is left in a bottle. */
const DYED = {
    shell: {
        hues: [
            [24, 113],
            [153, 203],
            [276, 362]
        ],
        night: { l: 0.788, c: 0.066 },
        day: { l: 0.701, c: 0.076 }
    },
    iron: {
        hues: [
            [26, 76],
            [143, 193],
            [219, 269]
        ],
        night: { l: 0.659, c: 0.064 },
        day: { l: 0.526, c: 0.064 }
    },
    stone: { hues: [[0, 360]], night: { l: 0.56, c: 0.066 }, day: { l: 0.632, c: 0.066 } },
    ribbon: { hues: [[0, 360]], night: { l: 0.598, c: 0.186 }, day: { l: 0.552, c: 0.187 } },
    glass: {
        hues: [
            [60, 95],
            [131, 181],
            [226, 276]
        ],
        night: { l: 0.61, c: 0.105 },
        day: { l: 0.555, c: 0.105 }
    },
    drink: { hues: [[0, 360]], night: { l: 0.68, c: 0.12 }, day: { l: 0.68, c: 0.12 } }
} as const satisfies Record<string, Record<Theme, Omit<Lch, 'h'>> & { hues: Hues }>;
/** What never changes: the white of an eye, its heart, the dark inside a shell, or in a cave. */
const FIXED = {
    white: { night: { l: 0.974, c: 0.026, h: 90 }, day: { l: 1, c: 0, h: 90 }, flat: 3 },
    dark: { night: { l: 0.172, c: 0.028, h: 270 }, day: { l: 0.221, c: 0.046, h: 264 }, flat: 3, hollow: true },
    cave: { night: { l: 0.13, c: 0.02, h: 265 }, day: { l: 0.28, c: 0.032, h: 55 }, flat: 3, hollow: true },
    deep: { night: { l: 0.215, c: 0.054, h: 291 }, day: { l: 0.273, c: 0.067, h: 295 }, flat: 3, hollow: true }
} as const satisfies Record<string, Paint>;

/** A face's colour: what is the thing's own, its body, the petals of some of its flowers, a part of it in shade and the
 * line between two of its plates, its tips, a rim; the lip of a shell, the shine of glass; and what every thing
 * shares. */
export type Tint =
    | 'body'
    | 'petal'
    | 'under'
    | 'seam'
    | 'tip'
    | 'rim'
    | 'lip'
    | 'shine'
    | keyof typeof NATURE
    | keyof typeof DYED
    | keyof typeof FIXED;

/** The colours of what takes the visit's light, by the names its faces or its pixels give them. */
export type Paints = Readonly<Record<Tint, Paint>>;

/** How light a thing's own colour is in each theme, and how far off that it may be, its tips with it; how vivid; how
 * far round its hue the petals of some of a bed's flowers may be, in degrees. */
const OWN = { light: { night: 0.72, day: 0.55 }, stray: 0.08, vivid: [0.12, 0.165], petal: 40 } as const;
/** What goes with a colour: how much lighter, how vivid beside it and how far its hue turns. What lies under a thing
 * and its rim, beside its own; the lip of a shell, beside the shell. */
const BESIDE = {
    under: { light: -0.1, vivid: 0.95, turn: -14 },
    rim: { light: 0.12, vivid: 0.7, turn: 8 },
    lip: { light: 0.14, vivid: 1, turn: -12 }
} as const;
/** A thing's tips, light, in a hue near its own or across from it, this many degrees round. */
const TIP = {
    light: { night: 0.86, day: 0.66 },
    vivid: 0.12,
    turns: [
        [-42, -18],
        [18, 42],
        [140, 200]
    ]
} as const;
/** The shine of glass: how light, and how vivid beside it. */
const SHINE = { light: 0.88, vivid: 0.5 } as const;
/** How much lighter or darker what is not a thing's own colour is, all of it alike, and how vivid. */
const STRAY = { light: 0.035, vivid: [0.8, 1.25] } as const;

/** A colour in both themes, from what each gives. */
const both = (of: (theme: Theme) => Lch): Record<Theme, Lch> => ({ night: of('night'), day: of('day') });

/** What goes with this colour. */
const beside = (colour: Record<Theme, Lch>, { light, vivid, turn }: (typeof BESIDE)[keyof typeof BESIDE]) =>
    both((theme) => {
        const { l, c, h } = colour[theme];
        return { l: Math.min(1, l + light), c: c * vivid, h: h + turn };
    });

/** A thing's colours: its own in `hue`, or in any. */
export function tintsOf(random: Random, hue: number = drawUpTo(random, 359)): Record<Tint, Paint> {
    const own = within(random, OWN.vivid);
    const more = between(random, -STRAY.light, STRAY.light);
    const vivid = within(random, STRAY.vivid);
    const strayed = between(random, -1, 1);
    const across = drawHue(random, TIP.turns);
    const natural = Object.fromEntries(
        Object.entries(NATURE).map(([name, { stray, ...colours }]) => [
            name,
            both((theme) => {
                const { l, c, h } = colours[theme];
                return { l: Math.min(1, l + more), c: c * vivid, h: h + strayed * stray };
            })
        ])
    ) as Record<keyof typeof NATURE, Paint>;
    const dyed = Object.fromEntries(
        Object.entries(DYED).map(([name, { hues, ...colours }]) => {
            const h = drawHue(random, hues);
            return [name, both((theme) => ({ l: colours[theme].l + more, c: colours[theme].c * vivid, h }))];
        })
    ) as Record<keyof typeof DYED, Paint>;
    const lighter = between(random, -OWN.stray, OWN.stray);
    const body = both((theme) => ({ l: OWN.light[theme] + lighter, c: own, h: hue }));
    const turn = between(random, -OWN.petal, OWN.petal);
    const under = beside(body, BESIDE.under);
    return {
        ...natural,
        ...dyed,
        ...FIXED,
        stone: { ...dyed.stone, calm: 0.75 },
        rock: { ...natural.rock, calm: 0.55 },
        moss: { ...natural.moss, calm: 0.6 },
        body,
        petal: both((theme) => ({ ...body[theme], h: hue + turn })),
        under,
        seam: { ...under, flat: 1 },
        rim: { ...beside(body, BESIDE.rim), flat: 3 },
        lip: beside(dyed.shell, BESIDE.lip),
        tip: both((theme) => ({ l: TIP.light[theme] + lighter, c: TIP.vivid, h: hue + across })),
        shine: {
            ...both((theme) => ({ ...dyed.glass[theme], l: SHINE.light, c: dyed.glass[theme].c * SHINE.vivid })),
            flat: 3
        }
    };
}
