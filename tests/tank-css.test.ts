// The tank's styles come in parts, which src/styles/tank.css imports in order: the cascade reads them as one sheet.
// So the overrides stay in the last part, and the rules that compare selectors across a sheet see the parts joined.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vitest';
import { HANDHELD, PHONE } from '../src/tank/world/screen-kind.ts';

const STYLES = resolve(import.meta.dirname, '../src/styles');
const read = (path: string) => readFileSync(resolve(STYLES, path), 'utf8');

const imports = [...read('tank.css').matchAll(/^@import '\.\/([^']+)';$/gm)].map(([, path = '']) => path);
const parts = imports.filter((path) => path.startsWith('tank/'));
const LAST = 'tank/motion-and-phone.css';
// As the last part writes them: reduced motion, a phone's width, a phone either way up (src/tank/screen.ts), a touch
// screen, and a short window, a phone's or not
const OVERRIDES = [
    '(prefers-reduced-motion: reduce)',
    PHONE,
    HANDHELD,
    '(pointer: coarse)',
    `${PHONE}, (height < 800px)`,
    '(width > 640px) and (height < 800px)',
    '(width > 640px) and (height < 700px)'
];
// Rules that compare one selector with another earlier in the sheet: one part at a time, they miss the others
const ACROSS = ['no-duplicate-selectors', 'no-descending-specificity'];

describe('the tank in parts', () => {
    it('imports every part, the overrides last', () => {
        const files = readdirSync(resolve(STYLES, 'tank')).map((file) => `tank/${file}`);
        expect(new Set(parts)).toEqual(new Set(files));
        expect(parts).toHaveLength(files.length);
        expect(imports.at(-1)).toBe(LAST);
    });

    it.each(parts.filter((part) => part !== LAST))('%s leaves reduced motion and a phone to the last part', (part) => {
        const css = read(part);
        for (const query of OVERRIDES) expect(css, query).not.toContain(query);
    });

    it('holds its overrides', () => {
        const css = read(LAST);
        for (const query of OVERRIDES) expect(css).toContain(`@media ${query}`);
    });

    it('passes the rules that compare selectors, the parts joined in their order', async () => {
        const config = await stylelint.resolveConfig(resolve(STYLES, 'tank.css'));
        const rules = Object.fromEntries(ACROSS.map((rule) => [rule, config?.rules?.[rule]]));
        for (const rule of ACROSS) expect(rules[rule], rule).toBeTruthy();
        const { results } = await stylelint.lint({ code: parts.map(read).join('\n'), config: { rules } });
        expect(results[0]?.warnings.map(({ line, text }) => `${line}: ${text}`)).toEqual([]);
    });
});
