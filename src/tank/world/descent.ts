// The page arrives from above the water (docs/adr/0036-the-page-arrives-from-above-the-water.md): the camera starts
// over the sea and sinks into the tank, a rush of bubbles rises past as it breaks the surface, and the first fish come
// in one by one, each its own way: past a wall, alone or in a small school, out of the water where it swims, falling
// from the sky, or up from the floor. Every number is drawn within a range, so no two arrivals are alike. Pure:
// descent-view.ts plays it, arrivals.ts lets the fish in (sim.ts swims them).
import { between, drawCount, drawOne, drawWeighted, within } from './chance.ts';
import type { Random } from './chance.ts';
import { GLYPHS } from './glyphs.ts';
import { LAUNCH, SIDES } from './launch.ts';
import { MOTIF_STYLES, styleOf } from './mix.ts';
import type { Mix, MotifStyle } from './mix.ts';
import type { Screen } from './screen-kind.ts';

/** The camera's way down and the rush of bubbles, as ranges. */
export const DESCENT = {
    /** How far above the surface the camera starts, a share of the screen's height. */
    above: { wide: [0.42, 0.58], phone: [0.36, 0.48] },
    /** Seconds the camera holds above the water before it starts down, long enough to take in the sky, and seconds it
     * takes to come to rest under the surface. */
    start: [1, 1.4],
    sink: [1.7, 2.1],
    /** When it breaks the surface, a share of its time down. */
    plunge: 0.86,
    /** The camera's numbers before the script draws its own: descent.css's on .home and .tank. A script late to run
     * keeps them, as the camera is on its way already. */
    unset: { above: 0.5, start: 1.2, sink: 1.9 },
    rush: {
        count: { wide: [60, 90], phone: [30, 45] },
        /** In pixels. */
        size: [10, 30],
        /** Where a bubble starts, and how far it rises: shares of the screen's height, from the top. */
        from: [0.45, 1.2],
        rise: [0.6, 1.4],
        /** How far it sways either way, in pixels; seconds it rises for; seconds after the plunge it shows. */
        sway: [4, 18],
        took: [1.1, 2.3],
        after: [0, 0.35]
    }
} as const;

/** One bubble of the rush: its style and its character, where it starts (`across` and `from`, shares of the screen),
 * its size in pixels, how far it rises (a share of the screen's height), its sway in pixels, its seconds, and when it
 * shows, seconds after the plunge. */
interface RushBubble {
    style: MotifStyle;
    glyph: string;
    across: number;
    from: number;
    size: number;
    rise: number;
    sway: number;
    took: number;
    after: number;
}

export interface DescentPlan {
    /** How far above the surface the camera starts, a share of the screen's height. */
    above: number;
    /** Seconds before it starts down; seconds it takes; seconds from the start of the page to when it breaks the
     * surface. */
    start: number;
    sink: number;
    plunge: number;
    rush: RushBubble[];
}

/** The ways a fish of the first cast comes in, each as likely as its weight. A school is two to four fish past one
 * wall together; one appearing fades in where it swims. */
export const ENTRY = {
    ways: [
        { way: 'side', weight: 0.3 },
        { way: 'appear', weight: 0.2 },
        { way: 'fall', weight: 0.2 },
        { way: 'school', weight: 0.15 },
        { way: 'rise', weight: 0.15 }
    ],
    /** Seconds after the camera breaks the surface a fish shows in the water; the first fish alone (`First`), first of
     * all (`lead`), and a second one alone after it (`next`: the visitor's own after a linked fish). A fish falling
     * from the sky splashes in from a while before to a little after, so it starts falling while the sky shows: at the
     * latest the shortest fall (`fall.fell`) and 0.2 s after the plunge, before the camera comes to rest (the last of
     * DESCENT.sink after the plunge, 0.24 s at least). */
    after: [0, 1.9],
    lead: [0, 0.25],
    next: [0.25, 1.9],
    fallAfter: [-1.4, 0.9],
    /** How high it swims in the water under the words, a share of it, kept off its edges (launch.ts). */
    height: LAUNCH.height,
    school: { size: [2, 4], apart: [0.15, 0.5], spread: 0.08 },
    /** How high in the sky a fish starts falling, a share of the sky the camera shows, and seconds until it splashes;
     * then it dives as the maker's fish does (LAUNCH.dive). */
    fall: { above: [0.35, 0.9], fell: [0.7, 1.1] },
    /** Seconds a fish takes to rise from the floor to its height, and how far its nose points up, in degrees. */
    rise: { took: [1.6, 2.6], nose: [10, 24] }
} as const;

type Way = (typeof ENTRY.ways)[number]['way'];
type Side = 'left' | 'right';

/** How one fish of the first cast comes in: its way, and `after`, seconds after the camera breaks the surface it shows
 * in the water: at the wall, fading in, splashing in, or starting up from the floor. Heights are shares of the water
 * under the words; `across`, where it goes in, a share of the room from the wall behind it. */
