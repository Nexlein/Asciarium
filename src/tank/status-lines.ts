// What the words say of the tank (docs/design/who-swims.md, "Fish on the page"): how many fish swim, with their names
// for a screen reader, where the visitor's own fish stands, and the fish the page's link names. Each line stays in the
// page, empty, so a screen reader hears it when it speaks. The words grow with a line: laid out again, so the card and
// the light keep clear of them.
import type { Fish } from '../../shared/fish.ts';
import type { Lang } from '../core/lang.ts';
import { createShare } from './share/share-button.ts';
import type { TankParts } from './tank-parts.ts';
import { countText, describedText, loadErrorText } from './words.ts';
import type { School } from './world/school/school.ts';

type Lines = Pick<TankParts, 'count' | 'described' | 'ownLine' | 'linkedLine' | 'shareUi'>;

export function createStatusLines(
    { count, described, ownLine, linkedLine, shareUi }: Lines,
    lang: Lang,
    layout: () => void
) {
    const share = createShare(shareUi, lang);
    // Written only when it changes, so a swap that keeps the number says nothing
    const sayCount = (text: string, description = text) => {
        if (count.textContent !== text) count.textContent = text;
        described.textContent = description;
    };
    const sayUnder = (line: HTMLElement, text: string) => {
        if (line.textContent === text) return;
        line.textContent = text;
        layout();
    };
    return {
        /** How many fish swim, and their names in the cast's order: the linked fish, the visitor's, the newest, the
         * others. */
        sayCast: ({ cast }: School) => {
            const names = cast.map((member) => member.fish.name);
            sayCount(countText(cast.length, lang), describedText(names, lang));
        },
        sayLoadError: () => sayCount(loadErrorText(lang)),
        /** Where the visitor's own fish stands, only when reports hide it or it was removed; or what stopped the fish
         * sent once the maker was closed, until it opens again. Said of a fish just made, `made`, the buttons beside it
         * show that fish to someone; they go with the words, and the focus they held goes to the line. */
        sayOwn: (text: string, made?: Fish) => {
            const held = !made && shareUi.row.contains(document.activeElement);
            share.offer(made);
            sayUnder(ownLine, text);
            if (held) ownLine.focus();
        },
        /** The fish the page's link names: here while it is held for the visitor, or no longer in the tank. */
        sayLinked: (text: string) => sayUnder(linkedLine, text)
    };
}
