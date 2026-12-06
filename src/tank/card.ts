// A fish's card (docs/design.md, "The card"): a pane of frosted glass beside the fish the visitor looks at, with the
// fish drawn big, its name and number, the day it was made and its days in the tank, and the marks of the visitor's
// own fish and the newest. Built with textContent and placed by its transform: the only layout it reads is its own
// size, when it shows and when a font comes in. Hidden from screen readers: the list of fish (list.ts) gives them the
// same words (docs/adr/0010-accessibility-and-motion.md).
import type { Lang } from '../core/lang.ts';
import { prefersReducedMotion } from '../ui/motion.ts';
import type { Member } from './cast.ts';
import { glowLike, paint, piece, pills } from './render.ts';
import { dateText, daysText } from './words.ts';

/** In pixels: how far the card keeps from its fish (GAP) and from the tank's sides (SIDE); it stays below the bar (TOP)
 * and above the bottom of the window (BOTTOM). */
const GAP = 22;
const SIDE = 12;
const TOP = 70;
const BOTTOM = 16;
/** A mouse this many pixels from the card's middle, or further, turns the card all the way. */
const TILT_REACH = 260;
/** How far the card turns at most, in degrees: sideways (round its upright axis), and tipped back. */
const TILT = { sideways: 10, back: 8 } as const;
/** The custom properties the tilt writes on the pane (src/styles/tank.css). */
const TILT_PROPERTIES = ['--ry', '--rx', '--sheen-at'] as const;

interface Size {
    width: number;
    height: number;
}

/** A box in the tank, in pixels from its top left corner: a fish's, the list's. */
export interface Box extends Size {
    left: number;
    top: number;
}

/** Where the name under the visitor's own fish sits, in pixels from the fish's left and top. */
export interface NameBox {
    left: number;
    width: number;
    bottom: number;
}

/** A fish's box with the name under it, if any: the name may stand out on either side, moved along by a wall. */
export function withName(fish: Box, name: NameBox | undefined): Box {
    if (!name) return fish;
    const left = Math.min(0, name.left);
    const right = Math.max(fish.width, name.left + name.width);
    return { left: fish.left + left, top: fish.top, width: right - left, height: Math.max(fish.height, name.bottom) };
}

/** Where the card goes, in the tank: to the right of its fish when there is room, else to its left, level with it. When
 * neither side has room (a phone), under it, or over it, centred on it. With the list of fish open, `clear` is the
 * words and the list: the first of these places that leaves them uncovered, else beside them, level with the fish
 * (it swims behind them); none when there is no room there either (a phone). */
export function cardSpot(fish: Box, card: Size, tank: Size, clear?: Box): { x: number; y: number } | undefined {
    const inside = (x: number, y: number) => ({
        x: Math.round(Math.max(SIDE, Math.min(tank.width - card.width - SIDE, x))),
        y: Math.round(Math.max(TOP, Math.min(tank.height - card.height - BOTTOM, y)))
    });
    const level = fish.top + (fish.height - card.height) / 2;
    const right = fish.left + fish.width + GAP;
    const left = fish.left - card.width - GAP;
    const under = fish.top + fish.height + GAP;
    const across = fish.left + (fish.width - card.width) / 2;
    const beside = clear && clear.left + clear.width + GAP;
    const spots = [
        ...(right + card.width <= tank.width - SIDE ? [inside(right, level)] : []),
        ...(left >= SIDE ? [inside(left, level)] : []),
        ...(under + card.height <= tank.height - BOTTOM ? [inside(across, under)] : []),
        inside(across, fish.top - card.height - GAP),
        ...(beside !== undefined && beside + card.width <= tank.width - SIDE ? [inside(beside, level)] : [])
    ];
    const covers = ({ x, y }: { x: number; y: number }) =>
        clear !== undefined &&
        x < clear.left + clear.width &&
        clear.left < x + card.width &&
        y < clear.top + clear.height &&
        clear.top < y + card.height;
    return spots.find((spot) => !covers(spot));
}

