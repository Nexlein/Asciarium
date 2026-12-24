// The colours of the seabed's low poly things (docs/adr/0076-low-poly-on-the-seabed.md), drawn as the pixel ones' are
// (docs/adr/0030-the-decor-is-generated-from-rules.md): each thing has a hue of its own and what goes with it, and what
// has a colour in nature, a shell, a leaf, iron, strays a little from it. For both themes: the light gives each its
// tones (src/tank/low-poly/tones.ts). Pure: no page.
import { between, drawOne, drawUpTo, within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import type { Lch, Paint } from '../../low-poly/tones.ts';

/** What takes a colour in nature, in each theme. */
const NATURE = {
    shell: { night: { l: 0.788, c: 0.042, h: 78 }, day: { l: 0.701, c: 0.061, h: 76 } },
    lip: { night: { l: 0.9, c: 0.052, h: 66 }, day: { l: 0.885, c: 0.054, h: 67 } },
    stone: { night: { l: 0.56, c: 0.03, h: 269 }, day: { l: 0.632, c: 0.03, h: 70 } },
    rock: { night: { l: 0.45, c: 0.045, h: 268 }, day: { l: 0.66, c: 0.054, h: 74 } },
    leaf: { night: { l: 0.626, c: 0.12, h: 162 }, day: { l: 0.54, c: 0.111, h: 160 } },
    farLeaf: { night: { l: 0.42, c: 0.07, h: 172 }, day: { l: 0.69, c: 0.066, h: 196 } },
    iron: { night: { l: 0.659, c: 0.035, h: 264 }, day: { l: 0.526, c: 0.039, h: 263 } },
    cork: { night: { l: 0.667, c: 0.09, h: 69 }, day: { l: 0.586, c: 0.092, h: 68 } },
    paper: { night: { l: 0.896, c: 0.05, h: 91 }, day: { l: 0.914, c: 0.051, h: 91 } },
    ribbon: { night: { l: 0.598, c: 0.186, h: 26 }, day: { l: 0.552, c: 0.187, h: 27 } },
    pearl: { night: { l: 0.95, c: 0.014, h: 308 }, day: { l: 0.981, c: 0.011, h: 308 } },
    wood: { night: { l: 0.5, c: 0.09, h: 48 }, day: { l: 0.46, c: 0.09, h: 48 } },
    gold: { night: { l: 0.8, c: 0.15, h: 84 }, day: { l: 0.75, c: 0.145, h: 84 } }
} as const satisfies Record<string, Record<Theme, Lch>>;
/** What never changes: the white of an eye, its heart, the dark inside a shell, or in a cave. */
const FIXED = {
    white: { night: { l: 0.974, c: 0.026, h: 90 }, day: { l: 1, c: 0, h: 90 }, flat: 3 },
    dark: { night: { l: 0.172, c: 0.028, h: 270 }, day: { l: 0.221, c: 0.046, h: 264 }, flat: 3, hollow: true },
    cave: { night: { l: 0.13, c: 0.02, h: 265 }, day: { l: 0.28, c: 0.032, h: 55 }, flat: 3, hollow: true },
    deep: { night: { l: 0.215, c: 0.054, h: 291 }, day: { l: 0.273, c: 0.067, h: 295 }, flat: 3, hollow: true }
} as const satisfies Record<string, Paint>;

type Theme = 'night' | 'day';

/** A face's colour: what is the thing's own, its body, a part of it in shade and the line between two of its plates,
 * its tips, a rim; the glass of a bottle, its shine and what is left in it; and what every thing shares. */
export type Tint =
    'body' | 'under' | 'seam' | 'tip' | 'rim' | 'glass' | 'shine' | 'drink' | keyof typeof NATURE | keyof typeof FIXED;

/** How light a thing's own colour is in each theme, and how vivid; how much darker what lies under it is, and how its
 * hue turns; its rim, lighter; its tips, lighter still, in a hue near its own or across from it. */
const OWN = {
    light: { night: 0.72, day: 0.55 },
    vivid: [0.12, 0.165],
    under: { light: -0.1, vivid: 0.95, turn: -14 },
    rim: { light: 0.12, vivid: 0.7, turn: 8 },
    tip: { light: { night: 0.86, day: 0.66 }, vivid: 0.12, turns: [-28, 28, 150, 180] }
} as const;
/** The hues a bottle's glass and what is left in it come in: amber, green or blue; honey, wine or water. */
const GLASS = { light: { night: 0.61, day: 0.555 }, vivid: 0.105, hues: [66, 155, 247], shine: 0.88 } as const;
const DRINK = { light: { night: 0.68, day: 0.68 }, vivid: 0.12, hues: [80, 5, 219] } as const;
/** How far what has a colour in nature strays from it: its hue in degrees, its lightness. */
const STRAY = { hue: 14, light: 0.035 } as const;

/** A colour in both themes, from what each gives. */
const both = (of: (theme: Theme) => Lch): Record<Theme, Lch> => ({ night: of('night'), day: of('day') });

/** A thing's colours: its own in `hue`, or in any. */
export function tintsOf(random: Random, hue: number = drawUpTo(random, 359)): Record<Tint, Paint> {
    const vivid = within(random, OWN.vivid);
    const { light, under, rim, tip } = OWN;
    const own = (theme: Theme): Lch => ({ l: light[theme], c: vivid, h: hue });
    const near = ({ light: more, vivid: share, turn }: { light: number; vivid: number; turn: number }) =>
        both((theme) => ({ l: light[theme] + more, c: vivid * share, h: hue + turn + 360 }));
    const [far, glass, drink] = [drawOne(random, tip.turns), drawOne(random, GLASS.hues), drawOne(random, DRINK.hues)];
    const [turn, more] = [between(random, -STRAY.hue, STRAY.hue), between(random, -STRAY.light, STRAY.light)];
    const natural = Object.fromEntries(
        Object.entries(NATURE).map(([name, colours]) => [
            name,
            both((theme) => {
                const { l, c, h } = colours[theme];
                return { l: Math.min(1, l + more), c, h: h + turn };
            })
        ])
    ) as Record<keyof typeof NATURE, Paint>;
    return {
        ...natural,
        ...FIXED,
        stone: { ...natural.stone, calm: 0.75 },
        rock: { ...natural.rock, calm: 0.55 },
        body: both(own),
        under: near(under),
        seam: { ...near(under), flat: 1 },
        rim: { ...near(rim), flat: 3 },
        tip: both((theme) => ({ l: tip.light[theme], c: tip.vivid, h: hue + far + 360 })),
        glass: both((theme) => ({ l: GLASS.light[theme], c: GLASS.vivid, h: glass })),
        shine: { ...both(() => ({ l: GLASS.shine, c: GLASS.vivid / 2, h: glass })), flat: 3 },
        drink: both((theme) => ({ l: DRINK.light[theme], c: DRINK.vivid, h: drink }))
    };
}
