// Showing the fish just made to someone (docs/design/visitor.md, "Making a fish";
// docs/adr/0073-share-the-fish-just-made.md, docs/adr/0087-share-and-take-a-fish-away.md): the buttons beside the line
// that says it swims. On a phone or a tablet the first opens the device's own share menu on the fish's picture
// (share/download.ts) and its link, or on the link alone where that menu takes no picture; anywhere else, or where that
// menu fails, it copies the link (share/fish-link.ts). The second takes the fish away (share/take-away.ts). The site is
// sent nothing.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { partsIn } from '../../ui/parts.ts';
import { fetchPainter, fishFile } from './download.ts';
import { fishLink, linkCopier } from './fish-link.ts';
import { briefly } from './outcome.ts';
import { offerToTake } from './take-away.ts';
import { wait } from '../screen/font.ts';
import { SHARE } from '../pixel-art/icons.ts';
import { downloadName, shareButtonName, shareButtonText, shareText } from '../words.ts';
import { busyWhile } from '../panes/pane.ts';
import { showIcon } from '../panes/pill.ts';

/** How long a picture is waited for before the link goes alone, in milliseconds: a browser opens its share menu only
 * within some five seconds of the press. */
const PICTURE_WAIT = 4000;

/** The buttons' parts (index.html), or undefined when one is missing: their row under the count; the first, its icon
 * and its word; the one that takes the fish away and its icon; and the status line that says what became of a copy. */
export function shareParts(words: HTMLElement) {
    return partsIn(words, {
        row: ['.intro-shows', HTMLElement],
        button: ['.intro-share', HTMLButtonElement],
        icon: ['.intro-share .pill-icon', HTMLElement],
        word: ['.intro-share-word', HTMLElement],
        download: ['.intro-download', HTMLButtonElement],
        downloadIcon: ['.intro-download .pill-icon', HTMLElement],
        said: ['.intro-shared', HTMLElement]
    });
}

type ShareParts = NonNullable<ReturnType<typeof shareParts>>;

export interface Share {
    /** Shows the buttons for this fish, just made; none, they go. */
    offer(fish: Fish | undefined): void;
}

/** What went wrong with the share menu that needs no answer: the visitor closed it, or it is open already. */
const QUIET_FAILURES: ReadonlySet<string> = new Set(['AbortError', 'InvalidStateError']);

/** Whether the device's share menu takes this, for a finger only: a mouse has the page's address and its own tools at
 * hand, and copies the link. */
const takesShare = (data: ShareData): boolean =>
    window.matchMedia('(pointer: coarse)').matches && 'canShare' in navigator && navigator.canShare(data);

/** Whether that menu takes a picture: Firefox's takes none. */
const takesPictures = (): boolean => navigator.canShare({ files: [new File([], 'fish.png', { type: 'image/png' })] });

/** Opens the share menu on this; `failed` when it cannot, never when the visitor closes it. */
function openMenu(data: ShareData, failed: () => void): void {
    navigator.share(data).catch((error: unknown) => {
        if (!(error instanceof DOMException && QUIET_FAILURES.has(error.name))) failed();
    });
}

export function createShare({ row, button, icon, word, download, downloadIcon, said }: ShareParts, lang: Lang): Share {
    let act: (() => void) | undefined;
    let offered: Fish | undefined;
    const say = briefly<string>((text = '') => {
        said.textContent = text;
    });
    button.addEventListener('click', () => act?.());
    const formats = offerToTake({ button: download, icon: downloadIcon, lang, fish: () => offered, say });
    return {
        offer(fish) {
            formats?.hidePopover();
            offered = fish;
            row.hidden = !fish;
            if (!fish) return;
            const { name, number } = fish;
            download.setAttribute('aria-label', downloadName(name, lang));
            const reads = (menu: boolean) => {
                word.textContent = shareButtonText(menu, lang);
                button.setAttribute('aria-label', shareButtonName(menu, name, lang));
            };
            const offerLink = () => {
                reads(false);
                const copy = linkCopier(icon, lang, say);
                act = () => void copy(number);
            };
            const [title, text, url] = ['Asciarium', shareText(name, lang), fishLink(number, lang)];
            if (!takesShare({ title, text, url })) return offerLink();
            fetchPainter();
            reads(true);
            showIcon(icon, SHARE);
            // A menu that fails gives way to the copy for good, tried at once: refused so late after the press (Safari,
            // Firefox), it works at the next one
            const open = (data: ShareData) =>
                openMenu(data, () => {
                    // Another fish may be offered by now
                    if (offered !== fish) return;
                    offerLink();
                    act?.();
                });
            // The picture is painted on the press, each one new, well within the seconds a browser keeps the menu for
            // it. Its link goes in the text: an app given a picture drops the address beside it
            act = () =>
                void busyWhile(button, async () => {
                    const picture =
                        takesPictures() && (await Promise.race([fishFile(fish, 'picture', lang), wait(PICTURE_WAIT)]));
                    open(picture ? { title, text: `${text} ${url}`, files: [picture] } : { title, text, url });
                });
        }
    };
}
