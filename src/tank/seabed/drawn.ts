// The seabed once in the page: what draw.ts puts there, and what moves it (life/) or has it lean in a current
// (src/tank/draw/water/current-view.ts) reads. Types only.
import type { Styled } from './elements.ts';
import type { Spot, Way } from './life/grazing.ts';
import type { Living } from './types.ts';

/** Something that shows one of its poses at a time: a worm's plume out or in, a clam shut or open, eyes open or
 * blinking, sea flowers open or shut, a hermit crab out of its shell or in it, a chest shut or open. */
export interface Posed {
    kind: 'plume' | 'clam' | 'eyes' | 'bloom' | 'hermit' | 'chest';
    living: Living;
    poses: [Styled, Styled];
}

/** A creature that crawls: where it stands, and which way it faces; how wide it is, and how far it roams at most, in
 * pixels; the sand it may creep along, wholly in sight, a place per column, from left to right. */
export interface Crawling {
    element: HTMLElement | SVGSVGElement;
    foot: Spot;
    isLeftward: boolean;
    wide: number;
    reach: number;
    way: Way;
}

/** What crawls on the sand. */
export interface Crawler extends Crawling {
    living: Living;
}

/** The seabed in the page: what moves, by how it moves, and how to take it all out. */
export interface DrawnSeabed {
    /** Kelp and grass, which lean from their foot. */
    sways: { living: Living; element: Styled; kind: 'kelp' | 'grass' }[];
    anemones: { living: Living; tentacles: Styled[] }[];
    posed: Posed[];
    snails: Crawler[];
    seahorses: { living: Living; element: Styled }[];
    /** Shrimps, their legs one way then the other. */
    shrimps: (Crawler & { steps: [Styled, Styled] })[];
    /** What drifts through hues: a garden's corals, sea flowers. */
    glows: { living: Living; elements: Styled[] }[];
    /** The crab, its two steps, its stop with claws up, and the ways it may cross: along the sand line and, if the
     * floor has rocks, over them; a point per column, in pixels from the floor's foot. */
    crab?: {
        element: HTMLElement;
        walk: HTMLElement;
        halt: Styled;
        steps: [Styled, Styled];
        ways: [Way, ...Way[]];
        /** How wide it is, in pixels. */
        wide: number;
        tempo: number;
    };
    /** The top of what stands on the floor, sand or rock, in rows over the floor's foot, a column each from the
     * plane's left; the layer they stand in, and its columns' width: crumbs of food rest there (world/sim/meals.ts). */
    sand: { layer: HTMLElement; cell: number; tops: number[] };
    /** What leans in a current (src/tank/draw/water/current-view.ts). */
    leaning: Leaning[];
    remove(): void;
}

/** What stands and leans from its foot, all its poses alike: its kind, which says how supple it is, and where it is
 * across the tank, in pixels. */
export interface Leaning {
    elements: readonly (HTMLElement | SVGElement)[];
    kind: 'kelp' | 'grass' | 'bloom' | 'plume' | 'anemone' | 'seahorse';
    x: number;
}
