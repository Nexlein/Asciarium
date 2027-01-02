import { describe, expect, it } from 'vitest';
import { SIZES } from '../../../shared/fish.ts';
import { NAME_MAX } from '../../../shared/name.ts';
import { OWNERS, numbered } from '../../../tests/fixtures.ts';
import { riseOf } from '../draw/king/crown.ts';
import { crownOn } from '../draw/king/king.ts';
import { bonesOf, lengthOf, lineOf } from '../draw/fish/line.ts';
import type { Look } from '../draw/fish/line.ts';
import { seeded } from '../world/chance.ts';
import { COLUMN, GLYPHS } from '../world/glyphs.ts';
import { ASCII_ONLY, mixOf } from '../world/mix.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import { AIR, bubbles, clearOf, drawPose, drawScenery, fileName, LAYOUT, POSTCARD, shownFrom } from './postcard.ts';
import type { Pose } from './postcard.ts';

/** Fish of every length, the owner's in a dress of its own. */
const LOOKS = (dress: number): Look[] => [
    numbered(1),
    ...SIZES.map((size): Look => Object.assign(numbered(1), { size })),
    { ...OWNERS, dress }
];
/** Whether these, drawn from a range, are seldom twice the same. */
const varies = (drawn: readonly number[]) => new Set(drawn).size > drawn.length / 2;
/** How long this fish's line is, in pixels. */
const lineIn = ({ size }: Pose, look: Look) => lengthOf(look) * COLUMN * size;

