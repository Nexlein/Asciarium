// The seabed's creatures and things that are drawn, each in both its styles: a figure in pixels
// (docs/adr/0029-small-creatures-are-pixel-art.md) and a model in low poly (docs/adr/0076-low-poly-on-the-seabed.md). A
// new one joins the list here. Pure: no page.
import type { Random } from '../world/chance.ts';
import * as figures from './figures.ts';
import * as animals from './low-poly/animals.ts';
import type { Model } from './low-poly/model.ts';
import * as shells from './low-poly/shells.ts';
import * as wreck from './low-poly/wreck.ts';
import type { Thing } from './looks.ts';
import type { Figure } from './pixels.ts';

/** Each kind, by its name, and what draws it in either style. */
export const THINGS = {
    crab: { pixel: figures.crab, facets: animals.crab },
    hermit: { pixel: figures.hermit, facets: animals.hermit },
    shrimp: { pixel: figures.shrimp, facets: animals.shrimp },
    snail: { pixel: figures.snail, facets: animals.snail },
    seahorse: { pixel: figures.seahorse, facets: animals.seahorse },
    clam: { pixel: figures.clam, facets: shells.clam },
    scallop: { pixel: figures.scallop, facets: shells.scallop },
    cockle: { pixel: figures.cockle, facets: shells.cockle },
    spiral: { pixel: figures.spiral, facets: shells.spiral },
    urchin: { pixel: figures.urchin, facets: shells.urchin },
    pebbles: { pixel: figures.pebbles, facets: shells.pebbles },
    bottle: { pixel: figures.bottle, facets: wreck.bottle },
    anchor: { pixel: figures.anchor, facets: wreck.anchor },
    chest: { pixel: figures.chest, facets: wreck.chest }
} as const satisfies Record<string, { pixel: (random: Random) => Figure; facets: (random: Random) => Model }>;

export type Kind = keyof typeof THINGS;

/** A thing of this kind, drawn in this style with `random`. */
export const drawThing = (kind: Kind, style: 'pixel' | 'facets', random: Random): Thing => THINGS[kind][style](random);
