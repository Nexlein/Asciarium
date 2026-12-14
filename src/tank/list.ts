// The list of fish (docs/design.md, "The list"): every fish swimming, for the keyboard, screen readers, and anyone who
// would rather read than chase a fish. The button beside the count opens it; the fish chosen there brakes, floats and
// shows its card, as one looked at, and a mouse over a row looks at that row's fish. One Tab stop: the arrows, Home,
// End and a name's first letters move the choice; Escape closes the list. Each row is read aloud as one line (words.ts:
// spokenText), as docs/adr/0010-accessibility-and-motion.md asks, in the words it shows
// (docs/adr/0019-list-in-words.md). Under the rows, the links of the fish chosen (links.ts); its foot downloads that
// fish's picture (download.ts) and reports it (report.ts). Built with textContent.
import type { Lang } from '../core/lang.ts';
import type { Member } from './cast.ts';
import type { ReportResult } from './data.ts';
import { downloadFish } from './download.ts';
import { facts, piece } from './facts.ts';
import { linkList } from './links.ts';
import { createPane } from './pane.ts';
import { showIcon } from './pill.ts';
import { DOWNLOAD } from './pixel-art/icons.ts';
import { copier } from './fish-link.ts';
import { createReporting, reportParts } from './report.ts';
import type { ReportParts } from './report.ts';
import { linksOfText, spokenText } from './words.ts';

/** Letters typed less than this apart, in milliseconds, make one search. */
export const TYPED_WAIT = 700;

/** These pieces with a space between each, as markup written by hand has: never seen, since grid and flex items drop
 * it, but the row's text keeps its words apart for whatever reads it whole, a copy or a label-in-name check. */
function spaced(pieces: readonly HTMLElement[]): (HTMLElement | string)[] {
    return pieces.flatMap((part, at) => (at === 0 ? [part] : [' ', part]));
}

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

/** The list's parts in the page (index.html): the button, the pane, the list of rows in it, the place for the links of
 * the fish chosen, and its foot, which downloads the picture of the fish chosen, copies its link and reports it. */
export interface ListParts {
    button: HTMLButtonElement;
    pane: HTMLElement;
    rows: HTMLElement;
    links: HTMLElement;
    download: HTMLButtonElement;
    /** Download's icon, filled here. */
    downloadIcon: HTMLElement;
    copy: HTMLButtonElement;
    /** Copy's icon, filled here, and the line that says what became of a copy. */
    copyIcon: HTMLElement;
    copied: HTMLElement;
    foot: ReportParts;
}

/** The list's parts under the words, or undefined when one is missing. */
export function listParts(words: HTMLElement): ListParts | undefined {
    const button = words.querySelector<HTMLButtonElement>('.intro-list');
    const pane = words.querySelector<HTMLElement>('.fish-list');
    const rows = pane?.querySelector<HTMLElement>('.fish-list-rows');
    const links = pane?.querySelector<HTMLElement>('.fish-list-links');
    const foot = pane?.querySelector<HTMLElement>('.fish-list-foot');
    const download = foot?.querySelector<HTMLButtonElement>('.fish-download');
    const downloadIcon = download?.querySelector<HTMLElement>('.pill-icon');
    const copy = foot?.querySelector<HTMLButtonElement>('.fish-copy');
    const copyIcon = copy?.querySelector<HTMLElement>('.pill-icon');
    const copied = foot?.querySelector<HTMLElement>('.fish-copied');
    const footParts = foot && reportParts(foot);
    if (
        !button ||
        !pane ||
        !rows ||
        !links ||
        !download ||
        !downloadIcon ||
        !copy ||
        !copyIcon ||
        !copied ||
        !footParts
    )
        return undefined;
    return { button, pane, rows, links, download, downloadIcon, copy, copyIcon, copied, foot: footParts };
}

/** What the list asks of the page. */
interface ListHandlers {
    /** The fish swimming now. */
    cast(): readonly Member[];
    /** Looks at this fish, or at none (undefined). */
    look(member: Member | undefined): void;
    /** The fish the list opens on, if any swims: the one the page's link names, while it is held for the visitor.
     * Otherwise the first row. */
    linked(): Member | undefined;
    /** Reports this fish: what became of it. A fish reported is marked so (Member.reported). */
    report(member: Member): Promise<ReportResult>;
}

/** The list of fish, as the page drives it: its rows and its foot, in a pane it owns (pane.ts). Not a Pane itself:
 * `shownPane()` gives the pane open. */
