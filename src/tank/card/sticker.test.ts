import { describe, expect, it } from 'vitest';
import { OWNERS, numbered } from '../../../tests/fixtures.ts';
import { riseOf } from '../draw/crown.ts';
import { crownOn } from '../draw/king.ts';
import { bonesOf, lineOf } from '../draw/line.ts';
import { seeded } from '../world/chance.ts';
import { layOut } from './sticker.ts';

const seeds = Array.from({ length: 400 }, (_, seed) => seed);

describe("a fish's sticker", () => {
    it('is laid out with room for all it draws, leaning as it may: its bubbles, and the crown of the owner', () => {
        for (const seed of seeds)
            for (const fish of [numbered(1), { ...numbered(1), size: 2 as const }, { ...OWNERS, dress: seed }]) {
                const { width, height, fish: place, lean, outline, bubbles } = layOut(seeded(seed), fish);
                const turn = (lean * Math.PI) / 180;
                const crown = crownOn(bonesOf(lineOf(fish, 'right')));
                // Over the skull, a third of the line past its middle
                const over = (em: number) => ({ x: place.x + 1.8 * place.size, y: place.y - em * place.size, size: 0 });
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

    it('differs from one to the next: its lean, its outline, one to four bubbles in the three styles', () => {
        const drawn = seeds.map((seed) => layOut(seeded(seed), numbered(1)));
        for (const field of ['lean', 'outline'] as const)
            expect(new Set(drawn.map((each) => each[field])).size, field).toBeGreaterThan(seeds.length / 2);
        expect(new Set(drawn.map(({ bubbles }) => bubbles.length))).toEqual(new Set([1, 2, 3, 4]));
        expect(new Set(drawn.flatMap(({ bubbles }) => bubbles.map(({ style }) => style)))).toEqual(
            new Set(['ascii', 'pixel', 'facets'])
        );
        expect(new Set(drawn.map(({ lean }) => Math.sign(lean)))).toEqual(new Set([-1, 1]));
    });
});
