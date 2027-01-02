import { describe, expect, it } from 'vitest';
import { OWNERS, numbered } from '../../../tests/fixtures.ts';
import { riseOf } from '../draw/king/crown.ts';
import { crownOn } from '../draw/king/king.ts';
import { bonesOf, lineOf } from '../draw/fish/line.ts';
import { seeded } from '../world/chance.ts';
import { layOut, stampsOf } from './sticker.ts';

const seeds = Array.from({ length: 2000 }, (_, seed) => seed);

describe("a fish's sticker", () => {
    it('is laid out with room for all it draws, leaning as it may: its bubbles, and the crown of the owner', () => {
        for (const seed of seeds)
            for (const fish of [numbered(1), { ...numbered(1), size: 2 as const }, { ...OWNERS, dress: seed }]) {
                const { width, height, pose: place, outline, bubbles } = layOut(seeded(seed), fish);
                const turn = (place.lean * Math.PI) / 180;
                const ahead = place.facing === 'left' ? -1 : 1;
                const crown = crownOn(bonesOf(lineOf(fish, 'right')));
                // Over the skull, a third of the line past its middle
                const over = (em: number) => ({
                    x: place.x + ahead * 1.8 * place.size,
                    y: place.y - em * place.size,
                    size: 0
                });
                for (const { x, y, size } of [...bubbles, over(crown ? riseOf(crown) : 0.6)]) {
                    const [across, down] = [x - place.x, y - place.y];
                    const at = {
                        x: place.x + across * Math.cos(turn) - down * Math.sin(turn),
                        y: place.y + across * Math.sin(turn) + down * Math.cos(turn)
                    };
                    const reach = size + outline;
                    expect(Math.min(at.x, width - at.x, at.y, height - at.y), `${seed}`).toBeGreaterThan(reach);
                }
            }
    });

    it('has no clear line between what it draws and its outline, round the smallest bubble too', () => {
        for (const outline of [9, 11, 14]) {
            const stamps = [{ x: 0, y: 0 }, ...stampsOf(outline)];
            for (let at = 0; at <= outline; at += 0.25) {
                const near = Math.min(...stamps.map(({ x, y }) => Math.hypot(x - at, y)));
                // Half a bubble's width, the smallest one's
                expect(near).toBeLessThan(4.5);
            }
        }
    });

    it('differs from one to the next: the way it faces, its lean, outline, colours and shadow, one to four bubbles', () => {
        const drawn = seeds.map((seed) => layOut(seeded(seed), numbered(1)));
        const looks = drawn.map(({ pose, outline, colours: { fish, gold, bubble }, shadow }) => ({
            lean: pose.lean,
            outline,
            ...shadow,
            bubble,
            fish: fish(300),
            gold: gold(80)
        }));
        for (const each of ['lean', 'outline', 'dark', 'blur', 'down'] as const)
            expect(new Set(looks.map((look) => look[each])).size, each).toBeGreaterThan(seeds.length * 0.9);
        for (const each of ['bubble', 'fish', 'gold'] as const)
            expect(new Set(looks.map((look) => look[each])).size, each).toBeGreaterThan(100);
        expect(new Set(drawn.map(({ bubbles }) => bubbles.length))).toEqual(new Set([1, 2, 3, 4]));
        expect(new Set(drawn.flatMap(({ bubbles }) => bubbles.map(({ style }) => style)))).toEqual(
            new Set(['ascii', 'pixel', 'facets'])
        );
        expect(new Set(drawn.map(({ pose }) => Math.sign(pose.lean)))).toEqual(new Set([-1, 1]));
        // Out of its mouth, whichever way it faces
        expect(new Set(drawn.map(({ pose }) => pose.facing))).toEqual(new Set(['left', 'right']));
        for (const { pose, bubbles } of drawn)
            for (const { x } of bubbles) expect(x < pose.x).toBe(pose.facing === 'left');
    });
});
