import { describe, expect, it, vi } from 'vitest';
import { spanOf } from '../../../tests/shapes.ts';
import { OVERHANG } from '../screen/bounds.ts';
import { seeded } from '../world/chance.ts';
import { ASCII_ONLY } from '../world/mix.ts';
import type { Mix } from '../world/mix.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import { BUDGET } from './budget.ts';
import { composeSeabed, livingOf } from './compose.ts';
import type { Creature, Seabed } from './types.ts';
import { GRID, hasClass, widthOf } from './grid.ts';
import type { CellMotif, Sprite } from './grid.ts';
import { ROAM, cellsOf, sizeOf } from './looks.ts';
import type { Look } from './looks.ts';
import { ANEMONE } from './scenes.ts';
import { THINGS } from './things.ts';

// What each thing drawn for a floor is, by the kind asked for: the wrecks' own things are never twins
const { kinds } = vi.hoisted(() => ({ kinds: new WeakMap<object, string>() }));
vi.mock('./things.ts', async (original) => {
    const real = await original<typeof import('./things.ts')>();
    const drawThing: typeof real.drawThing = (kind, style, random) => {
        const thing = real.drawThing(kind, style, random);
        kinds.set(thing, kind);
        return thing;
    };
    return { ...real, drawThing };
});

/** A wide screen's floor and a phone's, in columns: 1440 and 390 pixels, and the overhang either side, over columns of
 * 7 pixels. */
const WIDE = 213;
const PHONE = 63;
/** The widest floors of each, where most things are drawn: 3440 and 600 pixels. */
const WIDEST = 498;
const LARGE_PHONE = 93;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
/** A visit's mix with some of everything: many twins in pixels, in facets or mixed, as far as a floor's budget lets. */
const MIX: Mix = { ascii: 0.6, pixel: 0.5, facets: 0.5, mixed: 0.3 };
/** One where whatever may come otherwise than in characters does. */
const NO_ASCII: Mix = { ascii: 0, pixel: 1, facets: 1, mixed: 0.5 };

/** A floor drawn from `seed` in that mix. */
function floor(cols: number, screen: 'wide' | 'phone', seed: number, cell: number = GRID.narrowest, mix = MIX): Seabed {
    return composeSeabed(cols, screen, seeded(seed), cell, mix);
}

/** Where something stands on the sand: what it is, its first column, its foot's row and its width. */
interface Foot {
    what: string;
    col: number;
    row: number;
    width: number;
}

/** A drawn thing's foot over columns `column` pixels wide, as far as it roams either way. */
const figureFoot =
    (what: string, roam: number, column: number) =>
    (thing: { col: number; row: number; look: Look }): Foot => ({
        what,
        col: thing.col - roam,
        row: thing.row,
        width: cellsOf(thing.look.thing, column).cols + 2 * roam
    });

/** A drawing's foot. */
const textFoot =
    (what: string) =>
    (thing: { col: number; row: number; sprite: Sprite }): Foot => ({
        what,
        col: thing.col,
        row: thing.row,
        width: widthOf(thing.sprite)
    });

/** The motifs a drawing's cells carry, one for each such cell. */
function motifsOf(sprite: Sprite): CellMotif[] {
    return sprite.flat().flatMap(({ motif }) => (motif ? [motif] : []));
}

/** The column a worm or a stalk of kelp drawn whole stands over. */
const columnOf = ({ col, look }: Creature, column: number) => col + sizeOf(look.thing).wide / column / 2 - 0.5;

/** How many groups of worms are drawn whole, each worm two columns from the next: the first of each group. */
function groupsOf({ plumes, column }: Seabed): number {
    const at = plumes.flatMap((plume) => ('look' in plume ? [columnOf(plume, column)] : []));
    return at.filter((col) => !at.some((other) => Math.abs(col - 2 - other) < 0.01)).length;
}

/** The reefs' rocks that are drawn, each reef's together: they share their colours. */
const cutReefs = ({ rocks }: Seabed) => new Set(rocks.flatMap(({ cut }) => (cut ? [cut.paints] : [])));

/** The twins a floor shows otherwise than in characters, each once: a piece of the grid or a worm's group by the motif
 * its parts share, a reef's rocks by their colours, a fossil by its cell, the rest by what they are. */
function twinsOf(seabed: Seabed): number {
    // The wrecks' own things and a shrimp curled up, which are never twins
    const still = new Set<string | undefined>(['anchor', 'bottle', 'scallop', 'urchin', 'shrimp']);
    return (
        seabed.anemones.filter(({ drawing }) => drawing.style !== 'ascii').length +
        seabed.eyes.filter(({ motifs }) => motifs).length +
        looksOf(seabed.kelp).length +
        looksOf(seabed.grass).length +
        cutReefs(seabed).size +
        seabed.corals.filter((coral) => 'look' in coral || motifsIn([coral.sprite])).length +
        seabed.blooms.filter((bloom) => 'look' in bloom || motifsIn([bloom.open])).length +
        seabed.props.filter(({ look }) => !still.has(kinds.get(look.thing))).length +
        new Set(seabed.plumes.flatMap((plume) => ('motifs' in plume && plume.motifs ? [plume.motifs] : []))).size +
        groupsOf(seabed) +
        new Set(motifsOf(seabed.grid)).size +
        motifsOf(seabed.sediment).length
    );
}

/** The twins a floor shows in characters that, with every twin drawn otherwise, only its budget can have left so:
 * anemones, eyes, rocks, kelp, grass, beds of flowers and buried fossils. The fossils alone, drawn last, on a floor
 * without a reef: a scene may give way there to the anemone, its room given back once the next was drawn. */
