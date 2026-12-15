// The visitor's own fish (src/tank/own.ts), in a world without a page: an answer that says it swims no more is checked
// with /api/me; removed, it leaves the tank, and the card of it held for the visitor goes at once, held still too,
// when no frame would find it gone. The browser tests (e2e/tank-links.spec.ts, e2e/tank-fish-link.spec.ts) run it in
// the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, numbered } from '../../tests/fixtures.ts';
import { createAttention } from './attention.ts';
import { loadMe } from './data.ts';
import { createOwn } from './own.ts';
import type { School } from './school.ts';
import { addFish, createWorld, removeFish } from './sim.ts';
import { ownText } from './words.ts';

vi.mock('./data.ts', () => ({ loadMe: vi.fn() }));

beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** An element the focus may go to. */
const part = () => ({ hidden: false, focus: vi.fn() }) as unknown as HTMLElement;

/** The visitor's own fish swimming, the one the page's link names, its card open; and the page's own-fish flow. */
function start() {
    const mine = member(numbered(1), { own: true });
    const world = createWorld(1, { left: 16, right: 984, top: 100, bottom: 500, surface: 26 });
    addFish(world, { id: mine.fish.id, width: 80, height: 18, count: 8, depth: mine.depth });
    const cast = [mine];
    // Removed: out of the cast and the world, as the school does
    const ownStands = (status: string) => {
        if (status !== 'removed') return false;
        cast.splice(0, 1);
        removeFish(world, mine.fish.id);
        return true;
    };
    const school = { cast, keep: vi.fn(), inSight: () => true, ownStands } as unknown as School;
    const card = { show: vi.fn(), hide: vi.fn(), place: vi.fn(), measure: vi.fn(), tilt: vi.fn(), holds: () => false };
    const said = { own: [] as string[], linked: [] as string[] };
    const attention = createAttention({
        world,
        school: () => school,
        card,
        drawer: { highlight: vi.fn(), nameBox: () => undefined },
        parallax: { shift: () => ({ x: 0, y: 0 }) },
        size: { width: 1000, height: 700, top: 0 },
        clear: () => undefined,
        chosen: () => undefined,
        hint: { did: vi.fn(), offer: vi.fn() },
        arrived: () => true,
        sayLinked: (text) => said.linked.push(text),
        sayCast: vi.fn(),
        settleIfStill: vi.fn(),
        lang: 'en'
    });
    attention.awaitLinked(mine);
    attention.meet();
    const own = createOwn({
        school: () => school,
        attention,
        arrivals: { launch: vi.fn() },
        list: { enable: vi.fn(), refresh: vi.fn() },
        maker: { end: vi.fn(), enable: vi.fn() },
        myLinks: { enable: vi.fn() },
        drawer: { showName: vi.fn() },
        asked: 1,
        focus: {
            maker: { pane: part(), button: part() },
            links: { pane: part(), button: part() },
            listButton: part(),
            ownLine: part()
        },
        sayOwn: (text) => said.own.push(text),
        sayLinked: (text) => said.linked.push(text),
        sayCast: vi.fn(),
        settleIfStill: vi.fn(),
        layout: vi.fn(),
        lang: 'en'
    });
    return { card, said, attention, own };
}

describe("the visitor's own fish gone", () => {
    it('removed: its card held for the visitor goes at once, the link let go, and where it stands said', async () => {
        const { card, said, attention, own } = start();
        expect(attention.held()).toBeDefined();
        vi.mocked(loadMe).mockResolvedValue({ status: 'removed' });
        await expect(own.gone()).resolves.toBe(true);
        expect(card.hide).toHaveBeenCalled();
        expect([attention.held(), attention.linked(), said.linked.at(-1)]).toEqual([undefined, undefined, '']);
        expect(said.own).toEqual([ownText('removed', 'en')]);
    });

    it('still swimming, as /api/me says: nothing sure to say, the card kept', async () => {
        const { card, attention, own } = start();
        vi.mocked(loadMe).mockResolvedValue({ status: 'swimming', fish: numbered(1) });
        await expect(own.gone()).resolves.toBe(false);
        expect(card.hide).not.toHaveBeenCalled();
        expect(attention.held()).toBeDefined();
    });
});
