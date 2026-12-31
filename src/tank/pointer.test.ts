// The pointer on the tank (src/tank/pointer.ts), on a made-up tank, without a DOM library: the water under every
// press, the tank neither paused nor in reduced motion.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, numbered } from '../../tests/fixtures.ts';
import { LEAVE_WAIT, followPointer } from './pointer.ts';
import type { PointerHandlers } from './pointer.ts';
import { createWorld } from './world/sim.ts';

/** An element, as far as the pointer asks: something events reach, which it checks is one. */
class FakeElement extends EventTarget {}

beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: query === '(any-hover: hover)' }) });
    vi.stubGlobal('document', { documentElement: { classList: { contains: () => false } } });
    vi.stubGlobal('Element', FakeElement);
});
afterEach(() => {
    vi.unstubAllGlobals();
});

const ignore = () => undefined;
/** A page with no fish under the pointer. */
const NO_FISH: PointerHandlers = {
    find: ignore,
    nearest: ignore,
    mouse: ignore,
    hover: ignore,
    press: ignore,
    touch: () => false,
    stir: ignore,
    feeding: () => false,
    feed: ignore
};

/** A tank at the window's top left corner, all water. */
function water(): HTMLElement {
    return Object.assign(new FakeElement(), {
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
        closest: () => null
    }) as unknown as HTMLElement;
}

/** A mouse going down with this button in the middle of the water: 0 the main one. */
const pressed = (button: number) =>
    Object.assign(new Event('pointerdown'), { pointerType: 'mouse', button, clientX: 400, clientY: 300 });

/** A pen's event in the middle of the water, with this button: 0 its tip, 2 its barrel button. */
const pen = (type: string, button: number) =>
    Object.assign(new Event(type), {
        pointerType: 'pen',
        pointerId: 1,
        isPrimary: true,
        button,
        clientX: 400,
        clientY: 300
    });

/** A pointer of this kind moving over the water. */
const moved = (pointerType: string, x = 400) =>
    Object.assign(new Event('pointermove'), { pointerType, clientX: x, clientY: 300 });
/** A tank of water with the pointer followed in it, over no fish. */
const over = () => {
    const tank = water();
    const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
    followPointer(tank, world, NO_FISH);
    return { world, tank };
};

describe('a mouse moving over the tank', () => {
    it('is there for the fish to see over the open water, until it leaves', () => {
        const { world, tank } = over();
        tank.dispatchEvent(moved('mouse'));
        expect(world.mouse).toMatchObject({ x: 400, y: 300 });
        tank.dispatchEvent(new Event('pointerleave'));
        expect(world.mouse).toBeUndefined();
    });

    it.each(['button', '.card', '.fish-list', '.intro'])('is not over %s', (what) => {
        const { world, tank } = over();
        tank.dispatchEvent(moved('mouse'));
        Object.assign(tank, { closest: (selector: string) => (selector.split(', ').includes(what) ? tank : null) });
        tank.dispatchEvent(moved('mouse', 410));
        expect(world.mouse).toBeUndefined();
    });

    it('is a mouse: a finger or a pen draws no fish, nor the moves a touch screen sends after a tap', () => {
        const { world, tank } = over();
        for (const type of ['touch', 'pen']) tank.dispatchEvent(moved(type));
        expect(world.mouse).toBeUndefined();
        vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
        tank.dispatchEvent(moved('mouse'));
        expect(world.mouse).toBeUndefined();
    });
});

/** A tank whose stirs are told, over this part of the page, if not the open water. */
function stirred(part?: string) {
    const tank = Object.assign(water(), {
        closest: (selector: string) => (part && selector.split(', ').includes(part) ? {} : null)
    });
    const stir = vi.fn();
    const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
    followPointer(tank, world, { ...NO_FISH, stir });
    return { tank, stir };
}
/** A finger that drags. */
const dragged = (identifier = 0) =>
    Object.assign(new Event('touchmove'), { touches: [{ identifier, clientX: 410, clientY: 320 }] });

