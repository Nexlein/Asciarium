import { describe, expect, it } from 'vitest';
import { TANK, fishIn, run, runUntil } from './fixture.ts';
import { leaveBy } from './leaving.ts';
import { pointAt, sightsIn } from './sights.ts';
import { hold, release } from './swim.ts';
import type { Sight, World } from './types.ts';
import { createWorld } from './world.ts';

const kinds = (world: World) => sightsIn(world).map(({ kind }) => kind);

describe('a mouse', () => {
    it('is something to see once it has been still a moment, there', () => {
        const world = createWorld(1, TANK);
        pointAt(world, { x: 500, y: 300 });
        run(world, 1);
        expect(kinds(world)).toEqual([]);
        run(world, 0.3);
        expect(sightsIn(world)).toEqual([expect.objectContaining({ kind: 'mouse', x: 500, y: 300, reach: 0 })]);
    });

    it('stays the same thing to see as a hand shakes a little, and is another once it moves on', () => {
        const world = createWorld(1, TANK);
        pointAt(world, { x: 500, y: 300 });
        run(world, 2);
        const [{ id } = { id: '' }] = sightsIn(world);
        pointAt(world, { x: 504, y: 303 });
        expect(sightsIn(world).map((sight) => sight.id)).toEqual([id]);
        pointAt(world, { x: 600, y: 300 });
        expect(sightsIn(world)).toEqual([]);
        run(world, 2);
        expect(sightsIn(world).map((sight) => sight.id)).not.toEqual([id]);
        expect(kinds(world)).toEqual(['mouse']);
    });

    it('is nothing to see gone from the water, nor while it holds a fish', () => {
        const world = createWorld(1, TANK);
        fishIn(world);
        pointAt(world, { x: 500, y: 300 });
        run(world, 2);
        hold(world, 'a');
        expect(kinds(world)).toEqual([]);
        release(world, 'a');
        expect(kinds(world)).toEqual(['mouse']);
        pointAt(world, undefined);
        expect(kinds(world)).toEqual([]);
    });
});

describe('the rest there is to see', () => {
    it('is something for the others only: a new fish does not look at itself', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { marked: true, temper: { curious: 1 } });
        expect(runUntil(world, 13, () => fish.mind.aim !== undefined)).toBe(false);
        expect(sightsIn(world).map(({ id }) => id)).toEqual(['a']);
    });

    it("is the newest fish and the owner's, for a while after they came in, not the others", () => {
        const world = createWorld(1, TANK);
        fishIn(world, { id: 'any' });
        fishIn(world, { id: 'newest', marked: true });
        const king = fishIn(world, { id: 'king', dress: 3 });
        const ids = () => sightsIn(world).map(({ id }) => id);
        expect(ids()).toEqual(['newest', 'king']);
        leaveBy(world, king, { way: 'up', took: 2, nose: 20 });
        expect(ids()).toEqual(['newest']);
        expect(runUntil(world, 20, () => ids().length === 0)).toBe(true);
        expect(world.t).toBeGreaterThan(10);
    });

    it('is no new fish still past a wall, out of sight, till it is in', () => {
        const world = createWorld(1, TANK);
        const fish = fishIn(world, { x: TANK.left - 60, marked: true });
        expect(sightsIn(world)).toEqual([]);
        expect(runUntil(world, 5, () => sightsIn(world).length > 0)).toBe(true);
        expect(fish.x).toBeGreaterThanOrEqual(TANK.left);
    });

    it('is the creatures passing by, as the page has them', () => {
        const world = createWorld(1, TANK);
        const turtle: Sight = { id: 'turtle-0', kind: 'turtle', x: 300, y: 300, reach: 60 };
        world.passers = [turtle];
        expect(sightsIn(world)).toEqual([turtle]);
    });
});
