// The seabed's living things that change their characters (docs/adr/0028-the-seabed-is-drawn-at-random.md): each
// drawn in its poses, which src/tank/seabed/life.ts shows in turn. Pure: no page.
import { art } from './grid.ts';
import type { Sprite } from './grid.ts';

/** A crab's characters: its eyes stand out. */
function crabClass(ch: string): string {
    return ch === 'o' ? 'crab-eye' : 'crab';
}

/** A crab's two steps: its legs cross and open. */
export function crab(): Sprite[] {
    return ['(\\/)  (\\/)\n \\_(oo)_/\n  /|  |\\', '(\\/)  (\\/)\n \\_(oo)_/\n  |\\  /|'].map((text) =>
        art(text, crabClass)
    );
}

/** A clam, shut, then open on its pearl: its foot on the same row. */
export function clam(): { shut: Sprite; open: Sprite } {
    return {
        shut: art('\n\n _.-._\n(_____)', () => 'shell'),
        open: art(' _.-._\n/_____\\\n  (o)\n\\_____/', (ch) => ('(o)'.includes(ch) ? 'pearl' : 'shell'))
    };
}

/** A worm's plume, out, and pulled into its tube. */
export const PLUME = { out: ['Y', '*'], in: '.' } as const;

/** Eyes in a cave, open, and as they blink. */
export const EYES = { open: '°°', shut: '--' } as const;

/** A snail, crawling to the right. */
export function snail(): Sprite {
    return art("_(@)_/'", (ch) => ('(@)'.includes(ch) ? 'snail-shell' : 'snail'));
}

/** A seahorse, facing right. */
export function seahorse(): Sprite {
    return art('  _\n ( o>\n  ) )\n (_(\n   )', (ch) => (ch === 'o' ? 'seahorse-eye' : 'seahorse'));
}