function heldBack(seabed: Seabed): number {
    const fossils = seabed.sediment.flat().filter((cell) => hasClass(cell, 'fossil') && !cell.motif).length;
    if (!seabed.rocks.length) return fossils;
    return (
        fossils +
        seabed.anemones.filter(({ drawing }) => drawing.style === 'ascii').length +
        seabed.eyes.filter(({ motifs }) => !motifs).length +
        seabed.rocks.filter(({ cut }) => !cut).length +
        [...seabed.kelp, ...seabed.grass].filter((plant) => !('look' in plant)).length +
        seabed.blooms.filter((bloom) => 'open' in bloom && !motifsIn([bloom.open])).length
    );
}

/** Whether a motif is in pixels, rows of letters, and not in low poly. */
const isRows = (motif: CellMotif) => Array.isArray(motif);

/** Whether a look is in pixels, or in low poly. */
const inPixels = ({ thing }: Look) => 'dyes' in thing || 'reliefs' in thing;
const inFacets = (look: Look) => !inPixels(look);

/** The poses of a thing, however it is drawn. */
const posesOf = ({ thing }: Look): readonly unknown[] => ('reliefs' in thing ? thing.reliefs : thing.poses);

/** As many pixels of a drawing in rows. */
const rowsOf = (pixels: number) => (pixels * PIXEL) / GRID.line;

/** How high a drawn rock is, over its foot, `across` columns from its left, and how high the dark of its cave is there,
 * from where to where, in rows. */
function heightsOf({ cut, profile }: Seabed['rocks'][number], across: number, { column }: Seabed) {
    if (!cut) throw new Error('it is in characters');
    if ('solid' in cut) {
        const { faces, high } = cut.solid;
        const up = (span: ReturnType<typeof spanOf>) => span?.toReversed().map((y) => (high - y) / GRID.line);
        const dark = faces.filter(({ colour }) => colour === 'cave');
        return { rock: up(spanOf(faces, 0, across * column))![1]!, dark: up(spanOf(dark, 0, across * column)) };
    }
    const { wide, high, grains } = cut.relief;
    const x = Math.floor((across * wide) / profile.length);
    const tints = Array.from({ length: high }, (_, up) => grains[(high - 1 - up) * wide + x]?.tint);
    const isDark = tints.includes('cave');
    return {
        rock: rowsOf(tints.findLastIndex(Boolean) + 1),
        dark: isDark ? [rowsOf(tints.indexOf('cave')), rowsOf(tints.lastIndexOf('cave') + 1)] : undefined
    };
}

/** The looks of those of these things that have one. */
const looksOf = (things: object[]) => things.flatMap((thing) => ('look' in thing ? [thing.look as Look] : []));

/** The tints of those of these things that are drawn in lit pixels. */
const tintsIn = (things: object[]) =>
    new Set(
        looksOf(things).flatMap(({ thing }) =>
            'reliefs' in thing ? thing.reliefs.flatMap(({ grains }) => grains.map((grain) => grain?.tint)) : []
        )
    );

/** Whether any of these drawings holds a motif. */
function motifsIn(sprites: Sprite[]): boolean {
    return sprites.flat(2).some(({ motif }) => motif);
}

/** A drawn thing where it stands: its first column, its foot's row. */
type Stood = Pick<Creature, 'col' | 'row' | 'look'>;

/** Where a drawn thing's middle is, in columns. */
const middleOf = ({ cell }: Seabed, { col, look }: Stood) => col + sizeOf(look.thing).wide / cell / 2;

/** What the grid holds under a drawn thing's foot, `beside` columns from its middle. */
const underOf = (seabed: Seabed, thing: Stood, beside = 0) =>
    seabed.grid[seabed.grid.length - thing.row]?.[Math.floor(middleOf(seabed, thing)) + beside];

/** Whether a drawn thing stands on a rock: the reef's small coral. */
const isPerched = (seabed: Seabed, thing: Stood) => underOf(seabed, thing)?.cls.startsWith('rock') ?? false;

/** The columns and rows a drawn thing takes, to the pixel across: its first and the one past its last. */
function boxOf({ column }: Seabed, { col, row, look }: Stood) {
    const { thing } = look;
    const wide = sizeOf(thing).wide / column;
    return { left: col, right: col + wide, foot: row, top: row + cellsOf(thing, column).rows };
}

/** What stands on the sand, from its first column over its width, roaming ones as far as they go. */
function footed(seabed: Seabed): Foot[] {
    return [
        ...seabed.props.filter((prop) => !isPerched(seabed, prop)).map(figureFoot('prop', 0, seabed.column)),
        ...seabed.clams.map(figureFoot('clam', 0, seabed.column)),
        ...seabed.hermits.map(figureFoot('hermit', 0, seabed.column)),
        ...seabed.snails.map(figureFoot('snail', ROAM, seabed.column)),
        ...seabed.shrimps.map(figureFoot('shrimp', ROAM, seabed.column)),
        ...seabed.grass.map((tuft) =>
            'sprite' in tuft ? textFoot('grass')(tuft) : figureFoot('grass', 0, seabed.column)(tuft)
        ),
        ...seabed.corals.map((coral) =>
            'sprite' in coral ? textFoot('coral')(coral) : figureFoot('coral', 0, seabed.column)(coral)
        ),
        ...seabed.chests.map(figureFoot('chest', 0, seabed.column)),
        ...seabed.blooms.map((bloom) =>
            'open' in bloom
                ? textFoot('bloom')({ ...bloom, sprite: bloom.open })
                : figureFoot('bloom', 0, seabed.column)(bloom)
        ),
        ...seabed.anemones.map(({ col, row }) => ({
            what: 'anemone',
            col: col - ANEMONE.foot,
            row,
            width: 2 * ANEMONE.foot + 1
        }))
    ];
}

/** How much stands on a floor: its scenes and its living things. */
function crowd(seabed: Seabed): number {
    return seabed.scenes.length + livingOf(seabed).length;
}

/** How much stands on a floor, on average over the seeds. */
function averageCrowd(cols: number, screen: 'wide' | 'phone'): number {
    return SEEDS.reduce((sum, seed) => sum + crowd(floor(cols, screen, seed)), 0) / SEEDS.length;
}

