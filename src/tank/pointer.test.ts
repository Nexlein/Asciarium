// The pointer on the tank (src/tank/pointer.ts), on a made-up tank, without a DOM library: the water under every
// press, the tank neither paused nor in reduced motion.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followPointer } from './pointer.ts';
import type { PointerHandlers } from './pointer.ts';
import { createWorld } from './sim.ts';

beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('document', { documentElement: { classList: { contains: () => false } } });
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
    feeding: () => false,
    feed: ignore
};

/** A tank at the window's top left corner, all water. */
function water(): HTMLElement {
    return Object.assign(new EventTarget(), {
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

    it('looks away from every fish: a fish held for the visitor goes', () => {
        const world = createWorld(1, { left: 16, right: 800, top: 130, bottom: 500, surface: 30 });
        const tank = water();
        const press = vi.fn();
        followPointer(tank, world, { ...NO_FISH, press });
        tank.dispatchEvent(pressed(0));
        expect(press).toHaveBeenCalledExactlyOnceWith(undefined);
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
