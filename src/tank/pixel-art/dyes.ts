// Colours for pixel art, drawn, not picked (docs/adr/0030-the-decor-is-generated-from-rules.md): letters that share a
// hue take one drawn within a range, each at its tone, and the whole strays a little. The seabed's figures
// (src/tank/seabed/pixels.ts) and the crown of the owner's fish (src/tank/draw/crown.ts) are coloured so. Pure: no
// page.
import { between, drawWeighted, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import type { Palette } from './rows.ts';

/** A letter's tone: its lightness and chroma (oklch), and how many degrees it turns off its dye's hue. */
interface Tone {
    l: number;
    c: number;
    turn?: number;
}

/** Letters that share one hue, drawn within `hues` (in degrees; past 360 wraps round), each at its tone: a shell and
 * its outline, the glass of a bottle. */
export interface Dye {
    hues: readonly [Range, ...Range[]];
    tones: Readonly<Record<string, Tone>>;
}

/** What a drawing is coloured with: its dyes, each drawn its own hue, and the colours that never change (an eye, a
 * pearl, paper). */
export interface Dyed {
    dyes: readonly [Dye, ...Dye[]];
    fixed?: Palette;
}

/** How far a drawing's colours stray from its tones as drawn: lighter or darker by up to `light`, more or less vivid by
 * the `vivid` factor. Within these the seabed's figures keep their contrast, in both themes. */
export const STRAY = { light: 0.04, vivid: [0.75, 1.2] } as const;

/** A palette for a drawing: each dye in a hue drawn within its ranges, each degree of them as likely, so a narrow range
 * is not drawn as often as a wide one; the whole a little lighter or darker, more or less vivid. */
export function colour({ dyes, fixed }: Dyed, random: Random): Palette {
    const light = between(random, -STRAY.light, STRAY.light);
    const vivid = within(random, STRAY.vivid);
    const palette: Record<string, string> = { ...fixed };
    for (const { hues, tones } of dyes) {
        const { from, to } = drawWeighted(
            random,
            hues.map(([low, high]) => ({ from: low, to: high, weight: high - low }))
        );
        const hue = between(random, from, to);
        for (const [letter, { l, c, turn = 0 }] of Object.entries(tones))
            palette[letter] =
                `oklch(${(l + light).toFixed(3)} ${(c * vivid).toFixed(3)} ${((hue + turn + 360) % 360).toFixed(1)})`;
    }
    return palette;
}