describe('what stirs the water', () => {
    it('is a mouse or a pen that moves, a finger that drags though the page scrolls with it, and a press', () => {
        const { tank, stir } = stirred();
        tank.dispatchEvent(moved('mouse'));
        tank.dispatchEvent(moved('pen', 405));
        // The browser sends a finger's moves twice, once as a pointer's, till it scrolls
        tank.dispatchEvent(moved('touch'));
        tank.dispatchEvent(dragged());
        tank.dispatchEvent(pressed(0));
        expect(stir.mock.calls).toEqual([
            [400, 300, 'moves'],
            [405, 300, 'moves'],
            [410, 320, 'starts'],
            [400, 300, 'presses']
        ]);
    });

    it('starts a way of its own for each finger put down, and for the one left as another lifts', () => {
        const { tank, stir } = stirred();
        const flick = [new Event('touchstart'), dragged(), dragged()];
        // The browser may number the next finger as the last
        for (const event of [...flick, new Event('touchstart'), dragged(), dragged(1), dragged(1)])
            tank.dispatchEvent(event);
        expect(stir.mock.calls.map(([, , how]) => how)).toEqual(['starts', 'moves', 'starts', 'starts', 'moves']);
    });

    it.each(['button', '.card', '.fish-list', '.intro'])('is none of them over %s', (part) => {
        const { tank, stir } = stirred(part);
        for (const event of [moved('mouse'), moved('pen'), dragged()]) tank.dispatchEvent(event);
        expect(stir).not.toHaveBeenCalled();
    });

    it('is nothing in a tank held still', () => {
        vi.stubGlobal('document', { documentElement: { classList: { contains: () => true } } });
        const { tank, stir } = stirred();
        for (const event of [moved('mouse'), dragged(), pressed(0)]) tank.dispatchEvent(event);
        expect(stir).not.toHaveBeenCalled();
    });
});

describe('a mouse pressed on the water', () => {
    it('leaves a ring with its main button only: the others open a menu, scroll or go back', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const tank = water();
        followPointer(tank, world, NO_FISH);
        for (const button of [1, 2, 3, 4]) tank.dispatchEvent(pressed(button));
        expect(world.ripples).toHaveLength(0);
        tank.dispatchEvent(pressed(0));
        expect(world.ripples).toEqual([expect.objectContaining({ x: 400, y: 300 })]);
    });

    it('goes to a creature passing by under it, and to nothing else', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const tank = water();
        const press = vi.fn();
        const touch = vi.fn(() => true);
        followPointer(tank, world, { ...NO_FISH, press, touch });
        tank.dispatchEvent(pressed(0));
        expect(touch).toHaveBeenCalledExactlyOnceWith(tank, 400, 300);
        expect(world.ripples).toHaveLength(0);
        expect(press).not.toHaveBeenCalled();
    });

    it('looks away from every fish: a fish held for the visitor goes', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const tank = water();
        const press = vi.fn();
        followPointer(tank, world, { ...NO_FISH, press });
        tank.dispatchEvent(pressed(0));
        expect(press).toHaveBeenCalledExactlyOnceWith(undefined);
    });

    it('presses nothing over a fish, which it holds while over it, nor over the words', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const press = vi.fn();
        const overFish = water();
        const fish = member(numbered(0));
        followPointer(overFish, world, { ...NO_FISH, press, find: () => fish });
        overFish.dispatchEvent(pressed(0));
        // Under the words: the intro, not one of its buttons or links
        const words = Object.assign(water(), { closest: (selector: string) => (selector === '.intro' ? {} : null) });
        followPointer(words, world, { ...NO_FISH, press });
        words.dispatchEvent(pressed(0));
        expect(press).not.toHaveBeenCalled();
    });
});

describe('a pen on the water', () => {
    it('taps with its tip only: its barrel button opens a menu', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const tank = water();
        followPointer(tank, world, NO_FISH);
        tank.dispatchEvent(pen('pointerdown', 2));
        tank.dispatchEvent(pen('pointerup', 2));
        expect(world.ripples).toHaveLength(0);
        tank.dispatchEvent(pen('pointerdown', 0));
        tank.dispatchEvent(pen('pointerup', 0));
        expect(world.ripples).toEqual([expect.objectContaining({ x: 400, y: 300 })]);
    });
});