export interface Card {
    /** Shows this fish's card, its days counted up to `now`. */
    show(member: Member, now: number): void;
    hide(): void;
    /** Puts the card beside its fish, clear of the words and the list of fish while it is open (`clear`): whenever
     * the fish or the planes move. Out of sight while no place is clear. */
    place(fish: Box, tank: Size, clear?: Box): void;
    /** Turns the pane toward a mouse at this point of the tank. */
    tilt(x: number, y: number): void;
    /** Whether this element is in the card: a mouse on it keeps its fish held. */
    holds(target: EventTarget | null): boolean;
}

/** How far a mouse this far from the card's middle turns it: -1 to 1. */
function turn(away: number): number {
    return Math.max(-1, Math.min(1, away / TILT_REACH));
}

export function createCard(tank: HTMLElement, lang: Lang): Card {
    const card = document.createElement('div');
    card.className = 'card';
    card.hidden = true;
    card.setAttribute('aria-hidden', 'true');
    const pane = document.createElement('div');
    pane.className = 'card-pane glass';
    card.append(pane);
    tank.append(card);
    let size: Size = { width: 0, height: 0 };
    let spot = { x: 0, y: 0 };
    let moved = '';
    // Where it was last put, to put it again once its size changes
    let beside: { fish: Box; water: Size; clear: Box | undefined } | undefined;
    const measure = () => {
        size = { width: card.offsetWidth, height: card.offsetHeight };
    };
    const place = (fish: Box, water: Size, clear?: Box) => {
        beside = { fish, water, clear };
        const found = cardSpot(fish, size, water, clear);
        // Hidden by its visibility, not `hidden`: it would come in again each time it shows
        card.classList.toggle('card-away', !found);
        if (!found) return;
        spot = found;
        const transform = `translate(${spot.x}px, ${spot.y}px)`;
        if (transform === moved) return;
        card.style.transform = transform;
        moved = transform;
    };
    // The name's font may come in after the card shows: its size changes with it
    document.fonts.addEventListener('loadingdone', () => {
        if (card.hidden) return;
        measure();
        if (beside) place(beside.fish, beside.water, beside.clear);
    });

    return {
        show(member, now) {
            const { fish } = member;
            const specimen = piece('card-specimen');
            const line = piece('card-fish');
            paint(line, fish, 'right');
            specimen.append(line);
            glowLike(specimen, fish);
            const title = piece('card-row');
            title.append(piece('card-name', fish.name), piece('card-number', `#${fish.number}`));
            const meta = piece('card-row card-meta');
            meta.append(
                piece('card-date', dateText(fish.createdAt)),
                piece('card-days', daysText(fish.createdAt, now, lang))
            );
            const marks = pills(member, lang);
            const box = piece('card-marks');
            box.append(...marks);
            pane.replaceChildren(specimen, title, meta, ...(marks.length ? [box] : []));
            for (const name of TILT_PROPERTIES) pane.style.removeProperty(name);
            // Shown from hidden, so it comes in again from one fish to the next (@starting-style in tank.css)
            if (!card.hidden) {
                card.hidden = true;
                measure();
            }
            card.hidden = false;
            measure();
        },
        hide() {
            card.hidden = true;
            beside = undefined;
        },
        place,
        tilt(x, y) {
            if (card.hidden || prefersReducedMotion()) return;
            const sideways = turn(x - spot.x - size.width / 2);
            const back = -turn(y - spot.y - size.height / 2);
            const [rotateY, rotateX, sheen] = TILT_PROPERTIES;
            pane.style.setProperty(rotateY, `${(sideways * TILT.sideways).toFixed(2)}deg`);
            pane.style.setProperty(rotateX, `${(back * TILT.back).toFixed(2)}deg`);
            pane.style.setProperty(sheen, `${(50 - sideways * 45).toFixed(1)}%`);
        },
        holds: (target) => target instanceof Node && card.contains(target)
    };
}
