// A fish swapped out leaves the tank its way (exits.ts draws it): past the wall nearer to it, up or down.
import { EXIT_RUSH } from './swim.ts';
import { bobbed, heightTo, pastWall } from './place.ts';
import { dropTurn } from './turning.ts';
import type { Swimmer, Tank, World } from './types.ts';

/** How a fish swapped out leaves the tank (exits.ts): it fades where it swims; or it swims out past the wall nearer to
 * it, `beyond` pixels further, where nothing of it shows; or it goes up to the surface or down to the floor as it
 * fades, in `took` seconds, its nose up or down as far as `nose` degrees. */
export type Exit =
    { way: 'fade' } | { way: 'side'; beyond: number } | { way: 'up' | 'down'; took: number; nose: number };

/** The wall nearer to a fish, and how far it swims to be out past it, `beyond` pixels further, in pixels. */
function nearerWall(tank: Tank, fish: Pick<Swimmer, 'x' | 'width'>, beyond: number) {
    const left = fish.x + fish.width - tank.left + beyond;
    const right = tank.right + beyond - fish.x;
    return left <= right ? { toward: 'left' as const, far: left } : { toward: 'right' as const, far: right };
}

/** Seconds a fish would take to swim out past the wall nearer to it, `beyond` pixels further, at its way out's pace. */
export function sideTime(tank: Tank, fish: Pick<Swimmer, 'x' | 'width' | 'speed'>, beyond: number): number {
    return nearerWall(tank, fish, beyond).far / (fish.speed * EXIT_RUSH);
}

/** This fish leaves the tank its way (Exit), swapped out: a crumb it went for is left, what it had in mind and a
 * startled dash too; a turn under way ends in its time. Past a wall, it heads for the wall nearer to it, turning round
 * first if it faces away (in swim); up or down, it goes from where its line is now, under the surface or to the floor.
 * Fading where it swims, it swims on as ever. */
export function leaveBy(world: World, fish: Swimmer, exit: Exit): void {
    const { tank } = world;
    if (exit.way === 'fade') return;
    fish.eating.meal = undefined;
    fish.home = undefined;
    fish.mind.aim = undefined;
    fish.mind.fright = undefined;
    fish.dash = 0;
    fish.roam.now = undefined;
    if (exit.way === 'side') {
        const { toward } = nearerWall(tank, fish, exit.beyond);
        fish.exit = { way: 'side', toward, beyond: exit.beyond };
        // Still coming in past that wall, out of sight: it turns back at once, as no one sees it turn
        if (pastWall(tank, fish)) {
            dropTurn(fish);
            fish.facing = toward;
        }
        return;
    }
    // From its line, not from where a dive or a rise still under way has it
    const level = bobbed({ ...fish, dive: undefined }, world.t);
    const height = heightTo(tank, fish.height, level, exit.way);
    fish.exit = { way: exit.way, height, nose: exit.way === 'up' ? -exit.nose : exit.nose, time: 0, took: exit.took };
}

/** Whether a fish leaving past a wall is out: past it as far as its way out said, nothing of it in sight. */
export function isOut(world: World, fish: Swimmer): boolean {
    const { exit } = fish;
    if (exit?.way !== 'side') return false;
    return fish.x + fish.width < world.tank.left - exit.beyond || fish.x > world.tank.right + exit.beyond;
}
