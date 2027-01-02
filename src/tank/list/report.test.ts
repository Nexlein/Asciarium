// Reporting a fish from the list's foot (src/tank/list/report.ts), on a made-up foot: Report asks again, then sends the
// fish chosen, one report at a time, and a line says what became of it; Report goes once the visitor's own fish swims
// no more, and the foot stays, for the download. The browser tests (e2e/tank-report.spec.ts) run it in the page, with
// the keyboard.
import { describe, expect, it } from 'vitest';
import { member, numbered } from '../../../tests/fixtures.ts';
import type { Member } from '../world/school/cast.ts';
import type { ReportResult } from '../client/client.ts';
import { createReporting } from './report.ts';
import type { ReportParts } from './report.ts';

/** The name of the part that has the focus. */
let focused: string | undefined;

/** What the foot's code touches of an element, by its name in ReportParts. */
class Part extends EventTarget {
    readonly name: string;
    hidden = false;
    textContent = '';
    readonly attributes = new Map<string, string>();
    constructor(name: string) {
        super();
        this.name = name;
    }
    setAttribute(name: string, value: string) {
        this.attributes.set(name, value);
    }
    toggleAttribute(name: string, on: boolean) {
        if (on) this.attributes.set(name, '');
        else this.attributes.delete(name);
    }
    removeAttribute(name: string) {
        this.attributes.delete(name);
    }
    focus() {
        focused = this.name;
    }
}

/** Nemo, the visitor's own fish or another's, reported already or not. */
const nemo = (own = false, reported = false) => member({ ...numbered(1), name: 'Nemo' }, { own, reported });

/** The list open on `chosen`, or closed by the time a report comes back, each report answered `outcome`: the foot,
 * and what the list was asked. */
function start(first: Member, outcome: ReportResult = 'reported', open = true) {
    let chosen = first;
    const parts = {
        pane: new Part('pane'),
        foot: new Part('foot'),
        report: new Part('report'),
        ask: new Part('ask'),
        question: new Part('question'),
        yes: new Part('yes'),
        no: new Part('no'),
        said: new Part('said')
    };
    parts.ask.hidden = true;
    const asked = { sent: [] as Member[] };
    const reporting = createReporting(parts as unknown as ReportParts, 'en', {
        chosen: () => chosen,
        send: async (reported) => {
            asked.sent.push(reported);
            // As the page does: "no-fish" comes once it has taken the foot away (own.ts)
            if (outcome === 'no-fish') reporting.enable(false);
            return outcome;
        },
        refresh() {
            // As the list does: the rows built again, the choice kept
            if (open) reporting.follow();
            return open;
        }
    });
    /** Another fish chosen in the list. */
    const choose = (next: Member) => {
        chosen = next;
        reporting.follow();
    };
    reporting.enable(true);
    reporting.open();
    reporting.follow();
    return { ...parts, reporting, asked, choose };
}

const click = (part: Part) => part.dispatchEvent(new Event('click'));
/** Escape pressed in this part: whether it was taken there. */
const escape = (part: Part) =>
    !part.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
/** Lets a report come back. */
const answered = () => new Promise((done) => setTimeout(done));

