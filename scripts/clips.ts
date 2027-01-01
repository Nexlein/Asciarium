// The docs' clips (e2e/clips.spec.ts): the production build in Chromium, each moment recorded by Playwright as the
// gallery's floors are drawn (scripts/gallery.ts), on this machine, then cut and turned into a GIF by ffmpeg, a palette
// of its own made from each clip's frames, into docs/media/ (GitHub plays a GIF in a page, not a video). The spec saves
// the downloads the docs show beside the videos; they go to docs/media/ at half their size (STILLS), still sharp at the
// width the docs show them. These files are committed
// outputs, recorded again by hand when the look changes. A Node script rather than a shell line in package.json: npm
// runs scripts in cmd.exe on Windows.
// Usage, after a build (npm run media:clips builds first): node scripts/clips.ts. Any argument goes to Playwright,
// e.g. --grep feeding for one clip again. Needs ffmpeg on the PATH.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { POSTCARD } from '../src/tank/picture/postcard.ts';

const ROOT = resolve(import.meta.dirname, '..');
/** Where the spec writes what to cut from each video (not tracked), and where the GIFs and the stills go. */
export const CLIPS = resolve(ROOT, 'clips');
export const MEDIA = resolve(ROOT, 'docs/media');
/** The downloads the docs show, as the spec saves them in CLIPS and this script writes them to MEDIA, and how wide: a
 * picture in each theme, and a sticker. */
export const STILLS = {
    'postcard.png': POSTCARD.width,
    'postcard-daylight.png': POSTCARD.width,
    'sticker.png': 600
} as const;

/** What to cut from a test's video, in seconds of it; for a close look, the box to keep, in its pixels; the GIF's
 * width, when narrower than what is kept, the height following. */
export interface Clip {
    name: string;
    video: string;
    from: number;
    length: number;
    crop?: { x: number; y: number; width: number; height: number };
    width?: number;
}

/** Frames a second and colours: a fish swims smoothly at this rate, and the tank's inks fit in this many. The most a
 * GIF may weigh: a page of the docs loads every one it shows; tests/docs.test.ts holds every file in docs/media/ to
 * it. */
const FPS = 12;
const COLOURS = 128;
export const MAX_BYTES = 1.5 * 1024 * 1024;

/** The ffmpeg filter for a clip: its frames, cropped and scaled, the video's flicker smoothed out (a frame then
 * changes only where something moved), then one palette made from them all and laid over them, undithered, each
 * frame drawing only what changed. */
function filter({ crop, width }: Clip): string {
    const frames = [
        `fps=${FPS}`,
        ...(crop ? [`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`] : []),
        ...(width ? [`scale=${width}:-2:flags=lanczos`] : []),
        'hqdn3d=2:2:8:8'
    ].join(',');
    return `${frames},split[a][b];[a]palettegen=max_colors=${COLOURS}:stats_mode=diff[palette];[b][palette]paletteuse=dither=none:diff_mode=rectangle`;
}

/** Cuts a clip from its video into docs/media/<name>.gif; how many bytes it weighs. */
function cut(clip: Clip): number {
    const gif = resolve(MEDIA, `${clip.name}.gif`);
    const run = spawnSync(
        'ffmpeg',
        // -ss before -i: ffmpeg seeks, then decodes from there, to the frame
        [
            '-v',
            'error',
            '-y',
            '-ss',
            Math.max(clip.from, 0).toFixed(2),
            '-t',
            clip.length.toFixed(2),
            '-i',
            clip.video
        ].concat(['-vf', filter(clip), '-loop', '0', gif]),
        { stdio: 'inherit' }
    );
    if (run.status !== 0) throw new Error(`ffmpeg could not turn ${clip.video} into ${gif}`);
    const bytes = statSync(gif).size;
    console.log(`media: ${relative(ROOT, gif)} ${(bytes / 1024).toFixed(0)} KB`);
    return bytes;
}

/** Writes this still from CLIPS to MEDIA, `width` pixels wide, the height following. */
function scaleDown(file: string, width: number): void {
    const still = resolve(MEDIA, file);
    const run = spawnSync(
        'ffmpeg',
        ['-v', 'error', '-y', '-i', resolve(CLIPS, file), '-vf', `scale=${width}:-2:flags=lanczos`, still],
        { stdio: 'inherit' }
    );
    if (run.status !== 0) throw new Error(`ffmpeg could not scale ${file} into ${still}`);
    console.log(`media: ${relative(ROOT, still)} ${(statSync(still).size / 1024).toFixed(0)} KB`);
}

if (import.meta.main) {
    // Before the recording, which takes minutes
    if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error) {
        throw new Error(
            'ffmpeg is not on the PATH: install it (https://ffmpeg.org/download.html), then run this again.'
        );
    }
    // Each run's own: a run of one clip (--grep) cuts that one only, and a run with no clip to cut finds the folder
    rmSync(CLIPS, { recursive: true, force: true });
    mkdirSync(CLIPS, { recursive: true });
    mkdirSync(MEDIA, { recursive: true });
    const run = spawnSync(
        process.execPath,
        ['node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2)],
        // playwright.config.ts: the clips project only
        { cwd: ROOT, env: { ...process.env, CLIPS: '1' }, stdio: 'inherit' }
    );
    if (run.status !== 0) throw new Error('The recording failed: no GIF written');
    const weights = readdirSync(CLIPS)
        .filter((file) => file.endsWith('.json'))
        .map((file) => JSON.parse(readFileSync(resolve(CLIPS, file), 'utf8')) as Clip)
        .map((clip) => ({ name: clip.name, bytes: cut(clip) }));
    for (const [file, width] of Object.entries(STILLS)) if (existsSync(resolve(CLIPS, file))) scaleDown(file, width);
    // What was cut is in docs/media/ now; a failed cut above leaves the folder, to look into
    rmSync(CLIPS, { recursive: true, force: true });
    const heavy = weights.filter(({ bytes }) => bytes > MAX_BYTES).map(({ name }) => name);
    if (heavy.length)
        throw new Error(`Over ${MAX_BYTES / 1024 / 1024} MB, to cut shorter or smaller: ${heavy.join(', ')}`);
}
