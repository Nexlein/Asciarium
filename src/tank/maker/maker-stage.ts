// The top of the maker (docs/design.md, "Making a fish"; docs/adr/0034-make-a-fish-on-the-fish.md): the fish as it is
// made, large, each part that takes a colour a tab of its own under its word (maker-fields.ts), the mouth a picture
// only; the die that draws a fish at random, and the links' tab, as icons. While the pane is open the fish swims on the
// spot and its eye blinks now and then; it first lights its parts in turn, so they read as things to touch. A part
// changed settles with a pop, and the die rolls. Nothing moves by itself under the pause or reduced motion, and what
// follows a click stops under reduced motion (src/ui/motion.ts). Built with textContent, styled through the CSSOM.
import { COLOURED } from '../../../shared/fish.ts';
import type { ColouredPart, FishParts, ShapedPart } from '../../../shared/fish.ts';
import { easeOut, holdStill, onStillChange, prefersReducedMotion } from '../../ui/motion.ts';
import { drawOne, within } from '../world/chance.ts';
import { LAUNCH } from '../world/launch.ts';
import { PLAIN_SWIM } from '../world/personality.ts';
import { DIE_FACES, die } from '../pixel-art/icons.ts';
import type { DieFace } from '../pixel-art/icons.ts';
import { showIcon } from '../panes/pill.ts';
import { swimAt, swimmingSegments } from '../draw/render.ts';

/** The way the preview's fish faces: the way it swims off once let go (maker.ts). */
export const PREVIEW_FACING = 'right';

/** How the fish swims on the spot: its pace (world/sim/swim.ts), so its wave's beat and swing (swimAt); then, in
 * milliseconds, how long the eye shuts and how long it stays open, at least and at most, the first time sooner (as
 * soon as it always did at the middle); the parts lit in turn at the first look: after how long, each how long after
 * the last, for how long; a part changed settling; the die rolling, its faces shown in turn. */
const MOTION = {
    pace: 0.6,
    blink: { shut: 140, open: [2600, 5600], first: [1800, 3400] },
    beckon: { delay: 350, step: 180, duration: 700 },
    settle: 380,
    roll: { duration: 500, faces: 6, each: 80 }
} as const;

/** A part changed settles into place with a pop: its tab, which no rule scales or filters, so the pop ends where the
 * part's own look (lit, dimmed) takes over. */
function settle(part: Element, easing: string): void {
    part.animate(
        [
            { scale: 1.35, filter: 'brightness(1.6)' },
            { scale: 1, filter: 'none' }
        ],
        {
            duration: MOTION.settle,
            easing
        }
    );
}

/** Where a fish's characters are drawn, every part's together, in the window's pixels: empty when not laid out. */
function charactersBox(boxes: DOMRect[]): DOMRect {
    if (!boxes.length) return new DOMRect();
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));
    return new DOMRect(
        left,
        top,
        Math.max(...boxes.map((box) => box.right)) - left,
        Math.max(...boxes.map((box) => box.bottom)) - top
    );
}

/** The boxes of the fish's characters out of its wave, at rest, as the tank sizes a fish (render.ts). */
function restingBoxes(line: HTMLElement): DOMRect[] {
    const wave = line.style.getPropertyValue('--beat');
    line.style.removeProperty('--beat');
    const boxes = [...line.querySelectorAll('.fish-part')].map((part) => part.getBoundingClientRect());
    if (wave) line.style.setProperty('--beat', wave);
    return boxes;
}

/** Where the preview's fish is, as a fish let go starts from it: its characters' box, in the pixels of the frame asked
 * for, and how wide its characters are end to end, without the room between its parts, tabs apart. */
