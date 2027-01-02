// The list of fish (docs/design/card-and-list.md, "The list"): every fish swimming, for the keyboard, screen readers,
// and anyone who would rather read than chase a fish (docs/adr/0010-accessibility-and-motion.md). One Tab stop; each
// row read aloud as one line, in the words it shows (words.ts: spokenText, docs/adr/0019-list-in-words.md). Over the
// rows, a search for a fish by its link (search.ts); under them, the links of the fish chosen (link-rows.ts); its foot
// takes that fish away (take-away.ts), copies its link (fish-link.ts) and reports it (report.ts). Built with
// textContent.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { LOCALES } from '../../core/lang.ts';
import type { Member } from '../world/school/cast.ts';
import type { ReportResult } from '../client/client.ts';
import { rowPieces } from '../card/facts.ts';
import { linkList } from '../card/link-rows.ts';
import { isBusy } from '../panes/pane.ts';
import type { Panes } from '../panes/pane.ts';
import { linkCopier } from '../share/fish-link.ts';
import { briefly } from '../share/outcome.ts';
import { offerToTake } from '../share/take-away.ts';
import { partsIn } from '../../ui/parts.ts';
import { createReporting, reportParts } from './report.ts';
import { createSearch, searchParts } from './search.ts';
import type { SearchHandlers } from './search.ts';
import { linksOfText, spokenText } from '../words.ts';

/** Letters typed less than this apart, in milliseconds, make one search. */
export const TYPED_WAIT = 700;

/** The list's order: the visitor's fish first, then the newest first. */
export function listOrder(cast: readonly Member[]): Member[] {
    return cast.toSorted((a, b) => Number(b.own) - Number(a.own) || b.fish.number - a.fish.number);
}

/** The row these typed letters lead to: the first whose name starts with them, from row `from` on and round again,
 * accents and case aside. -1 when no name does. */
export function typedRow(names: readonly string[], from: number, typed: string, lang: Lang): number {
    const collator = new Intl.Collator(LOCALES[lang], { sensitivity: 'base' });
    for (let step = 0; step < names.length; step += 1) {
        const at = (from + step) % names.length;
        if (collator.compare(names[at]?.slice(0, typed.length) ?? '', typed) === 0) return at;
    }
    return -1;
}

/** The list's parts under the words (index.html), or undefined when one is missing: the button, the pane, the search
 * over the rows, the list of rows, the place for the links of the fish chosen, and its foot, which takes the
 * fish chosen away, copies its link and reports it. */
export function listParts(words: HTMLElement) {
    const found = partsIn(words, {
        button: ['.intro-list', HTMLButtonElement],
        pane: ['.fish-list', HTMLElement],
        rows: ['.fish-list-rows', HTMLElement],
        links: ['.fish-list-links', HTMLElement],
        download: ['.fish-download', HTMLButtonElement],
        /** Download's icon, filled here. */
        downloadIcon: ['.fish-download .pill-icon', HTMLElement],
        copy: ['.fish-copy', HTMLButtonElement],
        /** Copy link's icon, filled here. */
        copyIcon: ['.fish-copy .pill-icon', HTMLElement],
        /** The line that says what became of a copy, to screen readers. */
        copied: ['.fish-copied', HTMLElement]
    });
    const search = found && searchParts(found.pane);
    const foot = found && reportParts(found.pane);
    return found && search && foot ? { ...found, search, foot } : undefined;
}

type ListParts = NonNullable<ReturnType<typeof listParts>>;

/** What the list asks of the page. */
interface ListHandlers {
    /** The fish swimming now. */
    cast(): readonly Member[];
    /** Looks at this fish, or at none (undefined). */
    look(member: Member | undefined): void;
    /** The fish the list opens on, if any swims: the one the page's link names, while it is held for the visitor.
     * Otherwise the first row. */
    linked(): Member | undefined;
    /** What this fish is up to, in words. */
    doing(member: Member): string;
    /** Reports this fish: what became of it. A fish reported is marked so (Member.reported). */
    report(member: Member): Promise<ReportResult>;
    /** The swimming fish with a link (search.ts). */
    find: SearchHandlers['find'];
    /** Whether the visitor reported this fish on this visit (search.ts). */
    reported: SearchHandlers['reported'];
    /** Brings a fish found by its link into the tank, once the list closed, for the visitor to see it come. */
    bring(fish: Fish): void;
}

/** The list of fish, as the page drives it: its rows and its foot, in a pane of `panes` it owns (pane.ts). Not a Pane
 * itself: `panes.shown()` gives the pane open. */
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

