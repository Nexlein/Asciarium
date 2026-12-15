// The links of the visitor's own fish (docs/design.md, "Your links"; docs/adr/0033-links-on-a-fish.md): a pane of glass
// under the words, in the list's place (pane.ts), opened by the button beside the count while that fish swims. Its
// fields (link-fields.ts) start from the links the fish has and keep what was typed from one opening to the next, as
// the maker's do. Save sends them all, an empty field taking its link off (client.ts: saveLinks), and the tank takes
// the fish as the API now keeps it (own.ts). Built with textContent.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { saveLinks } from '../client.ts';
import type { LinksOutcome } from '../client.ts';
import { linkFields } from '../maker/link-fields.ts';
import type { LinkFields } from '../maker/link-fields.ts';
import { focusFree } from './pane.ts';
import type { Panes } from './pane.ts';
import { paint } from '../draw/render.ts';
import { linkErrorText, linksText } from '../words.ts';

/** The pane's parts in the page (index.html): the button beside the count, and in the pane the fish and its name,
 * the place for the fields, the line that says what became of the links sent, and its two buttons. */
export interface MyLinksParts {
    button: HTMLButtonElement;
    pane: HTMLFormElement;
    fish: HTMLElement;
    name: HTMLElement;
    fields: HTMLElement;
    said: HTMLElement;
    save: HTMLButtonElement;
    close: HTMLButtonElement;
}

/** The pane's parts under the words, or undefined when one is missing. */
export function myLinksParts(words: HTMLElement): MyLinksParts | undefined {
    const button = words.querySelector<HTMLButtonElement>('.intro-links');
    const pane = words.querySelector<HTMLFormElement>('.links-pane');
    const fish = pane?.querySelector<HTMLElement>('.links-fish');
    const name = pane?.querySelector<HTMLElement>('.links-name');
    const fields = pane?.querySelector<HTMLElement>('.links-fields');
    const said = pane?.querySelector<HTMLElement>('.links-said');
    const save = pane?.querySelector<HTMLButtonElement>('.links-save');
    const close = pane?.querySelector<HTMLButtonElement>('.links-close');
    if (!button || !pane || !fish || !name || !fields || !said || !save || !close) return undefined;
    return { button, pane, fish, name, fields, said, save, close };
}

/** What the pane asks of the page. */
interface MyLinksHandlers {
    /** The visitor's own fish as the tank has it, while it swims. */
    own(): Fish | undefined;
    /** The links changed: the fish as the API now keeps them. */
    saved(fish: Fish): void;
    /** The API says the visitor's fish swims no more: the tank asks where it stands, and says so. False when it cannot
     * tell: no answer, or the fish swims after all. */
    gone(): Promise<boolean>;
    /** The links sent did not go through, and the pane was closed meanwhile: the tank says why under the count. */
    stopped(why: string): void;
}

export interface MyLinks {
    /** Whether the visitor's own fish swims: the button shows; else it goes, and the pane with it. */
    enable(on: boolean): void;
}

export function createMyLinks(parts: MyLinksParts, lang: Lang, panes: Panes, to: MyLinksHandlers): MyLinks {
    const { button, pane, fish, name, fields: place, said, save, close } = parts;
    // Built at the first opening, from the fish's links
    let fields: LinkFields | undefined;
    const glass = panes.add(button, pane, {
        opening() {
            const own = to.own();
            if (own) {
                paint(fish, own, 'right');
                name.textContent = own.name;
            }
            if (fields) return;
            fields = linkFields('my-link', lang);
            fields.fill(own?.links);
            place.replaceChildren(fields.group);
        },
        opened() {
            fields?.focus();
        }
    });
    // What became of the links sent: kept, the fields then holding them as the fish now shows them, unless the visitor
    // typed meanwhile; one refused, said under its field, which takes the focus unless the visitor put it elsewhere
    // meanwhile; taken off by the owner, gone from the fish and the fields; or what stopped them, in the foot, and
    // under the count too when the pane was closed meanwhile
    const afterSave = async (outcome: LinksOutcome, from: LinkFields, sent: string) => {
        if (outcome.outcome === 'bad-link') {
            if (!pane.hidden && focusFree(pane, button)) from.focus(outcome.kind);
            from.refuse(outcome.kind, linkErrorText(outcome.kind, outcome.reason, lang));
            if (pane.hidden) to.stopped(linksText(outcome.outcome, lang));
            return;
        }
        if (outcome.outcome === 'saved') {
            to.saved(outcome.fish);
            if (JSON.stringify(from.sent()) === sent) from.fill(outcome.fish.links);
        } else if (outcome.outcome === 'links-locked') {
            const own = to.own();
            if (own) to.saved({ ...own, links: undefined });
            from.fill(undefined);
        }
        const result = outcome.outcome === 'no-fish' && !(await to.gone()) ? 'failed' : outcome.outcome;
        const text = linksText(result, lang);
        said.textContent = text;
        // Kept, or the fish gone (the tank says where it stands): nothing more to say under the count
        if (pane.hidden && result !== 'saved' && result !== 'no-fish') to.stopped(text);
    };
    // One at a time: the button keeps the focus while the links go (aria-disabled), and a second press does nothing
    let sending = false;
    pane.addEventListener('submit', (event) => {
        event.preventDefault();
        if (sending || !fields) return;
        const from = fields;
        if (!from.check()) return;
        sending = true;
        save.setAttribute('aria-disabled', 'true');
        said.textContent = '';
        const sent = from.sent();
        void saveLinks(sent)
            .then((outcome) => afterSave(outcome, from, JSON.stringify(sent)))
            .finally(() => {
                sending = false;
                save.removeAttribute('aria-disabled');
            });
    });
    close.addEventListener('click', () => glass.leave());

    return {
        enable(on) {
            button.hidden = !on;
            if (!on) glass.close();
        }
    };
}
