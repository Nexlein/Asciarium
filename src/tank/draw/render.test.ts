import { describe, expect, it } from 'vitest';
import { fishSegments } from '../../../shared/fish.ts';
import type { FishParts } from '../../../shared/fish.ts';
import { OWNERS } from '../../../tests/fixtures.ts';
import { crownOf } from './king.ts';
import { bonesOf, headOf, lengthOf, lineOf } from './line.ts';
import { PLAIN_SWIM } from '../world/personality.ts';
import { nameShift, beatPlace, bendOf, leanOf, swingOf, turnCharacters, turnLooks, waveOf } from './render.ts';
import type { GlyphLook } from './render.ts';
import { seeded } from '../world/chance.ts';
import { TURN_STYLES, drawTurn } from '../world/turns.ts';

/** The waves of the nine characters of a fish whose head is `head` of them. */
const wavesOf = (facing: 'right' | 'left', head: number) =>
    Array.from({ length: 9 }, (_, at) => waveOf(at, 9, facing, PLAIN_SWIM.body, head));

describe("the name under the visitor's own fish", () => {
    const room = 390;
    /** Wider than its fish by 40 pixels on each side. */
    const overhang = 40;

    it('stays where it is, centred under its fish, away from the sides', () => {
        expect(nameShift(100, 80, room, overhang)).toBe(0);
    });

    it('moves right, 8 pixels clear of the left side, when its fish swims there', () => {
        expect(nameShift(-30, 80, room, overhang)).toBe(38);
        expect(nameShift(5, 80, room, overhang)).toBe(3);
    });

    it('moves left, 8 pixels clear of the right side, when its fish swims there', () => {
        expect(nameShift(330, 80, room, overhang)).toBe(-28);
    });

    it('does not move with 8 pixels to spare on each side', () => {
        expect(nameShift(8, 80, room, overhang)).toBe(0);
        expect(nameShift(302, 80, room, overhang)).toBe(0);
    });

    it('stays out of sight with its fish past a wall: it moves no further than it overhangs the fish', () => {
        expect(nameShift(-300, 80, room, overhang)).toBe(40);
        expect(nameShift(600, 80, room, overhang)).toBe(-40);
        expect(nameShift(-300, 80, room, 0)).toBe(0);
    });
});

/** Each character's place in the wave of a swimming fish of `count` characters. */
const along = (count: number, facing: 'right' | 'left') =>
    Array.from({ length: count }, (_, at) => waveOf(at, count, facing));

describe("a swimming fish's wave", () => {
    it('starts at the head and grows to the tail: the head barely moves, the tail most', () => {
        const right = along(8, 'right');
        expect(right[7]).toEqual({ reach: 0.15, lag: 0 });
        expect(right[0]?.reach).toBeCloseTo(1, 9);
        for (let at = 1; at < 8; at++) {
            expect(right[at]?.reach).toBeLessThan(right[at - 1]?.reach ?? 0);
            expect(right[at]?.lag).toBeLessThan(right[at - 1]?.lag ?? 0);
        }
    });

    it('runs the other way for a fish facing left', () => {
        expect(along(8, 'left')).toEqual(along(8, 'right').toReversed());
    });

    it('reaches the tail a tenth of a beat later at each character', () => {
        expect(waveOf(0, 5, 'left').lag).toBe(0);
        expect(waveOf(3, 5, 'left').lag).toBeCloseTo((3 * 2 * Math.PI) / 10, 9);
    });

    it('moves a fish of one character as a head', () => {
        expect(waveOf(0, 1, 'right')).toEqual({ reach: 0.15, lag: 0 });
    });

    it("follows the fish's own body: its head's share, and a wave every `span` characters", () => {
        const eel = { head: 0.5, growth: 1, span: 4, sway: 0.15 };
        expect(waveOf(7, 8, 'right', eel)).toEqual({ reach: 0.5, lag: 0 });
        expect(waveOf(0, 8, 'right', eel).reach).toBeCloseTo(1, 9);
        expect(waveOf(5, 8, 'right', eel).lag).toBeCloseTo(Math.PI, 9);
    });

    it('moves a head of several characters in one piece, as the last of them, both ways', () => {
        const [right, alone] = [wavesOf('right', 3), wavesOf('right', 1)];
        expect(right.slice(6)).toEqual([alone[6], alone[6], alone[6]]);
        expect(right.slice(0, 6)).toEqual(alone.slice(0, 6));
        expect(wavesOf('left', 3)).toEqual(right.toReversed());
    });
});

describe("a swimming fish's lean", () => {
    it("leans its characters with the wave's slope: a few degrees for the plain body, more for a steeper wave", () => {
        const plain = leanOf(PLAIN_SWIM.body, 10, 'right');
        expect(plain).toBeGreaterThan(2);
        expect(plain).toBeLessThan(6);
        expect(leanOf({ ...PLAIN_SWIM.body, span: 5 }, 10, 'right')).toBeGreaterThan(plain);
        expect(leanOf({ ...PLAIN_SWIM.body, sway: 0.14 }, 10, 'right')).toBeGreaterThan(plain);
    });

    it('leans 15 degrees at most, the other way facing left, and less on a short fish', () => {
        const eel = { head: 0.5, growth: 1, span: 4, sway: 0.17 };
        expect(leanOf(eel, 12, 'right')).toBe(15);
        expect(leanOf(eel, 12, 'left')).toBe(-15);
        expect(leanOf(eel, 5, 'right')).toBe(7.5);
    });
});

describe("the bend of a swimming fish's drawing", () => {
    const { body } = PLAIN_SWIM;
    const bends = (facing: 'right' | 'left') => Array.from({ length: 9 }, (_, at) => bendOf(at, 9, facing, body, 3));

    it('grows to the tail, as steep as the wave between two characters there; none on the head, both ways', () => {
        const right = bends('right');
        expect(right.slice(6)).toEqual([0, 0, 0]);
        for (let at = 1; at < 6; at++) expect(right[at]).toBeLessThan(right[at - 1]!);
        // The tail's rise from one hundredth of a character to the next, at the wave's steepest, over their width
        const step = body.sway * Math.sin((0.01 * 2 * Math.PI) / body.span);
        expect(right[0]).toBeCloseTo(step / (0.01 * 0.6), 3);
        expect(bends('left')).toEqual(right.toReversed());
    });
});

describe("a swimming fish's swing", () => {
    it('waves gently at rest, fully at cruise, a little more as it darts, in tenths', () => {
        expect(swingOf(0)).toBe(0.3);
        expect(swingOf(1)).toBe(1);
        expect(swingOf(3)).toBe(1.3);
        expect(swingOf(0.42)).toBe(0.6);
    });
});

describe("a swimming fish's wave, as drawn", () => {
    const place = (2 * Math.PI) / 12;

    it('moves on in twelve places a beat, staying at each until the next', () => {
        expect(beatPlace(0)).toBe(0);
        expect(beatPlace(place * 0.99)).toBe(0);
        expect(beatPlace(place * 1.01)).toBeCloseTo(place, 9);
        expect(beatPlace(place * 11.5)).toBeCloseTo(place * 11, 9);
    });

    it('comes back to the start of a beat, however long the fish has swum', () => {
        expect(beatPlace(2 * Math.PI * 1000 + place * 3.5)).toBeCloseTo(place * 3, 6);
    });
});

describe('a fish turning round, as drawn', () => {
    const fish: FishParts = { tail: '}<', body: '{', eye: 'o', size: 4, colours: { tail: 200, body: 'ink', eye: 60 } };
    const advance = 10;
    const shape = { count: 8, advance, size: 18 };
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
