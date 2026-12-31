// A current in the page (docs/adr/0086-the-water-is-alive.md): as its front reaches it, what stands leans the way it
// blows, in its gusts (src/tank/world/sim/currents.ts), the snow is pushed along, and shreds of weed and grains are
// carried through the water, in characters, in pixels or in low poly by the visit's mix. All of it by Web Animations,
// each run once and gone; the pause holds them where they are, as the decor's (decor.ts).
import { endless, holdAll, motionPaused } from '../../ui/motion.ts';
import { OVERHANG, SURFACE } from '../bounds.ts';
import * as facetMotifs from '../low-poly/motifs.ts';
import { motifFacets } from '../low-poly/svg.ts';
import * as motifs from '../pixel-art/motifs.ts';
import { motifArt } from '../pixel-art/svg.ts';
import { device } from '../screen.ts';
import { between, drawCount, drawOne, within } from '../world/chance.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix, MotifStyle } from '../world/mix.ts';
import { reachedIn, swell } from '../world/sim.ts';
import type { Current, World } from '../world/sim.ts';

/** What stands and leans from its foot, all its poses alike: its kind, which says how supple it is, and where it is
 * across the tank, in pixels. */
export interface Leaning {
    elements: readonly (HTMLElement | SVGElement)[];
    kind: keyof typeof LEAN;
    x: number;
}

/** A speck of snow, and where it falls across the tank, in pixels. */
export interface Falling {
    element: HTMLElement;
    x: number;
}

/** How far each kind leans in the strongest current, in degrees, and how long after its front it does, in seconds,
 * drawn for each thing and each current. */
const LEAN = {
    kelp: [10, 20],
    grass: [12, 24],
    bloom: [7, 15],
    plume: [5, 12],
    anemone: [5, 11],
    seahorse: [6, 13]
} as const;
const LAG = [0, 0.7] as const;
/** How many steps a lean, or the way of what is carried, is told to the page in. */
const STEPS = 32;
/** How far the strongest current pushes a speck of snow, in pixels, and how many times as long it takes to go and come
 * back as the current blows. */
const PUSH = { far: [50, 140], back: [2, 3.5] } as const;

/** What a current carries through the tank: how many, on a wide screen and on a phone; how often each is a shred of
 * weed, not a grain, drawn for each current; how fast, a share of its front's speed; when it comes in, a share of the
 * time the current blows; how it winds up and down, in pixels, and how many times on its way; how much lower it comes
 * out, in pixels; how far it turns, in degrees; how large and how clear it is; and how far past the sides it starts
 * and ends, in pixels. */
const CARRIED = {
    count: { wide: [6, 16], phone: [3, 8] },
    shreds: [0.35, 0.9],
    pace: [0.5, 0.95],
    late: [0, 0.6],
    winds: [6, 38],
    times: [1, 3.5],
    sinks: [-70, 90],
    turns: [-540, 540],
    size: [0.8, 1.7],
    clear: [0.55, 1],
    past: 40
} as const;

/** A shred of weed and a grain, in each style. */
const DRAWINGS: Record<'shred' | 'grain', Record<MotifStyle, () => SVGSVGElement | string>> = {
    shred: {
        ascii: () => glyph(Math.random, GLYPHS.shred),
        pixel: () => motifArt(motifs.shred(Math.random)),
        facets: () => motifFacets(facetMotifs.shred(Math.random))
    },
    grain: {
        ascii: () => glyph(Math.random, GLYPHS.speck),
        pixel: () => motifArt(motifs.speck(Math.random)),
        facets: () => motifFacets(facetMotifs.crumb(Math.random))
    }
};

/** What the current passes through: the planes it carries things in, the tank's size and how far down the bar comes
 * over it, as last laid out, what stands and what falls there now, and the visit's mix of styles. */
interface Swept {
    planes: readonly [HTMLElement, ...HTMLElement[]];
    size: { width: number; height: number; top: number };
    leaning: () => readonly Leaning[];
    falling: () => readonly Falling[];
    mix: Mix;
}

export interface CurrentView {
    /** Shows a current as it starts: once a frame. */
    frame(world: World): void;
    /** Follows the pause and, when given, whether the tank is in sight: call it when either changes. */
    sync(shown?: boolean): void;
    /** Stands everything straight and takes away what is carried, for a visitor who asked for less motion. */
    clear(): void;
}

