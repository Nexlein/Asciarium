// How much the seabed holds, per screen (docs/adr/0028-the-seabed-is-drawn-at-random.md): every count, size and chance
// of a piece the composer draws within, in one place, so the floor can be made fuller or quieter here alone. A piece's
// own shape, the draws that only pick a side, a shape or a look, stays with it, its ranges named at the top of its file
// (pieces.ts, ground.ts, motifs.ts, twins.ts, parts.ts, reef.ts, scenes.ts, compose.ts, figures/, low-poly/, relief/:
// docs/adr/0048-the-seabed-s-budget-and-its-pieces-ranges.md). A phone's floor is narrower and lighter; what both
// screens hold alike is written once (SAME). Pure: no page.
import type { Range } from '../world/chance.ts';
import type { Screen } from '../world/screen-kind.ts';

/** How thick grains lie, as a chance from 0 to 1 in each cell: `from`, and `deeper` more for each row down, counted
 * from the sand's line or from the sediment's top row. */
interface Grains {
    from: number;
    deeper: number;
}

export interface Budget {
    /** How many scenes (a reef, a garden, a wreck, a meadow) are drawn for the floor: one per this many columns, up to
     * `stray` more or fewer, within the range, whose most is not always reached however wide the floor is. Those that
     * would not fit are left out. */
    scenes: { count: Range; columnsEach: number; stray: number };
    /** Anemones on the open sand past the one every floor has, per 100 columns, each where it fits. */
    moreAnemones: Range;
    /** How far a scene may stand past each side of the floor, in columns: a phone's floor is cut at its edges. */
    overhang: number;
    /** The open sand on a reef's anemone side, in columns; its other side takes what its grass and snail need. */
    reefMargin: Range;
    /** The reef's rock, and the smaller one against it, by size (0 the smallest, 1 the largest a rock may be:
     * src/tank/seabed/pieces.ts); the grass at its foot by size, 0 to 1, as every bed of grass and sea flowers. */
    rock: Range;
    sideRockSize: Range;
    reefGrass: Range;
    /** How many worms a rock's top holds, if it is wide enough (whether it holds any: `chance.worms`). */
    wormCount: Range;
    /** A garden's pieces, how many, and how large; the grass or sea flowers at its edges, how large. A garden is a few
     * corals: on a phone two, as a range round two would leave one alone or crowd its floor with three. */
    garden: { count: Range; size: Range; edge: Range };
    /** A meadow's beds, how many, and how large its sea flowers and its grass. */
    meadow: { beds: Range; flowers: Range; grass: Range };
    /** Stalks of kelp behind a reef's rock. */
    kelp: { count: Range; height: Range };
    /** Small things on the open sand, per 100 columns, each where it fits: a starfish, a few sea flowers (as large as
     * `posySize`), or a shell or pebbles, each by its share of the draws (`shares`, weights that sum to 1). */
    trinkets: { per100: Range; shares: { star: number; posy: number; trinket: number }; posySize: Range };
    /** The grains in the sand and in the footer's sediment, and how many shells lie buried in the sediment, per 100
     * columns. */
    grains: { sand: Grains; sediment: Grains };
    buried: Range;
    /** How likely each extra is, from 0 to 1. */
    chance: {
        /** A smaller rock against the reef's (how large: `sideRockSize`). */
        sideRock: number;
        /** A cave at a large rock's foot, and eyes in it. */
        cave: number;
        eyes: number;
        /** Worms on the rock's top, else a small coral. */
        worms: number;
        /** A stalk of kelp drawn farther back. */
        farKelp: number;
        /** A snail by the reef or on open sand, a seahorse in its kelp. */
        snail: number;
        seahorse: number;
        /** The wreck: a bottle, else an anchor; a clam beside it, else a scallop now and then. */
        bottle: number;
        clam: number;
        scallop: number;
        /** A crab that crosses the floor now and then, one at most: it goes from side to side, and has it to itself. */
        crab: number;
        /** A treasure chest by a wreck, rare. */
        chest: number;
        /** Sea flowers at a garden's edge, else grass now and then; a starfish by a wreck; a hermit crab and a shrimp
         * on the open sand; an urchin by a wreck or in a meadow. */
        flowers: number;
        grass: number;
        starfish: number;
        hermit: number;
        shrimp: number;
        urchin: number;
        /** A small thing on the sand or in the sediment a shell, not pebbles, whichever way it is drawn. */
        shell: number;
    };
    /** The most things one floor draws in pixels, in low poly or mixed, of those that may come in characters: past it,
     * they all come in characters (docs/adr/0085-the-whole-seabed-in-three-styles.md). */
    drawn: number;
    /** Of the living things that may move (grass, kelp, anemones, worms, eyes, a clam, sea flowers, a garden's corals,
     * a hermit crab, a snail, a shrimp, a seahorse), the share that does, and how many at most. */
    moving: { share: number; most: number };
}

