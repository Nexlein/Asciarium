// Taking a fish away (docs/design.md, "Downloading a fish"; docs/adr/0087-share-and-take-a-fish-away.md): what a
// Download button opens, wherever it stands (a fish's card, the list's foot, beside the line of the fish just made): a
// menu that saves the fish's picture or its sticker, or copies it as text.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { WORDS } from '../../i18n/dictionaries.ts';
import { hangMenu } from '../panes/menu.ts';
import { busyWhile } from '../panes/pane.ts';
import { DOWNLOAD, PICTURE, STICKER, TEXT } from '../pixel-art/icons.ts';
import { downloadName } from '../words.ts';
import { downloadFish, fetchPainter } from './download.ts';
import { fishLink } from './fish-link.ts';
import { fishText } from './fish-text.ts';
import { copyText, outcome } from './outcome.ts';
import type { Format } from './postcard.ts';

interface TakenFrom {
    button: HTMLButtonElement;
    /** Where the button's icon goes. */
    icon: HTMLElement;
    lang: Lang;
    /** The fish to take, as the menu opens; none, and it stays shut. */
    fish: () => Fish | undefined;
    /** Says what became of a copy, or of a file that could not be made. */
    say: (text: string) => void;
    /** For a mouse or a finger alone (hangMenu). */
    isQuiet?: boolean;
}

/** Gives this button its menu, if the browser can show one; without, it saves the picture. */
export function offerToTake({ button, icon, lang, fish, say, isQuiet }: TakenFrom): HTMLElement | undefined {
    const { formats, textCopied, textFailed, saveFailed } = WORDS[lang].tank;
    const tell = outcome(icon, DOWNLOAD, say);
    // The fish the menu opened on, whatever is chosen meanwhile
    let taken: Fish | undefined;
    // The browser shows a file saved
    const save = (each: Fish, format: Format) =>
        void busyWhile(button, async () => {
            if (!(await downloadFish(each, format, lang))) tell(false, saveFailed);
        });
    const copy = async (each: Fish) => {
        const isCopied = await copyText(fishText(each, fishLink(each.number, lang), Math.random, lang));
        tell(isCopied, isCopied ? textCopied : textFailed);
    };
    const take = (act: (fish: Fish) => void) => () => {
        if (taken) act(taken);
    };
    return hangMenu(
        button,
        [
            { icon: PICTURE, word: formats.picture, act: take((each) => save(each, 'picture')) },
            { icon: STICKER, word: formats.sticker, act: take((each) => save(each, 'sticker')) },
            { icon: TEXT, word: formats.text, act: take((each) => void copy(each)) }
        ],
        {
            opening() {
                // Busy, it would drop what is chosen
                taken = button.getAttribute('aria-disabled') === 'true' ? undefined : fish();
                if (!taken) return undefined;
                fetchPainter();
                return downloadName(taken.name, lang);
            },
            isQuiet
        }
    );
}
