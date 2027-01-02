// Relative imports name the .ts file itself: Vercel runs them (proved on a preview, docs/architecture.md), plain node
// runs them for the scripts, Vite and Vitest resolve them. A .js specifier would work in some of these places only.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

// A file deleted, not yet staged, is still listed
const files = execFileSync('git', ['ls-files', '*.ts'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((file) => file && existsSync(resolve(ROOT, file)));

// from '...', import '...', import('...'): the relative specifiers only
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

describe('relative imports', () => {
    it('finds the code', () => {
        expect(files).toContain('api/index.ts');
    });

    it('name the .ts file, never a .js one', () => {
        const wrong = files.flatMap((file) =>
            [...readFileSync(resolve(ROOT, file), 'utf8').matchAll(SPECIFIER)]
                .map((match) => match[1] ?? '')
                .filter((specifier) => /\.[cm]?js$/.test(specifier))
                .map((specifier) => `${file}: ${specifier}`)
        );
        expect(wrong).toEqual([]);
    });
});

/** What the world's tests may import from outside src/tank/world/ and shared/, type-only imports included: each is
 * free of the DOM (tsconfig.world.json checks it, with what it imports), and why the tests need it. The world's own
 * code imports nothing else. */
const WORLD_TESTS_MAY_IMPORT = new Map([
    ['src/tank/seabed/compose.ts', 'glyphs.test.ts draws whole seabeds to check their characters'],
    ['src/tank/seabed/grid.ts', 'the seabed grid and its sprites, for the same test'],
    ['tests/fixtures.ts', 'the fish the unit tests share']
]);
/** import or export ... from '...', import '...', import('...'), between quotes of any kind. */
const ANY_SPECIFIER =
    /^\s*(?:(?:import|export)\b[^;'"]*?\bfrom|import)\s*(['"])([^'"\n]+)\1|\bimport\(\s*(['"`])([^'"`\n]+)\3/gm;

/** A file's code, without its comments: they may name what the code may not, or hide what it imports. */
function codeOf(file: string): string {
    return readFileSync(resolve(ROOT, file), 'utf8').replaceAll(/\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/.*$/gm, '');
}

/** Every specifier of a file's code. */
function specifiersOf(file: string): string[] {
    return [...codeOf(file).matchAll(ANY_SPECIFIER)].map((match) => match[2] ?? match[4] ?? '');
}

// The tank's script reads its words from WORDS only (docs/adr/0059-lighter-frames-and-fewer-requests.md): one read of
// the whole dictionaries brings every page's words, the legal page's too, back into it. The pages built in Node
// (vite-plugins/) and the tests read them whole; no other file under src/ does, outside src/i18n/
describe("the tank's script's words", () => {
    const code = files.filter(
        (file) => file.startsWith('src/') && !file.startsWith('src/i18n/') && !file.endsWith('.test.ts')
    );

    it('finds the code', () => {
        expect(code).toContain('src/tank/words.ts');
    });

    it('never names DICTIONARIES or lookup, nor imports en.ts or fr.ts', () => {
        const wrong = code.flatMap((file) => {
            const names = [...codeOf(file).matchAll(/\b(DICTIONARIES|lookup)\b/g)].map((match) => match[1] ?? '');
            const imports = specifiersOf(file).filter((specifier) =>
                /^src\/i18n\/(en|fr)\.ts$/.test(posix.join(posix.dirname(file), specifier))
            );
            return [...names, ...imports].map((what) => `${file}: ${what}`);
        });
        expect(wrong).toEqual([]);
    });
});

// The world is the engine without the page, tested in Node (docs/architecture.md): one import from the page, even of a
// type, brings the DOM into it
describe('the world (src/tank/world/)', () => {
    const world = files.filter((file) => file.startsWith('src/tank/world/'));

    it('finds the code', () => {
        expect(world).toContain('src/tank/world/sim/world.ts');
    });

    it('imports only the world and shared/; its tests also Node, Vitest and the modules listed', () => {
        const wrong = world.flatMap((file) => {
            const test = /\.test\.ts$|\/fixture\.ts$/.test(file);
            return specifiersOf(file)
                .filter((specifier) => {
                    if (!specifier.startsWith('.'))
                        return !(test && (specifier === 'vitest' || specifier.startsWith('node:')));
                    const target = posix.join(posix.dirname(file), specifier);
                    if (target.startsWith('src/tank/world/') || target.startsWith('shared/')) return false;
                    return !(test && WORLD_TESTS_MAY_IMPORT.has(target));
                })
                .map((specifier) => `${file}: ${specifier}`);
        });
        expect(wrong).toEqual([]);
    });
});

/** The folder of src/tank/ a file is in, '' for one at its top; the words, put together from a few folders and read by
 * others, count as one. */
function folderOf(file: string): string {
    return file === 'src/tank/words.ts' ? 'words' : (/^src\/tank\/([^/]+)\//.exec(file)?.[1] ?? '');
}

// The tank's folders, one per job (docs/architecture.md), each with its subfolders: what one needs of another never
// comes back to it, by however many others, so each is read, tested and changed without those that use it
describe("the tank's folders (src/tank/)", () => {
    /** What each file of a folder imports from elsewhere in src/tank/, tests and fixtures aside. */
    const imports = files
        .filter((file) => folderOf(file) && !/\.test\.ts$|fixture\.ts$/.test(file))
        .flatMap((file) =>
            specifiersOf(file)
                .map((specifier) => posix.join(posix.dirname(file), specifier))
                .filter((target) => target.startsWith('src/tank/') && folderOf(target) !== folderOf(file))
                .map((target) => ({ file, target }))
        );

    it('finds the folders', () => {
        expect(imports.map(({ file }) => folderOf(file))).toEqual(expect.arrayContaining(['card', 'draw', 'seabed']));
    });

    it('never depend on each other in a loop', () => {
        // Put aside, round after round, the folders that need none of those left, or that none of them needs: only the
        // loops stay
        let links = imports.filter(({ target }) => folderOf(target));
        for (let before = 0; before !== links.length;) {
            before = links.length;
            const needing = new Set(links.map(({ file }) => folderOf(file)));
            const needed = new Set(links.map(({ target }) => folderOf(target)));
            links = links.filter(({ file, target }) => needed.has(folderOf(file)) && needing.has(folderOf(target)));
        }
        expect(links.map(({ file, target }) => `${file} -> ${target}`)).toEqual([]);
    });

    it('take nothing from the top but the words', () => {
        const wrong = imports.filter(({ target }) => !folderOf(target));
        expect(wrong.map(({ file, target }) => `${file} -> ${target}`)).toEqual([]);
    });
});

/** Whether a file's line comments, joined, say "Pure: no page": a marker split by a wrap still counts. */
function markedPure(file: string): boolean {
    const comments = readFileSync(resolve(ROOT, file), 'utf8').match(/^\/\/.*$/gm) ?? [];
    return comments
        .map((line) => line.slice(2).trim())
        .join(' ')
        .includes('Pure: no page');
}

// tsconfig.world.json names each pure module by hand (its include takes no {a,b} lists): every module marked is in
// it, and every file it names is marked; a folder it names (the world) covers what is in it
describe('tsconfig.world.json', () => {
    const config = readFileSync(resolve(ROOT, 'tsconfig.world.json'), 'utf8').replaceAll(/^\s*\/\/.*$/gm, '');
    const listed: string[] = JSON.parse(config).include;
    const folders = listed.filter((entry) => !entry.endsWith('.ts'));
    const covered = (file: string) => listed.includes(file) || folders.some((folder) => file.startsWith(`${folder}/`));

    it('finds the markers', () => {
        expect(markedPure('src/tank/world/chance.ts')).toBe(true);
        expect(markedPure('src/tank/tank.ts')).toBe(false);
    });

    it('checks every module marked "Pure: no page"', () => {
        const marked = files.filter(
            (file) => file.startsWith('src/') && !file.endsWith('.test.ts') && markedPure(file)
        );
        expect(marked.filter((file) => !covered(file))).toEqual([]);
    });

    it('names only modules marked "Pure: no page"', () => {
        expect(listed.filter((entry) => entry.endsWith('.ts') && !markedPure(entry))).toEqual([]);
    });
});
