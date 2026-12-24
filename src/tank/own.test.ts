// The visitor's own fish (src/tank/own.ts), in a world without a page: an answer that says it swims no more is checked
// with /api/me; removed, it leaves the tank, and the card of it held for the visitor goes at once, held still too,
// when no frame would find it gone; so does the card of a fish a report finds gone, and of the one theirs before
// another of their own came in. Hidden, its card held shows it so. The browser tests (e2e/tank-links.spec.ts,
// e2e/tank-fish-link.spec.ts, e2e/tank-report.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { numbered } from '../../tests/fixtures.ts';
import { heldTank } from './attention-fixture.ts';
import { loadMe, sendReport } from './client.ts';
import { createOwn } from './own.ts';
import { removeFish } from './world/sim.ts';
import { ownText } from './words.ts';

vi.mock('./client.ts', () => ({ loadMe: vi.fn(), sendReport: vi.fn() }));

beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** An element the focus may go to. */
const part = () => ({ hidden: false, focus: vi.fn() }) as unknown as HTMLElement;

/** The visitor's own fish swimming, the one the page's link names, its card open; and the page's own-fish flow,
 * with what it said on the line under the count. */
function start() {
    const { mine, world, cast, school, card, saidLinked, attention } = heldTank();
    // Leaving, or removed: out of the cast and the world, as the school does
    const leave = () => {
        cast.splice(0, 1);
        removeFish(world, mine.fish.id);
        return true;
    };
    // Hidden, it swims on marked so; removed, it leaves; another fish theirs arriving takes its place at once
    const ownStands = (status: string) => {
        if (status === 'hidden') mine.hidden = true;
        return status === 'removed' && leave();
    };
    Object.assign(school, { ownStands, leave, arrive: leave });
    attention.awaitLinked(mine);
    attention.meet();
    const said = { own: [] as string[], linked: saidLinked };
    const offer = vi.fn();
    const own = createOwn({
        school: () => school,
        attention,
        arrivals: { launch: vi.fn() },
        list: { enable: vi.fn(), refresh: vi.fn() },
        maker: { end: vi.fn(), enable: vi.fn() },
        myLinks: { enable: vi.fn() },
        share: { offer },
        drawer: { showName: vi.fn() },
        asked: 1,
        focus: {
            maker: { pane: part(), button: part() },
            myLinks: { pane: part(), button: part() },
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
    return { mine, card, said, attention, own, offer };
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

describe("the visitor's own fish hidden, as the links' pane hears", () => {
    it('shows its card again, held for the visitor, marked hidden', async () => {
        const { mine, card, own } = start();
        // No focus in the page: nothing for the pane to give back
        vi.stubGlobal('document', { activeElement: null });
        vi.mocked(loadMe).mockResolvedValue({ status: 'hidden', fish: numbered(1) });
        card.show.mockClear();
        await expect(own.linksGone()).resolves.toBe(true);
        expect(card.show).toHaveBeenCalledWith(
            expect.objectContaining({ fish: mine.fish, hidden: true }),
            expect.any(Number)
        );
        expect(card.hide).not.toHaveBeenCalled();
    });
});

describe('the fish just made', () => {
    it('is offered to be shown to someone, until it swims no more; one known as the page loads is not', async () => {
        const { own, offer } = start();
        // No focus in the page: nothing for the maker to give back
        vi.stubGlobal('document', { activeElement: null });
        own.join({ status: 'swimming', fish: numbered(2) });
        expect(offer).not.toHaveBeenCalled();
        own.found({ status: 'swimming', fish: numbered(2) });
        expect(offer.mock.calls).toEqual([[numbered(2)]]);
        vi.mocked(loadMe).mockResolvedValue({ status: 'hidden', fish: numbered(2) });
        await own.gone();
        expect(offer.mock.lastCall).toEqual([undefined]);
    });
});

describe('links of their own saved', () => {
    it("shows the fish as the API now keeps it, the owner's in the crown it wears", () => {
        const { mine, own } = start();
        mine.fish.dress = 7;
        const links = { github: 'nemo' };
        own.saved({ ...numbered(1), links });
        expect(mine.fish).toEqual({ ...numbered(1), links, dress: 7 });
    });
});

describe('another fish of their own, made in another tab since', () => {
    it('takes the place of the one held, whose card goes at once, held still too', () => {
        const { card, attention, own } = start();
        own.join({ status: 'swimming', fish: numbered(2) });
        expect(card.hide).toHaveBeenCalled();
        expect(attention.held()).toBeUndefined();
    });
});

describe('a report', () => {
    it('of a fish that swims no more: it leaves the tank, and its card held for the visitor goes at once', async () => {
        const { mine, card, said, attention, own } = start();
        vi.mocked(sendReport).mockResolvedValue('gone');
        expect(attention.held()).toBe(mine);
        await expect(own.report(mine)).resolves.toBe('gone');
        expect(card.hide).toHaveBeenCalled();
        expect([attention.held(), attention.linked(), said.linked.at(-1)]).toEqual([undefined, undefined, '']);
    });
});
