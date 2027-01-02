// A fish as text, to paste in a message (docs/adr/0087-share-and-take-a-fish-away.md): its line of characters,
// facing either way, with a few bubbles from its mouth, drawn each time; its name and number; its link. Each line
// stands alone: a message's font is seldom monospace. Pure: no page.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { drawFacing, lineOf, textOf } from '../draw/fish/line.ts';
import { drawCount } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { glyph } from '../world/glyphs.ts';
import { numberText } from '../words.ts';

/** The bubbles: how many, each so many spaces after the one before, and the characters they come in. */
const BUBBLES = { count: [2, 5], gap: [1, 3], glyphs: '.·°ºo' } as const;

/** This fish, its name and its link, a line each. */
export function fishText(fish: Fish, link: string, random: Random, lang: Lang): string {
    const bubbles = Array.from({ length: drawCount(random, BUBBLES.count) }, () => ({
        gap: ' '.repeat(drawCount(random, BUBBLES.gap)),
        bubble: glyph(random, BUBBLES.glyphs)
    }));
    const facing = drawFacing(random);
    const line = textOf(lineOf(fish, facing).flatMap(({ glyphs }) => glyphs));
    // Away from its mouth, on whichever side it is
    const drawn =
        facing === 'left'
            ? bubbles
                  .toReversed()
                  .map(({ gap, bubble }) => bubble + gap)
                  .join('') + line
            : line + bubbles.map(({ gap, bubble }) => gap + bubble).join('');
    return `${drawn}\n${fish.name} ${numberText(fish.number, lang)}\n${link}`;
}
