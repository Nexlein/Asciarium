// Reporting a fish from the list's foot (src/tank/report.ts), on a made-up foot: Report asks again, then sends the fish
// chosen, one report at a time, and a line says what became of it; the foot goes once the visitor's own fish swims no
// more. The browser tests (e2e/tank.spec.ts) run it in the page, with the keyboard.
import { describe, expect, it } from 'vitest';
import { NEMO } from '../../tests/fixtures.ts';
import type { Member } from './cast.ts';
import type { ReportOutcome } from './data.ts';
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
    removeAttribute(name: string) {
        this.attributes.delete(name);
    }
    focus() {
        focused = this.name;
    }
}

/** Nemo, the visitor's own fish or another's, reported already or not. */
const nemo = (own = false, reported = false): Member => ({
    fish: {
        ...NEMO,
        id: '00000000-0000-4000-8000-000000000001',
        number: 1,
        name: 'Nemo',
        createdAt: '2026-12-06T09:30:00.000Z'
    },
    depth: 1,
    own,
    newest: false,
    hidden: false,
    reported
});

/** The list open on `chosen`, or closed by the time a report comes back, each report answered `outcome`: the foot,
 * and what the list was asked. */
function start(chosen: Member, outcome: ReportOutcome = 'reported', open = true) {
    const parts = {
        foot: new Part('foot'),
        report: new Part('report'),
        ask: new Part('ask'),
        question: new Part('question'),
        yes: new Part('yes'),
        no: new Part('no'),
        said: new Part('said')
    };
    parts.ask.hidden = true;
    const asked = { sent: [] as Member[], left: 0 };
    const reporting = createReporting(parts as unknown as ReportParts, 'en', {
        chosen: () => chosen,
        send: async (member) => {
            asked.sent.push(member);
            return outcome;
        },
        measure: () => undefined,
        refresh: () => open,
        leave: () => {
            asked.left += 1;
        }
    });
    reporting.enable(true);
    reporting.open();
    reporting.follow();
    return { ...parts, reporting, asked };
}

const click = (part: Part) => part.dispatchEvent(new Event('click'));
const escape = (part: Part) =>
    part.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
/** Lets a report come back. */
const answered = () => new Promise((done) => setTimeout(done));

describe('reporting a fish', () => {
    it('asks again, naming the fish, then sends it and says what became of it', async () => {
        const foot = start(nemo());
        expect(foot.report.attributes.get('aria-disabled')).toBe('false');
        click(foot.report);
        expect(foot.question.textContent).toBe('Report Nemo? This fish will be checked.');
        expect([foot.ask.hidden, foot.report.hidden]).toEqual([false, true]);
        expect(focused).toBe('yes');
        click(foot.yes);
        await answered();
        expect(foot.asked.sent).toEqual([nemo()]);
        expect(foot.said.textContent).toBe('Thank you, Nemo has been reported.');
    });

    it.each([
        ["the visitor's own fish", nemo(true)],
        ['a fish reported already', nemo(false, true)]
    ])('asks nothing for %s: Report stays, off', (_, member) => {
        const foot = start(member);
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
        expect(foot.foot.hidden).toBe(true);
        expect(foot.said.textContent).toBe('');
        foot.reporting.open();
        expect(foot.foot.hidden).toBe(true);
    });

    it('shows at once once the visitor may report, the list open already: their fish came meanwhile', () => {
        const foot = start(nemo());
        foot.reporting.enable(false);
        expect(foot.foot.hidden).toBe(true);
        foot.reporting.enable(true);
        expect(foot.foot.hidden).toBe(false);
    });

    it('says nothing when the list closed while the report was out', async () => {
        const foot = start(nemo(), 'reported', false);
        click(foot.report);
        click(foot.yes);
        await answered();
        expect(foot.said.textContent).toBe('');
    });

    it('drops the question on Escape, back on Report; with no question asked, Escape leaves the list', () => {
        const foot = start(nemo());
        click(foot.report);
        escape(foot.foot);
        expect([foot.ask.hidden, foot.report.hidden]).toEqual([true, false]);
        expect(focused).toBe('report');
        expect(foot.asked.left).toBe(0);
        escape(foot.foot);
        expect(foot.asked.left).toBe(1);
    });
});
