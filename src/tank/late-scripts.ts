// What the tank shows that comes in scripts of its own, none of which its start waits for: the weather at the surface,
// with the rain or the snow alone; the creatures that pass by (docs/adr/0077-passers-by.md) and the water's own life
// (docs/adr/0086-the-water-is-alive.md), with the first frame after the page has arrived, so never in a tank held
// still. One that cannot be had leaves the tank as it is without: the light alone tells the weather, none passes, the
// water stays calm.
import type { Lang } from '../core/lang.ts';
import type { Parallax } from './draw/parallax.ts';
import type { Decor } from './draw/water/decor.ts';
import type { SurfaceView } from './draw/water/surface-view.ts';
import type { Passers } from './passers/passers.ts';
import type { Stir } from './pointer.ts';
import type { SeabedHandle } from './seabed/seabed.ts';
import type { TankParts } from './tank-parts.ts';
import type { WaterLife } from './water-life.ts';
import type { Mix } from './world/mix.ts';
import type { Box, World } from './world/sim.ts';
import type { Fall } from './world/sky/sky.ts';

/** What they take: the tank's parts, its world, its size as last laid out, how its planes drift, its decor and its
 * seabed, the visit's mix of styles and the seed it comes from, so they move no other draw; the words' room, as laid
 * out (`words`), or the open pane's (`taken`). */
interface Setting {
    parts: Pick<TankParts, 'tank' | 'far' | 'mid' | 'near' | 'weather'>;
    world: World;
    size: { width: number; height: number; top: number };
    parallax: Parallax;
    decor: Decor;
    seabed: SeabedHandle;
    mix: Mix;
    seed: number;
    words: () => Box | undefined;
    taken: () => Box | undefined;
    lang: Lang;
}

export function createLateScripts(setting: Setting, fall: Fall | undefined) {
    const { parts, world, size, parallax, decor, seabed, mix, seed, words, taken, lang } = setting;
    const { tank, far, mid, near, weather } = parts;
    let surface: SurfaceView | undefined;
    let passers: Passers | undefined;
    let waterLife: WaterLife | undefined;
    const loadSurface = async (falling: Fall) => {
        const script = await import('./draw/water/surface-view.ts').catch(() => undefined);
        surface = script?.startSurface(seed, weather, falling, mix, size.width);
    };
    const loadPassers = async () => {
        const script = await import('./passers/passers.ts').catch(() => undefined);
        passers = script?.startPassers(seed, {
            tank,
            planes: [far, mid, near],
            world,
            size,
            words: taken,
            parallax,
            mix,
            lang
        });
    };
    const loadWaterLife = async () => {
        const script = await import('./water-life.ts').catch(() => undefined);
        waterLife = script?.startWaterLife({
            world,
            planes: { mid, near },
            size,
            words,
            parallax,
            leaning: () => [...decor.leaning(), ...seabed.leaning()],
            falling: () => decor.falling(),
            graze: (crumbs) => seabed.graze(crumbs),
            mix
        });
    };
    if (fall) void loadSurface(fall);
    let areAsked = false;
    return {
        /** The weather at the surface, as wide as the tank now is. */
        layout: () => surface?.frame(0, size.width),
        /** Moves them on, once a frame; `arrived`, once the page has arrived. */
        frame(seconds: number, arrived: boolean) {
            surface?.frame(seconds, size.width);
            if (arrived && !areAsked) {
                areAsked = true;
                void loadPassers();
                void loadWaterLife();
            }
            passers?.frame(seconds);
            waterLife?.frame(seconds);
        },
        /** Follows the pause and, when given, whether the tank is in sight. */
        sync: (shown?: boolean) => waterLife?.sync(shown),
        /** Takes away all that moves, for a visitor who asked for less motion. */
        clear() {
            surface?.clear();
            passers?.clear();
            waterLife?.clear();
        },
        /** A press in the tank: whether a creature that passes by takes it. */
        touch: (target: Element, x: number, y: number) => passers?.touch(target, x, y) ?? false,
        /** The pointer stirs the water. */
        stir: (x: number, y: number, how: Stir) => waterLife?.stir(x, y, how)
    };
}
