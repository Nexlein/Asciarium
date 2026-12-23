import { describe, expect, it } from 'vitest';
import { drawFish } from '../../../shared/fish.ts';
import { NEMO, OWNERS, isDrawing, numbered } from '../../../tests/fixtures.ts';
import { CROWN_ART } from './king.ts';
import { lengthOf, lineOf, textOf } from './line.ts';
import type { Run } from './line.ts';

const written = (runs: readonly Run[]) => runs.map(({ glyphs }) => textOf(glyphs)).join('');
const bonesOf = (runs: readonly Run[]) => runs.flatMap(({ glyphs }) => glyphs.flatMap(({ bone }) => bone ?? []));

describe("a fish's line as drawn", () => {
    it("is the line its parts make, both ways, without a bone: any fish's but the owner's, one being made too", () => {
        for (const fish of [NEMO, numbered(1), numbered(1234)])
            for (const facing of ['right', 'left'] as const) {
                expect(written(lineOf(fish, facing))).toBe(drawFish(fish, facing));
                expect(bonesOf(lineOf(fish, facing))).toEqual([]);
            }
        expect(lengthOf(NEMO)).toBe(7);
    });

    it("is a skeleton for the owner's, #0, in his fish's own colours, whatever it was made with", () => {
        const line = lineOf(OWNERS, 'right');
        expect(written(line)).toBe('><────(°>');
        expect(lengthOf(OWNERS)).toBe(9);
        expect(line.map(({ colour }) => colour)).toEqual([63, 63, 'ink', 'ink', 'ink', 'ink', 'ink', 63, 'ink']);
        expect(bonesOf(line).map(({ kind }) => kind)).toEqual(['rib', 'rib', 'rib', 'rib', 'skull', 'eye']);
        expect(written(lineOf(numbered(0), 'right'))).toBe('><────(°>');
    });

    it("turns the owner's round as any: its mirror, each bone facing the other way", () => {
        const left = lineOf(OWNERS, 'left');
        expect(written(left)).toBe('<°)────><');
        expect(left.map(({ colour }) => colour)).toEqual(
            lineOf(OWNERS, 'right')
                .map(({ colour }) => colour)
                .toReversed()
        );
        expect(bonesOf(left).every(({ facing }) => facing === 'left')).toBe(true);
        expect(bonesOf(lineOf(OWNERS, 'right')).every(({ facing }) => facing === 'right')).toBe(true);
        // The ribs still grow from the tail to the head
        const sizes = bonesOf(left).flatMap((bone) => (bone.kind === 'rib' ? [bone.size] : []));
        expect(sizes).toEqual([1, 1, 0.8, 0.55]);
    });

    it('crowns it with a drawing in its palette, the same both ways, so one crown serves both', () => {
        const { rows, palette } = CROWN_ART;
        expect(isDrawing(rows, Object.keys(palette).join(''))).toBe(true);
        for (const row of rows) expect(Array.from(row).toReversed().join('')).toBe(row);
    });
});
