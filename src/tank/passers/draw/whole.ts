// The whole of a creature that passes by, turned and faced the way it goes (docs/adr/0077-passers-by.md): its parts
// themselves move, not their drawing, so the light still falls on it from where it stands, and its pixels stay square.
// Pure: no page.
import { turned } from '../../../../shared/fish.ts';
import type { Point } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import type { Creature, Part } from '../parts.ts';

/** What a part is written in, turned round with it. */
const seen = (text: string | undefined, isMirrored: boolean) => (text && isMirrored ? turned(text) : text);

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
