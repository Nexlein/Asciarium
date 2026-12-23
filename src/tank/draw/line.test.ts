import { describe, expect, it } from 'vitest';
import { drawFish } from '../../../shared/fish.ts';
import { NEMO, OWNERS, numbered } from '../../../tests/fixtures.ts';
import { lengthOf, lineOf, textOf } from './line.ts';
import type { Run } from './line.ts';

const written = (runs: readonly Run[]) => runs.map(({ glyphs }) => textOf(glyphs)).join('');
const bonesOf = (runs: readonly Run[]) => runs.flatMap(({ glyphs }) => glyphs.flatMap(({ bone }) => bone ?? []));
/** The bones of the owner's fish dressed by this number, from left to right, without the way they face. */
const dressed = (dress: number, way: 'right' | 'left' = 'right') =>
    bonesOf(lineOf({ ...OWNERS, dress }, way)).map(({ facing: _facing, ...bone }) => bone);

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
        expect(sizes).toHaveLength(4);
        expect(sizes.at(-1)).toBeLessThan(sizes[2]!);
        expect(sizes[2]).toBeLessThanOrEqual(sizes[1]!);
    });

    it('dresses it by its number: the same one, the same ribs and crown both ways, another, others', () => {
        expect(dressed(5)).toEqual(dressed(5));
        expect(dressed(5, 'left')).toEqual(dressed(5).toReversed());
        const looks = new Set(Array.from({ length: 20 }, (_, dress) => JSON.stringify(dressed(dress))));
        expect(looks.size).toBe(20);
    });
});