const tankWorld = () => createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });

/** A mouse's event: it comes over what is under it now, leaves it, or moves there. */
const mouse = (type: string) => Object.assign(new Event(type), { pointerType: 'mouse' });

/** Moves to this point of the window, at this moment, in milliseconds. */
const move = (tank: HTMLElement, x: number, y: number, timeStamp: number, pointerType = 'mouse') => {
    const event = Object.assign(new Event('pointermove'), { pointerType, clientX: x, clientY: y });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    tank.dispatchEvent(event);
};

describe('a pointer that moves over the water', () => {
    it('leaves a ring of light every so far and so often, none while the tank is paused', () => {
        const world = tankWorld();
        const tank = water();
        followPointer(tank, world, NO_FISH);
        const rings = () => world.ripples.map(({ x, y }) => [x, y]);
        move(tank, 300, 300, 1000);
        move(tank, 340, 340, 2000);
        move(tank, 400, 300, 1100);
        expect(rings()).toEqual([[300, 300]]);
        move(tank, 400, 300, 2100);
        expect(rings()).toEqual([
            [300, 300],
            [400, 300]
        ]);
        vi.stubGlobal('document', { documentElement: { classList: { contains: () => true } } });
        move(tank, 600, 300, 4000);
        expect(rings()).toHaveLength(2);
    });

    it('tells where a mouse is in the tank, not a pen or a finger', () => {
        const tank = Object.assign(water(), { getBoundingClientRect: () => ({ left: 100, top: 50 }) });
        const told = vi.fn();
        followPointer(tank, tankWorld(), { ...NO_FISH, mouse: told });
        move(tank, 400, 300, 1000);
        move(tank, 500, 300, 2000, 'pen');
        expect(told.mock.calls).toEqual([[300, 250]]);
    });
});

describe('a finger that lifts', () => {
    it('gives the browser no click after a tap that took a fish, and leaves it any other', () => {
        const fish = member(numbered(0));
        const tank = water();
        const nearest = vi.fn<PointerHandlers['nearest']>(() => fish);
        followPointer(tank, tankWorld(), { ...NO_FISH, nearest });
        const lift = () => {
            const event = new Event('touchend', { cancelable: true });
            tank.dispatchEvent(event);
            return event.defaultPrevented;
        };
        const tap = () => {
            tank.dispatchEvent(pen('pointerdown', 0));
            tank.dispatchEvent(pen('pointerup', 0));
        };
        expect(lift()).toBe(false);
        tap();
        expect([lift(), lift()]).toEqual([true, false]);
        nearest.mockReturnValue(undefined);
        tap();
        expect(lift()).toBe(false);
    });
});

