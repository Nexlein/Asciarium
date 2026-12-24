// A link to a fish (docs/adr/0039-a-link-to-a-fish.md): the page's address in its language with `?fish=` and the
// fish's public number. Opened, the tank brings that fish in first and holds it, its card open (attention.ts); copied
// from its card, the list's foot, or beside the line that says it was just made (panes/share-button.ts), with a tick a
// moment in place of the button's icon, or a cross if the browser refuses.
import { readFishNumber } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { showIcon } from '../panes/pill.ts';
import { COPIED, COPY, NOT_COPIED } from '../pixel-art/icons.ts';
import { copiedText } from '../words.ts';

/** The query parameter that names a fish by its number. */
const PARAMETER = 'fish';

/** Milliseconds a button shows what became of a copy, its tick or its words, before it is as it was. */
const COPY_SHOWN = 2000;

/** The address that brings this fish: this page's, in its language, with the number and nothing else asked. */
export function fishLink(number: number, page: Pick<Location, 'origin' | 'pathname'>): string {
    // Joined, not resolved: a path that began with two slashes would name another host
    const link = new URL(`${page.origin}${page.pathname}`);
    link.searchParams.set(PARAMETER, String(number));
    return link.href;
}

/** The number an address's query asks for (`?fish=42`), if it is one as an address writes it (readFishNumber). */
export function linkedNumber(search: string): number | undefined {
    const asked = new URLSearchParams(search).get(PARAMETER);
    return asked === null ? undefined : readFishNumber(asked);
}

/** A click's copy of a fish's link: each call copies it and shows what became of it, the icon in `icon` a tick or a
 * cross and the words given to `say`, both as they were again a moment later. Never rejects: no clipboard, or one
 * refused, is said too. */
export function copier(icon: HTMLElement, lang: Lang, say: (text: string) => void): (number: number) => void {
    let back: number | undefined;
    showIcon(icon, COPY);
    return (number) => {
        // Written in the click itself: Safari copies only within the visitor's gesture
        let writing: Promise<void>;
        try {
            writing = navigator.clipboard.writeText(fishLink(number, location));
        } catch (error) {
            writing = Promise.reject(error);
        }
        void writing
            .then(
                () => true,
                () => false
            )
            .then((copied) => {
                window.clearTimeout(back);
                showIcon(icon, copied ? COPIED : NOT_COPIED);
                say(copiedText(copied, lang));
                back = window.setTimeout(() => {
                    showIcon(icon, COPY);
                    say('');
                }, COPY_SHOWN);
            });
    };
}
