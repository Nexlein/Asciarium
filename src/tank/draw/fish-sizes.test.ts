import { describe, expect, it } from 'vitest';
import { nameShift } from './fish-sizes.ts';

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
