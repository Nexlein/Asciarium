// Comments stay within 120 columns, as Prettier keeps the code (CLAUDE.md): Prettier leaves a comment as it is written,
// so a long one would pass every other check. Strings and code past 120 are Prettier's call, not this test's.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const MAX = 120;
const GRAPHEMES = new Intl.Segmenter();

/** A line's width in columns: one per character as seen, an accent with its letter. */
const columns = (text: string) => [...GRAPHEMES.segment(text)].length;

/** The comment lines of a file: in TypeScript and CSS a line inside a block comment, or one that starts with `//`,
 * or code that a `//` comment ends; in HTML a line inside `<!-- -->`. Each with its number, from 1. */
function commentLines(file: string, text: string): { line: number; text: string }[] {
    const [open, close] = file.endsWith('.html') ? ['<!--', '-->'] : ['/*', '*/'];
    const found: { line: number; text: string }[] = [];
    let inside = false;
    for (const [index, line] of text.split('\n').entries()) {
        const trimmed = line.trimStart();
        const starts = trimmed.startsWith(open);
        if (inside || starts || (!file.endsWith('.html') && /^\/\/|[;,)\]{}]\s+\/\/\s/.test(trimmed))) {
            found.push({ line: index + 1, text: line });
        }
        if (starts || inside) inside = !line.includes(close, starts ? line.indexOf(open) + open.length : 0);
    }
    return found;
}

const files = execFileSync('git', ['ls-files', '*.ts', '*.css', '*.html'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    // A file deleted, not yet staged, is still listed
    .filter((file) => file && existsSync(resolve(ROOT, file)));

describe('comments', () => {
    it('finds the comment lines of each kind, and no code', () => {
        const ts = ['// one', 'const a = 1; // two', '/** three', ' * four */', "const glob = '**/*.ts';", 'x();'];
        expect(commentLines('a.ts', ts.join('\n')).map(({ line }) => line)).toEqual([1, 2, 3, 4]);
        const css = ['/* one', '   two */', '.a { color: red; }'];
        expect(commentLines('a.css', css.join('\n')).map(({ line }) => line)).toEqual([1, 2]);
        const html = ['<!-- one', '     two -->', '<p>// not one</p>'];
        expect(commentLines('a.html', html.join('\n')).map(({ line }) => line)).toEqual([1, 2]);
    });

    it(`stay within ${MAX} columns in every tracked TypeScript, CSS and HTML file`, () => {
        const long = files.flatMap((file) =>
            commentLines(file, readFileSync(resolve(ROOT, file), 'utf8'))
                .filter(({ text }) => columns(text) > MAX)
                .map(({ line, text }) => `${file}:${line} (${columns(text)})`)
        );
        expect(long).toEqual([]);
    });
});