/** What both screens' floors hold alike, spread into each. */
const SAME = {
    sideRockSize: [0, 0.25],
    reefGrass: [0, 1],
    wormCount: [2, 4],
    meadow: { beds: [2, 3], flowers: [0, 0.8], grass: [0, 0.5] },
    grains: { sand: { from: 0.1, deeper: 0.1 }, sediment: { from: 0.08, deeper: 0.05 } },
    buried: [1, 3]
} as const satisfies Partial<Budget>;
/** The garden's edges, the small things' shares and their posies' size, and the chances, alike on both screens. */
const EDGE: Range = [0, 0.6];
const SMALL = { shares: { star: 0.25, posy: 0.3, trinket: 0.45 }, posySize: [0, 0.5] } as const;
const CHANCES = { farKelp: 0.4, shell: 0.4 } as const;

export const BUDGET: Readonly<Record<Screen, Budget>> = {
    wide: {
        ...SAME,
        scenes: { count: [2, 5], columnsEach: 65, stray: 1 },
        moreAnemones: [0, 0.6],
        overhang: 0,
        reefMargin: [5, 8],
        rock: [0.3, 0.9],
        garden: { count: [2, 3], size: [0, 1], edge: EDGE },
        kelp: { count: [1, 3], height: [7, 12] },
        trinkets: { per100: [1, 1.8], ...SMALL },
        chance: {
            ...CHANCES,
            sideRock: 0.6,
            cave: 0.5,
            eyes: 0.7,
            worms: 0.55,
            snail: 0.5,
            seahorse: 0.3,
            bottle: 0.7,
            clam: 0.6,
            scallop: 0.6,
            crab: 0.7,
            chest: 0.2,
            flowers: 0.6,
            grass: 0.6,
            starfish: 0.5,
            hermit: 0.4,
            shrimp: 0.7,
            urchin: 0.5
        },
        drawn: 28,
        moving: { share: 0.7, most: 24 }
    },
    phone: {
        ...SAME,
        scenes: { count: [2, 3], columnsEach: 26, stray: 0.5 },
        moreAnemones: [0, 1.6],
        overhang: 8,
        reefMargin: [4, 5],
        rock: [0, 0.5],
        garden: { count: [2, 2], size: [0, 0.4], edge: EDGE },
        kelp: { count: [1, 2], height: [6, 10] },
        trinkets: { per100: [1.2, 2], ...SMALL },
        chance: {
            ...CHANCES,
            sideRock: 0.2,
            cave: 0.5,
            eyes: 0.7,
            worms: 0.55,
            snail: 0.45,
            seahorse: 0.2,
            bottle: 0.7,
            clam: 0.5,
            scallop: 0.5,
            crab: 0.5,
            chest: 0.15,
            flowers: 0.5,
            grass: 0.5,
            starfish: 0.5,
            hermit: 0.3,
            shrimp: 0.5,
            urchin: 0.4
        },
        drawn: 12,
        moving: { share: 0.6, most: 10 }
    }
};
