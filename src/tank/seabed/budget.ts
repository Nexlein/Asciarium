// How much the seabed holds, per screen (docs/adr/0028-the-seabed-is-drawn-at-random.md): every count, size and chance
// of a piece the composer draws within, in one place, so the floor can be made fuller or quieter here alone; the draws
// that only pick a side, a shape or a look stay where they are drawn. A phone's floor is narrower and lighter.
import { between } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Screen } from '../world/screen-kind.ts';

/** A range a number is drawn within. */
export interface Range {
    least: number;
    most: number;
}

/** A number drawn within a range. */
export function within(random: Random, { least, most }: Range): number {
    return between(random, least, most);
}

export interface Budget {
    /** How many scenes (a reef, a garden, a wreck, a meadow) are drawn for the floor: one per this many columns,
     * within the range. Those that would not fit are left out. */
    scenes: Range & { columnsEach: number };
    /** How far a scene may stand past each side of the floor, in columns: a phone's floor is cut at its edges. */
    overhang: number;
    /** The open sand on a reef's anemone side, in columns; its other side takes what its grass and snail need. */
    reefMargin: number;
    /** The reef's rock, by size (0 the smallest, 1 the largest a rock may be: src/tank/seabed/pieces.ts). */
    rock: Range;
    /** A garden's pieces, how many, and how large. */
    garden: Range & { size: Range };
    /** Stalks of kelp behind a reef's rock. */
    kelp: Range & { height: Range };
    /** Small things on the open sand, per 100 columns, each where it fits. */
    trinkets: number;
    /** How likely each extra is, from 0 to 1. */
    chance: {
        /** A smaller rock against the reef's. */
        sideRock: number;
        /** A cave at a large rock's foot, and eyes in it. */
        cave: number;
        eyes: number;
        /** Worms on the rock's top, else a small coral. */
        worms: number;
        /** A snail by the reef, a seahorse in its kelp. */
        snail: number;
        seahorse: number;
        /** The wreck: a bottle, else an anchor; a clam beside it, else a scallop now and then. */
        bottle: number;
        clam: number;
        scallop: number;
        /** A crab that crosses the floor now and then. */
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
    };
    /** The most things one floor draws in pixels or mixed, of those that may be drawn either way: past it, the others
     * come in characters (docs/adr/0032-ascii-and-pixel-art-mixed.md). */
    pixels: number;
    /** Of the living things that may move (grass, kelp, anemones, worms, eyes, a clam, sea flowers, a garden's corals,
     * a hermit crab, a snail, a shrimp, a seahorse), the share that does, and how many at most. */
    moving: { share: number; most: number };
}

export const BUDGET: Readonly<Record<Screen, Budget>> = {
    wide: {
        scenes: { least: 2, most: 4, columnsEach: 65 },
        overhang: 0,
        reefMargin: 6,
        rock: { least: 0.3, most: 0.9 },
        garden: { least: 2, most: 3, size: { least: 0, most: 1 } },
        kelp: { least: 1, most: 3, height: { least: 7, most: 12 } },
        trinkets: 1.4,
        chance: {
            sideRock: 0.6,
            cave: 0.5,
            eyes: 0.7,
            worms: 0.55,
            snail: 0.35,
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
        pixels: 12,
        moving: { share: 0.7, most: 24 }
    },
    phone: {
        scenes: { least: 2, most: 3, columnsEach: 26 },
        overhang: 8,
        reefMargin: 4,
        rock: { least: 0, most: 0.5 },
        garden: { least: 2, most: 2, size: { least: 0, most: 0.4 } },
        kelp: { least: 1, most: 2, height: { least: 6, most: 10 } },
        trinkets: 1.6,
        chance: {
            sideRock: 0.2,
            cave: 0.5,
            eyes: 0.7,
            worms: 0.55,
            snail: 0.2,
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
        pixels: 6,
        moving: { share: 0.6, most: 10 }
    }
};
