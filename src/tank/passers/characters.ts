// A creature that passes by in characters, as large as a fish's: laid one after the other along the lines of its parts,
// its outlines, its arms, its threads, each turned the way its line goes. Pure: no page.
import type { Place } from '../low-poly/solids.ts';
import type { Step } from '../low-poly/tones.ts';
import type { Tint } from '../seabed/low-poly/tints.ts';
import { MIDWAY, isInside } from './parts.ts';
import type { Creature, Moment, Part } from './parts.ts';

/** A character: its middle, how far it is turned, in radians, its size, in CSS pixels, and its colour, none for the
 * page's own: an eye stands out on night and day alike. */
export interface Glyph {
    text: string;
    x: number;
    y: number;
    turn: number;
    size: number;
    tint?: Tint;
}

/** The tone of a character's colour in each theme: thin as it is, it stands out from the water, at least 3 to 1. */
export const TONES = { night: 3, day: 0 } as const satisfies Record<'night' | 'day', Step>;

/** The size of an outline's characters, of a limb's unless told, and of an eye or a mark, in CSS pixels. */
const [OUTLINE, SMALL] = [20, 17] as const;
/** How much of its size a character takes along a line: on an outline, upright, and any other. */
const TAKES = { outline: 0.7, upright: 0.72, level: 0.56 } as const;
/** Characters that stand upright. */
const UPRIGHTS = '(){}[]|!:';
/** The way a slash runs as it stands, in radians. */
const SLASH = 1.05;
/** An outline nearer level, or nearer upright, than this takes a character that runs so, in radians. */
const [LEVEL, UPRIGHT] = [0.5, 1.2] as const;
/** A limb this wide, half its width in CSS pixels, shows both its sides. */
const WIDE = 6.4;

type Hull = Extract<Part, { kind: 'hull' }>;
type Limb = Extract<Part, { kind: 'limb' }>;

/** This angle, between a quarter turn back and one on: a line runs either way alike. */
const folded = (angle: number) => angle - Math.PI * Math.round(angle / Math.PI);
const isUpright = ({ text, across }: Limb) => !across && UPRIGHTS.includes(text![0]!);

/** How long each stretch of a line is. */
const stretches = (line: readonly Place[]): number[] =>
    line.slice(1).map(([x, y], at) => Math.hypot(x - line[at]![0], y - line[at]![1]));
const longOf = (line: readonly Place[]) => stretches(line).reduce((sum, each) => sum + each, 0);

/** A hull's outline, closed. */
const roundOf = ({ outline }: Hull): Place[] => [...outline, outline[0]!].map(([x, y]) => [x, y]);

/** How many characters a part's line takes. */
function countOf(part: Part): number {
    if (part.text === undefined) return 0;
    if (part.kind === 'hull') return Math.round(longOf(roundOf(part)) / ((part.size ?? OUTLINE) * TAKES.outline));
    if (part.kind !== 'limb') return 1;
    const takes = isUpright(part) ? TAKES.upright : TAKES.level;
    return Math.max(1, Math.round(longOf(part.line) / ((part.size ?? SMALL) * takes)));
}

/** A line in even steps: the middle of each, and the way it runs. */
function steps(line: readonly Place[], count: number): { x: number; y: number; runs: number }[] {
    const lengths = stretches(line);
    const long = longOf(line);
    const pointAt = (share: number): Place => {
        let left = share * long;
        let at = 0;
        while (at < lengths.length - 1 && left > lengths[at]!) left -= lengths[at++]!;
        const [[fromX, fromY], [toX, toY]] = [line[at]!, line[at + 1]!];
        const along = left / (lengths[at]! || 1);
        return [fromX + (toX - fromX) * along, fromY + (toY - fromY) * along];
    };
    return Array.from({ length: count }, (_, at) => {
        const [[fromX, fromY], [toX, toY]] = [pointAt(at / count), pointAt((at + 1) / count)];
        return { x: (fromX + toX) / 2, y: (fromY + toY) / 2, runs: Math.atan2(toY - fromY, toX - fromX) };
    });
}

