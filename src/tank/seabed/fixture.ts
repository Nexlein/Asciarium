// What the unit tests of the seabed's life share (life.test.ts, crab.test.ts, crawler.test.ts): made-up elements and
// animations, without a DOM library, whose time the tests move on.
import type { Grazed, Grazer, Morsel } from './life/grazing.ts';

/** What the seabed's life touches of an animation. */
export class Motion {
    playState: 'running' | 'paused' | 'idle' = 'running';
    onfinish: (() => void) | null = null;
    currentTime = 0;
    readonly keyframes: Keyframe[];
    readonly duration: number;
    readonly delay: number | undefined;
    readonly iterations: number;
    constructor(keyframes: Keyframe[], options?: KeyframeAnimationOptions) {
        this.keyframes = keyframes;
        this.duration = Number(options?.duration ?? 0);
        this.delay = options?.delay;
        this.iterations = options?.iterations ?? Infinity;
    }
    pause() {
        this.playState = 'paused';
    }
    play() {
        this.playState = 'running';
    }
    cancel() {
        this.playState = 'idle';
    }
}

/** What the seabed's life touches of an element: its animations, and whether it is hidden. */
export class Part {
    hidden = true;
    readonly motions: Motion[] = [];
    animate(keyframes: Keyframe[], options?: KeyframeAnimationOptions) {
        const animation = new Motion(keyframes, options);
        this.motions.push(animation);
        return animation;
    }
    /** Its animations not cancelled. */
    get live() {
        return this.motions.filter(({ playState }) => playState !== 'idle');
    }
}

/** How long a frame of the tests is, in milliseconds. */
export const FRAME = 50;

/** Where its element is drawn now, from where the page put it. */
export function placeOf(element: Part): { x: number; y: number } {
    const { keyframes, currentTime, delay = 0, duration, iterations } = element.live[0]!;
    const gone = (currentTime - delay) / duration;
    const at = iterations === 1 ? Math.min(gone, 1) : gone % 1;
    const after = Math.max(
        keyframes.findIndex(({ offset }) => offset! >= at),
        1
    );
    const [from, to] = [keyframes[after - 1]!, keyframes[after]!];
    const [one, other] = [from, to].map(({ transform }) =>
        /\(([^p]+)px, ([^p]+)px\)/.exec(String(transform))!.slice(1).map(Number)
    );
    const far = to.offset! > from.offset! ? (at - from.offset!) / (to.offset! - from.offset!) : 1;
    return { x: one![0]! + (other![0]! - one![0]!) * far, y: one![1]! + (other![1]! - one![1]!) * far };
}

/** No crumb kept from it. */
export const FREE = () => false;

/** Moves a grazer on a frame at a time over the crumbs left, for so many seconds or till `each` says so: the crumbs
 * left then. */
export function play(
    { walker, element, parts }: { walker: Grazer; element: Part; parts: readonly Part[] },
    morsels: readonly Morsel[],
    seconds: number,
    each: (now: Grazed & { at: number }) => boolean = () => false
): readonly Morsel[] {
    let left = morsels;
    for (let at = 0; at < seconds; at += FRAME / 1000) {
        const grazed = walker.graze(left, FREE);
        left = left.filter(({ id }) => !grazed.eaten.includes(id));
        if (each({ ...grazed, at })) break;
        const [motion] = element.live;
        if (motion!.currentTime - (motion!.delay ?? 0) >= motion!.duration) motion!.onfinish?.();
        for (const { live } of parts) for (const running of live) running.currentTime += FRAME;
    }
    return left;
}
