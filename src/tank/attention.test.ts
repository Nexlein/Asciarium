// The fish the visitor looks at (src/tank/attention.ts), in a world without a page: the card shown beside the fish
// held, keeping clear of the name under it, measured again as the tank is laid out (a font come in); the fish the
// page's link names, held once in sight, and let go with its card once it leaves the tank. The browser tests
// (e2e/tank-card.spec.ts, e2e/tank-fish-link.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, numbered } from '../../tests/fixtures.ts';
import { createAttention } from './attention.ts';
import type { NameBox } from './render.ts';
import type { School } from './school.ts';
import { addFish, createWorld, removeFish } from './sim.ts';
import { linkedHereText } from './words.ts';

beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** Nemo, swimming in a world, and the attention on it: what the card and the words under the count were told, and
 * the name under the fish as the page would measure it now. */
function start() {
    const nemo = member(numbered(1), { own: true });
    const world = createWorld(1, { left: 16, right: 984, top: 100, bottom: 500, surface: 26 });
    addFish(world, { id: nemo.fish.id, width: 80, height: 18, count: 8, depth: nemo.depth });
    const card = { show: vi.fn(), hide: vi.fn(), place: vi.fn(), measure: vi.fn(), tilt: vi.fn(), holds: () => false };
    const name: { now: NameBox } = { now: { left: 0, width: 120, bottom: 30 } };
    const said: string[] = [];
    const school = { cast: [nemo], keep: vi.fn(), inSight: () => true } as unknown as School;
    const attention = createAttention({
        world,
        school: () => school,
        card,
        drawer: { highlight: vi.fn(), nameBox: () => name.now },
        parallax: { shift: () => ({ x: 0, y: 0 }) },
        size: { width: 1000, height: 700, top: 0 },
        clear: () => undefined,
        chosen: () => undefined,
        hint: { did: vi.fn(), offer: vi.fn() },
        arrived: () => true,
        sayLinked: (text) => said.push(text),
        sayCast: vi.fn(),
        settleIfStill: vi.fn(),
        lang: 'en'
    });
    return { nemo, world, card, name, said, attention };
}

/** The width of the fish's box the card last kept clear of. */
const placedWidth = (card: { place: { mock: { lastCall?: unknown[] } } }) =>
    (card.place.mock.lastCall?.[0] as { width: number } | undefined)?.width;

describe("the held fish's card", () => {
    it('keeps clear of the name under the fish, measured again as the tank is laid out', () => {
        const { nemo, card, name, attention } = start();
        attention.pick(nemo);
        expect(card.show).toHaveBeenCalledWith(nemo, expect.any(Number));
        expect(placedWidth(card)).toBe(120);
        // A font comes in: the name is wider now
        name.now = { left: 0, width: 160, bottom: 30 };
        attention.place();
        expect(placedWidth(card)).toBe(120);
        attention.measure();
        expect(placedWidth(card)).toBe(160);
    });

    it('goes with the linked fish once it leaves the tank, and the line that says it is here', () => {
        const { nemo, world, card, said, attention } = start();
        attention.awaitLinked(nemo);
        attention.meet();
        expect([attention.linked(), attention.held()]).toEqual([nemo, nemo]);
        expect(said).toEqual([linkedHereText(nemo.fish, 'en')]);
        removeFish(world, nemo.fish.id);
        attention.place();
        expect(card.hide).toHaveBeenCalled();
        expect([attention.linked(), attention.held(), said.at(-1)]).toEqual([undefined, undefined, '']);
    });
});
