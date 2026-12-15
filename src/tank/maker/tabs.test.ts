// The keys that move between tabs (src/tank/maker/tabs.ts). The tabs themselves, in the page: e2e/tank-links.spec.ts.
import { describe, expect, it } from 'vitest';
import { tabAfter } from './tabs.ts';

/** A key pressed alone. */
const press = (key: string) => ({ key, altKey: false, ctrlKey: false, metaKey: false });

describe('the tab the keyboard moves to', () => {
    it.each([
        ['ArrowRight', 0, 1],
        ['ArrowRight', 1, 0],
        ['ArrowLeft', 1, 0],
        ['ArrowLeft', 0, 1],
        ['Home', 1, 0],
        ['End', 0, 1]
    ])('%s from tab %i of two goes to tab %i', (key, at, to) => expect(tabAfter(press(key), at, 2)).toBe(to));

    it('goes round three tabs, and leaves other keys to the page', () => {
        expect(tabAfter(press('ArrowRight'), 2, 3)).toBe(0);
        expect(tabAfter(press('ArrowLeft'), 0, 3)).toBe(2);
        expect(tabAfter(press('End'), 0, 3)).toBe(2);
        expect(tabAfter(press('ArrowDown'), 0, 3)).toBeUndefined();
        expect(tabAfter(press('Enter'), 0, 3)).toBeUndefined();
    });

    it.each(['altKey', 'ctrlKey', 'metaKey'])('leaves an arrow with %s held to the browser', (modifier) =>
        expect(tabAfter({ ...press('ArrowLeft'), [modifier]: true }, 1, 2)).toBeUndefined()
    );
});