export function createList(parts: ListParts, lang: Lang, panes: Panes, to: ListHandlers): ListPane {
    const { button, pane, rows, links, download, downloadIcon, copy, copyIcon, copied } = parts;
    let shown: { option: HTMLElement; member: Member }[] = [];
    // The chosen row, and the letters typed lately
    let at = -1;
    let typed = { letters: '', when: -Infinity };
    /** Where the focus was when the last report was sent. */
    let sentFrom: Element | null = null;

    const label = ({ option, member }: (typeof shown)[number], doing = '') =>
        option.setAttribute('aria-label', spokenText(member, Date.now(), lang, doing));
    // A row: the fish, its name and number, its date and days in words, its marks and states; read aloud as one line
    const row = (member: Member, now: number) => {
        const option = document.createElement('li');
        option.className = 'fish-row';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        label({ option, member });
        option.tabIndex = -1;
        option.append(...rowPieces(member, now, lang));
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
        // Its menu would take the fish chosen before
        if (last && last !== next) formats?.hidePopover();
        if (last) {
            last.option.setAttribute('aria-selected', 'false');
            last.option.tabIndex = -1;
            label(last);
        }
        at = index;
        next.option.setAttribute('aria-selected', 'true');
        next.option.tabIndex = 0;
        to.look(next.member);
        // Its card, hidden from screen readers, says what it is up to: its row tells it to them
        label(next, to.doing(next.member));
        showLinks(next.member);
        reporting.follow();
        // Focused once the links and the foot are in place: they shrink the rows, which could hide a row focused before
        if (focus) next.option.focus();
    };
    // Download and Copy link are off with no fish chosen: the last one gone while the list was open. One at work is off
    // till it is done (busyWhile)
    const offer = () => {
        for (const action of [download, copy])
            if (!isBusy(action)) action.setAttribute('aria-disabled', String(!shown[at]));
    };
    // Built afresh on each opening, within the room under the words (pane.ts): its rows give way, its foot stays whole
    const glass = panes.add(button, pane, {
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
            formats?.hidePopover();
            shown = [];
            at = -1;
            rows.replaceChildren();
            showLinks(undefined);
            search.reset();
            to.look(undefined);
        }
    });
    // A fish found and chosen: the list closes, the focus back on its button, so the visitor sees the fish come
    const search = createSearch(parts.search, lang, {
        find: (asked) => to.find(asked),
        cast: () => to.cast(),
        reported: (id) => to.reported(id),
        bring(fish) {
            glass.leave();
            to.bring(fish);
        }
    });
    // A report came back: the rows again, with their states, and the visitor's own fish as it now stands; the choice
    // stays, and takes the focus from the rows, the links and the report's buttons, or from where it was when the
    // report was sent (Safari, and Firefox on a Mac, focus no button a click presses: it was on the page): a visitor
    // who put it elsewhere meanwhile keeps it there. Closed meanwhile: the rows are built again on opening
    const chosen = () => shown[at]?.member;
    const refresh = () => {
        if (pane.hidden) return false;
        const was = chosen();
        const focused = document.activeElement;
        const inside = pane.contains(focused) || focused === sentFrom;
        // Not from a search being typed, which the choice is nothing to; nor from Download, Copy link and a question
        // asked since, unless the fish they act on left: they would act on another, unsaid. Asked before the rows are
        // built again: the question is about the fish chosen, and none is meanwhile
        const acts =
            focused === download ||
            formats?.contains(focused) ||
            focused === copy ||
            (reporting.asks() && parts.foot.ask.contains(focused));
        build();
        at = -1;
        const index = shown.findIndex((entry) => entry.member === was);
        const stays = parts.search.form.contains(focused) || (index >= 0 && acts);
        if (index < 0) formats?.hidePopover();
        choose(Math.max(0, index), inside && !stays);
        offer();
        return true;
    };
    const reporting = createReporting(parts.foot, lang, {
        chosen,
        send: (member) => {
            sentFrom = document.activeElement;
            return to.report(member);
        },
        refresh
    });

    const say = briefly<string>((said = '') => {
        copied.textContent = said;
    });
    const formats = offerToTake({ button: download, icon: downloadIcon, lang, fish: () => chosen()?.fish, say });
    const copyLink = linkCopier(copyIcon, lang, say);
    copy.addEventListener('click', () => {
        const member = chosen();
        if (member) void copyLink(member.fish.number);
    });

    rows.addEventListener('click', ({ target }) => {
        if (!(target instanceof Node)) return;
        const index = shown.findIndex(({ option }) => option.contains(target));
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
        chosen,
        isOpen: () => glass.isOpen(),
        enable(reports) {
            button.hidden = false;
            reporting.enable(reports);
        },
        refresh
    };
}
