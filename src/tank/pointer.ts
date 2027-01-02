// The pointer on the tank (docs/design/card-and-list.md, "The card"): a mouse turns the planes and the card, any
// pointer leaves rings of light, a press on the water startles the fish close by. A mouse holds a fish while over it or
// its card, and a moment more to cross from one to the other (WCAG 1.4.13); a finger or a pen holds the fish nearest it
// with a tap, and lets go with another tap; a swipe takes nothing (WCAG 2.5.2). A mouse pressed on the water lets go
// too, of a fish held for the visitor (a link's, attention.ts). Held still (the pause, reduced motion), the water takes
// no ring or press: they would wait, and play out once it goes again. A creature passing by takes a press on itself
// first (src/tank/passers/passers.ts). Feeding, a press drops a pinch of food instead (feed-button.ts).
import { holdStill } from '../ui/motion.ts';
import { closeMenu } from './panes/menu.ts';
import type { Member } from './world/school/cast.ts';
import { pointAt, ripple, tap } from './world/sim.ts';
import type { World } from './world/sim.ts';

/** The pointer leaves a ring of light every so far and so often: pixels, milliseconds. */
const RING_GAP = 60;
const RING_WAIT = 250;
/** How far from a fish's characters a finger or a pen still takes it, in pixels: a fish is a thin line to a finger. */
const FINGER_REACH = 24;
/** How far a finger or a pen may move between going down and lifting, in pixels, and still tap: past it, it swiped. */
export const TAP_SLOP = 16;
/** How long a mouse that left a fish has to reach its card, or another fish, before the fish swims on: milliseconds. */
export const LEAVE_WAIT = 300;
/** How far a mouse may move over a creature that came between it and its fish, in pixels, and still hold the fish: a
 * hand shakes a little, past it the mouse has moved on. */
const SHAKE = 24;
/** The page's controls in the tank, the list of fish, the maker, the hint and a fish's card among them: they take their
 * own presses. */
const CONTROLS = 'a, button, .fish-list, .fish-maker, .links-pane, .hint, .card, .menu';

/** Whether this is the open water, neither a control nor the words. */
const isOpenWater = (target: EventTarget | null) =>
    !(target instanceof Element && target.closest(`${CONTROLS}, .intro`));
/** Whether this is a creature passing by. */
const isPasser = (target: EventTarget | null) => target instanceof Element && target.closest('.passer') !== null;

/** How a pointer stirs the water: a finger put down starts to move through it, a pointer moves on, or presses it. */
export type Stir = 'starts' | 'moves' | 'presses';

/** What the page does with the pointer. A mouse's points are in the tank's pixels, from its top left corner; the
 * nearest fish is looked for from a point of the window. */
export interface PointerHandlers {
    /** Which fish this element shows, if any: the fish itself, its row in the list, or its card. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish nearest this point of the window, within `reach` pixels. */
    nearest(x: number, y: number, reach: number): Member | undefined;
    /** A mouse moved over the tank. */
    mouse(x: number, y: number): void;
    /** The fish a mouse is over now, or undefined once it leaves. */
    hover(member: Member | undefined): void;
    /** A finger or a pen tapped this fish, or the water (undefined); a mouse pressed the water. */
    press(member: Member | undefined): void;
    /** A press on this element, at this point of the tank: whether a creature passing by takes it
     * (src/tank/passers/passers.ts). */
    touch(target: Element, x: number, y: number): boolean;
    /** The pointer stirs the open water here, in the tank's pixels, while the tank moves. */
    stir(x: number, y: number, how: Stir): void;
    /** Whether a press on the water drops a pinch of food (feed-button.ts). */
    feeding(): boolean;
    /** A pinch of food falls in above this point across, in the tank's pixels. */
    feed(x: number): void;
}

/** What each part below follows the pointer with: the tank, its world, what the page does, and where a point of the
 * window is in the tank, in pixels. */
interface Followed {
    tank: HTMLElement;
    world: World;
    to: PointerHandlers;
    local: (point: Pick<PointerEvent, 'clientX' | 'clientY'>) => { x: number; y: number };
}

/** What a pointer's way over the tank does: a mouse turns the planes and is looked at, and any stirs the water and
 * leaves rings of light in it. */
function startStirring({ tank, world, to, local }: Followed): void {
    let ring = { x: -Infinity, y: -Infinity, at: -Infinity };
    // A finger's way through the water: a swipe is the browser's, to scroll with, and sends no more pointermove. Each
    // finger put down, and the one left once another lifts, starts a way of its own
    let dragging: number | undefined;
    const lands = () => {
        dragging = undefined;
    };
    tank.addEventListener('touchstart', lands, { passive: true });
    tank.addEventListener(
        'touchmove',
        ({ target, touches: [finger] }) => {
            if (!finger || !isOpenWater(target) || holdStill()) return;
            const { x, y } = local(finger);
            to.stir(x, y, finger.identifier === dragging ? 'moves' : 'starts');
            dragging = finger.identifier;
        },
        { passive: true }
    );
    tank.addEventListener('pointermove', (event) => {
        const { x, y } = local(event);
        const isOpen = isOpenWater(event.target);
        if (event.pointerType === 'mouse') {
            to.mouse(x, y);
            // Over the open water, kept still, the fish may come and look at it (world/sim/sights.ts). None on a touch
            // screen, whose browser may send a mouse's moves of its own after a tap
            const isSeen = isOpen && window.matchMedia('(any-hover: hover)').matches;
            pointAt(world, isSeen ? { x, y } : undefined);
        }
        if (holdStill()) return;
        if (isOpen && event.pointerType !== 'touch') to.stir(x, y, 'moves');
        if (Math.hypot(x - ring.x, y - ring.y) < RING_GAP || event.timeStamp - ring.at < RING_WAIT) return;
        ripple(world, x, y);
        ring = { x, y, at: event.timeStamp };
    });
    tank.addEventListener('pointerleave', () => pointAt(world, undefined));
}

