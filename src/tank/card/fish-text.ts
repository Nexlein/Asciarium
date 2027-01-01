// A fish as text, to paste in a message (docs/adr/0087-share-and-take-a-fish-away.md): its line of characters with a
// few bubbles from its mouth, drawn each time; its name and number; its link. Each line stands alone: a message's font
// is seldom monospace. Pure: no page.
import type { Fish } from '../../../shared/fish.ts';
import type { Lang } from '../../core/lang.ts';
import { lineOf, textOf } from '../draw/line.ts';
import { drawCount } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { glyph } from '../world/glyphs.ts';
import { numberText } from '../words.ts';

/** The bubbles: how many, each so many spaces after the one before, and the characters they come in. */
const BUBBLES = { count: [2, 5], gap: [1, 3], glyphs: '.·°ºo' } as const;

/** This fish, its name and its link, a line each. */
export function fishText(fish: Fish, link: string, random: Random, lang: Lang): string {
    const bubbles = Array.from(
        { length: drawCount(random, BUBBLES.count) },
        () => ' '.repeat(drawCount(random, BUBBLES.gap)) + glyph(random, BUBBLES.glyphs)
    );
    const line = textOf(lineOf(fish, 'right').flatMap(({ glyphs }) => glyphs));
    return `${line}${bubbles.join('')}\n${fish.name} ${numberText(fish.number, lang)}\n${link}`;
}
