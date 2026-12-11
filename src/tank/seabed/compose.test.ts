import { describe, expect, it } from 'vitest';
import { OVERHANG } from '../render.ts';
import { seeded } from '../chance.ts';
import { BUDGET } from './budget.ts';
import { composeSeabed, livingOf } from './compose.ts';
import type { Seabed } from './compose.ts';
import { widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import * as pixels from './pixels.ts';
import type { Look } from './pixels.ts';
import { ANEMONE } from './scenes.ts';

const { ROAM, cellsOf } = pixels;

/** A wide screen's floor and a phone's, in columns: 1440 and 390 pixels, and the overhang either side, over columns of
 * 7 pixels. */
const WIDE = 213;
const PHONE = 63;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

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

/** What stands on the sand, from its first column over its width, roaming ones as far as they go. */
function footed(seabed: Seabed): Foot[] {
    return [
        ...seabed.props.map(figureFoot('prop', 0, seabed.column)),
        ...seabed.clams.map(figureFoot('clam', 0, seabed.column)),
        ...seabed.hermits.map(figureFoot('hermit', 0, seabed.column)),
        ...seabed.snails.map(figureFoot('snail', ROAM, seabed.column)),
        ...seabed.shrimps.map(figureFoot('shrimp', ROAM, seabed.column)),
        ...seabed.grass.map(textFoot('grass')),
        ...seabed.corals.map(textFoot('coral')),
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
    return SEEDS.reduce((sum, seed) => sum + crowd(composeSeabed(cols, screen, seeded(seed))), 0) / SEEDS.length;
}

describe('composeSeabed', () => {
    it('draws the same floor from the same seed, and another from another', () => {
        expect(composeSeabed(WIDE, 'wide', seeded(5))).toEqual(composeSeabed(WIDE, 'wide', seeded(5)));
        expect(composeSeabed(WIDE, 'wide', seeded(5)).grid).not.toEqual(composeSeabed(WIDE, 'wide', seeded(6)).grid);
    });

    it('fills the width with an aligned grid, the sand under it, the far dunes and the footer’s sediment', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const) {
            const seabed = composeSeabed(cols, screen, seeded(1));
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
                const seabed = composeSeabed(cols, screen, seeded(seed));
                // Those that would not fit are left out: never none
                expect(seabed.scenes.length).toBeGreaterThanOrEqual(1);
                expect(seabed.scenes.length).toBeLessThanOrEqual(budget.scenes.most);
                expect(livingOf(seabed).filter((thing) => thing.moves).length).toBeLessThanOrEqual(budget.moving.most);
                for (const stalk of seabed.kelp) {
                    expect(stalk.height).toBeGreaterThanOrEqual(budget.kelp.height.least);
                    expect(stalk.height).toBeLessThanOrEqual(budget.kelp.height.most);
                }
            }
        }
    });

    it('lays its scenes side by side, apart, inside the floor or just past its sides', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS) {
                const { scenes } = composeSeabed(cols, screen, seeded(seed));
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
        const floors = Array.from({ length: 200 }, (_, i) => composeSeabed(WIDE, 'wide', seeded(i + 1)));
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
                const seabed = composeSeabed(cols, screen, seeded(seed));
                for (const { what, col, row, width } of footed(seabed))
                    for (let x = Math.max(0, col); x < Math.min(cols, col + width); x++)
                        expect(seabed.level[x], `${screen} ${seed} ${what} at ${col}, column ${x}`).toBe(row);
            }
    });

    it('sizes the pixel figures for a font whose columns are narrower, still on level sand', () => {
        for (const seed of SEEDS) {
            const seabed = composeSeabed(PHONE, 'phone', seeded(seed), 6);
            expect(seabed.column).toBe(6);
            for (const { what, col, row, width } of footed(seabed))
                for (let x = Math.max(0, col); x < Math.min(PHONE, col + width); x++)
                    expect(seabed.level[x], `${seed} ${what} at ${col}, column ${x}`).toBe(row);
        }
        // A wider column draws them over the narrowest the grid allows
        expect(composeSeabed(PHONE, 'phone', seeded(1), 7.2).column).toBe(7);
    });

    it('keeps what a scene lays down within its width, and the rest clear of every scene', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS) {
                const seabed = composeSeabed(cols, screen, seeded(seed));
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
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            return [
                ...seabed.props,
                ...seabed.clams,
                ...seabed.hermits,
                ...seabed.snails,
                ...seabed.shrimps,
                ...seabed.seahorses,
                ...(seabed.crab ? [seabed.crab] : [])
            ].map(({ look }) => look);
        });
        const figures = new Set(Object.values(pixels).filter((value) => typeof value === 'object' && 'poses' in value));
        // The figures drawn for a floor, bottles and pebbles, together
        const byFigure = Map.groupBy(looks, ({ figure }) => (figures.has(figure) ? figure : 'drawn'));
        // Every figure shows on some floor
        expect(byFigure.size).toBe(figures.size + 1);
        for (const drawn of byFigure.values()) {
            const { figure } = drawn[0]!;
            expect(new Set(drawn.map(({ palette }) => JSON.stringify(palette))).size).toBeGreaterThan(1);
            if (figure.faces !== 'front') expect(new Set(drawn.map(({ turned }) => turned)).size).toBe(2);
            if (figure.sinks) expect(new Set(drawn.map(({ sunk }) => sunk)).size).toBeGreaterThan(1);
        }
    });

    it('counts every list of living things among what may move', () => {
        for (const seed of SEEDS) {
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            const lists = Object.values(seabed).filter(
                (value): value is { moves: boolean }[] =>
                    Array.isArray(value) && value.some((thing) => typeof thing === 'object' && 'moves' in thing)
            );
            expect(new Set(livingOf(seabed))).toEqual(new Set(lists.flat()));
        }
    });

    it('keeps an anemone, a scene and what moves in the tank, whatever its width and its font', () => {
        // From the narrowest a page reflows to (WCAG 1.4.10), every seed at that width, a few at the others
        const tanks = [
            ...Array.from({ length: 31 }, (_, i) => ({ width: 320 + 4 * i, screen: 'phone' as const })),
            ...[800, 1024, 1280, 1440, 1920].map((width) => ({ width, screen: 'wide' as const }))
        ];
        for (const { width, screen } of tanks)
            for (const cell of [6, 7, 7.2])
                for (const seed of width === 320 ? SEEDS : SEEDS.slice(0, 12)) {
                    // The floor's columns, overhanging the tank either side (src/tank/seabed/seabed.ts)
                    const cols = Math.ceil((width + 2 * OVERHANG) / cell);
                    const seabed = composeSeabed(cols, screen, seeded(seed), cell);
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
    });

    it('puts each worm’s plume on top of its tube', () => {
        for (const seed of SEEDS) {
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            for (const { col, row } of seabed.plumes) {
                const below = seabed.grid[seabed.grid.length - row]![col]!;
                expect(below.cls).toBe('worm');
            }
        }
    });

    it('colours every living piece, at a hue on the wheel', () => {
        for (const seed of SEEDS.slice(0, 10)) {
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            for (const cell of seabed.grid.flat())
                if (cell.cls.split(' ').includes('tint')) {
                    expect(cell.hue).toBeGreaterThanOrEqual(0);
                    expect(cell.hue).toBeLessThan(360);
                }
            for (const { hue } of [...seabed.anemones, ...seabed.plumes]) expect(hue).toBeLessThan(360);
        }
    });
});
