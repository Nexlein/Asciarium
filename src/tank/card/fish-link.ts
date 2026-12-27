// A link to a fish (docs/adr/0039-a-link-to-a-fish.md): the address of its page in the visitor's language, `/fish/42`
// (src/core/fish-page.ts), or the one links had before, `/?fish=42`, still read. Opened, the tank brings that fish in
// first and holds it, its card open (attention.ts); copied from its card, the list's foot, or beside the line that says
// it was just made (panes/share-button.ts), with a tick a moment in place of the button's icon, or a cross if the
// browser refuses.
import { readFishNumber } from '../../../shared/fish-number.ts';
import { fishOnPage, fishPage } from '../../core/fish-page.ts';
import type { Lang } from '../../core/lang.ts';
import { showIcon } from '../panes/pill.ts';
import { COPIED, COPY, NOT_COPIED } from '../pixel-art/icons.ts';
import { copiedText } from '../words.ts';

/** The query parameter that names a fish by its number, in the links from before each fish had its page. */
const PARAMETER = 'fish';

/** Milliseconds a button shows what became of a copy, its tick or its words, before it is as it was. */
const COPY_SHOWN = 2000;

/** The address that brings this fish: its page on this site, in this language. */
export const fishLink = (number: number, lang: Lang): string => `${location.origin}${fishPage(number, lang)}`;

/** The number of the fish an address names, by its path or by its query, if it is one as an address writes it
 * (readFishNumber). */
export function linkedNumber({ pathname, search }: Pick<Location, 'pathname' | 'search'>): number | undefined {
    return fishOnPage(pathname) ?? readFishNumber(new URLSearchParams(search).get(PARAMETER) ?? '');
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
            writing = navigator.clipboard.writeText(fishLink(number, lang));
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