/** A mouse acts as it goes down; a finger or a pen once it lifts where it went down, so a swipe takes nothing: one
 * the page scrolls with ends in pointercancel, with no lift. Only the first finger down: two make a gesture */
function startPresses({ tank, world, to, local }: Followed): void {
    let tookFish = false;
    const act = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Element) || target.closest(CONTROLS)) return;
        // The words hide the water behind them: a press there drops none
        if (to.feeding()) {
            if (!target.closest('.intro')) to.feed(local(event).x);
            return;
        }
        // A creature passing by takes a press on itself
        const { x, y } = local(event);
        if (to.touch(target, x, y)) return;
        const mouse = event.pointerType === 'mouse';
        // The words hide the fish behind them: a press there takes none
        const member = mouse
            ? to.find(target)
            : target.closest('.intro')
              ? undefined
              : to.nearest(event.clientX, event.clientY, FINGER_REACH);
        if (!mouse) {
            to.press(member);
            tookFish = member !== undefined;
        } else if (!member && !target.closest('.intro')) to.press(undefined);
        if (member || holdStill()) return;
        tap(world, x, y);
        to.stir(x, y, 'presses');
    };
    let down: { id: number; x: number; y: number } | undefined;
    tank.addEventListener('pointerdown', (event) => {
        // The main button only: the others open a menu, scroll or go back, a pen's barrel button too
        if (event.button !== 0) {
            down = undefined;
            return;
        }
        // A press that closes a menu (panes/menu.ts) does nothing else, but on a control
        const pressed = event.target instanceof Element ? event.target : tank;
        if (closeMenu(pressed) && !pressed.closest(CONTROLS)) {
            down = undefined;
            return;
        }
        if (event.pointerType === 'mouse') return act(event);
        down = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
        tookFish = false;
    });
    // A tap that took a fish ends there. The browser's click after it may land on a button near the finger, which a
    // touch screen moves it onto (WebKit, by the words' list button): it would open the list, and put the card away
    tank.addEventListener(
        'touchend',
        (event) => {
            if (tookFish) event.preventDefault();
            tookFish = false;
        },
        { passive: false }
    );
    tank.addEventListener('pointerup', (event) => {
        if (event.pointerType === 'mouse' || event.pointerId !== down?.id) return;
        const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
        down = undefined;
        if (moved <= TAP_SLOP) act(event);
    });
    tank.addEventListener('pointercancel', () => {
        down = undefined;
    });
}

/** A mouse over a fish: over and out bubble up from it, so one listener sees every fish. Off every fish and card,
 * the fish swims on a moment later, counted from leaving them, unless the mouse comes to one before. Over the water
 * too: a card hidden under the mouse (Escape) sends no out. A creature that passes between the two is no leaving,
 * as long as the mouse stays about where it last was off it */
function startHover({ tank, to }: Followed): void {
    let leaving: number | undefined;
    let off: { x: number; y: number } | undefined;
    const leave = () => {
        leaving ??= window.setTimeout(() => {
            leaving = undefined;
            to.hover(undefined);
        }, LEAVE_WAIT);
    };
    tank.addEventListener('pointerover', (event) => {
        if (event.pointerType !== 'mouse' || isPasser(event.target)) return;
        // What moves under a still mouse sends an over, and no move
        off = { x: event.clientX, y: event.clientY };
        const member = to.find(event.target);
        if (!member) return leave();
        clearTimeout(leaving);
        leaving = undefined;
        to.hover(member);
    });
    tank.addEventListener('pointerout', (event) => {
        const { pointerType, relatedTarget: next } = event;
        if (pointerType === 'mouse' && !isPasser(next) && !to.find(next)) leave();
    });
    tank.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const { clientX: x, clientY: y } = event;
        if (!off || !isPasser(event.target)) off = { x, y };
        else if (Math.hypot(x - off.x, y - off.y) > SHAKE) leave();
    });
}

export function followPointer(tank: HTMLElement, world: World, to: PointerHandlers): void {
    const local = ({ clientX, clientY }: Pick<PointerEvent, 'clientX' | 'clientY'>) => {
        const box = tank.getBoundingClientRect();
        return { x: clientX - box.left, y: clientY - box.top };
    };
    const followed = { tank, world, to, local };
    startStirring(followed);
    startPresses(followed);
    startHover(followed);
}
