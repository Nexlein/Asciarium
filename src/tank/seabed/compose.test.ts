import { describe, expect, it, vi } from 'vitest';
import { OVERHANG } from '../bounds.ts';
import { seeded } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { ASCII_ONLY } from '../world/mix.ts';
import type { Mix } from '../world/mix.ts';
import { BUDGET } from './budget.ts';
import { composeSeabed, livingOf } from './compose.ts';
import type { Seabed } from './types.ts';
import { GRID, hasClass, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import * as figures from './figures.ts';
import * as pixels from './pixels.ts';
import type { Rows } from '../pixel-art/rows.ts';
import type { Look } from './pixels.ts';
import { ANEMONE } from './scenes.ts';

const { ROAM, cellsOf } = pixels;

// What each figure drawn for a floor is, by the generator that drew it: the wrecks' own things are never twins
const { kinds } = vi.hoisted(() => ({ kinds: new WeakMap<object, string>() }));
vi.mock('./figures.ts', async (original) => {
    const real = await original<typeof import('./figures.ts')>();
    return Object.fromEntries(
        Object.entries(real).map(([name, value]) => [
            name,
            typeof value === 'function'
                ? (random: Random) => {
                      const figure = value(random);
                      kinds.set(figure, name);
                      return figure;
                  }
                : value
        ])
    );
});

/** A wide screen's floor and a phone's, in columns: 1440 and 390 pixels, and the overhang either side, over columns of
 * 7 pixels. */
const WIDE = 213;
const PHONE = 63;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
/** A visit's mix with some of everything: many twins in pixels or mixed, as far as a floor's budget lets. */
const MIX: Mix = { pixel: 0.6, mixed: 0.3 };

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

/** A pixel figure's foot over columns `column` pixels wide, as far as it roams either way. */
const figureFoot =
    (what: string, roam: number, column: number) =>
    (thing: { col: number; row: number; look: Look }): Foot => ({
        what,
        col: thing.col - roam,
        row: thing.row,
        width: cellsOf(thing.look.figure, column).cols + 2 * roam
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
function motifsOf(sprite: Sprite): Rows[] {
    return sprite.flat().flatMap(({ motif }) => (motif ? [motif] : []));
}

/** The twins a floor shows in pixels or mixed, each once: a piece of the grid or a worm's group by the motif its parts
 * share, a fossil by its cell, the rest by what they are. */
function twinsOf(seabed: Seabed): number {
    // The wrecks' own things and a shrimp curled up, which are never twins
    const still = new Set<string | undefined>(['anchor', 'bottle', 'scallop', 'urchin', 'shrimp']);
    return (
        seabed.anemones.filter(({ drawing }) => drawing.style !== 'ascii').length +
        seabed.eyes.filter(({ motifs }) => motifs).length +
        seabed.corals.filter((coral) => 'look' in coral || motifsIn([coral.sprite])).length +
        seabed.blooms.filter(({ open }) => motifsIn([open])).length +
        seabed.props.filter(({ look }) => !still.has(kinds.get(look.figure))).length +
        new Set(seabed.plumes.flatMap(({ motifs }) => (motifs ? [motifs] : []))).size +
        new Set(motifsOf(seabed.grid)).size +
        motifsOf(seabed.sediment).length
    );
}

/** The twins a floor shows in characters that, with every twin drawn in pixels or mixed, only its budget can have
 * left so: anemones, eyes, beds of flowers and buried fossils. */
function heldBack(seabed: Seabed): number {
    return (
        seabed.anemones.filter(({ drawing }) => drawing.style === 'ascii').length +
        seabed.eyes.filter(({ motifs }) => !motifs).length +
        seabed.blooms.filter(({ open }) => !motifsIn([open])).length +
        seabed.sediment.flat().filter((cell) => hasClass(cell, 'fossil') && !cell.motif).length
    );
}

/** Whether any of these drawings holds a motif in pixels. */
function motifsIn(sprites: Sprite[]): boolean {
    return sprites.flat(2).some(({ motif }) => motif);
}

/** What stands on the sand, from its first column over its width, roaming ones as far as they go. */
function footed(seabed: Seabed): Foot[] {
    return [
        ...seabed.props.map(figureFoot('prop', 0, seabed.column)),
        ...seabed.clams.map(figureFoot('clam', 0, seabed.column)),
        ...seabed.hermits.map(figureFoot('hermit', 0, seabed.column)),
        ...seabed.snails.map(figureFoot('snail', ROAM, seabed.column)),
        ...seabed.shrimps.map(figureFoot('shrimp', ROAM, seabed.column)),
        ...seabed.grass.map(textFoot('grass')),
        ...seabed.corals.map((coral) =>
            'sprite' in coral ? textFoot('coral')(coral) : figureFoot('coral', 0, seabed.column)(coral)
        ),
        ...seabed.chests.map(figureFoot('chest', 0, seabed.column)),
        ...seabed.blooms.map(({ open, ...thing }) => textFoot('bloom')({ ...thing, sprite: open })),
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
                    expect(stalk.height).toBeGreaterThanOrEqual(budget.kelp.height[0]);
                    expect(stalk.height).toBeLessThanOrEqual(budget.kelp.height[1]);
                }
            }
        }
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

    it('varies from floor to floor at one width: how many scenes, the kelp’s turns, the far dunes’ height', () => {
        const floors = Array.from({ length: 200 }, (_, i) => floor(WIDE, 'wide', i + 1));
        expect(new Set(floors.map(({ scenes }) => scenes.length)).size).toBeGreaterThan(1);
        expect(new Set(floors.flatMap(({ kelp }) => kelp.map(({ turns }) => turns))).size).toBeGreaterThan(2);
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

    it('sizes the pixel figures for a font whose columns are narrower, still on level sand', () => {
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

    it('draws every pixel figure in several palettes, either way if it faces one, sunk or not if it may', () => {
        // The rarer ones need more floors to show their palettes
        const looks = Array.from({ length: 200 }, (_, i) => i + 1).flatMap((seed) => {
            const seabed = floor(WIDE, 'wide', seed, undefined, { pixel: 1, mixed: 0 });
            return [
                ...seabed.props,
                ...seabed.chests,
                ...seabed.corals.filter((coral) => 'look' in coral),
                ...seabed.clams,
                ...seabed.hermits,
                ...seabed.snails,
                ...seabed.shrimps,
                ...seabed.seahorses,
                ...(seabed.crab ? [seabed.crab] : [])
            ].map(({ look }) => look);
        });
        // By the generator that drew each, the twins in pixels together
        const byKind = Map.groupBy(looks, ({ figure }) => kinds.get(figure) ?? 'twin');
        // Every kind shows on some floor
        const makers = Object.entries(figures).flatMap(([name, value]) => (typeof value === 'function' ? [name] : []));
        expect([...byKind.keys()].toSorted()).toEqual([...makers, 'twin'].toSorted());
        for (const [kind, drawn] of byKind) {
            expect(new Set(drawn.map(({ palette }) => JSON.stringify(palette))).size, kind).toBeGreaterThan(1);
            // Its shape drawn anew each time, but for the twins, drawn from their pieces in characters
            if (kind !== 'twin')
                expect(new Set(drawn.map(({ figure }) => JSON.stringify(figure.poses))).size, kind).toBeGreaterThan(1);
            if (drawn[0]!.figure.faces !== 'front')
                expect(new Set(drawn.map(({ turned }) => turned)).size, kind).toBe(2);
            if (drawn.some(({ figure }) => figure.sinks))
                expect(new Set(drawn.map(({ sunk }) => sunk)).size, kind).toBeGreaterThan(1);
        }
    });

    it('draws every twin in characters without a mix, as the page draws it without JavaScript', () => {
        for (const seed of SEEDS) {
            const seabed = floor(WIDE, 'wide', seed, undefined, ASCII_ONLY);
            const sprites = [
                seabed.grid,
                seabed.sediment,
                ...seabed.blooms.flatMap(({ open, shut }) => [open, shut]),
                ...seabed.corals.map((coral) => ('sprite' in coral ? coral.sprite : []))
            ];
            expect(sprites.flat(2).some(({ motif }) => motif)).toBe(false);
            expect(seabed.corals.every((coral) => 'sprite' in coral)).toBe(true);
            expect(seabed.anemones.every(({ drawing }) => drawing.style === 'ascii')).toBe(true);
            expect(seabed.plumes.some(({ motifs }) => motifs)).toBe(false);
            expect(seabed.eyes.some(({ motifs }) => motifs)).toBe(false);
            // Shells, pebbles and starfish on the sand in characters: the props left are the wrecks' pixel things and a
            // shrimp curled up
            for (const { look } of seabed.props)
                expect(['cockle', 'spiral', 'pebbles']).not.toContain(kinds.get(look.figure));
        }
    });

    it('draws each twin in each of its styles, from floor to floor', () => {
        const floors = Array.from({ length: 120 }, (_, i) => floor(WIDE, 'wide', i + 1));
        const anemones = new Set(floors.flatMap(({ anemones: all }) => all.map(({ drawing }) => drawing.style)));
        expect([...anemones].toSorted()).toEqual(['ascii', 'mixed', 'pixel']);
        // Mixed: some beads in pixels, never none
        for (const { anemones: all } of floors)
            for (const { drawing } of all) if (drawing.style === 'mixed') expect(drawing.beads).toContain(true);
        const some = (test: (seabed: Seabed) => boolean) => floors.some(test) && !floors.every(test);
        expect(some(({ plumes }) => plumes.some(({ motifs }) => motifs))).toBe(true);
        expect(some(({ eyes }) => eyes.some(({ motifs }) => motifs))).toBe(true);
        expect(some(({ corals }) => corals.some((coral) => 'look' in coral))).toBe(true);
        expect(some(({ corals }) => corals.some((coral) => 'sprite' in coral && motifsIn([coral.sprite])))).toBe(true);
        expect(some(({ blooms }) => motifsIn(blooms.map(({ open }) => open)))).toBe(true);
        expect(some(({ grid }) => motifsIn([grid]))).toBe(true);
        expect(some(({ sediment }) => motifsIn([sediment]))).toBe(true);
        expect(some(({ props }) => props.some(({ look }) => kinds.get(look.figure) === 'cockle'))).toBe(true);
        // A mixed bed of flowers shows the same flowers in pixels open and shut
        for (const { blooms } of floors)
            for (const { open, shut } of blooms)
                expect(open.flat().map(({ motif }) => Boolean(motif))).toEqual(
                    shut.flat().map(({ motif }) => Boolean(motif))
                );
    });

    // 400 seeds a screen, in two cases each, so no case runs near the time limit
    it.each([
        [WIDE, 'wide', 1],
        [WIDE, 'wide', 201],
        [PHONE, 'phone', 1],
        [PHONE, 'phone', 201]
    ] as const)(
        'shows no more twins in pixels or mixed than its budget, and its whole budget before any comes in characters (%i columns, %s, 200 seeds from %i)',
        (cols, screen, first) => {
            // Every twin drawn in pixels or mixed: only the budget leaves one in characters, and then it is all shown,
            // none of its room spent on a part never laid or a fossil buried under another
            const all: Mix = { pixel: 1, mixed: 1 };
            const { pixels: most } = BUDGET[screen];
            let full = 0;
            for (let seed = first; seed < first + 200; seed++) {
                const seabed = floor(cols, screen, seed, undefined, all);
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
        for (const { shrimps } of floors) for (const { look } of shrimps) expect(look.figure.poses).toHaveLength(2);
        const curled = floors.flatMap(({ props }) => props.filter(({ look }) => kinds.get(look.figure) === 'shrimp'));
        expect(curled.length).toBeGreaterThan(0);
        for (const { look } of curled) expect(look.figure.poses).toHaveLength(1);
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
                const seabed = floor(cols, 'phone', seed, cell, { pixel: 1, mixed: 1 });
                const seen = (col: number, width: number) =>
                    (col + width) * cell > OVERHANG && col * cell < cols * cell - OVERHANG;
                const width = (look: Look) => pixels.cellsOf(look.figure, seabed.column).cols;
                // Shrimps, with room to roam, and hermit crabs only ever stand on the open sand
                for (const { col, look } of seabed.shrimps)
                    expect(seen(col - pixels.ROAM, width(look) + 2 * pixels.ROAM), `${seed}`).toBe(true);
                for (const { col, look } of seabed.hermits) expect(seen(col, width(look)), `${seed}`).toBe(true);
                // As do the props outside every scene
                const outside = seabed.props.filter(({ col }) =>
                    seabed.scenes.every((scene) => col < scene.col || col >= scene.col + scene.width)
                );
                for (const { col, look } of outside) expect(seen(col, width(look)), `${seed}`).toBe(true);
            }
    });

    it('puts each worm’s plume on top of its tube', () => {
        for (const seed of SEEDS) {
            const seabed = floor(WIDE, 'wide', seed);
            for (const { col, row } of seabed.plumes) {
                const below = seabed.grid[seabed.grid.length - row]![col]!;
                expect(below.cls).toBe('worm');
            }
        }
    });

    it('colours every living piece, at a hue on the wheel', () => {
        for (const seed of SEEDS.slice(0, 10)) {
            const seabed = floor(WIDE, 'wide', seed);
            for (const cell of seabed.grid.flat())
                if (hasClass(cell, 'tint')) {
                    expect(cell.hue).toBeGreaterThanOrEqual(0);
                    expect(cell.hue).toBeLessThan(360);
                }
            for (const { hue } of [...seabed.anemones, ...seabed.plumes]) expect(hue).toBeLessThan(360);
        }
    });
});
