// The pointer on the tank (docs/design.md, "The card"): a mouse turns the planes and the card, any pointer leaves
// rings of light, a press on the water startles the fish close by. Over a fish, a mouse holds it while it stays there;
// a finger or a pen holds the fish nearest it with a press, and lets go with another press, on it or on the water. Held
// still (the pause, reduced motion), the water takes no ring or press: they would wait, and play out once it goes
// again. A fish still shows.
import { holdStill } from '../ui/motion.ts';
import type { Member } from './cast.ts';
import { ripple, tap } from './sim.ts';
import type { World } from './sim.ts';

/** The pointer leaves a ring of light every so far and so often: pixels, milliseconds. */
const RING_GAP = 60;
const RING_WAIT = 250;
/** How far from a fish's characters a finger or a pen still takes it, in pixels: a fish is a thin line to a finger. */
const FINGER_REACH = 24;
/** The page's controls in the tank, the list of fish among them: they take their own presses. */
const CONTROLS = 'a, button, .fish-list';

/** What the page does with the pointer. Points are in the tank's pixels, from its top left corner. */
export interface PointerHandlers {
    /** Which fish this element shows, if any: the fish itself, or its row in the list. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish nearest this point of the window, within `reach` pixels. */
    nearest(x: number, y: number, reach: number): Member | undefined;
    /** A mouse moved over the tank. */
    mouse(x: number, y: number): void;
    /** The fish a mouse is over now, or undefined once it leaves. */
    hover(member: Member | undefined): void;
    /** A finger or a pen pressed this fish, or the water (undefined). */
    press(member: Member | undefined): void;
}

export function followPointer(tank: HTMLElement, world: World, to: PointerHandlers): void {
    let ring = { x: -Infinity, y: -Infinity, at: -Infinity };
    const local = (event: PointerEvent) => {
        const box = tank.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    tank.addEventListener('pointermove', (event) => {
        const { x, y } = local(event);
        if (event.pointerType === 'mouse') to.mouse(x, y);
        if (holdStill() || Math.hypot(x - ring.x, y - ring.y) < RING_GAP || event.timeStamp - ring.at < RING_WAIT)
            return;
        ripple(world, x, y);
        ring = { x, y, at: event.timeStamp };
    });
    tank.addEventListener('pointerdown', (event) => {
        const target = event.target as Element;
        if (target.closest(CONTROLS)) return;
        const mouse = event.pointerType === 'mouse';
        // The words hide the fish behind them: a press there takes none
        const member = mouse
            ? to.find(target)
            : target.closest('.intro')
              ? undefined
              : to.nearest(event.clientX, event.clientY, FINGER_REACH);
        if (!mouse) to.press(member);
        if (member || holdStill()) return;
        const { x, y } = local(event);
        tap(world, x, y);
    });
    // A mouse over a fish: over and out bubble up from it, so one listener sees every fish
    tank.addEventListener('pointerover', (event) => {
        if (event.pointerType === 'mouse') to.hover(to.find(event.target));
    });
    tank.addEventListener('pointerout', (event) => {
        if (event.pointerType === 'mouse' && !to.find(event.relatedTarget)) to.hover(undefined);
    });
}
