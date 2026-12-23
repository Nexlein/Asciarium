// A fish's links on the page (docs/adr/0033-links-on-a-fish.md): the rows its card and the list show, each row a link
// to the address; the fields a visitor types them in are link-fields.ts's. The kinds and their rules come from
// shared/links.ts: a kind added there shows here with its words (src/i18n). Built with textContent.
import { LINK_KINDS, LINKS } from '../../../shared/links.ts';
import type { Links } from '../../../shared/links.ts';
import type { Lang } from '../../core/lang.ts';
import { WORDS } from '../../i18n/dictionaries.ts';
import { keptPiece, piece } from './facts.ts';

/** What a link to a visitor's address carries: no ranking passed on to it, no opener, no referrer. */
const REL = 'nofollow ugc noopener noreferrer';

/** A fish's links as a list, in the kinds' order: each row a link, its kind beside its address as shown, that opens in
 * a new tab, and says so to screen readers. Undefined when it has none. `focusable` false keeps them out of the Tab
 * order, as on a card, which the keyboard reaches through the list. */
export function linkList(links: Links | undefined, lang: Lang, focusable: boolean): HTMLUListElement | undefined {
    const words = WORDS[lang].links;
    const rows = LINK_KINDS.flatMap((kind) => {
        const value = links?.[kind];
        if (value === undefined) return [];
        const rule = LINKS[kind];
        const anchor = document.createElement('a');
        anchor.className = 'fish-link';
        anchor.href = rule.href(value);
        anchor.target = '_blank';
        anchor.rel = REL;
        // Out of the Tab order, and a click leaves the focus where it was: not inside a card hidden from screen readers
        if (!focusable) {
            anchor.tabIndex = -1;
            anchor.addEventListener('mousedown', (event) => event.preventDefault());
        }
        // The address within its brackets, cut short on one line when it is too long: read whole all the same
        const shown = piece('fish-link-shown');
        shown.append(keptPiece('fish-link-text', rule.shown(value)));
        // Spaces between the pieces, for the name it is read with; a grid drops them
        anchor.append(
            piece('fish-link-kind', words.kinds[kind]),
            ' ',
            shown,
            ' ',
            piece('visually-hidden', words.newTab)
        );
        const row = document.createElement('li');
        row.append(anchor);
        return [row];
    });
    if (rows.length === 0) return undefined;
    // A list to screen readers in Safari too, which drops it from a list unstyled (list-style: none)
    const list = document.createElement('ul');
    list.className = 'fish-links';
    list.setAttribute('role', 'list');
    list.append(...rows);
    return list;
}
