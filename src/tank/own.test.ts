// The visitor's own fish (src/tank/own.ts), in a world without a page: an answer that says it swims no more is checked
// with /api/me; removed, it leaves the tank, and the card of it held for the visitor goes at once, held still too,
// when no frame would find it gone; so does the card of a fish a report finds gone, and of the one theirs before
// another of their own came in. Hidden, its card held shows it so. The browser tests (e2e/tank-links.spec.ts,
// e2e/tank-fish-link.spec.ts, e2e/tank-report.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OwnFish } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { member, numbered } from '../../tests/fixtures.ts';
import { heldTank } from './attention-fixture.ts';
import { loadMe, sendReport } from './client/client.ts';
import { createOwn } from './own.ts';
import type { Own } from './own.ts';
import { removeFish } from './world/sim.ts';
import { ownText } from './words.ts';

vi.mock('./client/client.ts', () => ({ loadMe: vi.fn(), sendReport: vi.fn() }));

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
    const arrive = (me: OwnFish) => {
        leave();
        cast.push(member(me.fish, { own: true }));
    };
    Object.assign(school, { ownStands, leave, arrive });
    attention.awaitLinked(mine);
    attention.meet();
    const said = { own: [] as string[], made: [] as (Fish | undefined)[], linked: saidLinked };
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
            myLinks: { pane: part(), button: part() },
            listButton: part(),
            ownLine: part()
        },
        sayOwn: (text, made) => {
            said.own.push(text);
            said.made.push(made);
        },
        sayLinked: (text) => said.linked.push(text),
        sayCast: vi.fn(),
        settleIfStill: vi.fn(),
        layout: vi.fn(),
        lang: 'en'
    });
    return { mine, school, card, said, attention, own };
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
    // Made here, then: another in another tab, found as this one saves its links; or reports hide it
    it.each([
        ['another is theirs', async (own: Own) => own.saved(numbered(3)), ''],
        ['reports hide it', async (own: Own) => own.gone(), ownText('hidden', 'en')]
    ])('is said, and offered to be shown to someone, until %s', async (_label, change, then) => {
        const { said, own } = start();
        // No focus in the page: nothing for the maker to give back
        vi.stubGlobal('document', { activeElement: null });
        // Known as the page loads, it is not one just made
        own.join({ status: 'swimming', fish: numbered(2) });
        expect([said.own, said.made]).toEqual([[''], [undefined]]);
        own.found({ status: 'swimming', fish: numbered(2) });
        expect([said.own.at(-1), said.made.at(-1)]).toEqual(['Your fish Fish 2 swims in the tank.', numbered(2)]);
        vi.mocked(loadMe).mockResolvedValue({ status: 'hidden', fish: numbered(2) });
        await change(own);
        expect([said.own.at(-1), said.made.at(-1)]).toEqual([then, undefined]);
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

describe("their own fish's number swapped with the owner's, heard as its links are saved", () => {
    it('comes in anew, drawn as it is now: its half-turns count its characters', () => {
        const { mine, school, own } = start();
        const arrive = vi.spyOn(school, 'arrive');
        own.saved({ ...mine.fish, number: 0 });
        expect(arrive).toHaveBeenCalledWith({ status: 'swimming', fish: { ...mine.fish, number: 0 } }, undefined);
        expect(mine.fish.number).toBe(1);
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

describe('a link to a number not made yet, said no longer in the tank', () => {
    it.each([
        ['is taken back when the fish they make takes that number', 1, ['']],
        ['stays said when it takes another', 3, []]
    ])('%s', (_label, number, says) => {
        const { said, attention, own } = start();
        // The page's link names number 1: here, no fish has it
        attention.unlink();
        said.linked.length = 0;
        own.join({ status: 'swimming', fish: { ...numbered(2), number } });
        expect(said.linked).toEqual(says);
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
