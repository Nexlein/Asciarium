// The seabed's other scenes (docs/adr/0028-the-seabed-is-drawn-at-random.md): a coral garden, a wreck and a meadow,
// each a row of parts (parts.ts) that belong together, the reef apart (reef.ts). A scene is measured first, then placed
// where the composer spreads it (compose.ts); placing it lays its still pieces on the ground and lists its living
// things. Pure: no page.
import { drawCount, drawUpTo, shuffled, within } from '../world/chance.ts';
import { widthOf } from './grid.ts';
import { BUSH, FAN, TUBES, alive, coral, creature, flowerBed, made, prop, star, tuft } from './parts.ts';
import type { Coral, Lay, Part } from './parts.ts';

/** The corals a garden draws from, each at most once; a new one joins the list here. */
const CORALS = [BUSH, FAN, TUBES] as const;

/** A scene of parts side by side, `gap` columns apart and `margin` columns in from its sides, all on one patch of
 * level sand: its width is theirs, so what it lays down stays within it. */
function sideBySide(lay: Lay, parts: readonly Part[], gap: number, margin: number): Part {
    const width = parts.reduce((sum, part) => sum + part.width + gap, -gap) + 2 * margin;
    return {
        width,
        put(col) {
            lay.ground.settle(col + 1, width - 2);
            let at = col + margin;
            for (const part of parts) {
                part.put(at);
                at += part.width + gap;
            }
        }
    };
}

/** A garden's coral, a living thing. */
function grown(lay: Lay, kind: Coral, size: number): Part {
    const { corals } = lay.seabed;
    const piece = coral(lay, kind, size);
    if (!Array.isArray(piece)) return creature(lay, piece, corals);
    const put = (col: number) => corals.push({ ...alive(lay, col, lay.ground.surface(col)), sprite: piece });
    return { width: widthOf(piece), put };
}

/** A coral garden: a few corals of different kinds side by side, in any order, grass or sea flowers at its edges. */
export function garden(lay: Lay): Part {
    const { random, budget } = lay;
    const count = drawCount(random, budget.garden.count);
    const corals = shuffled(CORALS, random)
        .slice(0, count)
        .map((kind) => grown(lay, kind, within(random, budget.garden.size)));
    // Grass at one edge now and then; at the other, sea flowers or grass now and then
    const left = random() < budget.chance.grass ? tuft(lay, within(random, budget.garden.edge)) : undefined;
    const right =
        random() < budget.chance.flowers
            ? flowerBed(lay, within(random, budget.garden.edge))
            : random() < budget.chance.grass
              ? tuft(lay, within(random, budget.garden.edge))
              : undefined;
    // Laid either way
    const laid = [left, ...corals, right].filter((part) => part !== undefined);
    return sideBySide(lay, random() < 0.5 ? laid : laid.toReversed(), 1, 1);
}

/** A wreck: a bottle or an anchor; a clam or a scallop beside it, a starfish, an urchin now and then, and rarely a
 * treasure chest, which opens now and then. */
export function wreck(lay: Lay): Part {
    const { random, budget, seabed } = lay;
    const thing = made(lay, random() < budget.chance.bottle ? 'bottle' : 'anchor');
    const shell = random() < budget.chance.clam ? 'clam' : random() < budget.chance.scallop ? 'scallop' : undefined;
    const starred = random() < budget.chance.starfish;
    const spiny = random() < budget.chance.urchin;
    const treasure = random() < budget.chance.chest;
    const parts: (Part | undefined)[] = [
        starred ? star(lay) : undefined,
        prop(lay, thing),
        treasure ? creature(lay, made(lay, 'chest'), seabed.chests) : undefined,
        shell === 'clam' ? creature(lay, made(lay, 'clam'), seabed.clams) : shell && prop(lay, made(lay, 'scallop')),
        spiny ? prop(lay, made(lay, 'urchin')) : undefined
    ];
    const laid = parts.filter((part) => part !== undefined);
    return sideBySide(lay, shuffled(laid, random), 2, 2);
}

/** A meadow: beds of sea flowers between tufts of grass, an urchin among them now and then. */
export function meadow(lay: Lay): Part {
    const { random, budget } = lay;
    // Flowers first, or grass
    const start = drawUpTo(random, 1);
    const { beds, flowers: bloomSize, grass: grassSize } = budget.meadow;
    const count = drawCount(random, beds);
    const bedAt = (i: number) =>
        i % 2 === start ? flowerBed(lay, within(random, bloomSize)) : tuft(lay, within(random, grassSize));
    const laid = Array.from({ length: count }, (_, i) => bedAt(i));
    if (random() < budget.chance.urchin) laid.splice(drawUpTo(random, count), 0, prop(lay, made(lay, 'urchin')));
    return sideBySide(lay, laid, 1, 1);
}
