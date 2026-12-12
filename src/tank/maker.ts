// Making the visitor's fish (docs/design.md, "Making a fish"; docs/adr/0022-make-a-fish-in-the-page.md): a pane of
// glass under the words, in the list's place (pane.ts), opened by the button beside the count while this browser has
// no fish. Its fields (maker-fields.ts) start from a fish drawn at random. The pane sends the fish with a form token
// the page times (data.ts), and the tank takes it (tank.ts). Built with textContent.
import type { OwnFish } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Lang } from '../core/lang.ts';
import { createFishSender } from './data.ts';
import type { MakeOutcome } from './data.ts';
import { makerFields } from './maker-fields.ts';
import type { MakerFields, MakerParts } from './maker-fields.ts';
import { PREVIEW_FACING } from './maker-stage.ts';
import { createPane, focusFree } from './pane.ts';
import { linkErrorText, makeFailedText, nameErrorText, notAddedText } from './words.ts';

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

/** Where the fish made was let go: its preview's box, in the pixels of the frame asked for, and the way it faced. */
export interface LetGo {
    box: DOMRect;
    facing: typeof PREVIEW_FACING;
}

export interface FishMaker {
    /** The fish are in, and this browser has none: the button shows. */
    enable(): void;
    /** The fish made swims off from the preview, if the pane is open: it dissolves round it, about to end, out of
     * reach, the preview gone at once. Its box is in `frame`'s pixels, which do not move as the page scrolls when the
     * pane closes. None from a pane the visitor closed while the fish went. Reads the page: once the fish is made. */
    letGo(frame: HTMLElement): LetGo | undefined;
    /** This browser has a fish now: the button goes for good, and the pane with it, the focus left to the tank. */
    end(): void;
}

export function createMaker(parts: MakerParts, lang: Lang, to: MakerHandlers): FishMaker {
    const { button, pane, preview, surprise, trap, said, send, cancel } = parts;
    const sender = createFishSender();
    // Built at the first opening
    let fields: MakerFields | undefined;
    const glass = createPane(button, pane, {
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
        }
    });
    // What became of the fish sent: the tank takes it, or the one another tab made, and ends the maker; or the maker
    // says what stopped it: under the name or in its foot, and under the count too when the pane was closed while the
    // fish went; there, a name's or a link's refusal says which fish it is about. A name or a link refused takes the
    // focus to its field, a link's tab shown, unless the visitor put it elsewhere meanwhile; then, a link's field in a
    // tab not shown, the foot says to check the links. The name is always in sight. Any other refusal dropped the
    // token, spent or not worth keeping (data.ts): a new one comes ahead, so the next try waits for nothing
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
    // One at a time: the button keeps the focus while the fish goes (aria-disabled), and a second press does nothing
    let sending = false;
    pane.addEventListener('submit', (event) => {
        event.preventDefault();
        if (sending || !fields) return;
        const from = fields;
        if (!from.check()) return;
        sending = true;
        send.setAttribute('aria-disabled', 'true');
        said.textContent = '';
        void sender
            .send({ ...from.chosen(), website: trap.value })
            .then((made) => afterSend(made, from))
            .finally(() => {
                sending = false;
                send.removeAttribute('aria-disabled');
            });
    });
    cancel.addEventListener('click', () => glass.leave());
    surprise.addEventListener('click', () => fields?.surprise());

    return {
        enable() {
            button.hidden = false;
        },
        letGo(frame) {
            if (pane.hidden) return undefined;
            pane.classList.add('maker-let-go');
            pane.inert = true;
            const { x, y, width, height } = preview.getBoundingClientRect();
            const origin = frame.getBoundingClientRect();
            return { box: new DOMRect(x - origin.x, y - origin.y, width, height), facing: PREVIEW_FACING };
        },
        end() {
            glass.close();
            button.hidden = true;
        }
    };
}
