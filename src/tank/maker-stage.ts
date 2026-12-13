// The top of the maker (docs/design.md, "Making a fish"; docs/adr/0034-make-a-fish-on-the-fish.md): the fish as it is
// made, large, each part that takes a colour a tab of its own under its word (maker-fields.ts), the mouth a picture
// only; the die that draws a fish at random, and the links' tab, as icons. While the pane is open the fish swims on the
// spot and its eye blinks now and then; it first lights its parts in turn, so they read as things to touch. A part
// changed settles with a pop, and the die rolls. Nothing moves by itself under the pause or reduced motion, and what
// follows a click stops under reduced motion (src/ui/motion.ts). Built with textContent, styled through the CSSOM.
import { COLOURED } from '../../shared/fish.ts';
import type { ColouredPart, FishParts, ShapedPart } from '../../shared/fish.ts';
import { holdStill, prefersReducedMotion } from '../ui/motion.ts';
import { drawOne } from './chance.ts';
import { PLAIN_SWIM } from './personality.ts';
import { DIE_FACES, die } from './pixel-art/icons.ts';
import type { DieFace } from './pixel-art/icons.ts';
import { motifArt } from './pixel-art/svg.ts';
import type { Rows } from './pixel-art/rows.ts';
import { swimAt, swimmingSegments } from './render.ts';

/** The way the preview's fish faces: the way it swims off once let go (maker.ts). */
export const PREVIEW_FACING = 'right';

/** How the fish swims on the spot: its pace (sim.ts), so its wave's beat and swing (swimAt); then, in milliseconds,
 * how long the eye shuts and how long it stays open, at least and at most; the parts lit in turn at the first look:
 * after how long, each how long after the last, for how long; a part changed settling; the die rolling, its faces
 * shown in turn. */
const MOTION = {
    pace: 0.6,
    blink: { shut: 140, open: [2600, 5600] },
    beckon: { delay: 350, step: 180, duration: 700 },
    settle: 380,
    roll: { duration: 500, faces: 6, each: 80 }
} as const;

/** The site's ease out (--ease-out in src/styles/tokens.css). */
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** A part changed settles into place with a pop: its tab, which no rule scales or filters, so the pop ends where the
 * part's own look (lit, dimmed) takes over. */
function settle(part: Element): void {
    part.animate(
        [
            { scale: 1.35, filter: 'brightness(1.6)' },
            { scale: 1, filter: 'none' }
        ],
        {
            duration: MOTION.settle,
            easing: EASE_OUT
        }
    );
}

/** Where a fish's characters are drawn, every part's together, in `frame`'s pixels: empty when not laid out. */
function charactersBox(line: Element, frame: Element): DOMRect {
    const boxes = [...line.querySelectorAll('.fish-part')].map((part) => part.getBoundingClientRect());
    if (!boxes.length) return new DOMRect();
    const origin = frame.getBoundingClientRect();
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));
    return new DOMRect(
        left - origin.x,
        top - origin.y,
        Math.max(...boxes.map((box) => box.right)) - left,
        Math.max(...boxes.map((box) => box.bottom)) - top
    );
}

/** A pixel icon in this holder, in place of the one before. */
export function showIcon(holder: Element, rows: Rows): void {
    holder.replaceChildren(motifArt(rows));
}

export interface Stage {
    /** The tabs of the parts that take a colour, in the fish's order: each its word over its characters. */
    tabs: Record<ColouredPart, HTMLButtonElement>;
    /** Paints the fish; the part changed, or every part for a fish drawn at random, settles with a pop. */
    draw(fish: FishParts, changed?: ShapedPart | 'all'): void;
    /** The die rolls to another face. */
    roll(): void;
    /** The fish swims on the spot and blinks (true), its parts lit in turn first; or it stops. */
    swim(on: boolean): void;
    /** The fish gathers itself to swim off, for `seconds`: it draws back, then comes to rest as it was, and is gone.
     * Gives where its characters were then, in the pixels of `origin` (the tank), which the page's scrolling leaves
     * alone: the fish let go takes their place (launch.ts). */
    gather(seconds: number, origin: Element): Promise<DOMRect>;
}

/** The stage in `line`, the fish's place, which becomes the tab list named `label`, and in the die's `dieIcon`; the
 * parts' tabs each take their word from `names`. */