export interface ListPane {
    /** The fish this element's row shows, if any. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish chosen in the list, while it is open. */
    chosen(): Member | undefined;
    /** Whether the list is open. */
    isOpen(): boolean;
    /** The fish are in: the button shows, and Report in the foot while the visitor's own fish swims. */
    enable(reports: boolean): void;
    /** The fish swimming changed while it is open: the rows again, the choice and the focus kept. */
    refresh(): void;
}

export function createList(parts: ListParts, lang: Lang, to: ListHandlers): ListPane {
    const { button, pane, rows, links, download, downloadIcon, copy, copyIcon, copied } = parts;
    let shown: { option: HTMLElement; member: Member }[] = [];
    // The chosen row, and the letters typed lately
    let at = -1;
    let typed = { letters: '', when: -Infinity };
    /** Where the focus was when the last report was sent. */
    let sentFrom: Element | null = null;

    // A row: the fish, its name and number, its date and days in words, its marks and states; read aloud as one line
    const row = (member: Member, now: number) => {
        const option = document.createElement('li');
        option.className = 'fish-row';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.setAttribute('aria-label', spokenText(member, now, lang));
        option.tabIndex = -1;
        const { line, name, number, date, days, marks } = facts(member, now, lang, 'fish-row', 'long');
        // The fish drawn in characters is a picture, not words: the row's text is the words it is read with
        line.setAttribute('aria-hidden', 'true');
        const meta = piece('fish-row-meta');
        meta.append(...spaced([date, days, ...marks]));
        option.append(...spaced([line, name, number, meta]));
        return option;
    };
    // The links of the fish chosen, named after it; none, and the place goes
    const showLinks = (member: Member | undefined) => {
        const list = member && linkList(member.fish.links, lang, true);
        if (list) list.setAttribute('aria-label', linksOfText(member.fish.name, lang));
        links.replaceChildren(...(list ? [list] : []));
        links.hidden = !list;
    };
    // Who swims now, their days counted to now
    const build = () => {
        const now = Date.now();
        shown = listOrder(to.cast()).map((member) => ({ option: row(member, now), member }));
        rows.replaceChildren(...shown.map(({ option }) => option));
    };
    // The choice follows the focus, and the eye the choice. `focus` false: the choice moves, the focus stays put
    const choose = (index: number, focus = true) => {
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
        if (focus) next.option.focus();
        to.look(next.member);
        showLinks(next.member);
        reporting.follow();
    };
    // Download and Copy link are off with no fish chosen: the last one gone while the list was open
    const offer = () => {
        for (const action of [download, copy]) action.setAttribute('aria-disabled', String(!shown[at]));
    };
    // Built afresh on each opening, within the room under the words (pane.ts): its rows give way, its foot stays whole
    const glass = createPane(button, pane, {
        opening() {
            build();
            reporting.open();
        },
        opened() {
            at = -1;
            const linked = to.linked();
            choose(
                Math.max(
                    0,
                    shown.findIndex(({ member }) => member === linked)
                )
            );
            offer();
        },
        closed() {
            shown = [];
            at = -1;
            rows.replaceChildren();
            showLinks(undefined);
            to.look(undefined);
        }
    });
    // A report came back: the rows again, with their states, and the visitor's own fish as it now stands; the choice
    // stays, and takes the focus from the list, or from where it was when the report was sent (Safari, and Firefox on
    // a Mac, focus no button a click presses: it was on the page): a visitor who put it elsewhere meanwhile keeps it
    // there. Closed meanwhile: the rows are built again on opening
    const refresh = () => {
        if (pane.hidden) return false;
        const chosen = shown[at]?.member;
        const focused = document.activeElement;
        const inside = pane.contains(focused) || focused === sentFrom;
        build();
        at = -1;
        const index = shown.findIndex((entry) => entry.member === chosen);
        choose(Math.max(0, index), inside);
        offer();
        return true;
    };
    const reporting = createReporting(parts.foot, lang, {
        chosen: () => shown[at]?.member,
        send: (member) => {
            sentFrom = document.activeElement;
            return to.report(member);
        },
        refresh
    });

    showIcon(downloadIcon, DOWNLOAD);
    download.addEventListener('click', () => {
        const member = shown[at]?.member;
        if (member) void downloadFish(member, lang);
    });
    const copyLink = copier(copyIcon, lang, (said) => {
        copied.textContent = said;
    });
    copy.addEventListener('click', () => {
        const member = shown[at]?.member;
        if (member) copyLink(member.fish.number);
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
        isOpen: () => glass.isOpen(),
        enable(reports) {
            button.hidden = false;
            reporting.enable(reports);
        },
        refresh
    };
}