describe('a mouse that passes over the water', () => {
    const fish = member(numbered(0));

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), setTimeout });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('lets go the fish it held, a moment later', () => {
        const tank = water();
        const hover = vi.fn();
        const find = vi.fn<PointerHandlers['find']>(() => fish);
        followPointer(tank, tankWorld(), { ...NO_FISH, hover, find });
        tank.dispatchEvent(mouse('pointerover'));
        find.mockReturnValue(undefined);
        tank.dispatchEvent(mouse('pointerover'));
        vi.advanceTimersByTime(LEAVE_WAIT - 1);
        expect(hover.mock.calls).toEqual([[fish]]);
        vi.advanceTimersByTime(1);
        expect(hover.mock.calls).toEqual([[fish], [undefined]]);
    });

    /** A mouse over a fish, which a creature then comes over; or which leaves the fish for the creature, so far aside,
     * in one move. */
    const crossed = (jump = 0) => {
        const tank = water();
        const passer = Object.assign(new FakeElement(), {
            closest: (selector: string) => (selector === '.passer' ? passer : null)
        });
        const hover = vi.fn();
        const on = (target: EventTarget, type: string, next?: EventTarget, aside = 0) => {
            const event = Object.assign(mouse(type), {
                relatedTarget: next ?? null,
                clientX: 400 + aside,
                clientY: 300
            });
            Object.defineProperty(event, 'target', { value: target });
            tank.dispatchEvent(event);
        };
        const shown = Object.assign(new FakeElement(), { closest: () => null });
        const find: PointerHandlers['find'] = (target) => (target === shown ? fish : undefined);
        followPointer(tank, tankWorld(), { ...NO_FISH, hover, find });
        on(shown, 'pointerover');
        on(shown, 'pointermove');
        on(shown, 'pointerout', passer, jump);
        on(passer, 'pointerover', shown, jump);
        if (jump) on(passer, 'pointermove', undefined, jump);
        return { tank, shown, passer, hover, on };
    };

    it('keeps the fish it holds as a creature passes between the two, until it leaves for the water', () => {
        const { tank, passer, hover, on } = crossed();
        vi.advanceTimersByTime(LEAVE_WAIT * 10);
        expect(hover.mock.calls).toEqual([[fish]]);
        on(passer, 'pointerout', tank);
        on(tank, 'pointerover');
        vi.advanceTimersByTime(LEAVE_WAIT);
        expect(hover.mock.calls).toEqual([[fish], [undefined]]);
    });

    it('keeps it as another creature passes, the mouse further along the fish', () => {
        const { shown, passer, hover, on } = crossed();
        on(shown, 'pointerover');
        on(shown, 'pointermove', undefined, 60);
        on(shown, 'pointerout', passer, 60);
        on(passer, 'pointerover', shown, 60);
        on(passer, 'pointermove', undefined, 65);
        vi.advanceTimersByTime(LEAVE_WAIT * 10);
        expect(hover.mock.calls).toEqual([[fish], [fish]]);
    });

    it('keeps a fish that came under a mouse at rest, as another creature passes over it', () => {
        const { shown, passer, hover, on } = crossed();
        // Along the creature, till it lets go of the fish; the creature gone, the fish is under the mouse again
        on(passer, 'pointermove', undefined, 100);
        vi.advanceTimersByTime(LEAVE_WAIT);
        on(passer, 'pointerout', shown, 100);
        on(shown, 'pointerover', passer, 100);
        on(shown, 'pointerout', passer, 100);
        on(passer, 'pointerover', shown, 100);
        on(passer, 'pointermove', undefined, 101);
        vi.advanceTimersByTime(LEAVE_WAIT * 10);
        expect(hover.mock.calls).toEqual([[fish], [undefined], [fish]]);
    });

    it('lets go of it at once for a mouse that jumps from it onto a creature', () => {
        const { hover } = crossed(90);
        vi.advanceTimersByTime(LEAVE_WAIT);
        expect(hover.mock.calls).toEqual([[fish], [undefined]]);
    });

    it('lets go of it once it moves on over that creature, not for a hand that shakes', () => {
        const { passer, hover, on } = crossed();
        on(passer, 'pointermove', undefined, 5);
        vi.advanceTimersByTime(LEAVE_WAIT * 10);
        expect(hover.mock.calls).toEqual([[fish]]);
        // It is made of many shapes: the mouse goes from one to the next
        on(passer, 'pointerout', passer, 20);
        on(passer, 'pointerover', passer, 20);
        on(passer, 'pointermove', undefined, 20);
        vi.advanceTimersByTime(LEAVE_WAIT * 10);
        expect(hover.mock.calls).toEqual([[fish]]);
        on(passer, 'pointerout', passer, 40);
        on(passer, 'pointerover', passer, 40);
        on(passer, 'pointermove', undefined, 40);
        vi.advanceTimersByTime(LEAVE_WAIT);
        expect(hover.mock.calls).toEqual([[fish], [undefined]]);
    });
});

describe('feeding', () => {
    it('drops a pinch above a press on the water, a mouse’s or a pen’s, and startles no fish, nor takes one', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const tank = water();
        const fed: number[] = [];
        const press = vi.fn();
        followPointer(tank, world, { ...NO_FISH, press, feeding: () => true, feed: (x) => fed.push(x) });
        tank.dispatchEvent(pressed(0));
        tank.dispatchEvent(pen('pointerdown', 0));
        tank.dispatchEvent(pen('pointerup', 0));
        expect(fed).toEqual([400, 400]);
        expect(world.ripples).toHaveLength(0);
        expect(press).not.toHaveBeenCalled();
    });
});
