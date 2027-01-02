// The seabed's reef (docs/adr/0028-the-seabed-is-drawn-at-random.md): its rocks, and what grows and lives on them,
// behind them and at their feet. Measured first, then laid where the composer spreads it (compose.ts), as the other
// scenes (scenes.ts). Pure: no page.
import { clamp } from '../world/geometry.ts';
import { drawCount, drawOne, within } from '../world/chance.ts';
import type { Seabed } from './types.ts';
import { GRID, space, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import { MIXED_STYLES, MOTIF_STYLES, partsOf } from '../world/mix.ts';
import * as models from './low-poly/garden.ts';
import * as landscape from './low-poly/landscape.ts';
import type { Model } from './low-poly/model.ts';
import * as facetMotifs from './low-poly/motifs.ts';
import { tintsOf } from '../low-poly/tints.ts';
import * as pixelLandscape from './relief/landscape.ts';
import * as motifs from './motifs.ts';
import { eyes, rock, turns } from './pieces.ts';
import type { Rock } from './pieces.ts';
import { ROAM, cellsOf, dress, sizeOf } from './looks.ts';
import type { Paints } from '../low-poly/tints.ts';
import type { Thing } from './looks.ts';
import { BUSH, DRAWN, FAN, alive, anemone, centred, coral, creature, hue, made, tuft } from './parts.ts';
import type { Lay, Part } from './parts.ts';

/** A worm's tube, in rows; how far worms stray from the rock's peak, in columns either way; how far apart their plumes
 * lie in hue, one to the next, in degrees. */
const WORM = { tube: [1, 2], stray: [-2, 2], hues: [12, 28] } as const;
/** The size of a coral on a rock, a small one. */
const PERCHED = [0, 0.3] as const;
/** How far in from a rock's sides a stalk of kelp behind it stands, in columns. */
const KELP_IN = 3;
/** How many columns a reef's side rock leans into its main one. */
const SIDE_ROCK_IN = 3;
/** How high a seahorse holds on in its stalk, in rows over the stalk's foot, under its top. */
const HOLD = [3, 6] as const;

/** Worms on whatever is under them, two columns apart: in low poly, or a tube each in characters under a plume, a
 * living thing of its own, in characters, in pixels, or some of each. */
function worms(lay: Lay, col: number, count: number): void {
    const { ground, random, seabed } = lay;
    const shade = hue(lay);
    const apart = drawCount(lay.paint, WORM.hues);
    const style = lay.style(MIXED_STYLES);
    const parts = partsOf(style, lay.twin, count);
    const plume = parts.includes(true) ? motifs.plume(lay.twin) : undefined;
    // Before any stands: one in low poly may reach over the next one's column
    const feet = Array.from({ length: count }, (_, i) => ground.highest(col + 2 * i, 1));
    for (const [i, foot] of feet.entries()) {
        const x = col + 2 * i;
        const tall = drawCount(random, WORM.tube);
        const tone = (shade + (i - 1) * apart + 360) % 360;
        const ch = glyph(random, GLYPHS.plume);
        if (style === 'facets') wormOn(lay, x, foot, { ...models.worm(lay.twin, tall), hue: tone });
        else {
            ground.stamp(
                Array.from({ length: tall }, () => [{ ch: '│', cls: 'worm' }]),
                x,
                foot,
                true
            );
            seabed.plumes.push({
                ...alive(lay, x, foot + tall),
                ch,
                hue: tone,
                ...(parts[i] && plume ? { motifs: plume } : {})
            });
        }
    }
}

/** A worm in low poly, tube and plume, its middle over this column's. */
function wormOn(lay: Lay, col: number, foot: number, worm: Model): void {
    const { ground, seabed } = lay;
    const wide = sizeOf(worm).wide / seabed.cell;
    const at = centred(worm, col, seabed);
    // Its plume reaches over the columns beside it
    const first = Math.floor(at);
    ground.cover(first, Math.ceil(at + wide) - first, foot + cellsOf(worm, seabed.column).rows);
    seabed.plumes.push({ ...alive(lay, at, foot), look: dress(worm, lay.paint) });
}

/** A small coral on a rock, its foot at this column, the rock's peak: what is drawn stands a little in the rock, so its
 * foot shows no water under it. */
function perch({ ground, seabed, paint }: Lay, piece: Sprite | Thing, peak: number): void {
    if (Array.isArray(piece)) {
        const width = widthOf(piece);
        const at = peak - Math.floor(width / 2);
        ground.stamp(piece, at, ground.highest(at + 1, width - 2), true);
        return;
    }
    const { cols, rows } = cellsOf(piece, seabed.column);
    const col = Math.round(centred(piece, peak, seabed));
    const row = Math.min(...[-1, 0, 1].map((beside) => ground.highest(peak + beside, 1)));
    ground.cover(col, cols, row + rows);
    seabed.props.push({ col, row, look: dress(piece, paint) });
}

/** How a reef's rocks are drawn, all of them alike: their style, and their colours unless they are in characters. */
type Stone = { style: 'ascii' } | { style: 'pixel' | 'facets'; paints: Paints };

/** A reef's stone, in the visit's mix. */
function stoneOf(lay: Lay): Stone {
    const style = lay.style(MOTIF_STYLES);
    return style === 'ascii' ? { style } : { style, paints: tintsOf(lay.paint) };
}

/** A rock in characters over a solid mass; or drawn whole, in pixels or in low poly: on the grid it takes the room of
 * what is drawn, blank. */
function boulder(
    lay: Lay,
    stone: Stone,
    size: number,
    cave: boolean,
    tall?: number
): Rock & Pick<Seabed['rocks'][number], 'cut'> {
    const drawn = rock(lay.random, size, cave, tall);
    if (stone.style === 'ascii') return drawn;
    const { style, paints } = stone;
    const { profile, ...shape } =
        style === 'pixel'
            ? pixelLandscape.carveRock(lay.twin, drawn, lay.seabed.cell)
            : landscape.cutRock(lay.twin, drawn, lay.seabed.column);
    const rows = Math.floor(Math.max(...profile)) + 1;
    const sprite = Array.from({ length: rows }, (_, row) =>
        profile.map((height) => (rows - 1 - row <= height ? { ch: ' ', cls: 'rock-cut' } : space()))
    );
    return { ...drawn, profile, sprite, cut: { ...shape, paints } };
}

/** Lays a rock down, its foot on this row. */
function layRock(
    { ground, seabed }: Lay,
    { sprite, profile, cut }: ReturnType<typeof boulder>,
    col: number,
    row: number
): void {
    ground.stamp(sprite, col, row);
    seabed.rocks.push({ col, row, profile, ...(cut ? { cut } : {}) });
}

/** A stalk of kelp behind a rock, `height` rows high over this column, a living thing: it may sway. In characters; or
 * in pixels or in low poly, its foot over the column's middle. */
function growKelp(lay: Lay, col: number, row: number, height: number): void {
    const { random, budget, seabed } = lay;
    const far = random() < budget.chance.farKelp;
    // Drawn in any style: what comes after is the same whichever it is
    const winds = turns(random);
    const style = lay.style(MOTIF_STYLES);
    if (style === 'ascii') {
        seabed.kelp.push({ ...alive(lay, col, row), height, far, turns: winds });
        return;
    }
    const drawn = DRAWN[style].kelp(lay.twin, height * GRID.line, far);
    seabed.kelp.push({ ...alive(lay, centred(drawn, col, seabed), row), look: dress(drawn, lay.paint) });
}

/** A reef: a rock, now and then a smaller one against it, kelp behind it, worms or a small coral on its top, an
 * anemone at one foot and grass at the other, a snail beyond it now and then; maybe a cave with eyes in it, a
 * seahorse in the kelp. Each of its parts is drawn before it is measured, so it takes the width it says. */
export function reef(lay: Lay): Part {
    const { ground, random, budget, seabed } = lay;
    // Its rocks in one style and one stone, as flat or as tall for their size
    const stone = stoneOf(lay);
    const size = within(random, budget.rock);
    const main = boulder(lay, stone, size, random() < budget.chance.cave);
    const rockWidth = widthOf(main.sprite);
    const side =
        random() < budget.chance.sideRock
            ? boulder(lay, stone, Math.min(size, within(random, budget.sideRockSize)), false, main.tall)
            : undefined;
    const sideLeft = random() < 0.5;
    // The side rock leans into the main one
    const sideWidth = side ? widthOf(side.sprite) - SIDE_ROCK_IN : 0;
    const rocks = rockWidth + sideWidth;
    const tufts = tuft(lay, within(random, budget.reefGrass));
    const crawler = random() < budget.chance.snail ? creature(lay, made(lay, 'snail'), seabed.snails, ROAM) : undefined;
    const drawnLeft = random() < 0.5;
    const margin = drawCount(random, budget.reefMargin);
    // The anemone's side, and the other: grass against the rock, the snail beyond it
    const grassRoom = tufts.width + 2 + (crawler?.width ?? 0);
    return {
        width: margin + rocks + grassRoom,
        put(col) {
            // The anemone on its drawn side, or on the other if only that one is in sight: the bubbles rise from it
            const spots = { left: col + 2, right: col + grassRoom + rocks + margin - 3 };
            const [drawn, other] = drawnLeft ? [spots.left, spots.right] : [spots.right, spots.left];
            const anemoneLeft = lay.seen(drawn) || !lay.seen(other) ? drawnLeft : !drawnLeft;
            const before = anemoneLeft ? margin : grassRoom;
            // The rocks on one patch of level sand, the main one's foot on it
            const start = col + before;
            const end = start + rocks;
            ground.settle(start, rocks);
            const left = start + (side && sideLeft ? sideWidth : 0);
            const foot = ground.surface(left);
            const stalks = Array.from({ length: drawCount(random, budget.kelp.count) }, () => ({
                col: left + drawCount(random, [KELP_IN, rockWidth - KELP_IN]),
                row: foot + 1,
                height: drawCount(random, budget.kelp.height)
            }));
            for (const { col: at, row, height } of stalks) growKelp(lay, at, row, height);
            layRock(lay, main, left, foot);
            if (main.cave && random() < budget.chance.eyes) {
                const drawnAs = lay.style(MOTIF_STYLES);
                const twins = { ascii: undefined, pixel: motifs.eyes, facets: facetMotifs.eyes }[drawnAs];
                seabed.eyes.push({
                    ...alive(lay, left + main.cave.col + Math.floor((main.cave.width - 2) / 2), foot + 1),
                    ...eyes(random),
                    ...(twins ? { motifs: twins(lay.twin) } : {})
                });
            }
            if (side) layRock(lay, side, sideLeft ? start : left + rockWidth - SIDE_ROCK_IN, foot);
            // On its top, round its peak: worms, as many as it holds, or a coral on a narrow foot
            const peak = left + main.profile.indexOf(Math.max(...main.profile));
            if (random() < budget.chance.worms) {
                const count = Math.min(drawCount(random, budget.wormCount), Math.floor((rockWidth - 3) / 2) + 1);
                const from = peak - count + drawCount(random, WORM.stray);
                worms(lay, clamp(from, left + 1, left + rockWidth - 2 - 2 * (count - 1)), count);
            } else {
                perch(lay, coral(lay, drawOne(random, [BUSH, FAN] as const), within(random, PERCHED)), peak);
            }
            // At its feet
            anemone(lay, anemoneLeft ? spots.left : spots.right);
            const grassAt = anemoneLeft ? end + 1 : start - 1 - tufts.width;
            tufts.put(grassAt);
            crawler?.put(anemoneLeft ? grassAt + tufts.width + 1 : col + 1);
            // In the last stalk, clear of the rock and what stands on it, under the stalk's top
            const hold = stalks.at(-1);
            if (hold && random() < budget.chance.seahorse) {
                const thing = made(lay, 'seahorse');
                const horse = cellsOf(thing, seabed.column);
                const row = Math.max(hold.row + drawCount(random, HOLD), ground.highest(hold.col + 1, horse.cols) + 1);
                if (row + horse.rows <= hold.row + hold.height)
                    seabed.seahorses.push({ ...alive(lay, hold.col + 1, row), look: dress(thing, lay.paint) });
            }
        }
    };
}
