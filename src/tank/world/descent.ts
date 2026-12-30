// The page arrives from above the water (docs/adr/0036-the-page-arrives-from-above-the-water.md): the camera starts
// over the sea and sinks into the tank, a rush of bubbles rises past as it breaks the surface, and the first fish come
// in one by one, each its own way: past a wall, alone or in a small school, out of the water where it swims, falling
// from the sky, or up from the floor. Every number is drawn within a range, so no two arrivals are alike. Pure:
// descent-view.ts plays it, arrivals.ts lets the fish in (sim.ts swims them).
import { between, drawCount, drawOne, drawWeighted, within } from './chance.ts';
import type { Random, Range } from './chance.ts';
import { GLYPHS } from './glyphs.ts';
import { LAUNCH, SIDES } from './launch.ts';
import { MOTIF_STYLES, styleOf } from './mix.ts';
import type { Mix, MotifStyle } from './mix.ts';
import type { Screen } from './screen-kind.ts';

/** How long the arrival is: `full` the first time a visitor comes that day, `short` once they have seen it
 * (docs/adr/0081-a-shorter-arrival-the-same-day.md). */
export type Length = 'full' | 'short';

/** The camera's way down, the rush of bubbles and the way the words come in, as ranges. */
export const DESCENT = {
    /** What sets the two apart. How far above the surface the camera starts (`above`), a share of the screen's height;
     * seconds it holds there before it starts down (`start`), and seconds it takes to come to rest under the surface
     * (`sink`); seconds a bubble of the rush rises for (`rises`); and how soon the first fish come in (`pace`), one
     * number for all of them: a share of the seconds `ENTRY` gives. In full, long enough to take in the sky; short,
     * from high up or from just over the water. */
    full: {
        above: { wide: [0.42, 0.58], phone: [0.36, 0.48] },
        start: [1, 1.4],
        sink: [1.7, 2.1],
        rises: [1.1, 2.3],
        pace: [0.6, 1]
    },
    short: {
        above: { wide: [0.2, 0.52], phone: [0.18, 0.44] },
        start: [0.1, 0.3],
        sink: [0.9, 1.2],
        rises: [0.8, 1.6],
        pace: [0.35, 0.6]
    },
    /** When it breaks the surface, a share of its time down. */
    plunge: 0.86,
    /** The camera's numbers before the script draws its own: descent.css's on .home and .tank. A script late to run
     * keeps them, as the camera is on its way already. */
    unset: { above: 0.5, start: 1.2, sink: 1.9 },
    /** The flash on the water as it breaks the surface: seconds it lasts, and how bright it is at most. */
    flash: { took: [0.5, 0.95], bright: [0.5, 1] },
    /** How the words, their buttons and the bar come in, each drawn alone, so in any order: when, and how long it
     * takes, shares of the camera's time down; from how far aside and how far down, in rem (below 0, left and up). */
    parts: { from: [0.68, 0.92], took: [0.28, 0.45], aside: [-0.9, 0.9], down: [-0.7, 0.9] },
    rush: {
        count: { wide: [45, 90], phone: [22, 45] },
        /** In pixels, times one `grain` for the whole rush: a fine fizz on one visit, large bubbles on another. */
        size: [10, 30],
        grain: [0.7, 1.3],
        /** Where a bubble starts, and how far it rises: shares of the screen's height, from the top. */
        from: [0.45, 1.2],
        rise: [0.6, 1.4],
        /** How far it sways either way, in pixels; seconds after the plunge it shows. */
        sway: [4, 18],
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

/** How a part of the page comes in, as `DESCENT.parts` has it. */
export type PartIn = Record<keyof typeof DESCENT.parts, number>;

export interface DescentPlan {
    /** How far above the surface the camera starts, a share of the screen's height. */
    above: number;
    /** Seconds before it starts down; seconds it takes; seconds from the start of the page to when it breaks the
     * surface. */
    start: number;
    sink: number;
    plunge: number;
    flash: Record<keyof typeof DESCENT.flash, number>;
    parts: Record<'words' | 'buttons' | 'bar', PartIn>;
    rush: RushBubble[];
    cast: CastPlan;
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
    /** Each visit's first cast has a favourite way, so many times likelier than its weight: on one visit most fall from
     * the sky, on another most rise from the floor. Never past a wall alone, already the likeliest and the slowest to
     * be seen: the water would stay empty for seconds. */
    favour: [1, 14],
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

/** What the fish of one first cast share: how likely each way in is, and how soon they come (`pace`, of DESCENT). */
export interface CastPlan {
    ways: readonly { way: Way; weight: number }[];
    pace: number;
}

/** A fish on its own, during the visit: the ways as likely as `ENTRY` has them, at its times. */
const ALONE: CastPlan = { ways: ENTRY.ways, pace: 1 };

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

/** When a camera that starts down at `start`, for `sink` seconds, breaks the surface. */
const plungeOf = (start: number, sink: number) => start + sink * DESCENT.plunge;

/** Whether the camera is on its way down already, `now` seconds into the page, by the numbers its CSS gave it. */
export const isUnderWay = (now: number) => now > DESCENT.unset.start;

/** The plan as the camera can still play it, `now` seconds into the page: on its way down already, by the numbers its
 * CSS gave it (DESCENT.unset), the rest as drawn; else as drawn, its start no sooner than now. */
export function playedFrom(plan: DescentPlan, now: number): DescentPlan {
    const { above, start, sink } = isUnderWay(now) ? DESCENT.unset : { ...plan, start: Math.max(plan.start, now) };
    return { ...plan, above, start, sink, plunge: plungeOf(start, sink) };
}

/** What the first fish share, as soon as `pace` has it: the ways in, one of them favoured. */
function castPlan(random: Random, pace: Range): CastPlan {
    const favourite = drawOne(
        random,
        ENTRY.ways.filter(({ way }) => way !== 'side')
    );
    const favour = within(random, ENTRY.favour);
    return {
        ways: ENTRY.ways.map((one) => (one === favourite ? { ...one, weight: one.weight * favour } : one)),
        pace: within(random, pace)
    };
}

/** A page's arrival this long, for this screen, drawn with `random`: the camera's way down, its flash and its rush of
 * bubbles, each bubble's style from the visit's mix, as the tank's own; how the words and the bar come in; and what the
 * first fish share. */
export function planDescent(random: Random, screen: Screen, mix: Mix, length: Length): DescentPlan {
    const { above, start: starts, sink: sinks, rises, pace } = DESCENT[length];
    const { flash, parts, rush } = DESCENT;
    const start = within(random, starts);
    const sink = within(random, sinks);
    const grain = within(random, rush.grain);
    const glyphs = Array.from(GLYPHS.round);
    const partIn = (): PartIn => ({
        from: within(random, parts.from),
        took: within(random, parts.took),
        aside: within(random, parts.aside),
        down: within(random, parts.down)
    });
    return {
        above: within(random, above[screen]),
        start,
        sink,
        plunge: plungeOf(start, sink),
        flash: { took: within(random, flash.took), bright: within(random, flash.bright) },
        // The bar runs to the page's edge: from aside, it would widen the page
        parts: { words: partIn(), buttons: partIn(), bar: { ...partIn(), aside: 0 } },
        rush: Array.from({ length: drawCount(random, rush.count[screen]) }, () => ({
            style: styleOf(mix, random, MOTIF_STYLES),
            glyph: drawOne(random, glyphs) ?? 'o',
            across: random(),
            from: within(random, rush.from),
            size: within(random, rush.size) * grain,
            rise: within(random, rush.rise),
            sway: within(random, rush.sway) * (random() < 0.5 ? -1 : 1),
            took: within(random, rises),
            after: within(random, rush.after)
        })),
        cast: castPlan(random, pace)
    };
}

/** A fish of the first cast that comes in alone, ahead of the rest: the visitor's own, or the one the page's link
 * names. That one comes in where it swims, so its card opens as soon as it is in (attention.ts): past a wall, its whole
 * length to swim in would keep the card back for seconds. */
export type First = 'own' | 'linked';

/** One of `ways`, drawn by their weights: the school left out for a fish alone, past a wall too for a linked one. */
function drawWay(random: Random, ways: CastPlan['ways'], first: First | undefined): Way {
    const left: readonly Way[] = first === 'linked' ? ['school', 'side'] : first ? ['school'] : [];
    return drawWeighted(
        random,
        ways.filter(({ way }) => !left.includes(way))
    ).way;
}

/** How one fish comes in on its own, during the visit: one of `planEntries`, `first` if it must be in sight soon. */
export function planEntry(random: Random, first?: First): Entry {
    return planEntries(random, 1, ALONE, first ? [first] : [])[0]!;
}

/** How each of `count` fish comes in, in the cast's order, drawn with `random`: the first ones are `first`, in order,
 * each alone, the very first before the others and the second after it. */
export function planEntries(
    random: Random,
    count: number,
    { ways, pace }: CastPlan,
    first: readonly First[] = []
): Entry[] {
    const entries: Entry[] = [];
    while (entries.length < count) {
        const alone = first[entries.length];
        const way = drawWay(random, ways, alone);
        const lead = entries.length === 0 ? ENTRY.lead : ENTRY.next;
        const after = pace * within(random, alone ? lead : way === 'fall' ? ENTRY.fallAfter : ENTRY.after);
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
            for (let member = 0, at = after; member < members; member++, at += pace * within(random, apart))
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
