// The browser floor (docs/architecture.md) is Chrome 111, Firefox 115, Safari 16.4. Vite lowers syntax, never the
// library: a call to an API newer than the floor throws there, and the page with it. This lists the newer ones that
// are easy to find by name, with the first version of each engine (a dash: not supported yet).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

// The page's tracked code and what it shares with the server; tests and the e2e run on Node or Playwright's own
// browser. A file deleted, not yet staged, is still listed
const files = execFileSync('git', ['ls-files', 'src', 'shared'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && existsSync(resolve(ROOT, file)));

const NEWER: readonly { api: string; pattern: RegExp; since: string }[] = [
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/withResolvers
    {
        api: 'Promise.withResolvers',
        pattern: /\bPromise\.withResolvers\b/,
        since: 'Chrome 119, Firefox 121, Safari 17.4'
    },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/try
    { api: 'Promise.try', pattern: /\bPromise\.try\b/, since: 'Chrome 128, Firefox 134, Safari 18.2' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/groupBy
    { api: 'Object.groupBy', pattern: /\bObject\.groupBy\b/, since: 'Chrome 117, Firefox 119, Safari 17.4' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/groupBy
    { api: 'Map.groupBy', pattern: /\bMap\.groupBy\b/, since: 'Chrome 117, Firefox 119, Safari 17.4' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/fromAsync
    { api: 'Array.fromAsync', pattern: /\bArray\.fromAsync\b/, since: 'Chrome 121' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set#set_composition
    {
        api: 'the Set methods',
        pattern: /\.(?:union|intersection|difference|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)\(/,
        since: 'Chrome 122, Firefox 127, Safari 17'
    },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Iterator/from
    { api: 'Iterator.from', pattern: /\bIterator\.from\b/, since: 'Chrome 122, Firefox 131, Safari 18.4' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Atomics/waitAsync
    { api: 'Atomics.waitAsync', pattern: /\bAtomics\.waitAsync\b/, since: 'Chrome 87, no Firefox' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/escape
    { api: 'RegExp.escape', pattern: /\bRegExp\.escape\b/, since: 'Chrome 136, Firefox 134, Safari 18.2' },
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/isWellFormed
    { api: 'String#isWellFormed', pattern: /\.(?:isWellFormed|toWellFormed)\(/, since: 'Firefox 119' },
    // https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaLabel: setAttribute does the same
    { api: 'Element#aria*', pattern: /\.aria[A-Z]\w*\s*=[^=]/, since: 'Firefox 119' },
    // https://developer.mozilla.org/en-US/docs/Web/API/TextMetrics/fontBoundingBoxAscent
    { api: 'TextMetrics#fontBoundingBox*', pattern: /\bfontBoundingBox(?:Ascent|Descent)\b/, since: 'Firefox 116' }
];

// Comments may name an API (this very file does): only the code counts
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

describe('browser floor', () => {
    it('finds the code', () => {
        expect(files).toContain('src/tank/maker/maker.ts');
    });

    it('uses no API newer than the floor', () => {
        const found = files.flatMap((file) => {
            const text = code(readFileSync(resolve(ROOT, file), 'utf8'));
            return NEWER.filter(({ pattern }) => pattern.test(text)).map(
                ({ api, since }) => `${file}: ${api} (${since})`
            );
        });
        expect(found).toEqual([]);
    });
});
