// The creatures that pass by, pinned: what a few seeds draw, in each style, and the ways they take. The other tests say
// what must hold of any creature; here nearly any number of a drawing or of a way changes a hash. Changed on purpose,
// once looked at on the page: `npx vitest run src/tank/passers/pinned.test.ts -u`, and only the rows meant to move.
import { describe, expect, it } from 'vitest';
import { hash } from '../../../tests/fixtures.ts';
import { lightOf } from '../low-poly/light.ts';
import { runsOf } from '../low-poly/relief.ts';
import { tintsOf } from '../low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { glyphsOfCreature } from './draw/characters.ts';
import { startCrossing } from './crossing.ts';
import type { Waters } from './crossing.ts';
import { facesOfCreature } from './draw/facets.ts';
import { PHONE, WIDE } from './fixture.ts';
import { HABITS, KINDS } from './habits.ts';
import type { Kind } from './habits.ts';
import { INK, cloudOf } from './draw/ink.ts';
import { MIDWAY } from './parts.ts';
import type { Creature, Moment } from './parts.ts';
import { pixelsOf } from './draw/pixels.ts';
import { whole } from './draw/whole.ts';

const SEEDS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
/** Moments of a swim, in one posture after another, turned, and on its way round. */
const MOMENTS = Array.from({ length: 8 }, (_, at): Moment => ({
    ...MIDWAY,
    stroke: at / 8,
    sway: (at * 0.3) % 1,
    tuck: at % 3 ? 0 : at / 7,
    spread: Math.sin(at * 1.7),
    lean: Math.cos(at * 2.3),
    tilt: at % 2 ? 0 : at / 9,
    facing: at % 4 === 1 ? -0.6 : 1
}));

/** One hash for all of it, its numbers to the hundredth. */
const pin = (drawn: unknown) =>
    hash(JSON.stringify(drawn, (_, value) => (typeof value === 'number' ? Math.round(value * 100) / 100 || 0 : value)));

/** What these seeds draw at every moment: the creature's parts, and what each style makes of them. */
function drawings(draw: (seed: number) => Creature) {
    const paints = tintsOf(seeded(1));
    const all = SEEDS.map((seed) => {
        const creature = whole(draw(seed));
        return { creature, facesAt: facesOfCreature(creature, seed), glyphsAt: glyphsOfCreature(creature) };
    });
    const each = (at: (one: (typeof all)[number], moment: Moment) => unknown) =>
        pin(all.map((one) => MOMENTS.map((moment) => at(one, moment))));
    return {
        parts: each(({ creature }, moment) => creature(moment)),
        ascii: each(({ glyphsAt }, moment) => glyphsAt(moment)),
        facets: each(({ facesAt }, moment) => facesAt(moment)),
        pixel: each(({ creature }, moment) => {
            const drawing = pixelsOf(creature(moment), paints, lightOf(1));
            return [drawing.left, drawing.top, runsOf(drawing)];
        })
    };
}

/** The ways these seeds take, second after second, touched now and then. */
function ways(kind: Kind, room: Waters): string {
    return pin(
        SEEDS.map((seed) => {
            const left: unknown[] = [];
            let dyes = 0;
            const crossing = startCrossing(HABITS[kind], seeded(seed), room, {
                bubble: (...at) => left.push(['bubble', ...at]),
                ink: (...at) => left.push(['ink', ...at]),
                dye: () => dyes++
            });
            for (let step = 1; !crossing.isOver && step < 4000; step++) {
                crossing.step(0.1, room, step % 90 > 60);
                if (step % 110 === 0) crossing.touch({ x: crossing.x + 5, y: crossing.y - 5 });
                const { x, y, moment, glow } = crossing;
                if (step % 5 === 0) left.push([x, y, moment, glow, dyes]);
            }
            return left;
        })
    );
}

describe('a few seeds', { timeout: 15_000 }, () => {
    it('draw the same creatures, in each style, as pinned', () => {
        const drawn = Object.entries(HABITS).map(([kind, { draw }]) => [kind, drawings((seed) => draw(seeded(seed)))]);
        expect(Object.fromEntries(drawn)).toMatchInlineSnapshot(`
          {
            "jellyfish": {
              "ascii": "14532cb17c4ee4",
              "facets": "e37b34afec433",
              "parts": "153b2c679136db",
              "pixel": "e72eb76ca78b0",
            },
            "octopus": {
              "ascii": "f86bddba9fa10",
              "facets": "3ea770280b26e",
              "parts": "2ac77746f76e3",
              "pixel": "e70718ad6ef56",
            },
            "shrimp": {
              "ascii": "91f667abbf301",
              "facets": "b9204ceddebaa",
              "parts": "a58d7d263186a",
              "pixel": "43be17558e386",
            },
            "turtle": {
              "ascii": "1cd1411001651f",
              "facets": "1117a022a207ec",
              "parts": "5fff798d6e5e4",
              "pixel": "3cebf2a304607",
            },
          }
        `);
    });

    it('draw the same ink, as pinned', () => {
        expect(drawings((seed) => cloudOf(INK, seeded(seed)))).toMatchInlineSnapshot(`
          {
            "ascii": "4ee690fb00cfb",
            "facets": "100ee95d086aa0",
            "parts": "1fd462deae8ec9",
            "pixel": "3fbc9595dd83e",
          }
        `);
    });

    it('take the same ways, on a wide screen and a phone, as pinned', () => {
        const taken = KINDS.map((kind) => [kind, { wide: ways(kind, WIDE), phone: ways(kind, PHONE) }]);
        expect(Object.fromEntries(taken)).toMatchInlineSnapshot(`
          {
            "jellyfish": {
              "phone": "8ae55d51397ce",
              "wide": "76b3d856331d8",
            },
            "octopus": {
              "phone": "1ccfdfae27f1e3",
              "wide": "92dcca87dd807",
            },
            "shrimp": {
              "phone": "112a7694baa52d",
              "wide": "6a3dfdcedbc7c",
            },
            "turtle": {
              "phone": "1f2921136d65cc",
              "wide": "45985e28fe2c7",
            },
          }
        `);
    });
});
