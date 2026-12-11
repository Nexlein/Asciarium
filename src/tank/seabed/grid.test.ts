import { describe, expect, it } from 'vitest';
import { art, blank, edge, narrowed, textOf, tinted, trimmed, widthOf } from './grid.ts';

describe('art', () => {
    it('pads every line to the longest, and gives spaces no class', () => {
        const sprite = art(' _\n(_)', () => 'shell');
        expect(textOf(sprite)).toBe(' _ \n(_)');
        expect(sprite[0]![0]).toEqual({ ch: ' ', cls: '' });
        expect(sprite[1]![1]).toEqual({ ch: '_', cls: 'shell' });
    });
});

describe('widthOf, trimmed and narrowed', () => {
    it('measure a drawing, and drop its blank rows at the top and bottom, and its blank columns at the sides', () => {
        const sprite = [...blank(1, 3), ...art('o o', () => 'pebble'), ...blank(2, 3)];
        expect(widthOf(sprite)).toBe(3);
        expect(textOf(trimmed(sprite))).toBe('o o');
        expect(trimmed(blank(2, 2))).toEqual([]);
        expect(textOf(narrowed(art('  o \n  oo', () => 'pebble')))).toBe('o \noo');
    });
});

describe('edge', () => {
    it('draws a line low or high in its row', () => {
        expect([0, 0.3, 0.6, 0.9].map(edge).join('')).toBe("_.-'");
    });
});

describe('tinted', () => {
    it('colours only the tint cells, in the hue, or around it by up to the spread', () => {
        const sprite = art('@|@', (ch) => (ch === '@' ? 'polyp tint' : 'stem'));
        expect(tinted(sprite, 200, () => 0.5)[0]!.map((cell) => cell.hue)).toEqual([200, undefined, 200]);
        const spread = tinted(sprite, 350, () => 1, 20)[0]!;
        // 350 + 20, round the wheel
        expect(spread[0]!.hue).toBe(10);
    });
});