describe('composeSeabed', () => {
    it('draws the same floor from the same seed, and another from another', () => {
        expect(floor(WIDE, 'wide', 5)).toEqual(floor(WIDE, 'wide', 5));
        expect(floor(WIDE, 'wide', 5).grid).not.toEqual(floor(WIDE, 'wide', 6).grid);
    });

    it('fills the width with an aligned grid, the sand under it, the far dunes and the footer’s sediment', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const) {
            const seabed = floor(cols, screen, 1);
            expect(seabed.cols).toBe(cols);
            expect(seabed.grid.every((line) => line.length === cols)).toBe(true);
            expect(seabed.level).toHaveLength(cols);
            expect(seabed.back).toHaveLength(cols);
            expect(seabed.sediment.every((line) => line.length === cols)).toBe(true);
        }
    });

    it('keeps within the budget: its scenes, and how much moves', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const) {
            const budget = BUDGET[screen];
            for (const seed of SEEDS) {
                const seabed = floor(cols, screen, seed);
                // Those that would not fit are left out: never none
                expect(seabed.scenes.length).toBeGreaterThanOrEqual(1);
                expect(seabed.scenes.length).toBeLessThanOrEqual(budget.scenes.count[1]);
                expect(livingOf(seabed).filter((thing) => thing.moves).length).toBeLessThanOrEqual(budget.moving.most);
                for (const stalk of seabed.kelp) {
                    // Drawn, to a leaf's length, and as many rows as the highest there is
                    const rows = 'look' in stalk ? sizeOf(stalk.look.thing).high / GRID.line : stalk.height;
                    expect(rows).toBeGreaterThanOrEqual(budget.kelp.height[0]);
                    expect(rows).toBeLessThanOrEqual(budget.kelp.height[1] + ('look' in stalk ? 1.5 : 0));
                }
            }
        }
    });

    it('has something to eat the crumbs left on its sand: a crab, or a snail in sight, which always moves', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const) {
            const floors = SEEDS.map((seed) => floor(cols, screen, seed));
            for (const { crab, snails } of floors)
                expect(crab !== undefined || snails.some(({ moves }) => moves)).toBe(true);
            // Not always the crab, nor always a snail
            expect(floors.filter(({ crab }) => crab).length).toBeLessThan(SEEDS.length);
            expect(floors.filter(({ snails }) => snails.length > 0).length).toBeGreaterThan(SEEDS.length * 0.1);
            // Not by a reef alone
            expect(floors.some(({ rocks, snails }) => rocks.length === 0 && snails.length > 0)).toBe(true);
        }
        const inSight = SEEDS.flatMap((seed) => floor(WIDEST, 'wide', seed).snails).filter(
            ({ col }) => col > 20 && col < WIDEST - 20
        );
        expect(inSight.length).toBeGreaterThan(10);
        for (const { moves } of inSight) expect(moves).toBe(true);
    });

    it('writes its budget as ranges from least to most, and chances and shares from 0 to 1', () => {
        // Every pair of numbers in the budget is a range, wherever it sits
        const rangesIn = (value: unknown): (readonly [number, number])[] => {
            if (Array.isArray(value))
                return value.length === 2 && value.every(Number.isFinite) ? [[value[0], value[1]]] : [];
            return value && typeof value === 'object' ? Object.values(value).flatMap(rangesIn) : [];
        };
        for (const budget of Object.values(BUDGET)) {
            const ranges = rangesIn(budget);
            expect(ranges.length).toBeGreaterThan(10);
            for (const [least, most] of ranges) expect(least).toBeLessThanOrEqual(most);
            const shares = Object.values(budget.trinkets.shares);
            const grains = Object.values(budget.grains).flatMap(({ from, deeper }) => [from, deeper]);
            for (const share of [...Object.values(budget.chance), ...shares, ...grains, budget.moving.share]) {
                expect(share).toBeGreaterThanOrEqual(0);
                expect(share).toBeLessThanOrEqual(1);
            }
            expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
        }
    });

    it('lays its scenes side by side, apart, inside the floor or just past its sides', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS) {
                const { scenes } = floor(cols, screen, seed);
                // A phone's floor may be cut at its edges
                const { overhang } = BUDGET[screen];
                scenes.forEach(({ col, width }, i) => {
                    expect(col).toBeGreaterThanOrEqual(-overhang);
                    expect(col + width).toBeLessThanOrEqual(cols + overhang);
                    const next = scenes[i + 1];
                    if (next) expect(next.col).toBeGreaterThan(col + width);
                });
            }
    });

    it.each([
        { width: 1024, scenes: [2, 3], anemones: [1, 2] },
        { width: 1440, scenes: [2, 3, 4], anemones: [1, 2] },
        { width: 1920, scenes: [3, 4, 5], anemones: [1, 2, 3] },
        { width: 3440, scenes: [3, 4, 5], anemones: [1, 2, 3, 4] }
    ])('holds more or fewer scenes and anemones from floor to floor, $width px wide', ({ width, scenes, anemones }) => {
        const cols = Math.ceil((width + 2 * OVERHANG) / GRID.narrowest);
        const floors = Array.from({ length: 150 }, (_, i) => floor(cols, 'wide', i + 1));
        for (const [counts, all] of [
            [floors.map((seabed) => seabed.scenes.length), scenes],
            [floors.map((seabed) => seabed.anemones.length), anemones]
        ] as const) {
            expect(new Set(counts)).toEqual(new Set(all));
            // No count on nearly every floor
            for (const count of all)
                expect(counts.filter((each) => each === count).length / counts.length, `${count}`).toBeLessThan(0.75);
        }
    });

    it('holds two scenes or three on a large phone, about as often', () => {
        const cols = Math.ceil((600 + 2 * OVERHANG) / GRID.narrowest);
        const counts = Array.from({ length: 200 }, (_, i) => floor(cols, 'phone', i + 1).scenes.length);
        expect(new Set(counts)).toEqual(new Set([2, 3]));
        const three = counts.filter((count) => count === 3).length / counts.length;
        expect(three).toBeGreaterThan(0.4);
        expect(three).toBeLessThan(0.65);
    });

    it('lays a second anemone on a phone’s floor now and then', () => {
        const more = Array.from({ length: 200 }, (_, i) => floor(PHONE, 'phone', i + 1).anemones.length - 1);
        expect(Math.max(...more)).toBe(1);
        expect(more.filter(Boolean).length / more.length).toBeGreaterThan(0.02);
    });

    it('lays the one anemone of a floor without a reef anywhere among its scenes, not always at the same place', () => {
        // How many scenes stand to its left, out of how many
        const places = Array.from({ length: 200 }, (_, i) => floor(149, 'wide', i + 1))
            .filter(({ rocks, anemones, scenes }) => !rocks.length && anemones.length === 1 && scenes.length === 2)
            .map(({ scenes, anemones: [one] }) => scenes.filter(({ col }) => col < one!.col).length);
        for (const left of [0, 1, 2])
            expect(places.filter((each) => each === left).length / places.length, `${left}`).toBeGreaterThan(0.15);
    });

    it.each(['wide', 'phone'] as const)(
        'leans a smaller rock against a reef’s, never a larger one, and stands its anemone nearer or farther (%s)',
        (screen) => {
            const apart = new Set<number>();
            const reefs = Array.from({ length: 400 }, (_, i) => floor(screen === 'wide' ? WIDE : PHONE, screen, i + 1))
                // One reef, and no anemone but its own
                .filter(({ rocks, anemones }) => rocks[0] && anemones.length === 1)
                .map(({ rocks, anemones: [own] }) => {
                    const [from, to] = [
                        Math.min(...rocks.map(({ col }) => col)),
                        Math.max(...rocks.map(({ col, profile }) => col + profile.length - 1))
                    ];
                    apart.add(own!.col < from ? from - own!.col : own!.col - to);
                    return rocks;
                });
            const pairs = reefs.filter(({ length }) => length === 2);
            expect(pairs.length).toBeGreaterThan(10);
            for (const [main, side] of pairs) {
                expect(side!.profile.length).toBeLessThanOrEqual(main!.profile.length);
                // Its bump may stand it a little higher, when the two are as large
                expect(Math.max(...side!.profile)).toBeLessThan(1.25 * Math.max(...main!.profile));
            }
            expect(apart.size).toBeGreaterThan(1);
        }
    );

    it('lays a garden, a wreck and a meadow in any order', () => {
        const sides = { left: 0, right: 0 };
        const [tallest, shortest] = [new Set<number>(), new Set<number>()];
        const urchins = { between: 0, atAnEnd: 0 };
        // How many of a meadow's beds, all or some, stand to its urchin's left
        const beds = { none: 0, some: 0, all: 0 };
        for (let seed = 1; seed <= 200; seed++) {
            const seabed = floor(WIDE, 'wide', seed);
            for (const { col, width } of seabed.scenes) {
                const inside = <T extends { col: number }>(things: T[]) =>
                    things.filter((thing) => thing.col >= col && thing.col < col + width);
                // A garden: its flowers beside its corals
                const [corals, blooms] = [inside(seabed.corals), inside(seabed.blooms)];
                if (corals.length === 3) {
                    const highs = corals.map((each) =>
                        'look' in each ? sizeOf(each.look.thing).high : each.sprite.length * GRID.line
                    );
                    tallest.add(highs.indexOf(Math.max(...highs)));
                    shortest.add(highs.indexOf(Math.min(...highs)));
                }
                if (corals.length > 1 && blooms.length) sides[blooms[0]!.col < corals[0]!.col ? 'left' : 'right']++;
                const wreck = inside([...seabed.props, ...seabed.chests, ...seabed.clams])
                    .toSorted((one, other) => one.col - other.col)
                    .map(({ look }) => kinds.get(look.thing)!);
                const laid = [...blooms, ...inside(seabed.grass)];
                if (wreck.join() === 'urchin' && !corals.length && laid.length > 1) {
                    const spiny = inside(seabed.props)[0]!;
                    const left = laid.filter((bed) => bed.col < spiny.col).length;
                    beds[left === 0 ? 'none' : left === laid.length ? 'all' : 'some']++;
                }
                const at = wreck.indexOf('urchin');
                if (wreck.length > 2 && at >= 0) urchins[at === 0 || at === wreck.length - 1 ? 'atAnEnd' : 'between']++;
            }
        }
        for (const places of [tallest, shortest]) expect(places).toEqual(new Set([0, 1, 2]));
        expect(Math.min(sides.left, sides.right)).toBeGreaterThan(10);
        expect(Math.min(urchins.between, urchins.atAnEnd)).toBeGreaterThan(3);
        expect(Math.min(...Object.values(beds)), JSON.stringify(beds)).toBeGreaterThan(5);
    });

    it('buries more shells in a wider floor’s sediment', () => {
        const [phone, wide] = (['phone', 'wide'] as const).map((screen) =>
            SEEDS.map((seed) => floor(screen === 'phone' ? PHONE : WIDE, screen, seed))
                .map(({ sediment }) => sediment.flat().filter((cell) => hasClass(cell, 'fossil')).length)
                .reduce((sum, each) => sum + each, 0)
        );
        expect(phone).toBeGreaterThan(0.8 * SEEDS.length);
        expect(wide).toBeGreaterThan(2 * phone!);
    });

    it('varies from floor to floor at one width: the kelp’s turns, the far dunes’ height', () => {
        const floors = Array.from({ length: 200 }, (_, i) => floor(WIDE, 'wide', i + 1));
        const turns = floors.flatMap(({ kelp }) => kelp.flatMap((stalk) => ('turns' in stalk ? [stalk.turns] : [])));
        expect(new Set(turns).size).toBeGreaterThan(2);
        const highest = floors.map(({ back }) => Math.max(...back));
        expect(Math.max(...highest) - Math.min(...highest)).toBeGreaterThan(1);
    });

    it('keeps a phone’s floor lighter than a wide screen’s', () => {
        // A phone keeps two scenes in a third of the width, so it is denser, but holds less in all
        expect(averageCrowd(PHONE, 'phone')).toBeLessThan(averageCrowd(WIDE, 'wide') * 0.8);
    });

    it('stands everything on the sand on level sand, its foot on the sand line all along its width', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS) {
                const seabed = floor(cols, screen, seed);
                for (const { what, col, row, width } of footed(seabed))
                    for (let x = Math.max(0, col); x < Math.min(cols, col + width); x++)
                        expect(seabed.level[x], `${screen} ${seed} ${what} at ${col}, column ${x}`).toBe(row);
            }
    });

    it('sizes what is drawn for a font whose columns are narrower, still on level sand', () => {
        for (const seed of SEEDS) {
            const seabed = floor(PHONE, 'phone', seed, 6);
            expect(seabed.column).toBe(6);
            for (const { what, col, row, width } of footed(seabed))
                for (let x = Math.max(0, col); x < Math.min(PHONE, col + width); x++)
                    expect(seabed.level[x], `${seed} ${what} at ${col}, column ${x}`).toBe(row);
        }
        // A wider column draws them over the narrowest the grid allows
        expect(floor(PHONE, 'phone', 1, 7.2).column).toBe(7);
    });

    it('keeps what a scene lays down within its width, and the rest clear of every scene', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS) {
                const seabed = floor(cols, screen, seed);
                for (const { what, col, width } of footed(seabed)) {
                    const touched = seabed.scenes.filter(
                        (scene) => col < scene.col + scene.width && col + width > scene.col
                    );
                    for (const scene of touched) {
                        expect(col, `${screen} ${seed} ${what}`).toBeGreaterThanOrEqual(scene.col);
                        expect(col + width, `${screen} ${seed} ${what}`).toBeLessThanOrEqual(scene.col + scene.width);
                    }
                }
            }
    });

    it.each(['pixel', 'facets'] as const)(
        'draws every kind of thing in several palettes, either way if it faces one, sunk or not if it may (%s)',
        (style) => {
            // The rarer ones need more floors to show their palettes
            const looks = Array.from({ length: 200 }, (_, i) => i + 1).flatMap((seed) => {
                const seabed = floor(WIDE, 'wide', seed, undefined, { ...ASCII_ONLY, ascii: 0, [style]: 1 });
                return [
                    ...seabed.props,
                    ...seabed.chests,
                    ...seabed.corals.filter((coral) => 'look' in coral),
                    ...seabed.blooms.filter((bloom) => 'look' in bloom),
                    ...seabed.plumes.filter((plume) => 'look' in plume),
                    ...seabed.clams,
                    ...seabed.hermits,
                    ...seabed.snails,
                    ...seabed.shrimps,
                    ...seabed.seahorses,
                    ...(seabed.crab ? [seabed.crab] : [])
                ].map(({ look }) => look);
            });
            // By the kind asked for, the twins of pieces in characters together
            const byKind = Map.groupBy(looks, ({ thing }) => kinds.get(thing) ?? 'twin');
            // Every kind shows on some floor
            expect([...byKind.keys()].toSorted()).toEqual([...Object.keys(THINGS), 'twin'].toSorted());
            for (const [kind, drawn] of byKind) {
                const colours = drawn.map((look) => JSON.stringify('palette' in look ? look.palette : look.paints));
                expect(new Set(colours).size, kind).toBeGreaterThan(1);
                // Its shape drawn anew each time, but for the twins, drawn from their pieces in characters
                if (kind !== 'twin')
                    expect(new Set(drawn.map((look) => JSON.stringify(posesOf(look)[0]))).size, kind).toBeGreaterThan(
                        1
                    );
                if (drawn[0]!.thing.facing !== 'front')
                    expect(new Set(drawn.map(({ turned }) => turned)).size, kind).toBe(2);
                if (drawn.some(({ thing }) => 'sinks' in thing && thing.sinks))
                    expect(new Set(drawn.map(({ sunk }) => sunk)).size, kind).toBeGreaterThan(1);
            }
        }
    );

    it('draws every twin in characters without a mix, as the page draws it without JavaScript', () => {
        for (const seed of SEEDS) {
            const seabed = floor(WIDE, 'wide', seed, undefined, ASCII_ONLY);
            const sprites = [
                seabed.grid,
                seabed.sediment,
                ...seabed.blooms.flatMap((bloom) => ('open' in bloom ? [bloom.open, bloom.shut] : [])),
                ...seabed.corals.map((coral) => ('sprite' in coral ? coral.sprite : []))
            ];
            expect(sprites.flat(2).some(({ motif }) => motif)).toBe(false);
            expect(seabed.corals.every((coral) => 'sprite' in coral)).toBe(true);
            expect(seabed.anemones.every(({ drawing }) => drawing.style === 'ascii')).toBe(true);
            expect(seabed.blooms.every((bloom) => 'open' in bloom)).toBe(true);
            expect(seabed.plumes.every((plume) => 'ch' in plume && !plume.motifs)).toBe(true);
            expect(seabed.eyes.some(({ motifs }) => motifs)).toBe(false);
            expect(looksOf([...seabed.kelp, ...seabed.grass])).toEqual([]);
            expect(cutReefs(seabed).size).toBe(0);
            // Shells, pebbles and starfish on the sand in characters: the props left are the wrecks' own things and a
            // shrimp curled up
            for (const { look } of seabed.props)
                expect(['anchor', 'bottle', 'scallop', 'urchin', 'shrimp']).toContain(kinds.get(look.thing));
        }
    });

    it('draws each twin in each of its styles, from floor to floor', () => {
        const floors = Array.from({ length: 120 }, (_, i) => floor(WIDE, 'wide', i + 1));
        const anemones = new Set(floors.flatMap(({ anemones: all }) => all.map(({ drawing }) => drawing.style)));
        expect([...anemones].toSorted()).toEqual(['ascii', 'facets', 'mixed', 'pixel']);
        // Mixed: some beads in pixels, never none
        for (const { anemones: all } of floors)
            for (const { drawing } of all) if (drawing.style === 'mixed') expect(drawing.beads).toContain(true);
        const some = (test: (seabed: Seabed) => boolean) => floors.some(test) && !floors.every(test);
        expect(some(({ plumes }) => plumes.some((plume) => 'motifs' in plume))).toBe(true);
        expect(some(({ plumes }) => looksOf(plumes).some(inFacets))).toBe(true);
        // A coral that branches has tips; a fan, bars under its ribs; a stalk of kelp is near, or farther back
        for (const tint of ['tip', 'under'] as const)
            expect(some(({ corals }) => tintsIn(corals).has(tint))).toBe(true);
        for (const tint of ['leaf', 'farLeaf'] as const) expect(some(({ kelp }) => tintsIn(kelp).has(tint))).toBe(true);
        expect(some(({ corals }) => looksOf(corals).some(inFacets))).toBe(true);
        expect(some(({ corals }) => corals.some((coral) => 'sprite' in coral && motifsIn([coral.sprite])))).toBe(true);
        expect(some(({ blooms }) => blooms.some((bloom) => 'open' in bloom && motifsIn([bloom.open])))).toBe(true);
        expect(some(({ grid }) => motifsIn([grid]))).toBe(true);
        for (const shape of ['solid', 'relief'])
            expect(
                some(({ rocks }) => rocks.some(({ cut }) => cut && shape in cut)),
                shape
            ).toBe(true);
        for (const what of ['blooms', 'kelp', 'grass'] as const)
            for (const isDrawn of [inPixels, inFacets])
                expect(
                    some((seabed) => looksOf(seabed[what]).some(isDrawn)),
                    what
                ).toBe(true);
        // Eyes and what lies in the sediment: a motif in pixels, rows of letters, or one in low poly
        for (const isDrawn of [isRows, (motif: CellMotif) => !isRows(motif)]) {
            expect(some(({ eyes }) => eyes.some(({ motifs }) => motifs && isDrawn(motifs.open)))).toBe(true);
            expect(some(({ sediment }) => motifsOf(sediment).some(isDrawn))).toBe(true);
        }
        // What stands on the sand, by its kind, and what the reef's peak and the open sand hold of the pieces in
        // characters: a coral, a starfish, sea flowers
        for (const kind of ['cockle', 'pebbles', 'anchor', undefined])
            for (const isDrawn of [inPixels, inFacets])
                expect(
                    some(({ props }) => props.some(({ look }) => kinds.get(look.thing) === kind && isDrawn(look))),
                    `${kind}`
                ).toBe(true);
        // A mixed bed of flowers shows the same flowers in pixels open and shut
        for (const { blooms } of floors)
            for (const bloom of blooms)
                if ('open' in bloom)
                    expect(bloom.open.flat().map(({ motif }) => Boolean(motif))).toEqual(
                        bloom.shut.flat().map(({ motif }) => Boolean(motif))
                    );
    });

    // 400 seeds a screen, in two cases each, so no case runs near the time limit
    it.each([
        [WIDEST, 'wide', 1],
        [WIDEST, 'wide', 201],
        [LARGE_PHONE, 'phone', 1],
        [LARGE_PHONE, 'phone', 201]
    ] as const)(
        'shows no more twins drawn than its budget, and its whole budget before any comes in characters (%i columns, %s, 200 seeds from %i)',
        (cols, screen, first) => {
            // Every twin drawn otherwise than in characters: only the budget leaves one so, and then it is all shown,
            // none of its room spent on a part never laid or a fossil buried under another
            const { drawn: most } = BUDGET[screen];
            let full = 0;
            for (let seed = first; seed < first + 200; seed++) {
                const seabed = floor(cols, screen, seed, undefined, NO_ASCII);
                const twins = twinsOf(seabed);
                expect(twins, `${screen} ${seed}`).toBeLessThanOrEqual(most);
                if (heldBack(seabed) > 0) {
                    expect(twins, `${screen} ${seed}`).toBe(most);
                    full++;
                }
            }
            // Floors the budget held back: the check above ran
            expect(full, screen).toBeGreaterThan(10);
        }
    );

    it('lets a shrimp walk, or lies one curled up still among the props', () => {
        const floors = Array.from({ length: 200 }, (_, i) => floor(WIDE, 'wide', i + 1));
        for (const { shrimps } of floors) for (const { look } of shrimps) expect(posesOf(look)).toHaveLength(2);
        const curled = floors.flatMap(({ props }) => props.filter(({ look }) => kinds.get(look.thing) === 'shrimp'));
        expect(curled.length).toBeGreaterThan(0);
        for (const { look } of curled) expect(posesOf(look)).toHaveLength(1);
    });

    it('lays a treasure chest by a wreck now and then, rarely', () => {
        const floors = Array.from({ length: 200 }, (_, i) => floor(WIDE, 'wide', i + 1));
        const share = floors.filter(({ chests }) => chests.length > 0).length / floors.length;
        expect(share).toBeGreaterThan(0.05);
        expect(share).toBeLessThan(0.35);
    });

    it('counts every list of living things among what may move', () => {
        for (const seed of SEEDS) {
            const seabed = floor(WIDE, 'wide', seed);
            const lists = Object.values(seabed).filter(
                (value): value is { moves: boolean }[] =>
                    Array.isArray(value) && value.some((thing) => typeof thing === 'object' && 'moves' in thing)
            );
            expect(new Set(livingOf(seabed))).toEqual(new Set(lists.flat()));
        }
    });

    // From the narrowest a page reflows to (WCAG 1.4.10), every seed at that width, a few at the others; one case a
    // width, so no case runs near the time limit
    it.each([
        ...Array.from({ length: 31 }, (_, i) => ({ width: 320 + 4 * i, screen: 'phone' as const })),
        ...[800, 1024, 1280, 1440, 1920].map((width) => ({ width, screen: 'wide' as const }))
    ])(
        'keeps an anemone, a scene and what moves in the tank, whatever its font ($width px, $screen)',
        ({ width, screen }) => {
            for (const cell of [6, 7, 7.2])
                for (const seed of width === 320 ? SEEDS : SEEDS.slice(0, 12)) {
                    // The floor's columns, overhanging the tank either side (src/tank/seabed/seabed.ts)
                    const cols = Math.ceil((width + 2 * OVERHANG) / cell);
                    const seabed = floor(cols, screen, seed, cell);
                    const inTank = (from: number, to: number) =>
                        from * cell >= OVERHANG && (to + 1) * cell <= OVERHANG + width;
                    const label = `${width} px, columns of ${cell} px, seed ${seed}`;
                    // Bubbles rise from an anemone's core: the anemone wholly in the tank
                    expect(
                        seabed.anemones.some(({ col }) => inTank(col - 1, col + 1)),
                        label
                    ).toBe(true);
                    expect(seabed.scenes.length, label).toBeGreaterThan(0);
                    for (const thing of livingOf(seabed).filter(({ moves }) => moves))
                        expect(inTank(thing.col, thing.col), label).toBe(true);
                }
        }
    );

    it('lays the open sand’s things where they can be seen, so none spends the budget out of sight', () => {
        for (const seed of SEEDS)
            for (const cell of [6, 7.2]) {
                const cols = Math.ceil((360 + 2 * OVERHANG) / cell);
                const seabed = floor(cols, 'phone', seed, cell, NO_ASCII);
                const seen = (col: number, width: number) =>
                    (col + width) * cell > OVERHANG && col * cell < cols * cell - OVERHANG;
                const width = (look: Look) => cellsOf(look.thing, seabed.column).cols;
                // Shrimps, with room to roam, and hermit crabs only ever stand on the open sand
                for (const { col, look } of seabed.shrimps)
                    expect(seen(col - ROAM, width(look) + 2 * ROAM), `${seed}`).toBe(true);
                for (const { col, look } of seabed.hermits) expect(seen(col, width(look)), `${seed}`).toBe(true);
                // As do the props outside every scene
                const outside = seabed.props.filter(({ col }) =>
                    seabed.scenes.every((scene) => col < scene.col || col >= scene.col + scene.width)
                );
                for (const { col, look } of outside) expect(seen(col, width(look)), `${seed}`).toBe(true);
            }
    });

    it('stands a reef’s small coral on its rock, drawn in pixels or in low poly, over the rock’s peak and within its scene', () => {
        // In large text too, its columns twice as wide
        const perched = SEEDS.flatMap((seed) => [7, 14].map((cell) => [seed, cell] as const)).flatMap(
            ([seed, cell]) => {
                const seabed = floor(WIDE, 'wide', seed, cell, NO_ASCII);
                return seabed.props
                    .filter((prop) => isPerched(seabed, prop))
                    .map((prop) => ({ seabed, prop, foot: figureFoot('coral', 0, seabed.column)(prop) }));
            }
        );
        expect(perched.length).toBeGreaterThan(6);
        for (const { seabed, prop, foot } of perched) {
            const middle = middleOf(seabed, prop);
            const tops = seabed.rocks
                .filter(({ col, profile }) => middle > col && middle < col + profile.length)
                .flatMap(({ col, profile }) => profile.map((height, at) => ({ height, at: col + at + 0.5 })));
            const peak = tops.reduce((highest, top) => (top.height > highest.height ? top : highest));
            expect(Math.abs(middle - peak.at)).toBeLessThanOrEqual(0.5 + 1e-9);
            // Its foot a row into the rock, so no water shows under it, a column either side of its middle
            const inRock = { ...prop, row: prop.row + 1 };
            for (const beside of [-1, 0, 1]) expect(underOf(seabed, inRock, beside)?.cls).toMatch(/^rock/);
            expect(foot.row).toBeGreaterThan(Math.max(...seabed.level.slice(foot.col, foot.col + foot.width)));
            expect(
                seabed.scenes.some(({ col, width }) => foot.col >= col && foot.col + foot.width <= col + width)
            ).toBe(true);
        }
    });

    it('puts each worm’s plume on top of its tube, or the whole worm on its rock, upright over a column', () => {
        // In small text too, and in large: over columns of 5 pixels, a worm in low poly is wider than the way to the
        // next
        for (const [seed, cell] of SEEDS.flatMap((each) => [7, 5, 14].map((wide) => [each, wide] as const))) {
            const seabed = floor(WIDE, 'wide', seed, cell);
            for (const plume of seabed.plumes) {
                const col = 'look' in plume ? columnOf(plume, seabed.cell) : plume.col;
                expect(col).toBeCloseTo(Math.round(col), 9);
                const below = seabed.grid[seabed.grid.length - plume.row]![Math.round(col)]!;
                expect(below.cls, `${seed}, ${cell}`).toMatch('look' in plume ? /^rock/ : /^worm$/);
            }
        }
    });

    it('roots each stalk of kelp behind its rock, one that is drawn over a column’s middle too', () => {
        for (const seed of SEEDS)
            for (const [mix, cell] of [
                [ASCII_ONLY, 7],
                [NO_ASCII, 7],
                [NO_ASCII, 14]
            ] as const) {
                const seabed = floor(WIDE, 'wide', seed, cell, mix);
                for (const stalk of seabed.kelp) {
                    const col = 'look' in stalk ? columnOf(stalk, seabed.cell) : stalk.col;
                    expect(col).toBeCloseTo(Math.round(col), 9);
                    const rocks = seabed.rocks.filter(
                        (rock) => rock.row + 1 === stalk.row && col > rock.col && col < rock.col + rock.profile.length
                    );
                    expect(rocks.length, `${seed}`).toBeGreaterThan(0);
                }
            }
    });

    it('draws the rocks of a reef in one style and one stone, those drawn leaving their room on the grid blank', () => {
        let pairs = 0;
        for (let seed = 1; seed <= 80; seed++) {
            const seabed = floor(WIDE, 'wide', seed);
            for (const rock of seabed.rocks) {
                const { col, row, profile, cut } = rock;
                // The next rock of its reef leans into it
                const beside = seabed.rocks.find(
                    (other) => other.row === row && other.col > col && other.col < col + profile.length
                );
                if (beside) {
                    pairs++;
                    expect(beside.cut?.paints, `${seed}`).toBe(cut?.paints);
                }
                // On the row of its foot no sand line, and nothing in characters
                if (!cut) continue;
                const foot = seabed.grid[seabed.grid.length - 1 - row]!.slice(Math.max(0, col), col + profile.length);
                expect(new Set(foot.map(({ ch, cls }) => ch + cls)), `${seed}`).toEqual(new Set([' rock-cut']));
                // Each column as high as the stone is there: what stands on it touches it
                profile.forEach((height, at) =>
                    expect(heightsOf(rock, at + 0.5, seabed).rock, `${seed}, ${at}`).toBeCloseTo(height, 1)
                );
            }
        }
        expect(pairs).toBeGreaterThan(5);
    });

    it('cuts a rock in pixels as wide as its columns are on the page, large text included', () => {
        // One in low poly is stretched over them instead (draw.ts): pixels stay square
        const large = 2 * GRID.narrowest;
        let seen = 0;
        for (const seed of SEEDS)
            for (const { cut, profile } of floor(WIDE, 'wide', seed, large, NO_ASCII).rocks) {
                if (!('relief' in cut!)) continue;
                seen++;
                const off = cut.relief.wide * PIXEL - profile.length * large;
                expect(Math.abs(off), `${seed}`).toBeLessThanOrEqual(PIXEL / 2);
            }
        expect(seen).toBeGreaterThan(5);
    });

    it('lays the eyes of a cave on its dark, whole, in pixels as in low poly', () => {
        const watched = { solid: 0, relief: 0 };
        for (let seed = 1; seed <= 200; seed++) {
            const seabed = floor(WIDE, 'wide', seed, undefined, NO_ASCII);
            for (const { col, row } of seabed.eyes) {
                const rock = seabed.rocks.find((each) => col > each.col && col < each.col + each.profile.length)!;
                watched['solid' in rock.cut! ? 'solid' : 'relief']++;
                expect(row).toBe(rock.row + 1);
                for (const across of [0.1, 1, 1.9]) {
                    const [foot, top] = heightsOf(rock, col - rock.col + across, seabed).dark!;
                    expect(foot, `${seed}`).toBeLessThan(1);
                    expect(top, `${seed}`).toBeGreaterThan(1.6);
                }
            }
        }
        expect(watched.solid).toBeGreaterThan(10);
        expect(watched.relief).toBeGreaterThan(10);
    });

    it.each([1, 151])('keeps a seahorse clear of what is drawn on the rock beside it, from floor %i', (first) => {
        let near = 0;
        for (let seed = first; seed < first + 150; seed++) {
            const seabed = floor(WIDE, 'wide', seed, undefined, NO_ASCII);
            const drawn = [
                ...seabed.props.filter((prop) => isPerched(seabed, prop)),
                ...seabed.plumes.filter((plume) => 'look' in plume)
            ].map((thing) => boxOf(seabed, thing));
            for (const horse of seabed.seahorses.map((each) => boxOf(seabed, each)))
                for (const { left, right, top } of drawn) {
                    if (horse.left >= right || horse.right <= left) continue;
                    near++;
                    expect(horse.foot, `${seed}`).toBeGreaterThanOrEqual(top);
                }
        }
        expect(near).toBeGreaterThan(0);
    });

    it('colours every living piece, at a hue on the wheel', () => {
        for (const seed of SEEDS.slice(0, 10)) {
            const seabed = floor(WIDE, 'wide', seed);
            for (const cell of seabed.grid.flat())
                if (hasClass(cell, 'tint')) {
                    expect(cell.hue).toBeGreaterThanOrEqual(0);
                    expect(cell.hue).toBeLessThan(360);
                }
            for (const living of [...seabed.anemones, ...seabed.plumes])
                if ('hue' in living) expect(living.hue).toBeLessThan(360);
        }
    });

    it('gives what grows a hue of its own, or its dyes, the worms of a rock near one another', () => {
        const NEAR = 28;
        let groups = 0;
        for (let seed = 1; seed <= 80; seed++) {
            const seabed = floor(WIDE, 'wide', seed, undefined, NO_ASCII);
            const grown = [...seabed.corals, ...seabed.props.filter((prop) => isPerched(seabed, prop))];
            for (const { thing } of looksOf(grown))
                if ('hue' in thing) expect(thing.hue, `${seed}`).toBeGreaterThanOrEqual(0);
                else expect('dyes' in thing, `${seed}`).toBe(true);
            const worms = looksOf(seabed.plumes).flatMap(({ thing }) => ('hue' in thing ? [thing.hue!] : []));
            expect(worms).toHaveLength(looksOf(seabed.plumes).length);
            if (groupsOf(seabed) !== 1 || worms.length < 2) continue;
            groups++;
            for (const [at, hue] of worms.slice(1).entries()) {
                const apart = Math.abs(hue - worms[at]!);
                expect(Math.min(apart, 360 - apart), `${seed}`).toBeLessThanOrEqual(NEAR);
            }
        }
        expect(groups).toBeGreaterThan(3);
    });
});
