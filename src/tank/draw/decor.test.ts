// The decor's surface (decor.ts): one length of its wave, drawn each visit. The browser tests (e2e/tank-decor.spec.ts)
// draw the rest of the decor in the page.
import { describe, expect, it } from 'vitest';
import { wave } from './decor.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { seeded } from '../world/chance.ts';

describe('wave', () => {
    it('is one length long, in ripples and spaces, ending in a space so its lengths run on', () => {
        const waves = Array.from({ length: 40 }, (_, i) => wave(seeded(i + 1)));
        for (const drawn of waves) {
            expect(drawn).toHaveLength(28);
            expect(drawn.at(-1)).toBe(' ');
            for (const ch of drawn) expect(`${GLYPHS.wave} `).toContain(ch);
        }
        expect(new Set(waves).size).toBe(waves.length);
    });
});
