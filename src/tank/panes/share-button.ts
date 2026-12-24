// Showing the fish just made to someone (docs/design.md, "Making a fish"; docs/adr/0073-share-the-fish-just-made.md):
// the button beside the line that says it swims. On a phone or a tablet it opens the device's own share menu on the
// fish's link; anywhere else, or where that menu fails, it copies the link (card/fish-link.ts). The site is sent
// nothing.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { partsIn } from '../../ui/parts.ts';
import { copier, fishLink } from '../card/fish-link.ts';
import { SHARE } from '../pixel-art/icons.ts';
import { shareButtonName, shareButtonText, shareText } from '../words.ts';
import { showIcon } from './pill.ts';

/** The button's parts (index.html), or undefined when one is missing: the button under the count, its icon, its word,
 * and the status line that says what became of a copy. */
export function shareParts(words: HTMLElement) {
    return partsIn(words, {
        button: ['.intro-share', HTMLButtonElement],
        icon: ['.intro-share .pill-icon', HTMLElement],
        word: ['.intro-share-word', HTMLElement],
        said: ['.intro-shared', HTMLElement]
    });
}

type ShareParts = NonNullable<ReturnType<typeof shareParts>>;

export interface Share {
    /** Shows the button for this fish, just made; none, it goes. */
    offer(fish: Pick<Fish, 'name' | 'number'> | undefined): void;
}

/** What went wrong with the share menu that needs no answer: the visitor closed it, or it is open already. */
const QUIET_FAILURES: ReadonlySet<string> = new Set(['AbortError', 'InvalidStateError']);

/** Whether the device's share menu takes this, for a finger only: a mouse has the page's address and its own tools at
 * hand, and copies the link. */
const takesShare = (data: ShareData): boolean =>
    window.matchMedia('(pointer: coarse)').matches && 'canShare' in navigator && navigator.canShare(data);

/** Opens the share menu on this; `failed` when it cannot, never when the visitor closes it. */
function openMenu(data: ShareData, failed: () => void): void {
    navigator.share(data).catch((error: unknown) => {
        if (!(error instanceof DOMException && QUIET_FAILURES.has(error.name))) failed();
    });
}

export function createShare({ button, icon, word, said }: ShareParts, lang: Lang): Share {
    let act: (() => void) | undefined;
    const say = (text: string) => {
        said.textContent = text;
    };
    button.addEventListener('click', () => act?.());
    return {
        offer(fish) {
            button.hidden = !fish;
            if (!fish) return;
            const { name, number } = fish;
            const reads = (menu: boolean) => {
                word.textContent = shareButtonText(menu, lang);
                button.setAttribute('aria-label', shareButtonName(menu, name, lang));
            };
            const copies = () => {
                reads(false);
                const copy = copier(icon, lang, say);
                act = () => copy(number);
            };
            const data = { title: 'Asciarium', text: shareText(name, lang), url: fishLink(number, location) };
            if (!takesShare(data)) return copies();
            reads(true);
            showIcon(icon, SHARE);
            // A menu that fails gives way to the copy for good, tried at once: refused so late after the press (Safari,
            // Firefox), it works at the next one
            act = () =>
                openMenu(data, () => {
                    copies();
                    act?.();
                });
        }
    };
}
