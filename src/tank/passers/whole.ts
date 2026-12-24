// The whole of a creature that passes by, turned and faced the way it goes (docs/adr/0077-passers-by.md): its parts
// themselves move, not their drawing, so the light still falls on it from where it stands, and its pixels stay square.
// Pure: no page.
import type { Place, Point } from '../low-poly/solids.ts';
import type { Creature, Part } from './parts.ts';

/** The characters that look the other way, seen from behind. */
const MIRRORED: Readonly<Record<string, string>> = {
    '<': '>',
    '>': '<',
    '(': ')',
    ')': '(',
    '[': ']',
    ']': '[',
    '{': '}',
    '}': '{'
};

/** Looking left, a character that stands alone looks the other way. Of two, each already stands where its line bends
 * its way. */
const seen = (text: string | undefined, isMirrored: boolean) =>
    text !== undefined && isMirrored && text.length === 1 ? (MIRRORED[text] ?? text) : text;

/** This creature `size` times as large, turned and faced as its moment says. */
export function whole(creature: Creature, size = 1): Creature {
    return (moment) => {
        const { tilt, facing } = moment;
        const isMirrored = facing < 0;
        const [cos, sin] = [Math.cos(tilt) * size, Math.sin(tilt) * size];
        const place = ([x, y]: readonly [number, number, ...unknown[]]): Place => [
            x * facing * cos - y * sin,
            x * facing * sin + y * cos
        ];
        const point = ([x, y, z]: Point): Point => [...place([x, y]), z * size];
        return creature(moment).map((part): Part => {
            if (part.kind === 'hull')
                return Object.assign({}, part, {
                    outline: part.outline.map(point),
                    domes: part.domes.map(point),
                    face: seen(part.face, isMirrored),
                    size: part.size && part.size * size,
                    turn: tilt
                });
            if (part.kind === 'limb')
                return Object.assign({}, part, {
                    line: part.line.map(place),
                    widths: part.widths.map((width) => width * size),
                    text: seen(part.text, isMirrored),
                    tip: seen(part.tip, isMirrored),
                    size: part.size && part.size * size
                });
            return Object.assign({}, part, { at: place(part.at), size: part.size * size });
        });
    };
}
