// The life of the water itself (docs/adr/0086-the-water-is-alive.md), apart from the fish and the creatures: the
// currents that pass (draw/water/current-view.ts), the plankton that glows (draw/water/plankton-view.ts) and the crumbs
// left on the sand, which what lives there eats (seabed/life/grazing.ts), and which cloud the water if they are too
// many (passers/murk.ts). Its script comes once the page has arrived, and lets the first current come: without
// it, none does. It moves with the tank's frames and what the visitor does: nothing here in a tank held still.
import { motionPaused } from '../ui/motion.ts';
import { createCurrentView } from './draw/water/current-view.ts';
import type { Falling } from './draw/water/current-view.ts';
import { createMurk } from './passers/murk.ts';
import { NEAR } from './draw/parallax.ts';
import type { Parallax } from './draw/parallax.ts';
import { createPlankton } from './draw/water/plankton-view.ts';
import type { Stir } from './pointer.ts';
import type { Leaning } from './seabed/drawn.ts';
import type { Mix } from './world/mix.ts';
import type { SeabedHandle } from './seabed/seabed.ts';
import { MAX_GAP, clearSand, leftovers, letCurrents, middleOf } from './world/sim.ts';
import type { Box, World } from './world/sim.ts';

/** What lives in it: the tank's world, its planes, its size, how far down the bar comes over it and its words, as last
 * laid out, how its planes drift, what leans and what falls there now, what lives on its sand and eats there, and the
 * visit's mix of styles. */
interface Setting {
    world: World;
    planes: { mid: HTMLElement; near: HTMLElement };
    size: { width: number; height: number; top: number };
    words: () => Box | undefined;
    parallax: Pick<Parallax, 'shift'>;
    leaning: () => readonly Leaning[];
    falling: () => readonly Falling[];
    graze: SeabedHandle['graze'];
    mix: Mix;
}

export interface WaterLife {
    /** Moves it on: once a frame. */
    frame(seconds: number): void;
    /** The pointer stirs the water here, in the tank's pixels. */
    stir(x: number, y: number, how: Stir): void;
    /** Follows the pause and, when given, whether the tank is in sight: call it when either changes. */
    sync(shown?: boolean): void;
    /** Takes away all that moves, for a visitor who asked for less motion. */
    clear(): void;
}

export function startWaterLife(setting: Setting): WaterLife {
    const { world, planes, size, words, parallax, graze, mix } = setting;
    const currents = createCurrentView({ ...setting, planes: [planes.mid, planes.near] });
    const plankton = createPlankton(planes.near, { shift: () => parallax.shift(NEAR), size, words, mix });
    const murk = createMurk(planes.mid, mix);
    /** The pointer's way through the water, another each time it starts one. */
    let way = {};
    letCurrents(world);
    return {
        frame(elapsed) {
            currents.frame(world);
            // A fish that darts off lights the plankton in its wake; not the far ones, behind it
            for (const fish of world.fish) {
                if (fish.dash === 0 || fish.depth === 0) continue;
                const [middle, drift] = [middleOf(fish), parallax.shift(fish.depth)];
                plankton.stir(fish, middle.x + drift.x, middle.y + drift.y);
            }
            const crumbs = leftovers(world);
            // A gap in the page's time is none of the tank's, as for the fish
            murk.frame(Math.min(elapsed, MAX_GAP), world, crumbs);
            const { eaten, awaited } = graze(crumbs);
            clearSand(world, eaten, awaited);
        },
        stir(x, y, how) {
            if (how === 'presses') return plankton.press(x, y);
            if (how === 'starts') way = {};
            plankton.stir(way, x, y);
        },
        sync(shown) {
            currents.sync(shown);
            // A spark is gone in a moment: none is held lit
            if (motionPaused()) plankton.clear();
        },
        clear() {
            currents.clear();
            plankton.clear();
            murk.clear();
        }
    };
}
