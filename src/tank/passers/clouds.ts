// The clouds of ink in the tank (docs/adr/0077-passers-by.md): each hangs where it was left, spreads and thins out
// (ink.ts).
import { moveTo } from '../draw/move.ts';
import { within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Paints } from './dye.ts';
import { THINS, inkCloud } from './ink.ts';
import { MIDWAY } from './parts.ts';
import { drawIn } from './sketch.ts';
import type { Drawing, Look } from './sketch.ts';

/** One that leaves its ink: its element, its style, its size and its colours, and its own random. */
interface Inker extends Omit<Look, 'creature'> {
    element: HTMLElement;
    paints: Paints;
    random: Random;
}

export interface Clouds {
    /** Leaves a cloud here, in its plane and under it. */
    leave(of: Inker, x: number, y: number): void;
    /** Moves them on: once a frame. */
    frame(seconds: number): void;
    /** Takes them all away. */
    clear(): void;
}

export function createClouds(): Clouds {
    let clouds: { drawing: Drawing; paints: Paints; time: number; took: number }[] = [];
    return {
        leave({ element, style, size, paints, random }, x, y) {
            const look = { style, size, creature: inkCloud(random) };
            const drawing = drawIn(element.parentElement!, 'passer-ink', look, random);
            element.before(drawing.element);
            moveTo(drawing.element, x, y);
            clouds.push({ drawing, paints, time: 0, took: within(random, THINS) });
        },
        frame(seconds) {
            for (const cloud of clouds) {
                cloud.time += seconds;
                const { drawing, paints, time, took } = cloud;
                const stroke = Math.min(1, time / took);
                if (drawing.pose(seconds, () => ({ ...MIDWAY, stroke }), paints))
                    drawing.element.style.opacity = (1 - stroke ** 1.6).toFixed(2);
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
