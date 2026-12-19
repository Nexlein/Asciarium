// The tank's cursors (src/tank/pixel-art/cursors.ts): drawings ringed by an outline, their hot spot on the ink, small
// enough for every browser; their files in each theme's colours, and the stylesheet naming them. That the committed
// files are these: scripts/cursors.test.ts.
import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { THEME_COLORS, THEME_INK, THEMES } from '../../ui/themes.ts';
import { CURSOR_MODES, cursorCss, cursorDrawing, cursorFile, cursorFiles, cursorValue, outlined } from './cursors.ts';
import { PIXEL } from './rows.ts';

/** The largest a cursor may be, in page pixels: about a system cursor's, as the owner asked (ADR 0041), well under the
 * 32 browsers ask for (MDN, "cursor": icon size limits). */
const LARGEST = 20;

describe('a cursor drawing', () => {
    it('is ringed by an outline a pixel wide, across corners too', () => {
        expect(outlined(['o.', '.o'])).toEqual(['www.', 'woww', 'wwow', '.www']);
    });

    it.each(CURSOR_MODES)('%s: ink in its outline, its hot spot on the ink, no larger than a system cursor', (mode) => {
        const { rows, hot } = cursorDrawing(mode);
        expect(isDrawing(rows, 'ow')).toBe(true);
        expect(rows[hot[1]]?.[hot[0]]).toBe('o');
        expect(rows[0]!.length * PIXEL).toBeLessThanOrEqual(LARGEST);
        expect(rows.length * PIXEL).toBeLessThanOrEqual(LARGEST);
    });
});

describe('a cursor file', () => {
    it.each(THEMES)('%s: is drawn at the page size and at twice it, in the theme ink over its --bg', (theme) => {
        const files = cursorFiles();
        const { rows } = cursorDrawing('fish');
        const [wide, high] = [rows[0]!.length * PIXEL, rows.length * PIXEL];
        expect(files.get(cursorFile('fish', theme, 1))).toContain(`width="${wide}" height="${high}"`);
        expect(files.get(cursorFile('fish', theme, 2))).toContain(`width="${wide * 2}" height="${high * 2}"`);
        expect(files.get(cursorFile('fish', theme, 1))).toMatch(
            new RegExp(`fill="${THEME_COLORS[theme]}".*fill="${THEME_INK[theme]}"`)
        );
    });

    it('is one for each cursor in each theme at each density', () => {
        expect(cursorFiles().size).toBe(CURSOR_MODES.length * THEMES.length * 2);
    });
});

/** A version per file, as scripts/cursors.ts hashes them: here its name's length. */
const versionOf = (file: string) => `${file.length}`;

describe('the stylesheet', () => {
    const css = cursorCss(versionOf);

    it('names none in forced colours, nor in a browser that takes no image-set() in a cursor', () => {
        expect(css).toContain('@media not (forced-colors: active) { @supports (cursor: image-set(');
    });

    it.each(THEMES)('%s: names each cursor as cursorValue() writes it', (theme) => {
        const start = css.indexOf(`[data-theme='${theme}'] {`);
        const block = css.slice(start, css.indexOf('}', start));
        for (const mode of CURSOR_MODES)
            expect(block).toContain(`--cursor-${mode}: ${cursorValue(mode, theme, versionOf)};`);
    });

    it('names files by mode, theme and density, each by its version', () => {
        expect(cursorFile('food', 'daylight', 2)).toBe('food-daylight-2x.svg');
        expect(cursorValue('fish', 'midnight', versionOf)).toBe(
            "image-set(url('/cursors/fish-midnight.svg?v=17') 1x, url('/cursors/fish-midnight-2x.svg?v=20') 2x) 3 11, auto"
        );
    });
});
