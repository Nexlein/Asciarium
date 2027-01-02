// Reporting a fish, at the foot of the list of fish (docs/design/card-and-list.md, "The list"): while the visitor's own fish swims,
// Report reports the fish chosen in the list, once asked again with its name; one report at a time, and a line says
// what became of it. Built with textContent.
import type { Lang } from '../../core/lang.ts';
import type { Member } from '../world/school/cast.ts';
import type { ReportResult } from '../client/client.ts';
import { busyWhile, isFreeEscape } from '../panes/pane.ts';
import { partsIn } from '../../ui/parts.ts';
import { askText, reportText } from '../words.ts';

/** The foot's parts in the list's pane (index.html), or undefined when one is missing: the pane, marked while it asks,
 * the foot, the button that reports, the question asked then with its two answers, and the line that says what became
 * of the report. */
export function reportParts(pane: HTMLElement) {
    const found = partsIn(pane, {
        foot: ['.fish-list-foot', HTMLElement],
        report: ['.report', HTMLButtonElement],
        ask: ['.report-ask', HTMLElement],
        question: ['.report-question', HTMLElement],
        yes: ['.report-yes', HTMLButtonElement],
        no: ['.report-no', HTMLButtonElement],
        said: ['.report-said', HTMLElement]
    });
    return found && { pane, ...found };
}

export type ReportParts = NonNullable<ReturnType<typeof reportParts>>;

/** What the foot asks of the list. */
interface ReportHandlers {
    /** The fish chosen in the list. */
    chosen(): Member | undefined;
    /** Reports this fish: what became of it. A fish reported is marked so (Member.reported). */
    send(member: Member): Promise<ReportResult>;
    /** A report came back: the rows say what it changed, the choice kept. False when the list closed meanwhile. */
    refresh(): boolean;
}

export interface Reporting {
    /** The list opens: the foot without the line about the last report. */
    open(): void;
    /** A new choice, or the rows built again: Report says whether it reports the fish chosen, and a question that named
     * another goes. */
    follow(): void;
    /** Whether the question about the fish chosen waits for its answer. */
    asks(): boolean;
    /** Whether the visitor may report: the fish are in, and their own swims. Report shows or goes at once, the
     * question and the line about the last report with it; the foot stays, for the download. */
    enable(reports: boolean): void;
}

export function createReporting(parts: ReportParts, lang: Lang, to: ReportHandlers): Reporting {
    const { pane, foot, report, ask, question, yes, no, said } = parts;
    // Whether the visitor may report
    let allowed = false;
    // The fish the question names, until it is answered
    let asked: Member | undefined;

    // The foot: the button, or the question in its place; the pane measures its new height itself (pane.ts). The pane
    // is marked while it asks (data-asking): the search gives the question its room (src/styles/tank/panes.css), with
    // no :has()
    const asking = (on: boolean) => {
        if (ask.hidden === !on) return;
        ask.hidden = !on;
        report.hidden = on || !allowed;
        pane.toggleAttribute('data-asking', on);
    };
    // The button reports the fish chosen: never the visitor's own, nor one already reported. Off, it keeps its place
    // in the Tab order (aria-disabled) and asks nothing
    const toReport = () => {
        const member = to.chosen();
        return member && !member.own && !member.reported ? member : undefined;
    };
    const asks = () => !!asked && asked === to.chosen();
    // Back from the question to the button that asked it
    const cancel = () => {
        asked = undefined;
        asking(false);
        report.focus();
    };

    // A report: asked again, naming the fish, then sent. The line about the last report is cleared first
    report.addEventListener('click', () => {
        const member = toReport();
        if (!member) return;
        said.textContent = '';
        question.textContent = askText(member.fish, lang);
        asked = member;
        asking(true);
        yes.focus();
    });
    no.addEventListener('click', cancel);
    yes.addEventListener('click', async () => {
        const member = to.chosen();
        if (!member) return;
        // One at a time: the answer waits, said so, until this one is done (busyWhile)
        const sent = busyWhile(yes, () => {
            said.textContent = '';
            return to.send(member);
        });
        if (!sent) return;
        const outcome = await sent;
        // Answered; another fish's question, asked meanwhile, stays
        if (asked === member) asked = undefined;
        // For "no-fish", the visitor's own fish swims no more: the page took the foot away already (enableOwn, own.ts)
        if (!to.refresh()) return;
        // Said once the focus has moved, which could cut it short; for "no-fish", the line under the count says why
        if (outcome === 'no-fish') return;
        said.textContent = reportText(outcome, member.fish.name, lang);
    });
    // Escape drops the question; with none asked, it closes the list, the focus back on its button (pane.ts)
    foot.addEventListener('keydown', (event) => {
        if (ask.hidden || !isFreeEscape(event)) return;
        event.preventDefault();
        cancel();
    });

    return {
        open() {
            said.textContent = '';
            asked = undefined;
        },
        follow() {
            report.setAttribute('aria-disabled', String(!toReport()));
            if (!asks()) asking(false);
        },
        asks,
        enable(reports) {
            allowed = reports;
            report.hidden = !reports || !ask.hidden;
            if (reports) return;
            asking(false);
            said.textContent = '';
        }
    };
}