export type Entry =
    | { way: 'side'; side: Side; height: number; after: number }
    | { way: 'appear'; after: number }
    | {
          way: 'fall';
          facing: Side;
          across: number;
          height: number;
          after: number;
          above: number;
          fell: number;
          took: number;
          nose: number;
          bubbles: number;
      }
    | { way: 'rise'; facing: Side; across: number; height: number; after: number; took: number; nose: number };

/** The plan with the camera's numbers its CSS had before the script ran (DESCENT.unset), the rush as drawn. */
export function unsetCamera(plan: DescentPlan): DescentPlan {
    const { above, start, sink } = DESCENT.unset;
    return { ...plan, above, start, sink, plunge: start + sink * DESCENT.plunge };
}

/** The camera's way down and its rush of bubbles, for this screen, drawn with `random`; each bubble's style from the
 * visit's mix, as the tank's own. */
export function planDescent(random: Random, screen: Screen, mix: Mix): DescentPlan {
    const start = within(random, DESCENT.start);
    const sink = within(random, DESCENT.sink);
    const { rush } = DESCENT;
    const glyphs = Array.from(GLYPHS.round);
    return {
        above: within(random, DESCENT.above[screen]),
        start,
        sink,
        plunge: start + sink * DESCENT.plunge,
        rush: Array.from({ length: drawCount(random, rush.count[screen]) }, () => ({
            style: styleOf(mix, random, MOTIF_STYLES),
            glyph: drawOne(random, glyphs) ?? 'o',
            across: random(),
            from: within(random, rush.from),
            size: within(random, rush.size),
            rise: within(random, rush.rise),
            sway: within(random, rush.sway) * (random() < 0.5 ? -1 : 1),
            took: within(random, rush.took),
            after: within(random, rush.after)
        }))
    };
}

/** A fish of the first cast that comes in alone, ahead of the rest: the visitor's own, or the one the page's link
 * names. That one comes in where it swims, so its card opens as soon as it is in (attention.ts): past a wall, its whole
 * length to swim in would keep the card back for seconds. */
export type First = 'own' | 'linked';

/** A way, drawn by ENTRY's weights: the school left out for a fish alone, past a wall too for a linked one. */
function drawWay(random: Random, first: First | undefined): Way {
    const left: readonly Way[] = first === 'linked' ? ['school', 'side'] : first ? ['school'] : [];
    return drawWeighted(
        random,
        ENTRY.ways.filter(({ way }) => !left.includes(way))
    ).way;
}

/** How one fish comes in on its own, during the visit: one of `planEntries`, `first` if it must be in sight soon. */
export function planEntry(random: Random, first?: First): Entry {
    return planEntries(random, 1, first ? [first] : [])[0]!;
}

/** How each of `count` fish comes in, in the cast's order, drawn with `random`: the first ones are `first`, in order,
 * each alone, the very first before the others and the second after it. */
export function planEntries(random: Random, count: number, first: readonly First[] = []): Entry[] {
    const entries: Entry[] = [];
    while (entries.length < count) {
        const alone = first[entries.length];
        const way = drawWay(random, alone);
        const lead = entries.length === 0 ? ENTRY.lead : ENTRY.next;
        const after = within(random, alone ? lead : way === 'fall' ? ENTRY.fallAfter : ENTRY.after);
        if (way === 'appear') {
            entries.push({ way, after });
            continue;
        }
        const height = within(random, ENTRY.height);
        if (way === 'school') {
            const { size, apart, spread } = ENTRY.school;
            const side = drawOne(random, SIDES);
            const members = Math.min(drawCount(random, size), count - entries.length);
            // One after another, each a gap drawn behind the one before
            for (let member = 0, at = after; member < members; member++, at += within(random, apart))
                entries.push({
                    way: 'side',
                    side,
                    height: Math.min(Math.max(height + between(random, -spread, spread), 0), 1),
                    after: at
                });
        } else if (way === 'side') entries.push({ way, side: drawOne(random, SIDES), height, after });
        else if (way === 'fall') {
            const { took, nose, bubbles } = LAUNCH.dive;
            entries.push({
                way,
                facing: drawOne(random, SIDES),
                across: within(random, LAUNCH.dive.across),
                height,
                after,
                above: within(random, ENTRY.fall.above),
                fell: within(random, ENTRY.fall.fell),
                took: within(random, took),
                nose: within(random, nose),
                bubbles: drawCount(random, bubbles)
            });
        } else
            entries.push({
                way,
                facing: drawOne(random, SIDES),
                across: within(random, LAUNCH.dive.across),
                height,
                after,
                took: within(random, ENTRY.rise.took),
                nose: within(random, ENTRY.rise.nose)
            });
    }
    return entries;
}
