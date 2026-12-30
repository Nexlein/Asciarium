// The legal page says what the code does: each number it gives is the rule's own (server/rules.ts), in both languages,
// and the cookie and the storage keys it names are the ones the code sets. A rule that changes fails here until the
// words follow it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COOKIE_MAX_AGE_S, REPORTER_MIN_AGE_MS, REPORTS } from '../../server/rules.ts';
import { DAY_MS, DAY_S, HOUR_MS, HOUR_S } from '../../shared/time.ts';
import { ARRIVED_KEY } from '../tank/arrived-today.ts';
import { HINT_KEY } from '../tank/panes/hint.ts';
import { LANG_KEY, THEME_KEY } from '../ui/bar.ts';
import { PAUSE_KEY } from '../ui/motion.ts';
import { en } from './en.ts';
import { fr } from './fr.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');

/** How French writes "<n> <word>": a no-break space between (dictionaries.test.ts). */
const nb = (count: number, word: string) => `${count}\u00a0${word}`;

describe('the legal page, against the rules', () => {
    const cookieDays = COOKIE_MAX_AGE_S / DAY_S;
    const reportHours = REPORTS.windowMs / HOUR_MS;
    /** A code keys counters in server/limits.ts that last DAY_S at most (its TTL), the instance's a UTC day. */
    const codeHours = DAY_S / HOUR_S;

    it('the cookie lasts as long as COOKIE_MAX_AGE_S', () => {
        expect(en.legal.keeps.cookie.meta).toContain(`${cookieDays} days`);
        expect(en.legal.keeps.cookie.age).toContain(`${cookieDays} days`);
        expect(fr.legal.keeps.cookie.meta).toContain(nb(cookieDays, 'jours'));
        expect(fr.legal.keeps.cookie.age).toContain(nb(cookieDays, 'jours'));
    });

    // The label rounds to a day: an instance's counts go at its first request past midnight UTC, minutes or hours late
    it('the network codes last as long as the counters that hold them, DAY_S, labelled about a day', () => {
        expect(en.legal.keeps.network.gone).toContain(`${codeHours} hours`);
        expect(fr.legal.keeps.network.gone).toContain(nb(codeHours, 'heures'));
        expect(en.legal.keeps.network.meta).toContain('about a day');
        expect(fr.legal.keeps.network.meta).toContain('environ un jour');
    });

    it('reports last REPORTS.windowMs, and hide a fish as REPORTS says', () => {
        for (const text of [en.legal.keeps.reports.meta, en.legal.keeps.reports.what])
            expect(text).toContain(`${reportHours} hours`);
        for (const text of [fr.legal.keeps.reports.meta, fr.legal.keeps.reports.what])
            expect(text).toContain(nb(reportHours, 'heures'));
        expect(en.legal.keeps.reports.hide).toContain(
            `from ${REPORTS.toHide} network ranges within ${reportHours} hours hide a fish`
        );
        expect(en.legal.keeps.reports.hide).toContain(
            `no more than ${REPORTS.autoHidePerDay} fish are hidden this way each day`
        );
        expect(fr.legal.keeps.reports.hide).toContain(
            `de ${nb(REPORTS.toHide, 'plages')} de réseau en ${nb(reportHours, 'heures')} masquent`
        );
        expect(fr.legal.keeps.reports.hide).toContain(
            `${nb(REPORTS.autoHidePerDay, 'poissons')} au plus sont masqués ainsi chaque jour`
        );
    });

    it('a report counts once its fish is REPORTER_MIN_AGE_MS old: a day', () => {
        expect(REPORTER_MIN_AGE_MS).toBe(DAY_MS);
        expect(en.legal.keeps.reports.hide).toContain('once your fish is a day old');
        expect(fr.legal.keeps.reports.hide).toContain('une fois que votre poisson nage depuis un jour');
    });

    it("names the button for a fish's links as the tank does", () => {
        expect(en.legal.keeps.links.change).toContain(en.links.edit);
        expect(fr.legal.keeps.links.change).toContain(fr.links.edit);
    });
});

describe('the legal page, against the code', () => {
    const page = read('legal.html');

    it('names the cookie the server sets', () => {
        const name = /cookie: \{ name: '([^']+)'/.exec(read('server/settings.ts'))?.[1];
        expect(name).toBe('__Host-fish');
        expect(page).toContain(`<code>${name}</code>`);
    });

    it('names every key the page keeps in the browser', () => {
        for (const key of [THEME_KEY, LANG_KEY, PAUSE_KEY, HINT_KEY, ARRIVED_KEY])
            expect(page).toContain(`<code>${key}</code>`);
    });

    // The firewall's rule is set in Vercel's dashboard, not in the code: row 7 of the owner setup
    // (docs/operations.md) is its record
    it("gives the firewall's window as the runbook sets it", () => {
        const minutes = /keyed by IP, a fixed window of (\d+) minutes/.exec(read('docs/operations.md'))?.[1];
        expect(minutes).toBeDefined();
        expect(en.legal.keeps.network.gone).toContain(`${minutes} minutes`);
        expect(fr.legal.keeps.network.gone).toContain(nb(Number(minutes), 'minutes'));
    });

    // GDPR Art. 12(3): the runbook's deadline for a visitor's request is the one the page gives
    it('gives the month to answer a request as the runbook does', () => {
        expect(read('docs/operations.md')).toContain('Answer within one month');
        expect(en.legal.rights.dataText).toContain('within a month');
        expect(fr.legal.rights.dataText).toContain('sous un mois');
    });

    // GDPR Art. 21(4): the right to object is shown apart from any other information
    it('sets the right to object apart from the other rights', () => {
        expect(page).toContain('<dt>{{legal.rights.object}}</dt>');
        expect(en.legal.rights.objectText).toContain('at any time');
        expect(fr.legal.rights.objectText).toContain('à tout moment');
        expect(en.legal.rights.dataText).not.toMatch(/objection/i);
        expect(fr.legal.rights.dataText).not.toMatch(/opposition/i);
    });
});
