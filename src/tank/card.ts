// A fish's card (docs/design.md, "The card"): a pane of frosted glass beside the fish the visitor looks at, with the
// fish drawn big, its name and number, the day it was made and its days in the tank, and the marks of the visitor's
// own fish and the newest. Built with textContent and placed by its transform: the only layout it reads is its own
// size, when it shows and when a font comes in. Hidden from screen readers: the list of fish (next) is to give them the
// same words (docs/adr/0010-accessibility-and-motion.md).
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';
import { prefersReducedMotion } from '../ui/motion.ts';
import type { Member } from './cast.ts';
import { glowLike, paint } from './render.ts';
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

/** A fish's box in the tank, in pixels from its top left corner. */
export interface FishBox extends Size {
    left: number;
    top: number;
}

/** Where the card goes, in the tank: to the right of its fish when there is room, else to its left, level with it. When
 * neither side has room (a phone), under it, or over it, centred on it. */
export function cardSpot(fish: FishBox, card: Size, tank: Size): { x: number; y: number } {
    const inside = (x: number, y: number) => ({
        x: Math.round(Math.max(SIDE, Math.min(tank.width - card.width - SIDE, x))),
        y: Math.round(Math.max(TOP, Math.min(tank.height - card.height - BOTTOM, y)))
    });
    const level = fish.top + (fish.height - card.height) / 2;
    const right = fish.left + fish.width + GAP;
    if (right + card.width <= tank.width - SIDE) return inside(right, level);
    const left = fish.left - card.width - GAP;
    if (left >= SIDE) return inside(left, level);
    const under = fish.top + fish.height + GAP;
    const across = fish.left + (fish.width - card.width) / 2;
    if (under + card.height <= tank.height - BOTTOM) return inside(across, under);
    return inside(across, fish.top - card.height - GAP);
}

export interface Card {
    /** Shows this fish's card, its days counted up to `now`. */
    show(member: Member, now: number): void;
    hide(): void;
    /** Puts the card beside its fish: whenever the fish or the planes move. */
    place(fish: FishBox, tank: Size): void;
    /** Turns the pane toward a mouse at this point of the tank. */
    tilt(x: number, y: number): void;
}

/** How far a mouse this far from the card's middle turns it: -1 to 1. */
function turn(away: number): number {
    return Math.max(-1, Math.min(1, away / TILT_REACH));
}

/** An element with a class and its text. */
function piece(className: string, text = ''): HTMLElement {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
}

export function createCard(tank: HTMLElement, lang: Lang): Card {
    const words = DICTIONARIES[lang].tank;
    const card = document.createElement('div');
    card.className = 'card';
    card.hidden = true;
    card.setAttribute('aria-hidden', 'true');
    const pane = document.createElement('div');
    pane.className = 'card-pane';
    card.append(pane);
    tank.append(card);
    let size: Size = { width: 0, height: 0 };
    let spot = { x: 0, y: 0 };
    let moved = '';
    // Where it was last put, to put it again once its size changes
    let beside: { fish: FishBox; water: Size } | undefined;
    const measure = () => {
        size = { width: card.offsetWidth, height: card.offsetHeight };
    };
    const place = (fish: FishBox, water: Size) => {
        beside = { fish, water };
        spot = cardSpot(fish, size, water);
        const transform = `translate(${spot.x}px, ${spot.y}px)`;
        if (transform === moved) return;
        card.style.transform = transform;
        moved = transform;
    };
    // The name's font may come in after the card shows: its size changes with it
    document.fonts.addEventListener('loadingdone', () => {
        if (card.hidden) return;
        measure();
        if (beside) place(beside.fish, beside.water);
    });

    return {
        show({ fish, own, newest }, now) {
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
            const marks = [...(own ? [words.yours] : []), ...(newest ? [words.newest] : [])];
            const pills = piece('card-marks');
            pills.append(...marks.map((mark) => piece('card-mark', mark)));
            pane.replaceChildren(specimen, title, meta, ...(marks.length ? [pills] : []));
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
        }
    };
}