export function createStage(
    line: HTMLElement,
    dieIcon: Element,
    label: string,
    names: Record<ColouredPart, string>
): Stage {
    line.setAttribute('role', 'tablist');
    line.setAttribute('aria-label', label);
    // Each part's tab, and its word: its name too
    const words = Object.fromEntries(
        COLOURED.map((part) => {
            const word = document.createElement('span');
            word.className = 'maker-tag';
            word.textContent = names[part];
            return [part, word];
        })
    ) as Record<ColouredPart, HTMLElement>;
    const tabs = Object.fromEntries(
        COLOURED.map((part) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.className = 'maker-part';
            tab.append(words[part]);
            return [part, tab];
        })
    ) as Record<ColouredPart, HTMLButtonElement>;
    // The mouth takes the body's colour, and is no tab: it changes with the body
    const mouth = document.createElement('span');
    mouth.className = 'maker-mouth';
    mouth.setAttribute('aria-hidden', 'true');
    line.replaceChildren(...COLOURED.map((part) => tabs[part]), mouth);
    // The die's face: another at each turn
    let face: DieFace = 5;
    const turn = () => {
        face =
            drawOne(
                Math.random,
                DIE_FACES.filter((each) => each !== face)
            ) ?? face;
        showIcon(dieIcon, die(face));
    };
    showIcon(dieIcon, die(face));

    // The swim on the spot: the wave's beat, from the frame before; when the eye shuts next, then opens
    let frame = 0;
    let beat = 0;
    let last: number | undefined;
    let blinkAt = 0;
    // The fish made, gathering itself to swim off
    let gathering: Animation | undefined;
    const blink = (now: number) => {
        blinkAt = now + MOTION.blink.open[0] + Math.random() * (MOTION.blink.open[1] - MOTION.blink.open[0]);
        const eye = tabs.eye.lastElementChild?.firstElementChild;
        if (!eye) return;
        const open = eye.textContent;
        eye.textContent = '-';
        setTimeout(() => (eye.textContent = open), MOTION.blink.shut);
    };
    const tick = (now: number) => {
        // Held still, by the pause or reduced motion turned on meanwhile: straight, as before the first beat, and a
        // fish gathering itself has gone
        if (holdStill()) {
            line.style.removeProperty('--beat');
            gathering?.finish();
        } else {
            beat += ((now - (last ?? now)) / 1000) * PLAIN_SWIM.beat * MOTION.pace;
            swimAt(line, beat, MOTION.pace);
            if (now >= blinkAt) blink(now);
        }
        last = now;
        frame = requestAnimationFrame(tick);
    };

    return {
        tabs,
        draw(fish, changed) {
            const [tail, body, eye, snout] = swimmingSegments(line, fish, PREVIEW_FACING);
            const segments: Record<ColouredPart, HTMLElement | undefined> = { tail, body, eye };
            for (const part of COLOURED) {
                const segment = segments[part];
                if (!segment) continue;
                // The characters are a picture: the tab is read by its word
                segment.setAttribute('aria-hidden', 'true');
                tabs[part].replaceChildren(words[part], segment);
            }
            if (snout) mouth.replaceChildren(snout);
            if (!changed || prefersReducedMotion()) return;
            if (changed === 'all') for (const part of COLOURED) settle(tabs[part]);
            else settle(tabs[changed === 'size' ? 'body' : changed]);
        },
        roll() {
            if (prefersReducedMotion()) return turn();
            dieIcon.animate([{ rotate: '0deg' }, { rotate: '200deg', translate: '0 -5px' }, { rotate: '360deg' }], {
                duration: MOTION.roll.duration,
                easing: EASE_OUT
            });
            for (let at = 0; at < MOTION.roll.faces; at += 1) setTimeout(turn, at * MOTION.roll.each);
        },
        gather(seconds, origin) {
            const start = charactersBox(line, origin);
            // Back is away from the way it faces, the right
            const drawBack = line.animate(
                [
                    { translate: '0 0', scale: 1 },
                    { translate: '-6px 0', scale: 0.94, offset: 0.7 },
                    { translate: '0 0', scale: 1 }
                ],
                { duration: seconds * 1000, easing: 'ease-in-out' }
            );
            gathering = drawBack;
            // Done, or cut short by the pause: where the characters are, read before the fish goes; or, the pane closed
            // meanwhile (Escape, another pane), where they were as it started
            return drawBack.finished.then(() => {
                gathering = undefined;
                const end = charactersBox(line, origin);
                line.style.visibility = 'hidden';
                return end.width ? end : start;
            });
        },
        swim(on) {
            cancelAnimationFrame(frame);
            last = undefined;
            if (!on) return;
            blinkAt = performance.now() + MOTION.blink.open[0];
            frame = requestAnimationFrame(tick);
            if (holdStill()) return;
            COLOURED.forEach((part, at) =>
                tabs[part].animate(
                    [
                        { scale: 1 },
                        { scale: 1.2, filter: 'brightness(1.5)', offset: 0.4 },
                        { scale: 1, filter: 'none' }
                    ],
                    {
                        duration: MOTION.beckon.duration,
                        delay: MOTION.beckon.delay + at * MOTION.beckon.step,
                        easing: 'ease-in-out'
                    }
                )
            );
        }
    };
}
