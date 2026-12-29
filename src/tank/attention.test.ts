// The fish the visitor looks at (src/tank/attention.ts), in a world without a page: the card shown beside the fish
// held, keeping clear of the name under it, measured again as the tank is laid out (a font come in); the fish the
// page's link names, held once in sight, and let go with its card once it leaves the tank; the fish chosen in the list
// before it is in the water; the fish a tap took, which a mouse passing by does not put away. The browser tests
// (e2e/tank-card.spec.ts, e2e/tank-fish-link.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, numbered } from '../../tests/fixtures.ts';
import { heldTank } from './attention-fixture.ts';
import { addFish, removeFish } from './world/sim.ts';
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

    it('shows it renamed meanwhile, clear of its longer name, and the line that says it is here does too', () => {
        const { mine, card, name, saidLinked, attention } = heldTank();
        attention.awaitLinked(mine);
        attention.meet();
        mine.fish = { ...mine.fish, name: 'Capitaine Bulle' };
        name.now = { left: 0, width: 160, bottom: 30 };
        attention.reshow();
        expect(placedWidth(card)).toBe(160);
        expect(saidLinked.at(-1)).toBe('Here is Capitaine Bulle, #1.');
    });

    it("says what the fish is up to as it changes, by the other fish's name", () => {
        const { mine, world, cast, card, attention } = heldTank();
        const other = member({ ...numbered(2), name: 'Bob' });
        cast.push(other);
        addFish(world, { id: other.fish.id, width: 80, height: 18, count: 8, depth: mine.depth });
        attention.pick(mine);
        expect(card.say).toHaveBeenLastCalledWith('Swimming about');
        const { mind } = world.fish.find(({ id }) => id === mine.fish.id)!;
        mind.aim = { kind: 'follow', id: other.fish.id, beside: 0, below: 30, lag: 0, late: 0, left: 9 };
        attention.place();
        expect(card.say).toHaveBeenLastCalledWith('Following Bob');
        expect(attention.doing(other)).toBe(`Followed by ${mine.fish.name}`);
        removeFish(world, other.fish.id);
        expect(attention.doing(other)).toBe('');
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

/** The visitor's fish still to come in, its row chosen; `comeIn` puts it in the water, in sight or not yet. */
function chosenEarly() {
    const tank = heldTank();
    const { mine, world, school, chosen, attention } = tank;
    const { id } = mine.fish;
    removeFish(world, id);
    Object.assign(school, { inSight: () => false });
    chosen.now = mine;
    attention.turnTo(mine);
    const comeIn = (sight: boolean) => {
        if (!world.fish.length) addFish(world, { id, width: 80, height: 18, count: 8, depth: mine.depth });
        Object.assign(school, { inSight: () => sight });
    };
    // As the page does at every frame
    const frame = () => {
        attention.meet();
        attention.place();
    };
    return { ...tank, comeIn, frame };
}

describe('a fish chosen in the list before it is in the water', () => {
    it('is held, its card shown, once it swims in sight, not before', () => {
        const { mine, world, card, attention, comeIn, frame } = chosenEarly();
        frame();
        expect(attention.held()).toBeUndefined();
        // Diving in: held now, it would freeze on its way
        comeIn(false);
        frame();
        expect([attention.held(), world.held]).toEqual([undefined, undefined]);
        card.show.mockClear();
        comeIn(true);
        frame();
        expect([attention.held(), world.held]).toEqual([mine, mine.fish.id]);
        expect(card.show).toHaveBeenCalledExactlyOnceWith(mine, expect.any(Number));
        frame();
        expect(card.show).toHaveBeenCalledTimes(1);
    });

    it('is not held once the list closed meanwhile', () => {
        const { chosen, attention, comeIn, frame } = chosenEarly();
        chosen.now = undefined;
        attention.lookAt(undefined);
        comeIn(true);
        frame();
        expect(attention.held()).toBeUndefined();
    });
});

const pressEscape = () =>
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));

describe('a card put away', () => {
    it.each([
        ['a press on the water, or a tap', (tank: ReturnType<typeof heldTank>) => tank.attention.turnTo(undefined)],
        ['the mouse off its fish', (tank: ReturnType<typeof heldTank>) => tank.attention.hover(undefined)],
        [
            'Escape, the mouse still on its fish',
            (tank: ReturnType<typeof heldTank>) => {
                pressEscape();
                tank.attention.hover(tank.mine);
            }
        ]
    ])('by %s does not come back by itself', (_, putAway) => {
        const tank = heldTank();
        const { mine, attention } = tank;
        attention.hover(mine);
        expect(attention.held()).toBe(mine);
        putAway(tank);
        attention.meet();
        attention.place();
        expect(attention.held()).toBeUndefined();
    });

    it('by Escape with the mouse elsewhere, comes back the first time the mouse is on its fish', () => {
        const { mine, attention } = heldTank();
        attention.awaitLinked(mine);
        attention.meet();
        expect(attention.held()).toBe(mine);
        pressEscape();
        expect(attention.held()).toBeUndefined();
        attention.hover(mine);
        expect(attention.held()).toBe(mine);
    });
});

/** Your fish, tapped, and another beside it. */
const tapped = () => {
    const tank = heldTank();
    const other = member(numbered(2));
    addFish(tank.world, { id: other.fish.id, width: 80, height: 18, count: 8, depth: other.depth });
    tank.cast.push(other);
    tank.attention.tap(tank.mine);
    expect(tank.attention.held()).toBe(tank.mine);
    return { ...tank, other };
};

describe('a fish a tap took', () => {
    it('stays when a mouse leaves it, as the browser moves one while the page scrolls, and is back after another', () => {
        const { mine, other, attention } = tapped();
        attention.hover(mine);
        attention.hover(undefined);
        expect(attention.held()).toBe(mine);
        attention.hover(other);
        expect(attention.held()).toBe(other);
        attention.hover(undefined);
        expect(attention.held()).toBe(mine);
    });

    it.each([
        ['a tap on it again', ({ mine, attention }: ReturnType<typeof tapped>) => attention.tap(mine)],
        ['a tap on the water', ({ attention }: ReturnType<typeof tapped>) => attention.tap(undefined)],
        ['Escape', () => pressEscape()]
    ])('is let go by %s, for good', (_, letGo) => {
        const tank = tapped();
        letGo(tank);
        expect(tank.attention.held()).toBeUndefined();
        tank.attention.hover(undefined);
        expect(tank.attention.held()).toBeUndefined();
    });

    it('stays with the list open, in place of the fish chosen there, which Escape goes back to', () => {
        const { mine, other, chosen, attention } = tapped();
        chosen.now = other;
        attention.turnTo(other);
        attention.tap(mine);
        attention.hover(mine);
        attention.hover(undefined);
        expect(attention.held()).toBe(mine);
        pressEscape();
        expect(attention.held()).toBe(other);
    });

    it('gives way to a fish found by its link', () => {
        const { other, school, attention } = tapped();
        Object.assign(school, { bring: () => other });
        attention.bring(other.fish);
        expect(attention.held()).toBe(other);
        attention.hover(undefined);
        expect(attention.held()).toBe(other);
    });

    it('is not taken back once a swap took it out, the mouse on another', () => {
        const { mine, other, cast, attention } = tapped();
        attention.hover(other);
        cast.splice(cast.indexOf(mine), 1);
        attention.hover(undefined);
        expect(attention.held()).toBeUndefined();
    });
});
