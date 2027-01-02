import { describe, expect, it } from 'vitest';
import { drawFish } from '../../../../shared/fish.ts';
import { NEMO, OWNERS, numbered } from '../../../../tests/fixtures.ts';
import { crownOf } from '../king/king.ts';
import { bonesOf, headOf, lengthOf, lineOf, textOf } from './line.ts';
import type { Look, Run } from './line.ts';

const written = (runs: readonly Run[]) => runs.map(({ glyphs }) => textOf(glyphs)).join('');
/** The bones of the owner's fish dressed by this number, from left to right, without the way they face. */
const dressed = (dress: number, way: 'right' | 'left' = 'right') =>
    bonesOf(lineOf({ ...OWNERS, dress }, way)).map(({ facing: _facing, ...bone }) => bone);

/** The owner's fish dressed by this many numbers, in every style. */
const kings = Array.from({ length: 600 }, (_, dress) => ({ ...OWNERS, dress }));
/** What a fish is drawn in: the style of its drawing, or its characters. */
const styleOf = (fish: Look) =>
    bonesOf(lineOf(fish, 'right')).flatMap((bone) => (bone.kind === 'drawing' ? [bone.drawing.style] : []))[0] ??
    'characters';
const inStyle = (style: ReturnType<typeof styleOf>) => kings.filter((fish) => styleOf(fish) === style);
/** The places its crown stands on in a style. */
const feetIn = (style: 'pixels' | 'facets') =>
    new Set(inStyle(style).map((fish) => JSON.stringify(crownOf(bonesOf(lineOf(fish, 'right')).find(crownOf)!)!.foot)));
/** One in characters, whatever else changes in what a number draws. */
const inCharacters = inStyle('characters')[0]!;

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
        const line = lineOf(inCharacters, 'right');
        expect(written(line)).toBe('><────(°>');
        expect(lengthOf(OWNERS)).toBe(9);
        expect(line.map(({ colour }) => colour)).toEqual([63, 63, 'ink', 'ink', 'ink', 'ink', 'ink', 63, 'ink']);
        expect(bonesOf(line).map(({ kind }) => kind)).toEqual(['rib', 'rib', 'rib', 'rib', 'skull', 'eye']);
        expect(written(lineOf(numbered(0), 'right'))).toBe('><────(°>');
    });

    it("turns the owner's round as any: its mirror, each bone facing the other way", () => {
        const left = lineOf(inCharacters, 'left');
        expect(written(left)).toBe('<°)────><');
        expect(left.map(({ colour }) => colour)).toEqual(
            lineOf(inCharacters, 'right')
                .map(({ colour }) => colour)
                .toReversed()
        );
        expect(bonesOf(left).every(({ facing }) => facing === 'left')).toBe(true);
        expect(bonesOf(lineOf(inCharacters, 'right')).every(({ facing }) => facing === 'right')).toBe(true);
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

    it('draws it in characters, in pixels or in low poly, about as often, on the same line', () => {
        for (const style of ['characters', 'pixels', 'facets'] as const)
            expect(inStyle(style).length / kings.length, style).toBeCloseTo(1 / 3, 1);
        for (const fish of [...inStyle('pixels'), ...inStyle('facets')]) {
            const line = lineOf(fish, 'right');
            expect(written(line)).toBe('><────(°>');
            expect(line.map(({ colour }) => colour)).toEqual(lineOf(inCharacters, 'right').map(({ colour }) => colour));
        }
    });

    it('drawn, carries a part of the drawing on each character, and one crown, on its skull', () => {
        for (const fish of [...inStyle('pixels'), ...inStyle('facets')])
            for (const [facing, skull] of [
                ['right', 6],
                ['left', 2]
            ] as const) {
                const bones = bonesOf(lineOf(fish, facing));
                expect(bones.map(({ kind }) => kind)).toEqual(Array.from({ length: 9 }, () => 'drawing'));
                expect(bones.flatMap((bone, at) => (crownOf(bone) ? [at] : []))).toEqual([skull]);
            }
        // On the top of its own skull, higher or lower, farther back or nearer the eye
        expect(feetIn('pixels').size).toBe(8);
        expect(feetIn('facets').size).toBeGreaterThan(100);
    });

    it('in characters, stands its crown over its skull, not its eye', () => {
        const feet = inStyle('characters').map((fish) => crownOf(bonesOf(lineOf(fish, 'right')).find(crownOf)!)!.foot);
        expect(feet.length).toBeGreaterThan(0);
        // In em of the line: the top of ( is from 0.4 to 0.51 along, 0.115 down; the eye's top is 0.165 down, and its
        // character from 0.6 along
        for (const { along, down } of feet) {
            expect(along).toBeGreaterThan(0.4);
            expect(along).toBeLessThan(0.6);
            expect(down).toBeGreaterThan(0.1);
            expect(down).toBeLessThan(0.165);
        }
    });

    it("turns round the owner's skull in one piece, any other's characters one by one", () => {
        expect([headOf(OWNERS), headOf(NEMO), headOf(numbered(1))]).toEqual([3, 1, 1]);
    });
});
