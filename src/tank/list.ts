// The list of fish (docs/design.md, "The list"): every fish swimming, for the keyboard, screen readers, and anyone who
// would rather read than chase a fish. The button under the count opens it; the fish chosen there stops and shows its
// card, as one looked at, and a mouse over a row looks at that row's fish. One Tab stop: the arrows, Home, End and a
// name's first letters move the choice; Escape closes the list. Each row is read aloud as one line (words.ts:
// spokenText), as docs/adr/0010-accessibility-and-motion.md asks. Built with textContent.
import type { Lang } from '../core/lang.ts';
import type { Box } from './card.ts';
import type { Member } from './cast.ts';
import { paint, piece } from './render.ts';
import { dateText, daysText, marksText, spokenText } from './words.ts';

/** Letters typed less than this apart, in milliseconds, make one search. */
const TYPED_WAIT = 700;

/** The list's order: the visitor's fish first, then the newest first. */
export function listOrder(cast: readonly Member[]): Member[] {
    return cast.toSorted((a, b) => Number(b.own) - Number(a.own) || b.fish.number - a.fish.number);
}

/** The row these typed letters lead to: the first whose name starts with them, from row `from` on and round again,
 * accents and case aside. -1 when no name does. */
export function typedRow(names: readonly string[], from: number, typed: string, lang: Lang): number {
    const collator = new Intl.Collator(lang, { sensitivity: 'base' });
    for (let step = 0; step < names.length; step += 1) {
        const at = (from + step) % names.length;
        if (collator.compare(names[at]?.slice(0, typed.length) ?? '', typed) === 0) return at;
    }
    return -1;
}

/** The list's parts in the page (index.html): the button, the pane, and the list of rows in it. */
export interface ListParts {
    button: HTMLButtonElement;
    pane: HTMLElement;
    rows: HTMLElement;
}

/** What the list asks of the page. */
interface ListHandlers {
    /** The fish swimming now. */
    cast(): readonly Member[];
    /** Looks at this fish, or at none (undefined). */
    look(member: Member | undefined): void;
}

export interface FishList {
    /** The fish this element's row shows, if any. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish chosen in the list, while it is open. */
    chosen(): Member | undefined;
    /** Whether the list is open. */
    isOpen(): boolean;
    /** While the list is open, the box in the tank of the words, with the button, and the pane under them, as last
     * measured: a fish's card keeps clear of it. */
    area(): Box | undefined;
    /** Measures that box again: when the tank is laid out. */
    measure(): void;
    /** The fish are in: the button shows. */
    enable(): void;
}

export function createList({ button, pane, rows }: ListParts, lang: Lang, to: ListHandlers): FishList {
    let shown: { option: HTMLElement; member: Member }[] = [];
    // The chosen row, and the letters typed lately
    let at = -1;
    let typed = { letters: '', when: -Infinity };
    let area: Box | undefined;

    // The pane hangs under the words (.intro), which sit in the tank: offsets from each
    const measure = () => {
        const words = pane.offsetParent;
        area =
            pane.hidden || !(words instanceof HTMLElement)
                ? undefined
                : {
                      left: words.offsetLeft,
                      top: words.offsetTop,
                      width: Math.max(words.offsetWidth, pane.offsetLeft + pane.offsetWidth),
                      height: pane.offsetTop + pane.offsetHeight
                  };
    };

    // A row: the fish, its name and number, its date, days and marks; read aloud as one line
    const row = (member: Member, now: number) => {
        const { fish } = member;
        const option = document.createElement('li');
        option.className = 'fish-row';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.setAttribute('aria-label', spokenText(member, now, lang));
        option.tabIndex = -1;
        const line = piece('fish-row-fish');
        paint(line, fish, 'right');
        const meta = piece('fish-row-meta');
        meta.append(
            piece('fish-row-date', dateText(fish.createdAt)),
            piece('fish-row-days', daysText(fish.createdAt, now, lang)),
            ...marksText(member, lang).map((mark) => piece('mark', mark))
        );
        option.append(line, piece('fish-row-name', fish.name), piece('fish-row-number', `#${fish.number}`), meta);
        return option;
    };
    // The choice follows the focus, and the eye the choice
    const choose = (index: number) => {
        const next = shown[index];
        if (!next) return;
        const last = shown[at];
        if (last) {
            last.option.setAttribute('aria-selected', 'false');
            last.option.tabIndex = -1;
        }
        at = index;
        next.option.setAttribute('aria-selected', 'true');
        next.option.tabIndex = 0;
        next.option.focus();
        to.look(next.member);
    };
    // Built afresh on each opening: who swims now, their days counted to now
    const open = () => {
        const now = Date.now();
        shown = listOrder(to.cast()).map((member) => ({ option: row(member, now), member }));
        rows.replaceChildren(...shown.map(({ option }) => option));
        pane.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        measure();
        at = -1;
        choose(0);
    };
    const close = () => {
        pane.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        shown = [];
        at = -1;
        area = undefined;
        rows.replaceChildren();
        to.look(undefined);
    };

    button.addEventListener('click', () => (pane.hidden ? open() : close()));
    // Escape closes it from its button too
    button.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || pane.hidden) return;
        event.preventDefault();
        close();
    });
    rows.addEventListener('click', (event) => {
        const index = shown.findIndex(({ option }) => option.contains(event.target as Node));
        if (index >= 0) choose(index);
    });
    rows.addEventListener('keydown', (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const last = shown.length - 1;
        const moves: Readonly<Record<string, number>> = {
            ArrowDown: Math.min(at + 1, last),
            ArrowUp: Math.max(at - 1, 0),
            Home: 0,
            End: last
        };
        const move = moves[event.key];
        if (move !== undefined) {
            event.preventDefault();
            choose(move);
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            close();
            button.focus();
            return;
        }
        // A character: the name's first letters. A new letter searches from the next row, more letters from this one;
        // the same letter again goes on to the next name it starts
        if (event.key.length !== 1) return;
        event.preventDefault();
        const letters = event.timeStamp - typed.when < TYPED_WAIT ? typed.letters + event.key : event.key;
        typed = { letters, when: event.timeStamp };
        const names = shown.map(({ member }) => member.fish.name);
        const again = letters === event.key.repeat(letters.length);
        const found = again ? typedRow(names, at + 1, event.key, lang) : typedRow(names, at, letters, lang);
        if (found >= 0) choose(found);
    });

    return {
        find(target) {
            const option = target instanceof Element ? target.closest('.fish-row') : null;
            return option ? shown.find((entry) => entry.option === option)?.member : undefined;
        },
        chosen: () => shown[at]?.member,
        isOpen: () => !pane.hidden,
        area: () => area,
        measure,
        enable() {
            button.hidden = false;
        }
    };
}
