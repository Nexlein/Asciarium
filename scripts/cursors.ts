// The tank's cursors (src/tank/pixel-art/cursors.ts) written out: each one in each theme at the page's size and at
// twice it, in public/cursors/, and the stylesheet naming them, src/styles/cursors.css, formatted as Prettier would,
// each file by a hash of what it holds. These files are committed outputs, drawn again when a drawing or a theme's
// colours change (scripts/cursors.test.ts fails until they are). Usage: npm run media:cursors
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as prettier from 'prettier';
import { CURSOR_DIR, cursorCss, cursorFiles } from '../src/tank/pixel-art/cursors.ts';

const root = resolve(import.meta.dirname, '..');

/** Where the cursors' files go, from the repository's root. */
export const CURSORS_OUT = `public/${CURSOR_DIR}`;

/** Every file this writes, by its path from the repository's root, with what it holds. */
export async function cursorOutputs(): Promise<Map<string, string>> {
    const svgs = cursorFiles();
    const files = new Map([...svgs].map(([name, svg]) => [`${CURSORS_OUT}/${name}`, svg]));
    // Eight hex digits of its SHA-256: a new drawing, a new address
    const versionOf = (name: string) => {
        const svg = svgs.get(name);
        if (svg === undefined) throw new Error(`No cursor file ${name}`);
        return createHash('sha256').update(svg).digest('hex').slice(0, 8);
    };
    const css = 'src/styles/cursors.css';
    // Its indent and width come from .editorconfig, as for the CLI
    const options = await prettier.resolveConfig(join(root, css), { editorconfig: true });
    files.set(css, await prettier.format(cursorCss(versionOf), { ...options, filepath: css }));
    return files;
}

if (import.meta.main) {
    const files = await cursorOutputs();
    const dir = join(root, CURSORS_OUT);
    mkdirSync(dir, { recursive: true });
    // A cursor or a theme gone takes its files with it
    for (const name of readdirSync(dir)) if (!files.has(`${CURSORS_OUT}/${name}`)) rmSync(join(dir, name));
    for (const [path, text] of files) writeFileSync(join(root, path), text);
    console.log(`${files.size} files: ${CURSORS_OUT}/ and the stylesheet`);
}