export interface PreviewBox {
    box: DOMRect;
    width: number;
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
    /** Where the fish's characters are at rest, in `origin`'s pixels (the tank), which the page's scrolling leaves
     * alone: once every part has come to its look, its pop or its change of look ended at once. Reads the page. */
    where(origin: Element): PreviewBox;
    /** The fish swims off: `swim`, for `seconds`, then `coast`, as it fades out over the fish let go (launch.ts),
     * turned and scaled about its nose. Gives the two, the swim first, for the maker to follow and to end at once. */
    swimOff(swim: Keyframe[], coast: Keyframe[], seconds: number): [Animation, Animation];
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
            // Which part, for the styles: the eye's target reaches over the mouth (tank/motion-and-phone.css)
            tab.setAttribute('data-part', part);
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

    // The swim on the spot, while the pane is open: the frame asked for, if any; the wave's beat, from the frame
    // before; when the eye shuts next, then opens
    let swimming = false;
    let frame = 0;
    let beat = 0;
    let last: number | undefined;
    let blinkAt = 0;
    const blink = (now: number) => {
        blinkAt = now + within(Math.random, MOTION.blink.open);
        const eye = tabs.eye.lastElementChild?.firstElementChild;
        if (!eye) return;
        const open = eye.textContent;
        eye.textContent = '-';
        setTimeout(() => (eye.textContent = open), MOTION.blink.shut);
    };
    const tick = (now: number) => {
        // Held still, by the pause or reduced motion turned on meanwhile: straight, as before the first beat, and no
        // frame more until it is let go
        if (holdStill()) {
            line.style.removeProperty('--beat');
            frame = 0;
            return;
        }
        beat += ((now - (last ?? now)) / 1000) * PLAIN_SWIM.beat * MOTION.pace;
        swimAt(line, beat, MOTION.pace);
        if (now >= blinkAt) blink(now);
        last = now;
        frame = requestAnimationFrame(tick);
    };
    // Let go while the pane is open: it swims on from where it was
    onStillChange(() => {
        if (!swimming || frame || holdStill()) return;
        last = undefined;
        frame = requestAnimationFrame(tick);
    });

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
            // The stylesheet's ease read once for every part that settles
            const easing = easeOut(line);
            if (changed === 'all') for (const part of COLOURED) settle(tabs[part], easing);
            else settle(tabs[changed === 'size' ? 'body' : changed], easing);
        },
        roll() {
            if (prefersReducedMotion()) return turn();
            dieIcon.animate([{ rotate: '0deg' }, { rotate: '200deg', translate: '0 -5px' }, { rotate: '360deg' }], {
                duration: MOTION.roll.duration,
                easing: easeOut(dieIcon)
            });
            for (let at = 0; at < MOTION.roll.faces; at += 1) setTimeout(turn, at * MOTION.roll.each);
        },
        where(origin) {
            for (const change of line.getAnimations({ subtree: true })) change.finish();
            const parts = restingBoxes(line);
            const box = charactersBox(parts);
            const from = origin.getBoundingClientRect();
            return {
                box: new DOMRect(box.x - from.x, box.y - from.y, box.width, box.height),
                width: parts.reduce((sum, part) => sum + part.width, 0)
            };
        },
        swimOff(swim, coast, seconds) {
            // Its nose, the right of its characters, as it faces (PREVIEW_FACING): where it turns and shrinks about
            const box = charactersBox(restingBoxes(line));
            const at = line.getBoundingClientRect();
            const middle = box.y + box.height / 2 - at.top;
            line.style.transformOrigin = `${(box.right - at.left).toFixed(1)}px ${middle.toFixed(1)}px`;
            const took = seconds * 1000;
            return [
                line.animate(swim, { duration: took, fill: 'forwards' }),
                line.animate(coast, { duration: LAUNCH.coast * 1000, delay: took, fill: 'forwards' })
            ];
        },
        swim(on) {
            cancelAnimationFrame(frame);
            frame = 0;
            swimming = on;
            last = undefined;
            if (!on) {
                // Stopped, straight, as before the first beat
                line.style.removeProperty('--beat');
                return;
            }
            blinkAt = performance.now() + within(Math.random, MOTION.blink.first);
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
