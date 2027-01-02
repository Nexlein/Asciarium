import { describe, expect, it } from 'vitest';
import { fishSegments } from '../../../../shared/fish.ts';
import type { FishParts } from '../../../../shared/fish.ts';
import { OWNERS } from '../../../../tests/fixtures.ts';
import { seeded } from '../../world/chance.ts';
import { TURN_STYLES, drawTurn } from '../../world/turns.ts';
import { crownOf } from '../king/king.ts';
import { bonesOf, headOf, lengthOf, lineOf } from './line.ts';
import { turnCharacters, turnLooks } from './turning-line.ts';
import type { GlyphLook } from './turning-line.ts';

describe('a fish turning round, as drawn', () => {
    const fish: FishParts = { tail: '}<', body: '{', eye: 'o', size: 4, colours: { tail: 200, body: 'ink', eye: 60 } };
    const advance = 10;
    const shape = { count: 8, advance, size: 18, head: 1 };
    /** The characters as they read across the screen, with their colours: each at its place plus its move. */
    const read = (looks: readonly GlyphLook[]) =>
        looks
            .map((look, at) => ({ ...look, across: at * advance + look.x }))
            .toSorted((a, b) => a.across - b.across)
            .map(({ glyph, colour }) => `${glyph.character}:${colour}`);
    const drawn = (facing: 'right' | 'left') =>
        fishSegments(fish, facing).flatMap(({ text, colour }) =>
            Array.from(text, (character) => `${character}:${colour}`)
        );

    it('starts as the fish facing its way, and ends as the fish facing round, colours and all, in every style', () => {
        for (const style of TURN_STYLES)
            for (const facing of ['right', 'left'] as const) {
                const turn = drawTurn(style, seeded(4), shape);
                const characters = turnCharacters(fish, facing);
                const start = turnLooks(characters, facing, turn, 0);
                expect(
                    start.every((look) => look.x === 0 && look.y === 0),
                    style
                ).toBe(true);
                expect(read(start), style).toEqual(drawn(facing));
                const end = turnLooks(characters, facing, turn, turn.seconds);
                expect(read(end), style).toEqual(drawn(facing === 'right' ? 'left' : 'right'));
            }
    });

    /** The owner's fish in each style, with how many of its nine characters carry a bone. */
    const boned = [6, 9].map((bones) => {
        const king = Array.from({ length: 50 }, (_, dress) => ({ ...OWNERS, dress })).find(
            (each) => bonesOf(lineOf(each, 'right')).length === bones
        )!;
        return { king, bones };
    });
    const kingShape = { ...shape, count: lengthOf(OWNERS), head: headOf(OWNERS) };

    it("faces the bones and the crown of the owner's fish round with their characters, in each style", () => {
        for (const { king, bones } of boned) {
            const turn = drawTurn('leap', seeded(4), kingShape);
            const facings = (seconds: number) =>
                turnLooks(turnCharacters(king, 'right'), 'right', turn, seconds).flatMap(
                    ({ glyph }) => glyph.bone?.facing ?? []
                );
            expect(facings(0)).toEqual(Array.from({ length: bones }, () => 'right'));
            expect(facings(turn.seconds)).toEqual(Array.from({ length: bones }, () => 'left'));
        }
    });

    it('keeps its crown over the rest of its skull all through a turn, both ways', () => {
        for (const { king } of boned)
            for (const facing of ['right', 'left'] as const)
                for (const style of ['u', 'depth', 'ribbon', 'pivot', 'leap'] as const) {
                    const turn = drawTurn(style, seeded(4), kingShape);
                    for (let at = 0; at <= 20; at++) {
                        const looks = turnLooks(turnCharacters(king, facing), facing, turn, (turn.seconds * at) / 20);
                        const skull = facing === 'right' ? looks.slice(-3) : looks.slice(0, 3);
                        const crowned = skull.filter(({ glyph }) => glyph.bone && crownOf(glyph.bone));
                        expect(crowned, style).toHaveLength(1);
                        for (const other of skull)
                            if (other !== crowned[0]) expect(crowned[0]!.layer, style).toBeGreaterThan(other.layer);
                    }
                }
    });

    it('moves a fish facing left the mirror way of one facing right', () => {
        const turn = drawTurn('leap', seeded(4), shape);
        const right = turnLooks(turnCharacters(fish, 'right'), 'right', turn, turn.seconds / 2);
        const left = turnLooks(turnCharacters(fish, 'left'), 'left', turn, turn.seconds / 2);
        expect(left.map(({ x, y }) => [-x, y])).toEqual(right.toReversed().map(({ x, y }) => [x, y]));
    });
});
