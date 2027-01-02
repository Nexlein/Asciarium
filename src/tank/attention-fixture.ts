// What the unit tests of the held fish share (attention.test.ts, own.test.ts): the visitor's own fish swimming in a
// world without a page, and the attention on it, with a made-up card, school and name under the fish.
import { vi } from 'vitest';
import { member, numbered } from '../../tests/fixtures.ts';
import { createAttention } from './attention.ts';
import type { NameBox } from './draw/fish/render.ts';
import type { Member } from './world/school/cast.ts';
import type { School } from './world/school/school.ts';
import { addFish, createWorld } from './world/sim.ts';

/** Fish 1, the visitor's own, swimming alone, and the attention on it: what the card and the line for the linked fish
 * were told, the name under the fish as the page would measure it now, and the row chosen in the list, none till a test
 * sets it. The school answers what attention asks
 * (keep, inSight); a test gives it more (ownStands, leave) with Object.assign. */
export function heldTank() {
    const mine = member(numbered(1), { own: true });
    const world = createWorld(1, { left: 16, right: 984, top: 100, bottom: 500, surface: 26 });
    addFish(world, { id: mine.fish.id, width: 80, height: 18, count: 8, depth: mine.depth });
    const cast = [mine];
    const school = { cast, keep: vi.fn(), inSight: () => true } as unknown as School;
    const card = {
        show: vi.fn(),
        say: vi.fn(),
        hide: vi.fn(),
        place: vi.fn(),
        reveal: vi.fn(),
        measure: vi.fn(),
        tilt: vi.fn(),
        holds: () => false
    };
    const name: { now: NameBox | undefined } = { now: { left: 0, width: 120, bottom: 30 } };
    const chosen: { now: Member | undefined } = { now: undefined };
    const saidLinked: string[] = [];
    const attention = createAttention({
        world,
        school: () => school,
        card,
        drawer: { highlight: vi.fn(), nameBox: () => name.now },
        parallax: { shift: () => ({ x: 0, y: 0 }) },
        size: { width: 1000, height: 700, top: 0 },
        clear: () => undefined,
        words: () => undefined,
        chosen: () => chosen.now,
        hint: { did: vi.fn(), offer: vi.fn() },
        arrived: () => true,
        sayLinked: (text) => saidLinked.push(text),
        sayCast: vi.fn(),
        settleIfStill: vi.fn(),
        lang: 'en'
    });
    return { mine, world, cast, school, card, name, chosen, saidLinked, attention };
}
