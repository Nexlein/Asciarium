// The clouds in the water: an octopus's ink (docs/adr/0077-passers-by.md), the murk of too many crumbs (murk.ts).
// Each hangs where it was left, spreads and thins out (ink.ts).
import { moveTo } from '../../draw/move.ts';
import { within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { flowAt } from '../../world/sim.ts';
import type { World } from '../../world/sim.ts';
import type { Paints } from '../../low-poly/tints.ts';
import { cloudOf } from './ink.ts';
import type { Stuff } from './ink.ts';
import { MIDWAY } from '../parts.ts';
import { drawIn } from './sketch.ts';
import type { Drawing, Look } from './sketch.ts';

/** What leaves a cloud: the plane it is in and what the cloud goes under there, if anything; its style, its size and
 * its colours, and its own random. */
interface Source extends Omit<Look, 'creature'> {
    plane: HTMLElement;
    over?: HTMLElement;
    paints: Paints;
    random: Random;
}

export interface Clouds {
    /** Leaves a cloud here. */
    leave(of: Source, x: number, y: number): void;
    /** How many hang there now. */
    count(): number;
    /** Moves them on in this world's currents: once a frame. */
    frame(seconds: number, world: World): void;
    /** Takes them all away. */
    clear(): void;
}

/** How fast the strongest current carries a cloud, in pixels a second. */
const DRIFTS = [22, 50] as const;

/** Clouds of this stuff, on elements of this class; each shows so much of itself, 0 to 1, by the share of its time
 * gone. */
export function createClouds(name: string, stuff: Stuff, shows: (gone: number) => number): Clouds {
    let clouds: {
        drawing: Drawing;
        paints: Paints;
        x: number;
        y: number;
        drifts: number;
        time: number;
        took: number;
        hides: number;
    }[] = [];
    return {
        leave({ plane, over, style, size, paints, random }, x, y) {
            const look = { style, size, creature: cloudOf(stuff, random), pace: stuff.pace };
            const drawing = drawIn(plane, name, look, random);
            over?.before(drawing.element);
            const [took, drifts] = [within(random, stuff.thins), within(random, DRIFTS)];
            const hides = within(random, stuff.hides);
            clouds.push({ drawing, paints, x, y, drifts, time: 0, took, hides });
        },
        count: () => clouds.length,
        frame(seconds, world) {
            for (const cloud of clouds) {
                cloud.time += seconds;
                cloud.x += cloud.drifts * flowAt(world, cloud.x) * seconds;
                moveTo(cloud.drawing.element, cloud.x, cloud.y);
                const { drawing, paints, time, took, hides } = cloud;
                const stroke = Math.min(1, time / took);
                if (drawing.pose(seconds, () => ({ ...MIDWAY, stroke }), paints))
                    drawing.element.style.opacity = (hides * shows(stroke)).toFixed(2);
                if (stroke === 1) drawing.element.remove();
            }
            clouds = clouds.filter(({ time, took }) => time < took);
        },
        clear() {
            for (const { drawing } of clouds) drawing.element.remove();
            clouds = [];
        }
    };
}
