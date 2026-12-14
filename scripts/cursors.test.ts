// The tank's cursors as committed (scripts/cursors.ts): the files in public/cursors/ and src/styles/cursors.css as the
// drawings make them, and nothing else in public/cursors/. npm run media:cursors draws them again.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CURSORS_OUT, cursorOutputs } from './cursors.ts';

const root = resolve(import.meta.dirname, '..');

describe('the cursors as committed', () => {
    it('are as the drawings make them, and nothing else is there: npm run media:cursors draws them again', async () => {
        const files = await cursorOutputs();
        for (const [path, text] of files) expect(readFileSync(resolve(root, path), 'utf8'), path).toBe(text);
        const drawn = [...files.keys()].filter((path) => path.startsWith(`${CURSORS_OUT}/`));
        expect(
            readdirSync(resolve(root, CURSORS_OUT))
                .map((name) => `${CURSORS_OUT}/${name}`)
                .toSorted()
        ).toEqual(drawn.toSorted());
    });
});