describe('reporting a fish', () => {
    it('asks again, naming the fish, then sends it and says what became of it', async () => {
        const foot = start(nemo());
        expect(foot.report.attributes.get('aria-disabled')).toBe('false');
        click(foot.report);
        expect(foot.question.textContent).toBe('Report Nemo? Enough reports hide a fish until it is checked.');
        expect([foot.ask.hidden, foot.report.hidden]).toEqual([false, true]);
        expect(focused).toBe('yes');
        click(foot.yes);
        await answered();
        expect(foot.asked.sent).toEqual([nemo()]);
        expect(foot.said.textContent).toBe('Thank you. Nemo has been reported.');
    });

    it.each([
        ["the visitor's own fish", nemo(true)],
        ['a fish reported already', nemo(false, true)]
    ])('asks nothing for %s: Report stays, off', (_, fish) => {
        const foot = start(fish);
        expect(foot.report.attributes.get('aria-disabled')).toBe('true');
        click(foot.report);
        expect([foot.ask.hidden, foot.report.hidden]).toEqual([true, false]);
    });

    it('sends one report at a time', async () => {
        const foot = start(nemo());
        click(foot.report);
        click(foot.yes);
        expect(foot.yes.attributes.get('aria-disabled')).toBe('true');
        click(foot.yes);
        await answered();
        expect(foot.asked.sent).toHaveLength(1);
        expect(foot.yes.attributes.has('aria-disabled')).toBe(false);
    });

    it("goes once the visitor's own fish swims no more, also when the list opens again, and says nothing", async () => {
        const foot = start(nemo(), 'no-fish');
        click(foot.report);
        click(foot.yes);
        await answered();
        expect([foot.report.hidden, foot.ask.hidden, foot.foot.hidden]).toEqual([true, true, false]);
        expect(foot.said.textContent).toBe('');
        foot.reporting.open();
        foot.reporting.follow();
        expect([foot.report.hidden, foot.ask.hidden]).toEqual([true, true]);
    });

    it('takes the question and the last report away with it', async () => {
        const foot = start(nemo());
        click(foot.report);
        click(foot.yes);
        await answered();
        expect(foot.said.textContent).not.toBe('');
        click(foot.report);
        foot.reporting.enable(false);
        expect([foot.report.hidden, foot.ask.hidden, foot.said.textContent]).toEqual([true, true, '']);
    });

    it('shows at once once the visitor may report, the list open already: their fish came meanwhile', () => {
        const foot = start(nemo());
        foot.reporting.enable(false);
        expect(foot.report.hidden).toBe(true);
        foot.reporting.enable(true);
        expect(foot.report.hidden).toBe(false);
    });

    it('says nothing when the list closed while the report was out', async () => {
        const foot = start(nemo(), 'reported', false);
        click(foot.report);
        click(foot.yes);
        await answered();
        expect(foot.said.textContent).toBe('');
    });

    it("keeps another fish's question, asked while the report was out; a new choice drops it", async () => {
        const ada = member({ ...numbered(2), name: 'Ada' });
        const foot = start(nemo());
        click(foot.report);
        click(foot.yes);
        foot.choose(ada);
        expect(foot.ask.hidden).toBe(true);
        click(foot.report);
        await answered();
        expect(foot.said.textContent).toBe('Thank you. Nemo has been reported.');
        expect([foot.ask.hidden, foot.reporting.asks()]).toEqual([false, true]);
        expect(foot.question.textContent).toMatch(/^Report Ada\?/);
        foot.choose(nemo());
        expect([foot.ask.hidden, foot.reporting.asks()]).toEqual([true, false]);
    });

    it('asks nothing when the list opens again', () => {
        const foot = start(nemo());
        click(foot.report);
        foot.reporting.open();
        foot.reporting.follow();
        expect([foot.ask.hidden, foot.report.hidden]).toEqual([true, false]);
    });

    it('marks the pane while it asks, so the search gives the question its room, also when Report goes', () => {
        const foot = start(nemo());
        const asks = () => foot.pane.attributes.has('data-asking');
        click(foot.report);
        expect(asks()).toBe(true);
        click(foot.no);
        expect(asks()).toBe(false);
        click(foot.report);
        foot.reporting.enable(false);
        expect(asks()).toBe(false);
    });

    it('drops the question on Escape, back on Report; with no question asked, leaves Escape to the list', () => {
        const foot = start(nemo());
        click(foot.report);
        expect(escape(foot.foot)).toBe(true);
        expect([foot.ask.hidden, foot.report.hidden]).toEqual([true, false]);
        expect(focused).toBe('report');
        expect(escape(foot.foot)).toBe(false);
    });
});
