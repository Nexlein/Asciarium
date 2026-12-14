// The tank's cursors (src/tank/pixel-art/cursors.ts): drawings ringed by an outline, their hot spot on the ink, small
// enough for every browser; the files in public/cursors/ as the drawings make them, and the page's stylesheet naming
// them as cursorValue() writes it.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { THEME_COLORS, THEME_INK, THEMES } from '../../ui/themes.ts';
import { CURSOR_DIR, CURSOR_MODES, cursorDrawing, cursorFile, cursorFiles, cursorValue, outlined } from './cursors.ts';
import { PIXEL } from './rows.ts';

const root = resolve(import.meta.dirname, '..', '..', '..');
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');

/** The cursor size browsers are asked to keep to, in page pixels (MDN, "cursor": icon size limits). */
const LARGEST = 32;

describe('a cursor drawing', () => {
    it('is ringed by an outline a pixel wide, across corners too', () => {
        expect(outlined(['o.', '.o'])).toEqual(['www.', 'woww', 'wwow', '.www']);
    });

    it.each(CURSOR_MODES)(
        '%s: ink in its outline, its hot spot on the ink, no wider or taller than browsers allow',
        (mode) => {
            const { rows, hot } = cursorDrawing(mode);
            expect(isDrawing(rows, 'ow')).toBe(true);
            expect(rows[hot[1]]?.[hot[0]]).toBe('o');
            expect(rows[0]!.length * PIXEL).toBeLessThanOrEqual(LARGEST);
            expect(rows.length * PIXEL).toBeLessThanOrEqual(LARGEST);
        }
    );
});

describe('a cursor file', () => {
    it.each(THEMES)('%s: is drawn at the page size and at twice it, in the theme ink over its --bg', (theme) => {
        const files = cursorFiles([theme]);
        const { rows } = cursorDrawing('fish');
        const [wide, high] = [rows[0]!.length * PIXEL, rows.length * PIXEL];
        expect(files.get(cursorFile('fish', theme, 1))).toContain(`width="${wide}" height="${high}"`);
        expect(files.get(cursorFile('fish', theme, 2))).toContain(`width="${wide * 2}" height="${high * 2}"`);
        expect(files.get(cursorFile('fish', theme, 1))).toMatch(
            new RegExp(`fill="${THEME_COLORS[theme]}".*fill="${THEME_INK[theme]}"`)
        );
    });

    it('is in public/ as the drawings make it, and nothing else is: npm run media:cursors draws them again', () => {
        const files = cursorFiles(THEMES);
        const dir = `public/${CURSOR_DIR}`;
        expect(readdirSync(resolve(root, dir)).toSorted()).toEqual([...files.keys()].toSorted());
        for (const [name, svg] of files) expect(read(`${dir}/${name}`), name).toBe(svg);
    });
});

describe('the stylesheet', () => {
    const css = read('src/styles/tank.css').replaceAll(/\s+/g, ' ');

    it.each(THEMES)('%s: names each cursor as cursorValue() writes it', (theme) => {
        const start = css.indexOf(`[data-theme='${theme}'] {`);
        const block = css.slice(start, css.indexOf('}', start));
        for (const mode of CURSOR_MODES) expect(block).toContain(`--cursor-${mode}: ${cursorValue(mode, theme)};`);
    });

    it('names files by mode, theme and density', () => {
        expect(cursorFile('food', 'daylight', 2)).toBe('food-daylight-2x.svg');
        expect(cursorValue('water', 'midnight')).toBe(
            "image-set(url('/cursors/water-midnight.svg') 1x, url('/cursors/water-midnight-2x.svg') 2x) 3 3, auto"
        );
    });
});
