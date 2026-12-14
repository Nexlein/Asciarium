// The legal page says what the code does: each number it gives is the rule's own (server/rules.ts), in both languages,
// and the cookie and the storage keys it names are the ones the code sets. A rule that changes fails here until the
// words follow it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COOKIE_MAX_AGE_S, REPORTER_MIN_AGE_MS, REPORTS } from '../../server/rules.ts';
import { DAY_MS, DAY_S, HOUR_MS } from '../../shared/time.ts';
import { HINT_KEY } from '../tank/hint.ts';
import { LANG_KEY, THEME_KEY } from '../ui/bar.ts';
import { PAUSE_KEY } from '../ui/motion.ts';
import { en } from './en.ts';
import { fr } from './fr.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');

/** How French writes "<n> <word>": a no-break space between (dictionaries.test.ts). */
const nb = (count: number, word: string) => `${count} ${word}`;

describe('the legal page, against the rules', () => {
    const cookieDays = COOKIE_MAX_AGE_S / DAY_S;
    const reportHours = REPORTS.windowMs / HOUR_MS;

    it('the cookie lasts as long as COOKIE_MAX_AGE_S', () => {
        expect(en.legal.keeps.cookie.meta).toContain(`${cookieDays} days`);
        expect(en.legal.keeps.cookie.age).toContain(`${cookieDays} days`);
        expect(fr.legal.keeps.cookie.meta).toContain(nb(cookieDays, 'jours'));
        expect(fr.legal.keeps.cookie.age).toContain(nb(cookieDays, 'jours'));
    });

    it('reports last REPORTS.windowMs, the codes as long, and hide a fish as REPORTS says', () => {
        for (const text of [
            en.legal.keeps.reports.meta,
            en.legal.keeps.reports.what,
            en.legal.keeps.network.meta,
            en.legal.keeps.network.gone
        ])
            expect(text).toContain(`${reportHours} hours`);
        for (const text of [
            fr.legal.keeps.reports.meta,
            fr.legal.keeps.reports.what,
            fr.legal.keeps.network.meta,
            fr.legal.keeps.network.gone
        ])
            expect(text).toContain(nb(reportHours, 'heures'));
        expect(en.legal.keeps.reports.hide).toContain(
            `from ${REPORTS.toHide} networks within ${reportHours} hours hide a fish`
        );
        expect(en.legal.keeps.reports.hide).toContain(`${REPORTS.autoHidePerDay} fish a day at most`);
        expect(fr.legal.keeps.reports.hide).toContain(
            `de ${nb(REPORTS.toHide, 'réseaux')} en ${nb(reportHours, 'heures')} masquent`
        );
        expect(fr.legal.keeps.reports.hide).toContain(`${nb(REPORTS.autoHidePerDay, 'poissons')} par jour au plus`);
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
        for (const key of [THEME_KEY, LANG_KEY, PAUSE_KEY, HINT_KEY]) expect(page).toContain(`<code>${key}</code>`);
    });
});