describe("a fish's picture", () => {
    const seeds = Array.from({ length: 200 }, (_, seed) => seed);
    const MIX = mixOf(1);
    // The longest fish, the owner's (shared/fish.ts has none longer than
    // eight), and the longest name with a number up to 9999, centred: the bubbles keep out of the widest
    const lines = seeds.flatMap((seed) => LOOKS(seed).map((look) => lineIn(drawPose(seeded(seed), look), look)));
    const fish = Math.max(...lines);
    const name = (NAME_MAX + ' n° 9999'.length) * LAYOUT.name.size * COLUMN;
    const widest = Math.max(fish, name);
    const clear = { left: (POSTCARD.width - widest) / 2, right: (POSTCARD.width + widest) / 2 };

    it('draws its bubbles inside the picture, either side of the fish and its words', () => {
        for (const seed of seeds)
            for (const { x, y, size } of bubbles(seeded(seed), MIX)) {
                // The bubble's middle at x; drawn, in pixels the widest, it may be wider than its character
                const half = 0.4 * size;
                expect(x + half < clear.left || x - half > clear.right).toBe(true);
                expect(x + half).toBeLessThan(POSTCARD.width);
                expect(y - size).toBeGreaterThan(0);
                expect(y).toBeLessThan(POSTCARD.height - LAYOUT.site.inset - LAYOUT.site.size);
            }
    });

    it('draws trails of bubbles that rise and grow, on both sides', () => {
        for (const seed of seeds) {
            const drawn = bubbles(seeded(seed), MIX);
            expect(drawn.some(({ x }) => x < clear.left)).toBe(true);
            expect(drawn.some(({ x }) => x > clear.right)).toBe(true);
            expect(drawn.length).toBeGreaterThanOrEqual(6);
        }
        const [first, second] = bubbles(seeded(1), MIX);
        expect(second!.y).toBeLessThan(first!.y);
        expect(second!.size).toBeGreaterThan(first!.size);
        // Round characters, growing as the bubble does, never as big as a letter
        const round = Array.from(GLYPHS.round);
        expect(round.indexOf(second!.glyph)).toBeGreaterThanOrEqual(round.indexOf(first!.glyph));
        for (const seed of seeds)
            for (const { glyph } of bubbles(seeded(seed), MIX)) expect(['°', 'º', 'o']).toContain(glyph);
    });

    it('draws its bubbles in characters, in pixels and in low poly, as this mix has them', () => {
        const drawn = seeds.flatMap((seed) => bubbles(seeded(seed), MIX));
        for (const style of ['ascii', 'pixel', 'facets'])
            expect(drawn.filter((bubble) => bubble.style === style).length / drawn.length, style).toBeGreaterThan(0.15);
        expect(bubbles(seeded(1), ASCII_ONLY).every(({ style }) => style === 'ascii')).toBe(true);
    });

    it('differs from one download to the next, its decor too', () => {
        expect(bubbles(seeded(1), MIX)).not.toEqual(bubbles(seeded(2), MIX));
        const sceneries = seeds.map((seed) => drawScenery(seeded(seed)));
        expect(new Set(sceneries.map(({ zoom }) => zoom)).size).toBe(3);
        expect(varies(sceneries.map(({ foot }) => foot))).toBe(true);
        const rays = sceneries.map(({ rays: [ray] }) => ray!);
        for (const field of ['x', 'slant', 'wide', 'long', 'light'] as const)
            expect(varies(rays.map((ray) => ray[field])), field).toBe(true);
    });

    it('draws its floor in whole pixels, its foot over the address, as a phone has it or a wide screen', () => {
        const drawn = seeds.map((seed) => drawScenery(seeded(seed)));
        for (const { zoom, foot } of drawn) {
            expect((zoom * PIXEL * POSTCARD.scale) % 1).toBe(0);
            // The address stands on the sand, near its top
            const address = POSTCARD.height - LAYOUT.site.inset;
            expect(foot).toBeGreaterThan(address - LAYOUT.site.size);
            expect(foot).toBeLessThan(POSTCARD.height);
        }
        expect(new Set(drawn.map(({ screen }) => screen))).toEqual(new Set(['phone', 'wide']));
    });

    it('lets its rays in all over the surface, leaning one way, either way', () => {
        const drawn = seeds.map((seed) => drawScenery(seeded(seed)).rays);
        for (const rays of drawn) {
            expect(rays.length).toBeGreaterThan(2);
            expect(new Set(rays.map(({ slant }) => Math.sign(slant))).size).toBe(1);
            // One in each part of the width, from the left
            for (const [i, { x }] of rays.entries()) expect(Math.floor((x / POSTCARD.width) * rays.length)).toBe(i);
        }
        expect(new Set(drawn.map(([ray]) => Math.sign(ray!.slant)))).toEqual(new Set([-1, 1]));
    });

    it('keeps clear the place of its fish and of its words, whichever is the widest', () => {
        const words = { name: 'Nemo', number: '#1', since: 'In the tank since 2026-12-06' };
        const long = { ...words, name: 'x'.repeat(NAME_MAX), number: 'n° 9999' };
        const rows = [clearOf(700, words), clearOf(400, long), clearOf(300, { ...words, since: 'x'.repeat(40) })];
        expect(rows.map(({ width }) => width - 2 * AIR)).toEqual([700, name, 40 * LAYOUT.since.size * COLUMN]);
        for (const { left, top, width: wide, height } of rows) {
            expect(left + wide / 2).toBeCloseTo(POSTCARD.width / 2);
            expect([top, height > LAYOUT.since.baseline]).toEqual([0, true]);
        }
    });

    it('has its fish lie each time its own way, whole and clear of the top, over its name', () => {
        for (const seed of seeds)
            for (const look of LOOKS(seed)) {
                const pose = drawPose(seeded(seed), look);
                const crown = crownOn(bonesOf(lineOf(look, 'right')));
                const tilt = (lineIn(pose, look) / 2) * Math.sin((Math.abs(pose.lean) * Math.PI) / 180);
                expect(pose.y - (crown ? riseOf(crown) : 0.6) * pose.size - tilt).toBeGreaterThanOrEqual(AIR - 1e-9);
                expect(pose.y + 0.6 * pose.size + tilt).toBeLessThan(LAYOUT.name.baseline - 0.7 * LAYOUT.name.size);
                expect(pose.size).toBeGreaterThan(95);
            }
        const poses = seeds.map((seed) => drawPose(seeded(seed), numbered(1)));
        expect(new Set(poses.map(({ facing }) => facing))).toEqual(new Set(['left', 'right']));
        for (const field of ['x', 'y', 'size', 'lean'] as const)
            expect(varies(poses.map((pose) => pose[field])), field).toBe(true);
        // Facing right and straight, in its place, where no draw leans on either side (scripts/fish-picture.ts)
        expect(drawPose(() => 0.5, numbered(1))).toMatchObject({
            facing: 'right',
            x: POSTCARD.width / 2,
            y: LAYOUT.fish.middle,
            lean: 0
        });
    });

    it('shows the part of its floor with nothing tall behind the words', () => {
        const words = { left: 100, top: 0, width: 200, height: 50 };
        const [rock, grass] = [
            { left: 150, top: 40, width: 20, height: 60 },
            { left: 300, top: 50, width: 400, height: 50 }
        ];
        // Each column a floor as wide as two pictures may start at; the rock, clear of the words on either side
        expect(shownFrom({ wide: 800, cell: 100 }, [grass], words, 400)).toEqual([0, 100, 200, 300, 400]);
        expect(shownFrom({ wide: 800, cell: 100 }, [rock, grass], words, 400)).toEqual([100, 200, 300, 400]);
        expect(shownFrom({ wide: 800, cell: 100 }, [{ ...rock, width: 600 }], words, 400)).toEqual([]);
    });

    it('is named after the fish, in ASCII', () => {
        expect(fileName('Nemo', 12, 'picture')).toBe('asciarium-nemo-12.png');
        expect(fileName('Nemo', 12, 'sticker')).toBe('asciarium-nemo-12-sticker.png');
        expect(fileName("Éloïse d'Arc", 3, 'picture')).toBe('asciarium-eloise-d-arc-3.png');
        expect(fileName('Œdipe_Ærø', 7, 'picture')).toBe('asciarium-oedipe-aero-7.png');
        expect(fileName('-- Bob --', 40, 'picture')).toBe('asciarium-bob-40.png');
    });
});
