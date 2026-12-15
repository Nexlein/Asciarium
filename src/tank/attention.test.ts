// The fish the visitor looks at (src/tank/attention.ts), in a world without a page: the card shown beside the fish
// held, keeping clear of the name under it, measured again as the tank is laid out (a font come in); the fish the
// page's link names, held once in sight, and let go with its card once it leaves the tank. The browser tests
// (e2e/tank-card.spec.ts, e2e/tank-fish-link.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heldTank } from './attention-fixture.ts';
import { removeFish } from './world/sim.ts';
import { linkedHereText } from './words.ts';

beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** The width of the fish's box the card last kept clear of. */
const placedWidth = (card: { place: { mock: { lastCall?: unknown[] } } }) =>
    (card.place.mock.lastCall?.[0] as { width: number } | undefined)?.width;

describe("the held fish's card", () => {
    it('keeps clear of the name under the fish, measured again as the tank is laid out', () => {
        const { mine, card, name, attention } = heldTank();
        attention.pick(mine);
        expect(card.show).toHaveBeenCalledWith(mine, expect.any(Number));
        expect(placedWidth(card)).toBe(120);
        // A font comes in: the name is wider now
        name.now = { left: 0, width: 160, bottom: 30 };
        attention.place();
        expect(placedWidth(card)).toBe(120);
        attention.measure();
        expect(placedWidth(card)).toBe(160);
    });

    it('goes with the linked fish once it leaves the tank, and the line that says it is here', () => {
        const { mine, world, card, saidLinked: said, attention } = heldTank();
        attention.awaitLinked(mine);
        attention.meet();
        expect([attention.linked(), attention.held()]).toEqual([mine, mine]);
        expect(said).toEqual([linkedHereText(mine.fish, 'en')]);
        removeFish(world, mine.fish.id);
        attention.place();
        expect(card.hide).toHaveBeenCalled();
        expect([attention.linked(), attention.held(), said.at(-1)]).toEqual([undefined, undefined, '']);
    });
});
