import { describe, expect, it } from 'vitest';
import { personalityOf } from './personality.ts';
import { TURN_STYLES } from './turns.ts';

describe("a fish's personality", () => {
    it('is the same for the same fish, every time and on every screen', () => {
        expect(personalityOf('8f14e45f-ceea-467a-9575-8d1b6c1f2a3b')).toEqual(
            personalityOf('8f14e45f-ceea-467a-9575-8d1b6c1f2a3b')
        );
    });

    it('gives each turn to a fair share of fish', () => {
        const count = new Map<string, number>();
        for (let at = 0; at < 8000; at++) {
            const { turn } = personalityOf(`fish-${at.toString(36)}-${(at * 7919).toString(16)}`);
            count.set(turn, (count.get(turn) ?? 0) + 1);
        }
        expect([...count.keys()].toSorted()).toEqual([...TURN_STYLES].toSorted());
        for (const style of TURN_STYLES) expect(count.get(style), style).toBeGreaterThan(800);
    });
});