export function createCurrentView({ planes, size, leaning, falling, mix }: Swept): CurrentView {
    const random = Math.random;
    const running = new Map<Animation, HTMLElement | undefined>();
    let isShown = true;
    let passing: Current | undefined;
    /** The snow it blows on: drawn anew with the floor, in a tank of another size. */
    let snow = falling();
    /** Seconds since the current passing set off, as it is shown. */
    let since = 0;

    /** Runs a motion once, `delay` seconds after the current set off, for `duration`; `carried` goes with its end. */
    const once = (
        element: Element,
        keyframes: Keyframe[],
        { delay, duration, ...options }: { delay: number; duration: number; composite?: CompositeOperation },
        carried?: HTMLElement
    ) => {
        const animation = endless(element, keyframes, {
            ...options,
            delay: (delay - since) * 1000,
            duration: duration * 1000,
            iterations: 1,
            fill: carried ? 'backwards' : 'none'
        });
        running.set(animation, carried);
        animation.onfinish = () => {
            running.delete(animation);
            carried?.remove();
        };
    };

    const lean = (current: Current, { elements, kind, x }: Leaning) => {
        const degrees = -current.way * current.force * within(random, LEAN[kind]);
        const delay = reachedIn(current, x) + within(random, LAG);
        const keyframes = Array.from({ length: STEPS + 1 }, (_, step) => ({
            transform: `skewX(${(degrees * swell(current, step / STEPS)).toFixed(2)}deg)`
        }));
        // Over its own swing, which goes on
        for (const element of elements) once(element, keyframes, { delay, duration: current.took, composite: 'add' });
    };

    const push = (current: Current, { element, x }: Falling) => {
        const back = within(random, PUSH.back);
        const far = current.way * current.force * within(random, PUSH.far);
        const easing = 'ease-in-out';
        once(
            element,
            [
                { translate: '0px', easing },
                { translate: `${far.toFixed(0)}px`, offset: 1 / back, easing },
                { translate: '0px' }
            ],
            { delay: reachedIn(current, x), duration: current.took * back }
        );
    };

    const carry = (current: Current, shreds: number) => {
        const kind = random() < shreds ? 'shred' : 'grain';
        const element = document.createElement('span');
        element.className = `carried carried-${kind}`;
        element.append(DRAWINGS[kind][styleOf(mix, random, MOTIF_STYLES)]());
        element.style.opacity = within(random, CARRIED.clear).toFixed(2);
        drawOne(random, planes).append(element);
        const far = size.width + 2 * CARRIED.past;
        const from = current.way > 0 ? -CARRIED.past : size.width + CARRIED.past;
        const [winds, times] = [within(random, CARRIED.winds), within(random, CARRIED.times) * 2 * Math.PI];
        // Never up behind the bar's words
        const sinks = within(random, CARRIED.sinks);
        const top = between(random, Math.max(size.top, SURFACE) + winds + Math.max(-sinks, 0), size.height);
        const [phase, turns] = [between(random, 0, 2 * Math.PI), within(random, CARRIED.turns)];
        const scale = within(random, CARRIED.size).toFixed(2);
        once(
            element,
            Array.from({ length: STEPS + 1 }, (_, step) => {
                const share = step / STEPS;
                const x = OVERHANG + from + current.way * far * share;
                const y = OVERHANG + top + sinks * share + winds * Math.sin(phase + times * share);
                const turned = (turns * share).toFixed(0);
                return {
                    transform: `translate(${x.toFixed(0)}px, ${y.toFixed(1)}px) rotate(${turned}deg) scale(${scale})`
                };
            }),
            {
                delay: current.took * within(random, CARRIED.late),
                duration: far / (current.speed * within(random, CARRIED.pace))
            },
            element
        );
    };

    const pass = (current: Current) => {
        for (const thing of leaning()) lean(current, thing);
        for (const speck of falling()) push(current, speck);
        const count = drawCount(random, CARRIED.count[device()]);
        const shreds = within(random, CARRIED.shreds);
        for (let i = 0; i < count; i++) carry(current, shreds);
    };

    const clear = () => {
        for (const [animation, carried] of running) {
            animation.cancel();
            carried?.remove();
        }
        running.clear();
        passing = undefined;
    };

    return {
        frame({ currents: { now }, t }) {
            // What leans and falls is no longer there: the current goes on over what was drawn in its place
            if (falling() !== snow) clear();
            snow = falling();
            if (now === passing) return;
            passing = now;
            if (!now) return;
            since = t - now.t0;
            pass(now);
        },
        sync(shown = isShown) {
            isShown = shown;
            holdAll(running.keys(), motionPaused() || !isShown);
        },
        clear
    };
}
