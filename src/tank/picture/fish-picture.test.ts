// A fish painted facing either way, the owner's in each of its styles, on a made-up canvas (fixture.ts). The browser
// tests (e2e/tank-download.spec.ts) read real pictures back.
import { describe, expect, it, vi } from 'vitest';
import { OWNERS, numbered } from '../../../tests/fixtures.ts';
import { bonesOf, lineOf } from '../draw/fish/line.ts';
import type { Facing, Look } from '../draw/fish/line.ts';
import { visitLight } from '../low-poly/light.ts';
import { seeded } from '../world/chance.ts';
import type { Box } from '../world/sim.ts';
import { boxOf, madeUpCanvas, MadeUpPath } from './fixture.ts';
import type { Painted } from './fixture.ts';
import { inked, paintLine } from './fish-picture.ts';
import { drawPose, LAYOUT } from './postcard.ts';

vi.stubGlobal('Path2D', MadeUpPath);
// The visit's light, drawn once: from the side, for a mirror to show
vi.spyOn(Math, 'random').mockReturnValueOnce(0.7);
visitLight();

const MIDDLE = 600;
const INKS = {
    part: (colour: number | 'ink', share = 100, other = '') => `${colour} ${share} ${other}`,
    facet: ({ night, day }: { night: string; day: string }) => `${night} ${day}`,
    gold: (hue: number) => `gold ${hue}`
};

/** What painting this fish facing this way puts on a canvas. */
function painted(fish: Look, facing: Facing, place = { x: MIDDLE, y: 300, size: 100 }) {
    const { context, painted: all, depth } = madeUpCanvas();
    paintLine(context, inked(fish, facing, INKS), 'mono', place);
    expect(depth()).toBe(0);
    return all;
}

/** The box of each thing in what was painted: each character of a run, which reads the other way once turned; each
 * pixel and each face of a path, which the light sorts otherwise. */
function partsOf(each: Painted): Box[] {
    if ('d' in each) return each.d.split(/(?=M)/).map((d) => boxOf({ ...each, d }));
    const { left, top, width, height } = boxOf(each);
    const characters = Array.from(each.text);
    const wide = width / characters.length;
    return characters.map((_, at) => ({ left: left + at * wide, top, width: wide, height }));
}

/** How far two boxes are from one another, on the side where it is the most. */
const apart = (a: Box, b: Box) =>
    Math.max(...(['left', 'top', 'width', 'height'] as const).map((side) => Math.abs(a[side] - b[side])));

/** The owner's fish as enough visits dress it for each style to come, by its style. */
const DRESSED = Map.groupBy(
    Array.from({ length: 60 }, (_, dress): Look => Object.assign({ ...OWNERS }, { dress })),
    (fish) => {
        const bone = bonesOf(lineOf(fish, 'right')).find(({ kind }) => kind === 'drawing');
        return bone?.kind === 'drawing' ? bone.drawing.style : 'characters';
    }
);

describe('a fish on a canvas', () => {
    it('faces left as it faces right, in a mirror: each character, bone and crown in its place', () => {
        expect([...DRESSED.keys()].toSorted((a, b) => a.localeCompare(b))).toEqual(['characters', 'facets', 'pixels']);
        for (const [style, looks] of [...DRESSED, ['plain', [numbered(1), numbered(2)]] as const])
            for (const fish of looks.slice(0, 4)) {
                const [right, left] = (['right', 'left'] as const).map((facing) =>
                    painted(fish, facing).flatMap(partsOf)
                );
                expect(left!.length, style).toBe(right!.length);
                for (const box of right!) {
                    const mirrored = { ...box, left: 2 * MIDDLE - box.left - box.width };
                    expect(Math.min(...left!.map((each) => apart(each, mirrored))), style).toBeLessThan(0.1);
                }
            }
    });

    it('is lit from the same side either way, in low poly', () => {
        for (const fish of DRESSED.get('facets')!) {
            const [right, left] = (['right', 'left'] as const).map((facing) =>
                inked(fish, facing, INKS)
                    .runs.flatMap(({ shapes }) => shapes.map(({ d, colour }) => `${d} ${colour}`))
                    .toSorted((a, b) => a.localeCompare(b))
            );
            // Mirrored, its faces turn to the light otherwise
            expect(left).not.toEqual(right);
        }
    });

    it("keeps the owner's longest bones off the name under it, leaning as it may", () => {
        const words = LAYOUT.name.baseline - 0.73 * LAYOUT.name.size;
        for (let dress = 0; dress < 200; dress++) {
            const fish = { ...OWNERS, dress };
            const pose = drawPose(seeded(dress), fish);
            const { context, painted: all } = madeUpCanvas();
            context.translate(pose.x, pose.y);
            context.rotate((pose.lean * Math.PI) / 180);
            context.translate(-pose.x, -pose.y);
            paintLine(context, inked(fish, pose.facing, INKS), 'mono', pose);
            const feet = all.filter((each) => 'd' in each).map((each) => boxOf(each));
            for (const { top, height } of feet) expect(top + height, `${dress}`).toBeLessThan(words);
        }
    });
});
