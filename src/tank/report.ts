// Reporting a fish, at the foot of the list of fish (docs/design.md, "The list"): while the visitor's own fish swims,
// Report reports the fish chosen in the list, once asked again with its name; one report at a time, and a line says
// what became of it. Built with textContent.
import type { Lang } from '../core/lang.ts';
import type { Member } from './cast.ts';
import type { ReportOutcome } from './data.ts';
import { askText, reportText } from './words.ts';

/** The foot's parts in the page (index.html): the button that reports, the question asked then with its two answers,
 * and the line that says what became of the report. */
export interface ReportParts {
    foot: HTMLElement;
    report: HTMLButtonElement;
    ask: HTMLElement;
    question: HTMLElement;
    yes: HTMLButtonElement;
    no: HTMLButtonElement;
    said: HTMLElement;
}

/** The parts in this foot, or undefined when one is missing. */
export function reportParts(foot: HTMLElement): ReportParts | undefined {
    const report = foot.querySelector<HTMLButtonElement>('.report');
    const ask = foot.querySelector<HTMLElement>('.report-ask');
    const question = ask?.querySelector<HTMLElement>('.report-question');
    const yes = ask?.querySelector<HTMLButtonElement>('.report-yes');
    const no = ask?.querySelector<HTMLButtonElement>('.report-no');
    const said = foot.querySelector<HTMLElement>('.report-said');
    if (!report || !ask || !question || !yes || !no || !said) return undefined;
    return { foot, report, ask, question, yes, no, said };
}

/** What the foot asks of the list. */
interface ReportHandlers {
    /** The fish chosen in the list. */
    chosen(): Member | undefined;
    /** Reports this fish: what became of it. A fish reported is marked so (Member.reported). */
    send(member: Member): Promise<ReportOutcome>;
    /** The foot changed height: the list is measured again. */
    measure(): void;
    /** A report came back: the rows say what it changed, the choice kept. False when the list closed meanwhile. */
    refresh(): boolean;
    /** Escape with no question asked: the list closes, the focus back on its button. */
    leave(): void;
}

export interface Reporting {
    /** The list opens: the foot shows while the visitor may report, without the line about the last report. */
    open(): void;
    /** A new choice: Report says whether it reports that fish, and the question, which named the fish chosen
     * before, goes. */
    follow(): void;
    /** Whether the visitor may report: the fish are in, and their own swims. */
    enable(reports: boolean): void;
}

export function createReporting(parts: ReportParts, lang: Lang, to: ReportHandlers): Reporting {
    const { foot, report, ask, question, yes, no, said } = parts;
    // Whether the visitor may report, and one on its way
    let canReport = false;
    let sending = false;

    // The foot: the button, or the question in its place. A change of the pane's height: measured again
    const asking = (on: boolean) => {
        if (ask.hidden === !on) return;
        ask.hidden = !on;
        report.hidden = on;
        to.measure();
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
        // The visitor's own fish swims no more: they report no more, and the page says why (tank.ts)
        if (outcome === 'no-fish') {
            canReport = false;
            foot.hidden = true;
        }
        if (!to.refresh()) return;
        // Said once the focus has moved, which could cut it short; for "no-fish", the line under the count says why
        if (outcome === 'no-fish') return;
        said.textContent = reportText(outcome, member.fish.name, lang);
        to.measure();
    });
    // Escape drops the question, else closes the list
    foot.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        if (ask.hidden) to.leave();
        else cancel();
    });

    return {
        open() {
            foot.hidden = !canReport;
            said.textContent = '';
        },
        follow() {
            report.setAttribute('aria-disabled', String(!toReport()));
            asking(false);
        },
        enable(reports) {
            canReport = reports;
        }
    };
}
