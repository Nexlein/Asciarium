// The seabed's creatures and things that are drawn, each in both its styles: a figure in pixels
// (docs/adr/0029-small-creatures-are-pixel-art.md) and a model in low poly (docs/adr/0076-low-poly-on-the-seabed.md). A
// new one joins the list here. Pure: no page.
import type { Random } from '../world/chance.ts';
import * as pixelAnimals from './figures/animals.ts';
import * as pixelShells from './figures/shells.ts';
import { shrimp } from './figures/shrimp.ts';
import * as pixelWreck from './figures/wreck.ts';
import * as animals from './low-poly/animals.ts';
import type { Model } from './low-poly/model.ts';
import * as shells from './low-poly/shells.ts';
import * as wreck from './low-poly/wreck.ts';
import type { Figure } from './figures/figure.ts';

/** Each kind, by its name, and what draws it in either style. */
export const THINGS = {
    crab: { pixel: pixelAnimals.crab, facets: animals.crab },
    hermit: { pixel: pixelAnimals.hermit, facets: animals.hermit },
    shrimp: { pixel: shrimp, facets: animals.shrimp },
    snail: { pixel: pixelAnimals.snail, facets: animals.snail },
    seahorse: { pixel: pixelAnimals.seahorse, facets: animals.seahorse },
    clam: { pixel: pixelShells.clam, facets: shells.clam },
    scallop: { pixel: pixelShells.scallop, facets: shells.scallop },
    cockle: { pixel: pixelShells.cockle, facets: shells.cockle },
    spiral: { pixel: pixelShells.spiral, facets: shells.spiral },
    urchin: { pixel: pixelShells.urchin, facets: shells.urchin },
    pebbles: { pixel: pixelShells.pebbles, facets: shells.pebbles },
    bottle: { pixel: pixelWreck.bottle, facets: wreck.bottle },
    anchor: { pixel: pixelWreck.anchor, facets: wreck.anchor },
    chest: { pixel: pixelWreck.chest, facets: wreck.chest }
} as const satisfies Record<string, { pixel: (random: Random) => Figure; facets: (random: Random) => Model }>;

export type Kind = keyof typeof THINGS;

/** A thing of this kind, drawn in this style with `random`. */
export const drawThing = (kind: Kind, style: 'pixel' | 'facets', random: Random): Figure | Model =>
    THINGS[kind][style](random);
