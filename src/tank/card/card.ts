// A fish's card (docs/design/card-and-list.md, "The card"): a pane of frosted glass beside the fish the visitor looks
// at, with the fish drawn big, its name and number, what it is up to, the day it was made and its days in the tank, and
// the marks of the visitor's own fish and the newest, its links (link-rows.ts), and two buttons by the fish: one to
// copy its link (fish-link.ts), one to take it away in a file or as text (take-away.ts). Built with textContent and
// placed by its transform: the only layout it reads is its own size, when it shows, when what its fish is up to changes
// and when the tank is laid out again (a font come in). Hidden from screen readers, its links and its buttons out of
// the Tab order: the list of fish (list.ts) gives them the same words, links and buttons
// (docs/adr/0010-accessibility-and-motion.md).
import { isOwners } from '../../../shared/owner.ts';
import type { Lang } from '../../core/lang.ts';
import { WORDS } from '../../i18n/dictionaries.ts';
import { holdStill, prefersReducedMotion } from '../../ui/motion.ts';
import type { Member } from '../world/school/cast.ts';
import { facts, piece } from './facts.ts';
import { linkCopier } from '../share/fish-link.ts';
import { briefly } from '../share/outcome.ts';
import { linkList } from './link-rows.ts';
import { offerToTake } from '../share/take-away.ts';
import { bracket } from '../panes/pill.ts';
import { glowLike } from '../draw/fish/line-element.ts';
import type { NameBox } from '../draw/fish/render.ts';
import { clamp } from '../world/geometry.ts';
import type { Box } from '../world/sim.ts';

/** In pixels: how far the card keeps from its fish (GAP) and from the tank's sides (SIDE); it stays below the bar
 * (`Water`) and above the bottom of the window (BOTTOM). */
const GAP = 22;
const SIDE = 12;
const BOTTOM = 16;
/** A mouse this many pixels from the card's middle, or further, turns the card all the way. */
const TILT_REACH = 260;
/** How far the card turns at most, in degrees: sideways (round its upright axis), and tipped back. */
const TILT = { sideways: 10, back: 8 } as const;
/** The custom properties the tilt writes on the pane (src/styles/tank/card.css). */
const TILT_PROPERTIES = ['--ry', '--rx', '--sheen-at'] as const;

interface Size {
    width: number;
    height: number;
}

/** The tank as the card sees it: its size, and where the water shows under the bar that floats on it, in pixels from
 * the tank's top (taller with larger text, or on two rows). */
export interface Water extends Size {
    top: number;
}

/** A fish's box with the name under it, if any: the name may stand out on either side, moved along by a wall. */
export function withName(fish: Box, name: NameBox | undefined): Box {
    if (!name) return fish;
    const left = Math.min(0, name.left);
    const right = Math.max(fish.width, name.left + name.width);
    return { left: fish.left + left, top: fish.top, width: right - left, height: Math.max(fish.height, name.bottom) };
}

/** Where the card goes, in the tank: to the right of its fish when there is room, else to its left, level with it. When
 * neither side has room (a phone), under it, or over it, centred on it. `clear` is the words, with the pane open under
 * them if any (the list of fish, the maker, your links) or else the hint: the first of these places that leaves them
 * uncovered, else beside them, level with the fish (it swims behind them), else, `beneath`, right under them, as near
 * the fish as it can (a phone, where the words take the whole width); none when there is no room there either. */
