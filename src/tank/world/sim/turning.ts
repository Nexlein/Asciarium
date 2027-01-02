// A fish's half-turn in the world (docs/adr/0027-a-fish-turns-round-in-its-own-way.md): started in its style or as
// a snap, given up, ended where it puts the fish; and the box its characters take meanwhile. turns.ts draws it.
import { drawOne } from '../chance.ts';
import { TURN_STYLES, aheadOf, drawTurn, poseOf } from '../turns.ts';
import type { Turn, TurnStyle } from '../turns.ts';
import { bobbed, laneAt, lineOf, room, shapeOf } from './place.ts';
import { clamp } from '../geometry.ts';
import type { Box, Swimmer, World } from './types.ts';

/** Where a fish's left edge is once `turn` ends, from where it is: its head where the turn puts it, facing round. */
function landing(fish: Swimmer, turn: Turn): number {
    const head = fish.width - turn.advance + turn.end.dx;
    return fish.facing === 'right' ? fish.x + head : fish.x - head;
}

/** Sets the style of a fish's next turn: its personality's, or for the owner's fish one drawn from them all; and how
 * far ahead of its head that turn may reach. */
export function nextStyle(world: World, fish: Swimmer): void {
    fish.style = fish.personality.turn ?? drawOne(world.random, TURN_STYLES);
    measureReach(world, fish);
}

/** How far ahead of its head this fish's next turn may reach, in this tank. */
export function measureReach({ tank }: World, fish: Swimmer): void {
    fish.reach = aheadOf(fish.style, shapeOf(tank, fish));
}

/** Draws a turn in the fish's style and starts it, `free` pixels left before the wall ahead. A turn of its own accord
 * (`anywhere` false, in open water) starts only if it ends in the tank. At a wall, a turn that would cross one (it
 * reaches further ahead, or ends further behind, than the tank lets it: caught by a wall, or a tank too narrow) is a
 * snap instead, in place. */
export function startTurn(world: World, fish: Swimmer, anywhere: boolean, free: number): void {
    const { tank } = world;
    const draw = (style: TurnStyle) => drawTurn(style, world.random, shapeOf(tank, fish));
    const inTank = (turn: Turn) => {
        const x = landing(fish, turn);
        return x >= tank.left && x <= tank.left + room(tank, fish.width);
    };
    let turn = draw(fish.reach > free ? 'snap' : fish.style);
    if (!inTank(turn)) {
        if (!anywhere) return;
        turn = draw('snap');
    }
    fish.turn = turn;
    fish.turning = 0;
}

/** Gives up a fish's turn where it is: the fish its straight line again, its way unchanged, as fast as it went. */
export function dropTurn(fish: Swimmer): void {
    fish.turn = undefined;
    fish.turning = 0;
}

/** Ends a fish's turn where it ends: its head where the turn put it, on the line the turn ends on, facing round, at
 * rest. */
export function endTurn(world: World, fish: Swimmer): void {
    const { tank } = world;
    if (!fish.turn) return;
    fish.x = clamp(landing(fish, fish.turn), tank.left, tank.left + room(tank, fish.width));
    fish.lane = laneAt(tank, fish.line + fish.turn.end.dy, fish.bob);
    fish.line = lineOf(tank, fish.lane, fish.bob);
    fish.roam.now = undefined;
    fish.facing = fish.facing === 'right' ? 'left' : 'right';
    dropTurn(fish);
    nextStyle(world, fish);
    fish.going = 0;
    fish.y = bobbed(fish, world.t);
}

/** Where a fish's characters are drawn, in pixels from the tank's top left corner: its line as it cruises, the box
 * its turn spreads them over while it turns, so the card keeps clear of them all. */
export function lineBox(fish: Swimmer): Box {
    const { turn } = fish;
    if (!turn) return { left: fish.x, top: fish.y, width: fish.width, height: fish.height };
    const way = fish.facing === 'right' ? 1 : -1;
    const head = fish.facing === 'right' ? fish.x + fish.width - turn.advance : fish.x;
    const lefts: number[] = [];
    const rights: number[] = [];
    const tops: number[] = [];
    const bottoms: number[] = [];
    for (let fromHead = 0; fromHead < turn.count; fromHead++) {
        const pose = poseOf(turn, fromHead, fish.turning);
        // Each character grows or shrinks about its middle
        const middle = head + way * (pose.dx - fromHead * turn.advance) + turn.advance / 2;
        const centre = fish.y + pose.dy + fish.height / 2;
        const across = (Math.abs(pose.scaleX) * turn.advance) / 2;
        const up = (Math.abs(pose.scaleY) * fish.height) / 2;
        lefts.push(middle - across);
        rights.push(middle + across);
        tops.push(centre - up);
        bottoms.push(centre + up);
    }
    const left = Math.min(...lefts);
    const top = Math.min(...tops);
    return { left, top, width: Math.max(...rights) - left, height: Math.max(...bottoms) - top };
}
