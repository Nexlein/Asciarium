// The built site served for a script that draws from the real page (brand-images.ts, fish-picture.ts).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const PORT = 4190;

/** Serves `dist/` with `vite preview`, on a port of its own: its address, and what stops it. */
export async function servePreview(): Promise<{ address: string; stop: () => void }> {
    // Node runs Vite's own script: no npx, no process group, so the same on Windows
    const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin', 'vite.js');
    const preview = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort']);
    await new Promise((ready, fail) => {
        preview.stdout.on('data', (data) => String(data).includes(String(PORT)) && ready(0));
        preview.on('exit', (code) => fail(new Error(`vite preview stopped (code ${code}): is port ${PORT} taken?`)));
    });
    return { address: `http://localhost:${PORT}`, stop: () => preview.kill() };
}
