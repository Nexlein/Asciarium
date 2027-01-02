// Making the visitor's fish (docs/design/visitor.md, "Making a fish"; docs/adr/0022-make-a-fish-in-the-page.md): a pane
// of glass under the words, in the list's place (pane.ts), opened by the button beside the count while this browser has
// no fish. Its fields (maker-fields.ts) start from a fish drawn at random. The pane sends the fish with a form token
// the page times (client.ts), and the tank takes it (own.ts). Built with textContent.
import type { OwnFish } from '../../../shared/api.ts';
import type { Fish } from '../../../shared/fish.ts';
import { deferred } from '../../core/deferred.ts';
import type { Lang } from '../../core/lang.ts';
import { createFishSender } from '../client/client.ts';
import type { MakeOutcome } from '../client/client.ts';
import { LAUNCH } from '../world/ways/launch.ts';
import { sayAfterPress } from '../panes/field-error.ts';
import { makerFields } from './maker-fields.ts';
import type { MakerFields, MakerParts } from './maker-fields.ts';
import { PREVIEW_FACING } from './maker-stage.ts';
import type { PreviewBox } from './maker-stage.ts';
import { busyWhile, focusFree } from '../panes/pane.ts';
import type { Panes } from '../panes/pane.ts';
import { linkErrorText, makeFailedText, nameErrorText, notAddedText } from '../words.ts';

/** What the maker asks of the page. */
interface MakerHandlers {
    /** The maker opens: what stopped a fish sent is no more said under the count. */
    opens(): void;
    /** The new fish swims: the tank takes it, ends the maker, says so, and takes the focus. */
    made(fish: Fish): void;
    /** This browser has a fish already, made in another tab, which the server's answer names: the tank takes it and
     * ends the maker. */
    found(mine: OwnFish): void;
    /** This browser's fish was removed by the owner: no new one; the tank ends the maker and says so. */
    removed(): void;
    /** A fish sent was refused once the pane was closed: the tank says why under the count, where it shows. */
    stopped(why: string): void;
}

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

export interface FishMaker {
    /** The fish are in, and this browser has none: the button shows. */
    enable(): void;
    /** The fish made is let go from the preview, if the pane is open: the pane stays where it is, out of reach, about
     * to end, till the fish leaves it (LetGo). Its box is in `frame`'s pixels, which do not move as the page scrolls
     * when the pane closes. None from a pane the visitor closed while the fish went. Reads the page: once the fish is
     * made, and as the preview swims off. */
    letGo(frame: HTMLElement): LetGo | undefined;
    /** This browser has a fish now: the button goes for good, and the pane with it, the focus left to the tank; once
     * the fish let go has left it, if one was. */
    end(): void;
    /** The fish let go leaves the pane at once, wherever it was on its way: for a page held still meanwhile. */
    land(): void;
}

export function createMaker(parts: MakerParts, lang: Lang, panes: Panes, to: MakerHandlers): FishMaker {
    const { button, pane, surprise, trap, said, send, cancel } = parts;
    sayAfterPress(pane);
    const sender = createFishSender();
    // Built at the first opening
    let fields: MakerFields | undefined;
    // The fish made, let go: when it has left the pane, and what moves it out meanwhile
    let leaving: Promise<void> | undefined;
    let moving: Animation[] = [];
    const land = () => {
        for (const animation of moving) animation.finish();
    };
    const glass = panes.add(button, pane, {
        opening() {
            to.opens();
            fields ??= makerFields(parts, lang);
            fields.restart();
        },
        opened() {
            sender.prepare();
            fields?.focus();
            fields?.swim(true);
        },
        closed() {
            fields?.swim(false);
            // Closed as the fish made leaves it (Escape, another pane): it lands at once, its way out gone
            // with the pane
            land();
        }
    });
    // What became of the fish sent: the tank takes it, or the one another tab made, and ends the maker; or the maker
    // says what stopped it: under the name or in its foot, and under the count too when the pane was closed while the
    // fish went; there, a name's or a link's refusal says which fish it is about. A name or a link refused takes the
    // focus to its field, a link's tab shown, unless the visitor put it elsewhere meanwhile; then, a link's field in a
    // tab not shown, the foot says to check the links. The name is always in sight. Any other refusal dropped the
    // token, spent or not worth keeping (client.ts): a new one comes ahead, so the next try waits for nothing
    const afterSend = (made: MakeOutcome, from: MakerFields) => {
        if (made.outcome === 'made') to.made(made.fish);
        else if (made.outcome === 'has-fish') to.found(made.mine);
        else if (made.outcome === 'fish-removed') to.removed();
        else if (made.outcome === 'bad-name') {
            if (!pane.hidden && focusFree(pane, button)) from.focus('name');
            from.refuse(nameErrorText(made.reason, lang));
            if (pane.hidden) to.stopped(notAddedText('name', lang));
        } else if (made.outcome === 'bad-link') {
            if (!pane.hidden && focusFree(pane, button)) from.focus(made.kind);
            from.refuseLink(made.kind, linkErrorText(made.kind, made.reason, lang));
            if (pane.hidden) to.stopped(notAddedText('link', lang));
            else if (!from.linksShown()) said.textContent = notAddedText('link', lang);
        } else {
            const why = makeFailedText(made.outcome, lang);
            said.textContent = why;
            sender.prepare();
            if (pane.hidden) to.stopped(why);
        }
    };
    // One at a time: a second press while the fish goes does nothing (busyWhile)
    pane.addEventListener('submit', (event) => {
        event.preventDefault();
        const from = fields;
        if (!from) return;
        void busyWhile(send, () => {
            if (!from.check()) return undefined;
            said.textContent = '';
            return sender.send({ ...from.chosen(), website: trap.value }).then((made) => afterSend(made, from));
        });
    });
    cancel.addEventListener('click', () => glass.leave());
    surprise.addEventListener('click', () => fields?.surprise());

    return {
        enable() {
            button.hidden = false;
        },
        letGo(frame) {
            if (pane.hidden || !fields) return undefined;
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
            leaving = left.promise;
            void leaving.then(() => stay.disconnect());
            // What moves the fish out, till it is out; then the pane may close
            const out = (animations: Animation[], last: Animation) => {
                moving = animations;
                void ended(last).then(() => {
                    moving = [];
                    left.resolve();
                });
            };
            return {
                ...where,
                facing: PREVIEW_FACING,
                fade() {
                    fields?.swim(false);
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
        },
        end() {
            button.hidden = true;
            // A fish let go: once it has left the pane
            if (leaving) void leaving.then(() => glass.close());
            else glass.close();
        },
        land
    };
}
