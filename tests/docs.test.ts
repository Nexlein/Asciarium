// Keeps the docs true: relative links and #anchors resolve, files named in `code` exist, as do the pages and sections
// the code names, every `npm run <script>` is in package.json, the indexes list every page, docs/media/ holds only what
// a doc shows, and the pictures sit centred. External links stay out: the pre-commit hook runs offline.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_BYTES } from '../scripts/clips.ts';
import { ERRORS } from '../shared/api.ts';
import { BODIES, EYES, SIZES, TAILS, drawFish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';

const ROOT = resolve(import.meta.dirname, '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

const ADR_DIR = 'docs/adr';

/** Built, installed or local-only paths: a doc may name them, they need not exist. */
const UNTRACKED = [
    'dist',
    'test-results',
    'playwright-report',
    'node_modules',
    '.vercel',
    '.husky/_',
    '.claude/settings.local.json',
    '.claude/worktrees'
];
/** Tracked files and their folders, exact case: what GitHub serves. A file must be staged before a doc can name it. */
const FILES = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const TRACKED = new Set([
    ...FILES,
    ...FILES.flatMap((file) =>
        file
            .split('/')
            .slice(0, -1)
            .map((_, i, dirs) => dirs.slice(0, i + 1).join('/'))
    )
]);
const isTracked = (path: string) => TRACKED.has(posix.normalize(path).replace(/\/$/, ''));
/** File and folder names anywhere in the repo: a bare name in a doc must be one of them. */
const NAMES = new Set([...TRACKED].map((path) => posix.basename(path)));
/** Tracked Markdown at the root and in docs/ (untracked notes stay out); a doc deleted, not yet staged, is skipped. */
const DOCS = FILES.filter((file) => /^(?:[^/]+|docs\/.+)\.md$/.test(file) && existsSync(join(ROOT, file)));
/** They look like file names, untracked on purpose: the owner's notes and secrets, a file made only when needed. */
const NOT_FILES = new Set(['TODO.md', '.env.local']);
const extOf = (name: string) => posix.extname(name).slice(1).toLowerCase();
const byName = (a: string, b: string) => a.localeCompare(b);
const EXTS = new Set(FILES.map(extOf).filter(Boolean));
const STEMS = new Set(FILES.map((file) => posix.basename(file, posix.extname(file))));

/** Whether a bare token reads as a file name. `.dotname`: unless it is an extension alone (`.webp`) that no tracked
 * folder bears (`.husky`). `name.ext`: when its stem or its extension is close to a tracked one, which catches
 * `mise.tomll` or `package.jsn` and leaves `engines.node` or `team.role` alone. */
function looksLikeFile(token: string): boolean {
    if (token.includes('/') || NOT_FILES.has(token)) return false;
    if (token.startsWith('.'))
        return /^\.[a-z][\w.-]*$/.test(token) && (NAMES.has(token) || !/^\.[a-z0-9]{1,5}$/.test(token));
    const ext = extOf(token);
    if (!/^[\w-][\w.-]*$/.test(token) || token.includes('..') || !/^[a-z0-9]{1,5}$/.test(ext)) return false;
    return (
        STEMS.has(posix.basename(token, posix.extname(token))) ||
        [...EXTS].some((e) => ext.startsWith(e) || e.startsWith(ext))
    );
}
/** Top-level folders: a `code` span that starts with one of them is a repo path. */
const TOP = new Set(FILES.filter((file) => file.includes('/')).map((file) => file.split('/')[0]));
const SCRIPTS = new Set(Object.keys(JSON.parse(read('package.json')).scripts));

/** The doc's text outside fenced code blocks, and the fenced blocks' text. */
function split(text: string): { prose: string; fenced: string } {
    const prose: string[] = [];
    const fenced: string[] = [];
    let open = ''; // the fence that opened the current block, '' outside one
    for (const line of text.split('\n')) {
        const fence = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
        if (fence && !open) open = fence;
        else if (fence && fence[0] === open[0] && fence.length >= open.length && !line.trim().slice(fence.length))
            open = '';
        else (open ? fenced : prose).push(line);
    }
    return { prose: prose.join('\n'), fenced: fenced.join('\n') };
}

/** A doc as it reads now: an ADR's errata quote earlier text, which may name files moved since (ADR 0016). */
function current(text: string): string {
    return text.split(/^## Errata\n/m)[0] ?? '';
}

/** GitHub's heading anchor: lower case, punctuation dropped, spaces to hyphens, -1, -2... for repeats. */
function anchors(text: string): Set<string> {
    const seen = new Map<string, number>();
    const out = new Set<string>();
    for (const [, heading = ''] of split(text).prose.matchAll(/^#{1,6}\s+(.+)$/gm)) {
        const base = heading
            .trim()
            .toLowerCase()
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // a link reads as its text
            .replace(/[^\p{L}\p{N}\s_-]/gu, '')
            .replace(/\s/g, '-');
        const count = seen.get(base) ?? 0;
        seen.set(base, count + 1);
        out.add(count ? `${base}-${count}` : base);
    }
    return out;
}

/** `src/i18n/{en,fr}.ts` -> both files. */
const expand = (path: string): string[] => {
    const match = path.match(/\{([^}]+)\}/);
    if (!match) return [path];
    const [braces, list = ''] = match;
    return list.split(',').flatMap((part) => expand(path.replace(braces, part)));
};

/** Tokens of `code` spans, placeholders (<id>), globs and elisions left out. */
const tokensIn = (prose: string): string[] =>
    [...prose.matchAll(/`([^`\n]+)`/g)]
        .flatMap(([, span = '']) => span.split(/\s+/))
        .map((token) => token.replace(/[,;:)]+$/, ''))
        .filter((token) => token && !/[<>*$]|\.\.\./.test(token))
        .flatMap(expand);

/** Tokens that name a repo path: they start with a tracked top-level folder. */
const pathsIn = (prose: string): string[] =>
    tokensIn(prose)
        .filter((token) => token.includes('/') && TOP.has(token.slice(0, token.indexOf('/'))))
        .filter((token) => !UNTRACKED.some((dir) => token === dir || token.startsWith(`${dir}/`)));

/** Tokens that name a file without its folder: `vercel.json`, `headers.test.ts`, `.lintstagedrc`. */
const fileNamesIn = (prose: string): string[] => tokensIn(prose).filter(looksLikeFile);

/** An `<img>` tag, and a target outside the repo (it has a scheme: `https:`, `mailto:`). */
const IMG = /<img\b[^>]*>/g;
const isRemote = (target: string) => /^[a-z]+:/i.test(target);

/** Link targets that stay in the repo: [text](target), images included, and the HTML ones, `<img src>`, `<a href>`
 * and each candidate of `<source srcset>`. */
const localLinks = (prose: string): string[] =>
    [
        ...[...prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map(([, target = '']) => target),
        ...[...prose.matchAll(/<(?:img|a|source)\b[^>]*?\b(?:src|href|srcset)="([^"]+)"/g)].flatMap(([, value = '']) =>
            value.split(',').map((candidate) => candidate.trim().split(/\s+/)[0] ?? '')
        )
    ].filter((target) => target && !isRemote(target));

/** Images without a text for screen readers: `![](…)`, or an `<img>` with no `alt` or an empty one. */
const imagesWithoutAlt = (prose: string): string[] => [
    ...[...prose.matchAll(/!\[\s*\]\([^)]*\)/g)].map(([image]) => image),
    ...[...prose.matchAll(IMG)].map(([image]) => image).filter((image) => !/\balt="[^"]*[^"\s][^"]*"/.test(image))
];

/** A picture's size in pixels: a PNG's or a GIF's from its header, an SVG's from its root tag's `width` and `height`;
 * NaN when the SVG has none. */
function pixelSize(file: string): [number, number] {
    const bytes = readFileSync(join(ROOT, file));
    if (file.endsWith('.png')) return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
    if (file.endsWith('.gif')) return [bytes.readUInt16LE(6), bytes.readUInt16LE(8)];
    if (!file.endsWith('.svg')) throw new Error(`${file}: not PNG, GIF or SVG`);
    const root = /<svg\b[^>]*>/.exec(bytes.toString('utf8'))?.[0] ?? '';
    return [Number(/\swidth="(\d+)"/.exec(root)?.[1]), Number(/\sheight="(\d+)"/.exec(root)?.[1])];
}

/** A centred block of pictures: `<p align="center">` (GitHub drops `style`). */
const CENTRED = /<p align="center">([\s\S]*?)<\/p>/g;
/** The widest row of pictures side by side, in px: it fits GitHub's file view at 1280 with the file tree open (861). */
const ROW_MAX = 830;
const srcOf = (image: string) => /\bsrc="([^"]+)"/.exec(image)?.[1] ?? '';

/** How a doc lays out its own pictures: every one an `<img>` in a centred `<p>`, with a width and no height, never
 * wider than its file; side by side in one block, at most `ROW_MAX` px, the pictures share a height (to a pixel). SVG
 * icons are shown at their own size. Remote pictures (the badge) stay out of blocks, unchecked. */
function layoutFaults(doc: string): string[] {
    const prose = split(read(doc)).prose;
    const outside = prose.replace(CENTRED, '');
    const faults = [
        ...[...prose.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)]
            .map(([, src = '']) => src)
            .filter((src) => !isRemote(src))
            .map((src) => `${src}: Markdown, not <img>`),
        ...[...outside.matchAll(IMG)]
            .map(([image]) => srcOf(image))
            .filter((src) => !isRemote(src))
            .map((src) => `${src || '<img>'}: not in a centred block`)
    ];
    for (const [, block = ''] of prose.matchAll(CENTRED)) {
        const heights: number[] = [];
        let row = 0;
        for (const [image] of block.matchAll(IMG)) {
            const src = srcOf(image);
            if (!src || isRemote(src)) {
                faults.push(`${src || '<img>'}: not a repo file`);
                continue;
            }
            const width = Number(/\swidth="(\d+)"/.exec(image)?.[1]);
            const [fileWidth, fileHeight] = pixelSize(posix.join(posix.dirname(doc), src));
            const icon = src.endsWith('.svg');
            if (!fileWidth || !fileHeight) faults.push(`${src}: no size in its file`);
            else if (/\sheight=/.test(image)) faults.push(`${src}: a height, where only a width goes`);
            else if (!width) faults.push(`${src}: no width`);
            else if (icon ? width !== fileWidth : width > fileWidth)
                faults.push(`${src}: ${width} wide, its file ${fileWidth}`);
            else {
                row += width;
                if (!icon) heights.push((width * fileHeight) / fileWidth);
            }
        }
        if (row > ROW_MAX) faults.push(`${row} px in one row, over ${ROW_MAX}`);
        if (heights.length > 1 && Math.max(...heights) - Math.min(...heights) > 1)
            faults.push(`heights ${heights.map(Math.round).join(', ')} side by side`);
    }
    return faults.map((fault) => `${doc}: ${fault}`);
}

/** The parts shown in backticks on one row of the parts table in docs/design/fish.md. */
function designRow(part: string): string[] {
    const cell = new RegExp(`^\\| ${part} +\\|([^|]+)\\|`, 'm').exec(read('docs/design/fish.md'))?.[1] ?? '';
    return [...cell.matchAll(/`([^`]+)`/g)].map(([, value = '']) => value);
}

/** A row of the maker's table in docs/design/visitor.md, below "Read as": its shapes, then the names read for them. */
function readAsRow(part: string): [string[], string[]] {
    const table = read('docs/design/visitor.md').split('| Part | Shapes')[1] ?? '';
    const [, shapes = '', names = ''] = new RegExp(`^\\| ${part} +\\|([^|]+)\\|([^|]+)\\|`, 'm').exec(table) ?? [];
    return [
        [...shapes.matchAll(/`([^`]+)`/g)].map(([, value = '']) => value),
        names.split(',').map((name) => name.trim())
    ];
}

describe('docs', () => {
    it('finds the docs', () => {
        expect(DOCS).toContain('README.md');
        expect(DOCS.filter((doc) => doc.startsWith(`${ADR_DIR}/`)).length).toBeGreaterThan(5);
    });

    it('links only to files and #anchors that exist', () => {
        const broken: string[] = [];
        for (const doc of DOCS) {
            for (const target of localLinks(split(read(doc)).prose)) {
                const [path, anchor] = target.split('#');
                const file = path ? (path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(doc), path)) : doc;
                if (!isTracked(file)) broken.push(`${doc}: ${target}`);
                else if (anchor && file.endsWith('.md') && !anchors(read(file)).has(anchor))
                    broken.push(`${doc}: ${target} (no such heading)`);
            }
        }
        expect(broken).toEqual([]);
    });

    it(`keeps in docs/media/ only files a doc shows, each under the clips' limit (MAX_BYTES, scripts/clips.ts)`, () => {
        const shown = new Set(
            DOCS.flatMap((doc) =>
                localLinks(split(read(doc)).prose).map((target) =>
                    posix.join(posix.dirname(doc), target.split('#')[0] ?? '')
                )
            )
        );
        const media = FILES.filter((file) => file.startsWith('docs/media/'));
        expect(media.length).toBeGreaterThan(0);
        expect(media.filter((file) => !shown.has(file))).toEqual([]);
        expect(media.filter((file) => statSync(join(ROOT, file)).size > MAX_BYTES)).toEqual([]);
    });

    it('names from the code only pages and sections that exist: docs/<page>.md, "One" and "Two", or docs/<page>.md#one', () => {
        const broken: string[] = [];
        let named = 0;
        for (const file of FILES.filter((name) => /\.(?:ts|css|html)$/.test(name) && existsSync(join(ROOT, name)))) {
            // A comment's lines as one: a section's name may run over two
            const text = read(file).replace(/\n\s*(?:\/\/|\*(?!\/))?\s*/g, ' ');
            for (const [mention, page = '', anchor, list = ''] of text.matchAll(
                /(docs\/[\w/-]+\.md)(?:#([\w-]+))?(?:, ((?:"[^"]+"(?:, | and | or |; )?)+))?/g
            )) {
                if (!isTracked(page) || (anchor && !anchors(read(page)).has(anchor)))
                    broken.push(`${file}: ${mention}`);
                if (!isTracked(page) || !list) continue;
                const { prose } = split(read(page));
                for (const [, section = ''] of list.matchAll(/"([^"]+)"/g)) {
                    named++;
                    if (!prose.match(/^#{1,6} .+$/gm)?.some((heading) => heading.replace(/^#+ /, '') === section))
                        broken.push(`${file}: ${page}, "${section}"`);
                }
            }
        }
        expect(named).toBeGreaterThan(20);
        expect(broken).toEqual([]);
    });

    it('gives every image a text for screen readers', () => {
        expect(
            DOCS.flatMap((doc) => imagesWithoutAlt(split(read(doc)).prose).map((image) => `${doc}: ${image}`))
        ).toEqual([]);
    });

    it('centres every picture in a block, with a width; pictures side by side share a height', () => {
        const shown = DOCS.flatMap((doc) => split(read(doc)).prose.match(IMG) ?? []);
        expect(shown.length).toBeGreaterThan(10);
        expect(DOCS.flatMap(layoutFaults)).toEqual([]);
        expect(read('CLAUDE.md')).toContain(`at most ${ROW_MAX} px a row`);
    });

    it('names only repo paths that exist', () => {
        const missing = DOCS.flatMap((doc) =>
            pathsIn(split(current(read(doc))).prose)
                .filter((path) => !isTracked(path))
                .map((path) => `${doc}: ${path}`)
        );
        expect(missing).toEqual([]);
    });

    it('names only file names that exist', () => {
        const missing = DOCS.flatMap((doc) =>
            fileNamesIn(split(current(read(doc))).prose)
                .filter((name) => !NAMES.has(name))
                .map((name) => `${doc}: ${name}`)
        );
        expect(missing).toEqual([]);
    });

    it('names only npm scripts that exist', () => {
        const unknown = DOCS.flatMap((doc) =>
            [...read(doc).matchAll(/\bnpm run ([\w:.-]+)/g)]
                .map(([, script = '']) => script.replace(/[.,]+$/, '')) // a sentence's last word
                .filter((script) => !SCRIPTS.has(script))
                .map((script) => `${doc}: npm run ${script}`)
        );
        expect(unknown).toEqual([]);
    });

    it('lists every doc page in the README and every ADR in the ADR index', () => {
        const readme = read('README.md');
        const pages = DOCS.filter((doc) => doc.startsWith('docs/') && !doc.startsWith(`${ADR_DIR}/`));
        for (const page of pages) expect(readme, page).toContain(`](${page})`);
        const index = read(`${ADR_DIR}/README.md`);
        const adrs = DOCS.map((doc) => posix.relative(ADR_DIR, doc)).filter((file) => /^\d{4}-[^/]+\.md$/.test(file));
        expect(adrs.length).toBeGreaterThan(0);
        for (const adr of adrs) expect(index, adr).toContain(`](${adr})`);
    });

    it('maps every test file in docs/checks.md', () => {
        const checks = read('docs/checks.md');
        const tests = FILES.filter(
            (file) =>
                existsSync(join(ROOT, file)) &&
                /^(src|server|shared|scripts|vite-plugins|tests)\/.+\.test\.ts$|^e2e\/.+\.spec\.ts$/.test(file)
        );
        expect(tests.filter((file) => !checks.includes(`\`${file}\``))).toEqual([]);
    });

    it('gives every diagram a title and a description for screen readers', () => {
        const bare = DOCS.flatMap((doc) =>
            [...read(doc).matchAll(/```mermaid\n([\s\S]*?)```/g)]
                .filter(([, diagram = '']) => !/^\s*accTitle: \S/m.test(diagram) || !/^\s*accDescr: \S/m.test(diagram))
                .map(() => doc)
        );
        expect(bare).toEqual([]);
    });

    it('writes every ADR from the template: status, date, links, then context, decision, consequences', () => {
        const adrs = DOCS.filter((doc) => /^docs\/adr\/\d{4}-[^/]+\.md$/.test(doc));
        for (const adr of adrs) {
            const text = read(adr);
            expect(text, adr).toMatch(
                /^# ADR \d{4}: .+\n\n- Status: (Proposed|Accepted|Superseded by .+)\n- Date: \d{4}-\d{2}-\d{2}\n- Links: .+\n/
            );
            const sections = ['## Context', '## Decision', '## Consequences'];
            // Errata (ADR 0016) come last, if any
            const headings = text.match(/^## .+$/gm) ?? [];
            expect(headings, adr).toEqual(headings.length > 3 ? [...sections, '## Errata'] : sections);
        }
    });

    it('dates each erratum and gives what changed (ADR 0016)', () => {
        const adrs = DOCS.filter((doc) => /^docs\/adr\/\d{4}-[^/]+\.md$/.test(doc));
        const errata = adrs.flatMap((adr) => {
            const [, section = ''] = read(adr).split(/^## Errata\n/m);
            return section
                .split('\n')
                .filter((line) => line.trim() !== '')
                .map((line) => [adr, line] as const);
        });
        expect(errata.length).toBeGreaterThan(0);
        for (const [adr, line] of errata) expect(line, adr).toMatch(/^- \d{4}-\d{2}-\d{2}, [^:]+: .+ → .+$/);
    });

    it('refers only to ADRs that exist, in every tracked text file (links to other repos aside)', () => {
        const adrs = new Set(
            FILES.map((file) => file.match(/^docs\/adr\/(\d{4})-/)?.[1]).filter((id): id is string => !!id)
        );
        const text = FILES.filter(
            (file) =>
                !/\.(png|jpe?g|gif|webp|avif|ico|svg|woff2?|ttf|otf|pdf|zip|gz)$/i.test(file) &&
                file !== 'package-lock.json' &&
                existsSync(join(ROOT, file))
        );
        const missing = text.flatMap((file) =>
            [
                ...read(file)
                    .replace(/https?:\/\/\S+/g, '')
                    .matchAll(/\b(?:ADR |docs\/adr\/)(\d{4})\b/g)
            ]
                .map(([, id = '']) => id)
                .filter((id) => !adrs.has(id))
                .map((id) => `${file}: ADR ${id}`)
        );
        expect(missing).toEqual([]);
    });

    it('lists in docs/api.md every error code of shared/api.ts, with its status', () => {
        const rows = [
            ...(read('docs/api.md').split('## Errors')[1] ?? '').matchAll(/^\| `([a-z-]+)` +\| (\d{3}) +\|/gm)
        ].map(([, code = '', status = '']) => [code, Number(status)]);
        expect(rows).toEqual(Object.entries(ERRORS));
    });

    it('shows in docs/design/fish.md every part of shared/fish.ts, in order', () => {
        expect(designRow('Tail')).toEqual([...TAILS]);
        expect(designRow('Body')).toEqual([...BODIES]);
        expect(designRow('Eye')).toEqual([...EYES]);
        expect(designRow('Size')).toEqual(SIZES.map(String));
    });

    it('names in docs/design/visitor.md every shape of shared/fish.ts as the English words do, in order', () => {
        const { tails, bodies, eyes, sizes } = en.maker;
        expect(readAsRow('Tail')).toEqual([[...TAILS], TAILS.map((tail) => tails[tail])]);
        expect(readAsRow('Body')).toEqual([[...BODIES], BODIES.map((body) => bodies[body])]);
        expect(readAsRow('Eye')).toEqual([[...EYES], EYES.map((eye) => eyes[eye])]);
        expect(readAsRow('Size')).toEqual([SIZES.map(String), SIZES.map((size) => sizes[size])]);
    });

    it('counts in docs/design/fish.md the shapes and the widest fish of shared/fish.ts', () => {
        const design = read('docs/design/fish.md');
        const shapes = TAILS.length * BODIES.length * EYES.length * SIZES.length;
        const widest = Math.max(
            ...TAILS.flatMap((tail) =>
                BODIES.flatMap((body) =>
                    EYES.flatMap((eye) =>
                        SIZES.map(
                            (size) => drawFish({ tail, body, eye, size, colours: { tail: 0, body: 0, eye: 0 } }).length
                        )
                    )
                )
            )
        );
        expect(design).toContain(`That makes ${shapes} shapes`);
        expect(design).toContain(`The widest fish is ${widest} characters.`);
    });

    describe('CI job names', () => {
        const workflows = FILES.filter((file) => /^\.github\/workflows\/.+\.ya?ml$/.test(file));
        // Job `name:` sits at 8 spaces; a matrix value reads as its key, the way docs/checks.md writes it.
        const jobs = workflows.flatMap((file) =>
            [...read(file).matchAll(/^ {8}name: (.+)$/gm)].map(([, name = '']) =>
                name.replace(/\$\{\{\s*matrix\.(\w+)\s*\}\}/g, '$1').trim()
            )
        );

        it('lists exactly the workflow jobs in the docs/checks.md table, as GitHub shows them', () => {
            // Rows of the CI table: first cell a workflow file, second the job. Non-workflow rows (Vercel) fall out.
            const documented = [...read('docs/checks.md').matchAll(/^\| `[^`|]+\.ya?ml` +\| ([^|]+?) +\|/gm)].map(
                ([, job = '']) => job
            );
            expect(jobs.length).toBeGreaterThan(3);
            expect(documented.toSorted(byName)).toEqual(jobs.toSorted(byName));
        });

        it('requires on main (docs/checks.md) only checks that exist', () => {
            // Rows of the CI table whose last cell, "Required on main", says yes
            const required = [...read('docs/checks.md').matchAll(/^\| [^|]+\| ([^|]+?) +\|[^|]+\| yes +\|$/gm)].map(
                ([, name = '']) => name
            );
            expect(required.length).toBeGreaterThan(2);
            // "Vercel" is the deployment check, not a workflow job.
            expect(required.filter((name) => name !== 'Vercel' && !jobs.includes(name))).toEqual([]);
        });
    });

    it('keeps each ADR index row in step with its file: title, date and status', () => {
        const index = read(`${ADR_DIR}/README.md`);
        const rows = [
            ...index.matchAll(/^\| \[(\d{4})\]\(([^)]+)\)\s*\|\s*([^|]+?)\s*\|\s*([\d-]+)\s*\|\s*([^|]+?)\s*\|$/gm)
        ];
        const adrFiles = FILES.filter((file) => /^docs\/adr\/\d{4}-[^/]+\.md$/.test(file));
        expect(rows.length).toBe(adrFiles.length);
        for (const [, id, file = '', title, date, status] of rows) {
            const text = read(`${ADR_DIR}/${file}`);
            expect(text.split('\n')[0], id).toBe(`# ADR ${id}: ${title}`);
            expect(text, id).toContain(`- Date: ${date}`);
            expect(text, id).toContain(`- Status: ${status}`);
        }
    });
});
