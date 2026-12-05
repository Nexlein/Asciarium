// Relative imports name the .ts file itself: Vercel runs them (proved on a preview, docs/architecture.md), plain node
// runs them for the scripts, Vite and Vitest resolve them. A .js specifier would work in some of these places only.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

const files = execFileSync('git', ['ls-files', '*.ts'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

// from '...', import '...', import('...'): the relative specifiers only
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

describe('relative imports', () => {
    it('finds the code', () => {
        expect(files).toContain('api/[route].ts');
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