export function cardSpot(
    fish: Box,
    card: Size,
    tank: Water,
    clear?: Box,
    beneath = false
): { x: number; y: number } | undefined {
    const inside = (x: number, y: number) => ({
        x: Math.round(clamp(x, SIDE, tank.width - card.width - SIDE)),
        y: Math.round(clamp(y, tank.top, tank.height - card.height - BOTTOM))
    });
    const level = fish.top + (fish.height - card.height) / 2;
    const right = fish.left + fish.width + GAP;
    const left = fish.left - card.width - GAP;
    const under = fish.top + fish.height + GAP;
    const across = fish.left + (fish.width - card.width) / 2;
    const beside = clear && clear.left + clear.width + GAP;
    const foot = beneath && clear && clear.top + clear.height + GAP;
    const spots = [
        ...(right + card.width <= tank.width - SIDE ? [inside(right, level)] : []),
        ...(left >= SIDE ? [inside(left, level)] : []),
        ...(under + card.height <= tank.height - BOTTOM ? [inside(across, under)] : []),
        inside(across, fish.top - card.height - GAP),
        ...(beside !== undefined && beside + card.width <= tank.width - SIDE ? [inside(beside, level)] : []),
        ...(foot ? [inside(across, Math.max(under, foot))] : [])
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
    /** Says what its fish is up to, on a line of its own, as that changes. */
    say(doing: string): void;
    hide(): void;
    /** Measures its size again while it shows: the name's font may come in after it, and its size changes with it.
     * When the tank is laid out, before it is placed again. */
    measure(): void;
    /** Puts the card beside its fish, clear of the words and of what hangs under them, if any (`clear`), else of
     * `words` alone, given while no pane is open: whenever the fish or the planes move. Out of sight while no place is
     * clear, as under an open pane on a phone. */
    place(fish: Box, tank: Water, clear?: Box, words?: Box): void;
    /** Scrolls the window just enough to show the card whole, where the tank is taller than it: a short phone, or any
     * on its side. On a finger's touch alone: a mouse passing over a fish moves no page. */
    reveal(): void;
    /** Turns the pane toward a mouse at this point of the tank. */
    tilt(x: number, y: number): void;
    /** Whether this element is in the card: a mouse on it keeps its fish held. */
    holds(target: EventTarget | null): boolean;
}

/** How far a mouse this far from the card's middle turns it: -1 to 1. */
function turn(away: number): number {
    return clamp(away / TILT_REACH, -1, 1);
}

/** The button that downloads this fish, and the menu it opens (take-away.ts), for a mouse or a finger, as its links: a
 * click leaves the focus where it was. Its icon alone, in the corner by the fish, its word in its tooltip, as what
 * became of a copy: the card keeps its height, which a phone has little room for. The keyboard and screen readers have
 * it with its word in the list's foot. */
function addDownload(specimen: HTMLElement, { fish }: Member, lang: Lang): HTMLElement | undefined {
    const corner = cornerButton('card-download', WORDS[lang].tank.download);
    specimen.append(corner.button);
    return offerToTake({ ...corner, lang, fish: () => fish, isQuiet: true });
}

/** The button that copies this fish's link, in the other corner, as the download's: a tick a moment once copied, and
 * its tooltip says what became of it. The keyboard and screen readers have it in the list's foot. */
function copyButton(member: Member, lang: Lang): HTMLButtonElement {
    const { button, icon, say } = cornerButton('card-copy', WORDS[lang].tank.copyLink);
    const copy = linkCopier(icon, lang, say);
    button.addEventListener('click', () => void copy(member.fish.number));
    return button;
}

/** A button of the card's, by the fish: out of the Tab order, and a click leaves the focus where it was. Its icon
 * alone, its word in its tooltip, as what `say` is given for a moment. */
function cornerButton(className: string, word: string) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `pill ${className}`;
    button.tabIndex = -1;
    button.title = word;
    button.addEventListener('mousedown', (event) => event.preventDefault());
    const icon = piece('pill-icon');
    button.append(bracket(), icon, bracket());
    const say = briefly<string>((said = word) => {
        button.title = said;
    });
    return { button, icon, say };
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
    let formats: HTMLElement | undefined;
    const doing = piece('card-doing');
    const measure = () => {
        size = { width: card.offsetWidth, height: card.offsetHeight };
    };
    // Reading a size makes the browser apply the styles so far: the card counts as hidden once, between two fish
    const flushStyles = () => card.offsetWidth;
    const place = (fish: Box, water: Water, clear?: Box, words?: Box) => {
        const found =
            cardSpot(fish, size, water, clear, !!words) ?? (words && cardSpot(fish, size, water, words, true));
        // Hidden by its visibility, not `hidden`: it would come in again each time it shows
        card.classList.toggle('card-away', !found);
        if (!found) return;
        spot = found;
        const transform = `translate(${spot.x}px, ${spot.y}px)`;
        if (transform === moved) return;
        card.style.transform = transform;
        moved = transform;
    };

    return {
        show(member, now) {
            const { line, name, number, date, days, marks } = facts(member, now, lang, 'card', 'short');
            const specimen = piece('card-specimen');
            specimen.append(copyButton(member, lang), line);
            formats = addDownload(specimen, member, lang);
            glowLike(specimen, member.fish);
            // The owner's is a card of gold (src/styles/tank/king.css)
            card.classList.toggle('card-owner', isOwners(member.fish));
            const title = piece('card-row');
            title.append(name, number);
            const meta = piece('card-row card-meta');
            meta.append(date, days);
            const box = piece('card-marks');
            box.append(...marks);
            // Its links, for a mouse or a finger: the keyboard and screen readers have them in the list
            const links = linkList(member.fish.links, lang, false);
            pane.replaceChildren(
                specimen,
                title,
                doing,
                meta,
                ...(marks.length ? [box] : []),
                ...(links ? [links] : [])
            );
            for (const property of TILT_PROPERTIES) pane.style.removeProperty(property);
            // Shown from hidden, so it comes in again from one fish to the next (@starting-style in
            // src/styles/tank/card.css)
            if (!card.hidden) {
                card.hidden = true;
                flushStyles();
            }
            card.hidden = false;
            measure();
        },
        say(text) {
            if (doing.textContent === text) return;
            doing.textContent = text;
            measure();
        },
        hide() {
            formats?.hidePopover();
            card.hidden = true;
        },
        measure() {
            if (!card.hidden) measure();
        },
        place,
        reveal() {
            if (card.hidden || card.classList.contains('card-away')) return;
            card.scrollIntoView({ block: 'nearest', behavior: holdStill() ? 'instant' : 'smooth' });
        },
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
