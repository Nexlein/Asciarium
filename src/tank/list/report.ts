// Reporting a fish, at the foot of the list of fish (docs/design.md, "The list"): while the visitor's own fish swims,
// Report reports the fish chosen in the list, once asked again with its name; one report at a time, and a line says
// what became of it. Built with textContent.
import type { Lang } from '../../core/lang.ts';
import type { Member } from '../world/cast.ts';
import type { ReportResult } from '../client.ts';
import { askText, reportText } from '../words.ts';

/** The foot's parts in the list's pane (index.html): the pane, marked while it asks, the foot, the button that
 * reports, the question asked then with its two answers, and the line that says what became of the report. */
export interface ReportParts {
    pane: HTMLElement;
    foot: HTMLElement;
    report: HTMLButtonElement;
    ask: HTMLElement;
    question: HTMLElement;
    yes: HTMLButtonElement;
    no: HTMLButtonElement;
    said: HTMLElement;
}

/** The foot's parts in the list's pane, or undefined when one is missing. */
export function reportParts(pane: HTMLElement): ReportParts | undefined {
    const foot = pane.querySelector<HTMLElement>('.fish-list-foot');
    const report = foot?.querySelector<HTMLButtonElement>('.report');
    const ask = foot?.querySelector<HTMLElement>('.report-ask');
    const question = ask?.querySelector<HTMLElement>('.report-question');
    const yes = ask?.querySelector<HTMLButtonElement>('.report-yes');
    const no = ask?.querySelector<HTMLButtonElement>('.report-no');
    const said = foot?.querySelector<HTMLElement>('.report-said');
    if (!foot || !report || !ask || !question || !yes || !no || !said) return undefined;
    return { pane, foot, report, ask, question, yes, no, said };
}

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
    /** A new choice: Report says whether it reports that fish, and the question, which named the fish chosen
     * before, goes. */
    follow(): void;
    /** Whether the visitor may report: the fish are in, and their own swims. Report shows or goes at once, the
     * question and the line about the last report with it; the foot stays, for the download. */
    enable(reports: boolean): void;
}

export function createReporting(parts: ReportParts, lang: Lang, to: ReportHandlers): Reporting {
    const { pane, foot, report, ask, question, yes, no, said } = parts;
    // A report on its way; whether the visitor may report
    let sending = false;
    let allowed = false;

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
    // Back from the question to the button that asked it
    const cancel = () => {
        asking(false);
        report.focus();
    };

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
        const member = to.chosen();
        if (!member || sending) return;
        // One at a time: the answer waits, said so, until this one is done
        sending = true;
        yes.setAttribute('aria-disabled', 'true');
        said.textContent = '';
        const outcome = await to.send(member).finally(() => {
            sending = false;
            yes.removeAttribute('aria-disabled');
        });
        // For "no-fish", the visitor's own fish swims no more: the page took the foot away already (enableOwn, own.ts)
        if (!to.refresh()) return;
        // Said once the focus has moved, which could cut it short; for "no-fish", the line under the count says why
        if (outcome === 'no-fish') return;
        said.textContent = reportText(outcome, member.fish.name, lang);
    });
    // Escape drops the question; with none asked, it closes the list, the focus back on its button (pane.ts)
    foot.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || ask.hidden) return;
        event.preventDefault();
        cancel();
    });

    return {
        open() {
            said.textContent = '';
        },
        follow() {
            report.setAttribute('aria-disabled', String(!toReport()));
            asking(false);
        },
        enable(reports) {
            allowed = reports;
            report.hidden = !reports || !ask.hidden;
            if (reports) return;
            asking(false);
            said.textContent = '';
        }
    };
}
