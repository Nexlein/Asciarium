// The tank's cursors (src/tank/pixel-art/cursors.ts) written to public/cursors/: each one in each theme, at the page's
// size and at twice it. These files are committed outputs, drawn again when a drawing or a theme's colours change
// (src/tank/pixel-art/cursors.test.ts fails until they are). Usage: npm run media:cursors
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CURSOR_DIR, cursorFiles } from '../src/tank/pixel-art/cursors.ts';
import { THEMES } from '../src/ui/themes.ts';

const dir = resolve(import.meta.dirname, '..', 'public', CURSOR_DIR);
mkdirSync(dir, { recursive: true });
const files = cursorFiles(THEMES);
// A cursor or a theme gone takes its files with it
for (const name of readdirSync(dir)) if (!files.has(name)) rmSync(join(dir, name));
for (const [name, svg] of files) writeFileSync(join(dir, name), svg);
console.log(`${files.size} cursors in public/${CURSOR_DIR}/`);
