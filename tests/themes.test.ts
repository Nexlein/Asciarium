// The themes the bar offers (src/ui/themes.ts) match the CSS and the markup: a block in tokens.css per theme with the
// same --bg as THEME_COLORS and --ink as THEME_INK, a button per theme in the bar, and the selector that shows it on
// in base.css.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isTheme, THEME_COLORS, THEME_INK, THEMES } from '../src/ui/themes.ts';

const read = (file: string) => readFileSync(resolve(import.meta.dirname, '..', file), 'utf8');
const tokens = read('src/styles/tokens.css');

describe('themes', () => {
    it.each(THEMES)(
        "%s has its block in tokens.css, with the --bg the browser bar takes and the cursors' --ink",
        (theme) => {
            const start = tokens.indexOf(`[data-theme='${theme}'] {`);
            expect(start, theme).toBeGreaterThan(-1);
            const block = tokens.slice(start, tokens.indexOf('}', start));
            expect(block).toContain(`--bg: ${THEME_COLORS[theme]};`);
            expect(block).toContain(`--ink: ${THEME_INK[theme]};`);
        }
    );

    it('every theme in tokens.css is one the bar offers', () => {
        const inCss = [...tokens.matchAll(/\[data-theme='([a-z-]+)'\]/g)].map(([, id]) => id);
        expect(new Set(inCss)).toEqual(new Set(THEMES));
    });

    it('the bar has a button per theme, in order', () => {
        const ids = [...read('src/ui/bar.html').matchAll(/data-theme-id="([a-z-]+)"/g)].map(([, id]) => id);
        expect(ids).toEqual([...THEMES]);
    });

    it.each(THEMES)('%s: its button looks on as soon as the head script sets the theme (base.css)', (theme) => {
        expect(read('src/styles/base.css')).toContain(`[data-theme='${theme}'] [data-theme-id='${theme}']`);
    });

    it('isTheme takes a theme name only', () => {
        expect(THEMES.every(isTheme)).toBe(true);
        for (const value of ['', 'Midnight', 'deep-sea', 'constructor', null, 1]) expect(isTheme(value)).toBe(false);
    });
});
