// The list of fish (docs/design.md, "The list"): every fish swimming, for the keyboard, screen readers, and anyone who
// would rather read than chase a fish. The button under the count opens it; the fish chosen there stops and shows its
// card, as one looked at, and a mouse over a row looks at that row's fish. One Tab stop: the arrows, Home, End and a
// name's first letters move the choice; Escape closes the list. Each row is read aloud as one line (words.ts:
// spokenText), as docs/adr/0010-accessibility-and-motion.md asks, in the words it shows
// (docs/adr/0019-list-in-words.md). Its foot reports the fish chosen, once asked again, while the visitor's own fish
// swims. Built with textContent.
import type { Lang } from '../core/lang.ts';
import type { Box } from './card.ts';
import type { Member } from './cast.ts';
import type { ReportOutcome } from './data.ts';
import { facts, piece } from './facts.ts';
import { askText, reportText, spokenText } from './words.ts';

/** Letters typed less than this apart, in milliseconds, make one search. */
export const TYPED_WAIT = 700;
/** How far above the tank's floor the pane stops, in pixels. */
const ROOM_GAP = 12;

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

/** The list's parts in the page (index.html): the button, the pane, the list of rows in it, and its foot: the button
 * that reports, the question asked then with its two answers, and the line that says what became of the report. */
export interface ListParts {
    button: HTMLButtonElement;
    pane: HTMLElement;
    rows: HTMLElement;
    foot: HTMLElement;
    report: HTMLButtonElement;
    ask: HTMLElement;
    question: HTMLElement;
    yes: HTMLButtonElement;
    no: HTMLButtonElement;
    said: HTMLElement;
}

/** The list's parts under the words, or undefined when one is missing. */
export function listParts(words: HTMLElement): ListParts | undefined {
    const button = words.querySelector<HTMLButtonElement>('.intro-list');
    const pane = words.querySelector<HTMLElement>('.fish-list');
    const rows = pane?.querySelector<HTMLElement>('.fish-list-rows');
    const foot = pane?.querySelector<HTMLElement>('.fish-list-foot');
    const report = foot?.querySelector<HTMLButtonElement>('.report');
    const ask = foot?.querySelector<HTMLElement>('.report-ask');
    const question = ask?.querySelector<HTMLElement>('.report-question');
    const yes = ask?.querySelector<HTMLButtonElement>('.report-yes');
    const no = ask?.querySelector<HTMLButtonElement>('.report-no');
    const said = foot?.querySelector<HTMLElement>('.report-said');
    if (!button || !pane || !rows || !foot || !report || !ask || !question || !yes || !no || !said) return undefined;
    return { button, pane, rows, foot, report, ask, question, yes, no, said };
}

/** What the list asks of the page. */
interface ListHandlers {
    /** The fish swimming now. */
    cast(): readonly Member[];
    /** Looks at this fish, or at none (undefined). */
    look(member: Member | undefined): void;
    /** Reports this fish: what became of it. A fish reported is marked so (Member.reported). */
    report(member: Member): Promise<ReportOutcome>;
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
    /** The fish are in: the button shows, and the foot that reports while the visitor's own fish swims. */
    enable(reports: boolean): void;
}