/** An outline in characters: brackets up its sides, slashes at its shoulders, its own along its top and its foot. */
function outlined(hull: Hull, count: number): Glyph[] {
    const { outline, text, tint, size = OUTLINE } = hull;
    const [middle, waist] = [0, 1].map((axis) => outline.reduce((sum, at) => sum + at[axis]!, 0) / outline.length);
    return steps(roundOf(hull), count).map(({ x, y, runs }): Glyph => {
        const angle = folded(runs);
        const slash = angle < 0 ? '/' : '\\';
        const [character, stands] =
            Math.abs(angle) < LEVEL
                ? [text![y < waist! ? 0 : 1]!, 0]
                : Math.abs(angle) > UPRIGHT
                  ? [x < middle! ? '(' : ')', Math.PI / 2]
                  : [slash, Math.sign(angle) * SLASH];
        return { text: character, x, y, turn: folded(angle - stands), size, tint };
    });
}

/** A hull in one character, at its middle. */
function faced({ outline, face, tint, size = OUTLINE, turn = 0 }: Hull): Glyph {
    const [x, y] = [0, 1].map((axis) => {
        const all = outline.map((at) => at[axis]!);
        return (Math.min(...all) + Math.max(...all)) / 2;
    });
    return { text: face!, x: x!, y: y!, turn, size, tint };
}

/** A limb's row of characters along this line, or across it, where it bends one way or the other. */
function rowOf(limb: Limb, line: readonly Place[], count: number, here: string, there: string): Glyph[] {
    const { tint, tip, size = SMALL } = limb;
    const stands = isUpright(limb) ? Math.PI / 2 : 0;
    return steps(line, count).map(({ x, y, runs }, at, all): Glyph => {
        const [last, next] = [all[Math.max(0, at - 1)]!.runs, all[Math.min(count - 1, at + 1)]!.runs];
        const text = folded(next - last) > 0 === Math.sin(runs) > 0 ? here : there;
        return { text: (at === count - 1 && tip) || text, x, y, turn: folded(runs - stands), size, tint };
    });
}

/** A side of a limb, most of its half width off its line. */
function sideOf({ line, widths }: Limb, way: 1 | -1): Place[] {
    return line.map(([x, y], at): Place => {
        const [fromX, fromY] = line[Math.max(0, at - 1)]!;
        const [toX, toY] = line[Math.min(line.length - 1, at + 1)]!;
        const off = (way * 0.8 * widths[at]!) / (Math.hypot(toX - fromX, toY - fromY) || 1);
        return [x - (toY - fromY) * off, y + (toX - fromX) * off];
    });
}

/** A limb in characters: one row, or one up each side. */
function limbed(limb: Limb, count: number): Glyph[] {
    const [here, there = here] = Array.from(limb.text!) as [string, string?];
    if (here === there || limb.across || Math.max(...limb.widths) < WIDE)
        return rowOf(limb, limb.line, count, here, there);
    return [...rowOf(limb, sideOf(limb, 1), count, here, here), ...rowOf(limb, sideOf(limb, -1), count, there, there)];
}

/** A creature in characters, at any moment, the last painted over the others. How many each part takes is told once, or
 * some would come and go as it swims. */
export function glyphsOfCreature(partsAt: Creature): (moment: Moment) => Glyph[] {
    const counts = partsAt(MIDWAY).map(countOf);
    return (moment) => {
        let glyphs: Glyph[] = [];
        for (const [at, part] of partsAt(moment).entries()) {
            if (part.kind === 'hull') {
                if (!part.face && !part.text) continue;
                // What it stands in front of goes
                const outline = roundOf(part);
                glyphs = glyphs.filter(({ x, y }) => !isInside(outline, x, y));
                glyphs.push(...(part.face ? [faced(part)] : outlined(part, counts[at]!)));
            } else if (!part.text) continue;
            else if (part.kind === 'limb') glyphs.push(...limbed(part, counts[at]!));
            else {
                const [x, y] = part.at;
                const glyph: Glyph = { text: part.text, x, y, turn: 0, size: SMALL };
                glyphs.push(part.kind === 'eye' ? glyph : { ...glyph, tint: part.tint });
            }
        }
        return glyphs;
    };
}
