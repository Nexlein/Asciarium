import { describe, expect, it } from 'vitest';
import { bounds } from './bounds.ts';

describe('the room the fish swim in', () => {
    it("starts under a phone's words, and goes lower than on a wide screen", () => {
        const wide = bounds(390, 664);
        const phone = bounds(390, 664, undefined, 185);
        expect(phone.top).toBe(219);
        expect(phone.bottom).toBeGreaterThan(wide.bottom + 50);
    });

    it('keeps water to swim in under words that take most of a phone, larger text or a long line', () => {
        const { top, bottom } = bounds(390, 664, undefined, 600);
        expect(bottom - top).toBe(160);
    });

    it('starts under the bar where the words leave room beside them', () => {
        const bar = { left: 1000, right: 1400, bottom: 180 };
        expect(bounds(1440, 900, bar).top).toBe(180);
        expect(bounds(1440, 900).top).toBe(130);
    });

    it('leaves one lane, never less than none, in a short tank under a tall bar', () => {
        const { top, bottom } = bounds(640, 320, { left: 0, right: 640, bottom: 400 });
        expect(top).toBe(bottom);
    });
});
