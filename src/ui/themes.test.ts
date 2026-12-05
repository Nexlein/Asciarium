// The themes the bar offers match the CSS and the templates: a block in tokens.css per theme with the same --bg as
// THEME_COLORS, a button per theme in the bar, the same bar in every template, and theme-color metas that start right.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGES } from '../../vite-plugins/pages.ts';
import { isTheme, THEME_COLORS, THEMES } from './themes.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');
const tokens = read('src/styles/tokens.css');
const templates = PAGES.map(({ template }) => [template, read(template)] as const);

/** The bar's markup in a template, from <header class="bar"> to its </header>. */
function bar(html: string): string {
    const start = html.indexOf('<header class="bar">');
    expect(start).toBeGreaterThan(-1);
    return html.slice(start, html.indexOf('</header>', start));
}

describe('themes', () => {
    it.each(THEMES)('%s has its block in tokens.css, with the --bg the browser bar takes', (theme) => {
        const start = tokens.indexOf(`[data-theme='${theme}'] {`);
        expect(start, theme).toBeGreaterThan(-1);
        const body = tokens.slice(start, tokens.indexOf('}', start));
        expect(body).toContain(`--bg: ${THEME_COLORS[theme]};`);
    });

    it('every theme in tokens.css is one the bar offers', () => {
        const inCss = [...tokens.matchAll(/\[data-theme='([a-z-]+)'\]/g)].map(([, id]) => id);
        expect(new Set(inCss)).toEqual(new Set(THEMES));
    });

    it.each(THEMES)('%s: its button looks on as soon as the head script sets the theme (base.css)', (theme) => {
        expect(read('src/styles/base.css')).toContain(`[data-theme='${theme}'] [data-theme-id='${theme}']`);
    });

    it('isTheme takes a theme name only', () => {
        expect(THEMES.every(isTheme)).toBe(true);
        for (const value of ['', 'Midnight', 'deep-sea', 'constructor', null, 1]) expect(isTheme(value)).toBe(false);
    });
});

describe('the bar in the templates', () => {
    it.each(templates)('%s has a button per theme, in order', (_file, html) => {
        const ids = [...bar(html).matchAll(/data-theme-id="([a-z-]+)"/g)].map(([, id]) => id);
        expect(ids).toEqual([...THEMES]);
    });

    it('is the same in every template', () => {
        const [first, ...others] = templates.map(([, html]) => bar(html));
        for (const other of others) expect(other).toBe(first);
    });

    it.each(templates)('%s colours the browser bar like the theme the system preference picks', (_file, html) => {
        expect(html).toContain(
            `<meta name="theme-color" content="${THEME_COLORS.midnight}" media="(prefers-color-scheme: dark)" />`
        );
        expect(html).toContain(
            `<meta name="theme-color" content="${THEME_COLORS.daylight}" media="(prefers-color-scheme: light)" />`
        );
    });
});
