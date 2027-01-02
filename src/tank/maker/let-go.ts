// How the fish made leaves the maker's pane (docs/adr/0035-three-ways-into-the-water.md;
// src/tank/world/ways/launch.ts): the pane fades with it, or its preview swims off as the fish let go takes its place.
// Styled through the CSSOM.
import { deferred } from '../../core/deferred.ts';
import { LAUNCH } from '../world/ways/launch.ts';
import type { MakerFields } from './maker-fields.ts';
import { PREVIEW_FACING } from './maker-stage.ts';
import type { PreviewBox } from './maker-stage.ts';

/** When an animation is over: finished, or cancelled, so what waits on it goes on all the same. */
function ended(animation: Animation): Promise<void> {
    return animation.finished.then(
        () => undefined,
        () => undefined
    );
}

/** The fish made, let go from the pane (launch.ts): where its preview is, in the pixels of the frame asked for, and
 * the way it faces; and how it leaves the pane, one way only. `fade`: the pane fades, the fish still in it. `swimOff`:
 * the preview swims off, `swim` then `coast` as it fades out over the fish let go, for `seconds`, the pane clearing
 * round it after `wait` seconds. Each gives when the fish let go takes the preview's place: the pane faded, or the swim
 * over, with how many seconds the preview has coasted on by then (a browser may tell a frame or more late). */
export interface LetGo extends PreviewBox {
    facing: typeof PREVIEW_FACING;
    fade(): Promise<void>;
    swimOff(frames: { swim: Keyframe[]; coast: Keyframe[] }, seconds: number, wait: number): Promise<number>;
}

/** A fish on its way out of the pane: what the tank lets go; once it has left it; and how it lands at once. */
export interface Leaving {
    fish: LetGo;
    left: Promise<void>;
    land(): void;
}

/** Lets the fish made go from the pane, which stays where it is, out of reach, till the fish has left it. */
export function leavePane(pane: HTMLElement, fields: Pick<MakerFields, 'stage' | 'swim'>, frame: HTMLElement): Leaving {
    const { stage } = fields;
    // Out of reach, every part lit and at its size (src/styles/tank/maker.css), measured so
    pane.inert = true;
    const where = stage.where(frame);
    // The words over the pane change as the fish is said and comes in (own.ts), which would move it, and leave
    // it less room (pane.ts): it stays as tall as it was, and where it was, the preview with it, each time
    // before the frame is drawn, till it closes; measured in `frame`'s pixels, as the page may scroll meanwhile
    pane.style.minHeight = `${pane.offsetHeight}px`;
    const above = () => pane.getBoundingClientRect().top - frame.getBoundingClientRect().y;
    const held = above();
    let moved = 0;
    const stay = new ResizeObserver(() => {
        moved += held - above();
        pane.style.translate = `0 ${moved.toFixed(1)}px`;
    });
    if (pane.parentElement) stay.observe(pane.parentElement);
    const left = deferred();
    void left.promise.then(() => stay.disconnect());
    let moving: Animation[] = [];
    // What moves the fish out, till it is out; then the pane may close
    const out = (animations: Animation[], last: Animation) => {
        moving = animations;
        void ended(last).then(() => {
            moving = [];
            left.resolve();
        });
    };
    const fish: LetGo = {
        ...where,
        facing: PREVIEW_FACING,
        fade() {
            fields.swim(false);
            const fading = pane.animate([{ opacity: 0 }], {
                duration: LAUNCH.fade * 1000,
                easing: 'ease-in-out',
                fill: 'forwards'
            });
            // From the next frame, the first to show the words as the fish let go leaves them: begun in the
            // task that lets it go, long on a slow device, the fade would run unseen and be over once drawn.
            // Not if the fish has landed meanwhile (land): played again, a finished fade would start over
            fading.pause();
            requestAnimationFrame(() => {
                if (fading.playState === 'paused') fading.play();
            });
            out([fading], fading);
            return ended(fading);
        },
        swimOff({ swim, coast }, seconds, wait) {
            pane.style.setProperty('--let-go-wait', `${wait.toFixed(2)}s`);
            pane.classList.add('maker-let-go');
            const [swimming, coasting] = stage.swimOff(swim, coast, seconds);
            out([swimming, coasting], coasting);
            return ended(swimming).then(() => Math.max(Number(coasting.currentTime) / 1000 - seconds, 0));
        }
    };
    return {
        fish,
        left: left.promise,
        land() {
            for (const animation of moving) animation.finish();
        }
    };
}