export function createList(parts: ListParts, lang: Lang, to: ListHandlers): FishList {
    const { button, pane, rows, foot, report, ask, question, yes, no, said } = parts;
    let shown: { option: HTMLElement; member: Member }[] = [];
    // The chosen row, and the letters typed lately
    let at = -1;
    let typed = { letters: '', when: -Infinity };
    let area: Box | undefined;
    // Reports: whether the visitor may make them, and one on its way
    let canReport = false;
    let sending = false;

    // The pane hangs under the words (.intro), which sit in the tank: offsets from each. The tank hides what overflows
    // it, so the pane keeps within the room left there (--room in tank.css): its rows give way, its foot stays whole
    const measure = () => {
        const words = pane.offsetParent;
        const tank = words instanceof HTMLElement ? words.offsetParent : null;
        if (pane.hidden || !(words instanceof HTMLElement) || !(tank instanceof HTMLElement)) {
            area = undefined;
            return;
        }
        const room = tank.clientHeight - words.offsetTop - pane.offsetTop - ROOM_GAP;
        pane.style.setProperty('--room', `${room}px`);
        area = {
            left: words.offsetLeft,
            top: words.offsetTop,
            width: Math.max(words.offsetWidth, pane.offsetLeft + pane.offsetWidth),
            height: pane.offsetTop + pane.offsetHeight
        };
    };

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
    // Who swims now, their days counted to now
    const build = () => {
        const now = Date.now();
        shown = listOrder(to.cast()).map((member) => ({ option: row(member, now), member }));
        rows.replaceChildren(...shown.map(({ option }) => option));
    };
    // The foot: the button, or the question in its place. A change of the pane's height: measured again
    const asking = (on: boolean) => {
        if (ask.hidden === !on) return;
        ask.hidden = !on;
        report.hidden = on;
        measure();
    };
    // The button reports the fish chosen: never the visitor's own, nor one already reported. Off, it keeps its place
    // in the Tab order (aria-disabled) and asks nothing. A new choice drops the question, which named the fish chosen
    // before
    const toReport = () => {
        const member = shown[at]?.member;
        return member && !member.own && !member.reported ? member : undefined;
    };
    const follow = () => {
        report.setAttribute('aria-disabled', String(!toReport()));
        asking(false);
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
        follow();
    };
    // Built afresh on each opening
    const open = () => {
        build();
        pane.hidden = false;
        foot.hidden = !canReport;
        said.textContent = '';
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
    // Back from the question to the button that asked it
    const cancel = () => {
        asking(false);
        report.focus();
    };
    // Closed from inside: the focus goes back to the button that opened it
    const leave = () => {
        close();
        button.focus();
    };

    button.addEventListener('click', () => (pane.hidden ? open() : close()));
    // Escape closes it with the focus anywhere else too: on its button, on another control, or left on the page by a
    // click in the water; the focus stays where it is. Inside it, the rows and the foot take their own Escape. A card
    // the mouse brought takes it before all of them (tank.ts): the list closes on the next Escape
    window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || pane.hidden) return;
        event.preventDefault();
        close();
    });
    rows.addEventListener('click', (event) => {
        const index = shown.findIndex(({ option }) => option.contains(event.target as Node));
        if (index >= 0) choose(index);
    });
    // A report: asked again, naming the fish, then sent. The line about the last report is cleared first
    report.addEventListener('click', () => {
        const member = toReport();
        if (!member) return;
        said.textContent = '';
        question.textContent = askText(member.fish.name, lang);
        asking(true);
        yes.focus();
    });
    no.addEventListener('click', cancel);
    yes.addEventListener('click', async () => {
        const member = shown[at]?.member;
        if (!member || sending) return;
        // One at a time: the answer waits, said so, until this one is done
        sending = true;
        yes.setAttribute('aria-disabled', 'true');
        said.textContent = '';
        const outcome = await to.report(member).finally(() => {
            sending = false;
            yes.removeAttribute('aria-disabled');
        });
        // The visitor's own fish swims no more: they report no more, and the page says why (tank.ts)
        if (outcome === 'no-fish') {
            canReport = false;
            foot.hidden = true;
        }
        // Closed meanwhile: the rows are built again on opening
        if (pane.hidden) return;
        // The rows again, with their states, and the visitor's own fish as it now stands; the choice stays, and takes
        // the focus only from the list: a visitor who went elsewhere meanwhile stays there
        const chosen = shown[at]?.member;
        const inside = pane.contains(document.activeElement);
        build();
        measure();
        at = -1;
        const index = shown.findIndex((entry) => entry.member === chosen);
        choose(Math.max(0, index), inside);
        // Said once the focus has moved, which could cut it short; for "no-fish", the line under the count says why
        if (outcome === 'no-fish') return;
        said.textContent = reportText(outcome, member.fish.name, lang);
        measure();
    });
    // Escape drops the question, else closes the list
    foot.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        if (ask.hidden) leave();
        else cancel();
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
            if (event.defaultPrevented) return;
            event.preventDefault();
            leave();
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
        enable(reports) {
            button.hidden = false;
            canReport = reports;
        }
    };
}
