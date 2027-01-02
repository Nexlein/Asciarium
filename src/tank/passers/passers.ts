// The creatures that pass by, on the page (docs/adr/0077-passers-by.md): who comes and when (visits.ts), each on its
// way through the tank (crossing.ts), drawn in a style of its own from the visit's mix (sketch.ts), the ink (clouds.ts)
// and the bubbles they leave, and what they say (talk.ts, line.ts). They move with the tank's frames alone: none on a
// page held still. Looks only, hidden from assistive technology: nothing here tells more than there is to see.
import type { Lang } from '../../core/lang.ts';
import { holdStill } from '../../ui/motion.ts';
import { SURFACE } from '../screen/bounds.ts';
import { moveTo } from '../draw/move.ts';
import type { Parallax } from '../draw/parallax.ts';
import { boundsOf } from '../low-poly/solids.ts';
import { toned } from '../low-poly/tones.ts';
import { tintsOf } from '../low-poly/tints.ts';
import { device, screen } from '../screen/screen.ts';
import { seeded, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix } from '../world/mix.ts';
import { MAX_GAP, blow, flowAt } from '../world/sim.ts';
import type { Box, World } from '../world/sim.ts';
import { createClouds } from './draw/clouds.ts';
import { startCrossing } from './crossing.ts';
import type { Crossing, Waters } from './crossing.ts';
import { dyed } from './draw/dye.ts';
import type { Paints } from '../low-poly/tints.ts';
import { HABITS } from './habits.ts';
import { INK } from './draw/ink.ts';
import { writeLine } from './line.ts';
import type { Line } from './line.ts';
import { MIDWAY, placesOf } from './parts.ts';
import type { Creature } from './parts.ts';
import { drawIn } from './draw/sketch.ts';
import type { Drawing } from './draw/sketch.ts';
import { openPhraseBook, spotFor, startTalk } from './talk.ts';
import type { Talk } from './talk.ts';
import { startVisits } from './visits.ts';
import type { Visitor } from './visits.ts';
import { clamp } from '../world/geometry.ts';

/** Sets the creatures' sequence apart from any other drawn from the same seed. */
const SALT = 0x51d7_0c4b;
/** Seconds a creature takes from its colours to others. */
const DYES = [0.6, 1.8] as const;
/** A bubble it lets out starts so far off its middle, the way it looks, as a share of its reach. */
const MOUTH = 0.7;
/** How far under the surface the glare still hides some of one that comes or leaves by it, in pixels. */
const GLARE = 80;
/** How far past its own reach a creature goes, in pixels, for nothing of it to show: a plane drifts with the mouse. */
const PAST = 40;
/** A line's size, about, in pixels: whether there is room for one, before it is written. */
const LINE = { width: 200, height: 40, isUnder: false } as const;

/** What they pass through: the tank, its planes and its world, its size as last laid out, what the words or the open
 * pane take of it, how the planes drift, the visit's mix of styles and the page's language. */
export interface Setting {
    tank: HTMLElement;
    planes: readonly [HTMLElement, HTMLElement, HTMLElement];
    world: World;
    size: { width: number; height: number };
    taken: () => Box | undefined;
    parallax: Pick<Parallax, 'shift'>;
    mix: Mix;
    lang: Lang;
}

export interface Passers {
    /** Moves them on: once a frame. */
    frame(seconds: number): void;
    /** A press on this element of the page, at this point of the tank: whether it was on one of them, and it takes
     * it. */
    touch(target: Element, x: number, y: number): boolean;
    /** Takes them all away, for a visitor who asked for less motion. */
    clear(): void;
}

interface Passer {
    /** Its own for the visit: the fish know it by it. */
    id: string;
    visitor: Visitor;
    drawing: Drawing;
    crossing: Crossing;
    talk: Talk;
    random: Random;
    /** How far it reaches, in pixels: from its middle to the furthest of it, up and down. */
    reach: { far: number; up: number; down: number };
    paints: Paints;
    dye: { from: Paints; to: Paints; time: number; took: number } | undefined;
    after: number;
    line: Line | undefined;
}

/** How far this creature reaches at rest, `size` times as large. */
function reachOf(creature: Creature, size: number): Passer['reach'] {
    const places = placesOf(creature(MIDWAY));
    const [, top, , foot] = boundsOf(places);
    return { far: size * Math.max(...places.map(([x, y]) => Math.hypot(x, y))), up: -size * top, down: size * foot };
}

export function startPassers(seed: number, setting: Setting): Passers {
    const { tank, planes, world, size, taken, parallax, mix, lang } = setting;
    const random = seeded(seed ^ SALT);
    const visits = startVisits(random);
    const book = openPhraseBook(random);
    let passers: Passer[] = [];
    const clouds = createClouds('passer-ink', INK, (gone) => 1 - gone ** 1.6);
    let wait = visits.wait();
    let came = 0;

    /** The room one that reaches so far swims in, in the tank as it is laid out now. */
    const roomFor = ({ far, up }: Passer['reach']) => {
        const { top, bottom } = world.tank;
        return {
            width: size.width,
            height: size.height,
            top: Math.min(top + up * 0.6, bottom),
            bottom,
            beyond: far * 1.2 + PAST
        };
    };

    const watersFor = (reach: Passer['reach']): Waters => ({
        ...roomFor(reach),
        open: screen() !== 'phone',
        words: taken()
    });

    const letIn = (visitor: Visitor): Passer => {
        const own = seeded(visitor.seed);
        const habit = HABITS[visitor.kind];
        const creature = habit.draw(own);
        const style = styleOf(mix, own, MOTIF_STYLES);
        const paints = tintsOf(own);
        const { size: large } = visitor;
        const plane = planes[visitor.depth];
        const drawing = drawIn(plane, 'passer', { style, creature, size: large }, own);
        const { element } = drawing;
        element.dataset['kind'] = visitor.kind;
        const reach = reachOf(creature, large);
        element.style.setProperty('--reach', `${reach.far.toFixed(0)}px`);
        // Its halo is in its own colour, once for all: none that glows changes colour (habits.ts)
        element.style.setProperty('--halo-night', toned(paints.body.night, 4, 0));
        element.style.setProperty('--halo-day', toned(paints.body.day, 4, 0));
        const passer: Passer = {
            id: `${visitor.kind}-${came++}`,
            visitor,
            drawing,
            random: own,
            reach,
            paints,
            talk: startTalk(visitor.kind, own, book),
            dye: undefined,
            after: visitor.after,
            line: undefined,
            crossing: startCrossing(habit, own, watersFor(reach), {
                bubble(x, y, look) {
                    // Far off, it blows none, as the fish there: they would cross the planes before it
                    if (visitor.depth === 0) return;
                    const [across, up] = look ? [look * MOUTH * reach.far, 0] : [0, reach.up * MOUTH];
                    blow(world, x + across, y - up, { marked: false, gold: false, touched: true }, own);
                },
                ink(x, y) {
                    const { paints: now } = passer;
                    clouds.leave({ plane, over: element, style, size: large, paints: now, random: own }, x, y);
                },
                dye() {
                    passer.dye = { from: passer.paints, to: tintsOf(own), time: 0, took: within(own, DYES) };
                }
            })
        };
        return passer;
    };

    const colour = (passer: Passer, seconds: number) => {
        const { dye } = passer;
        if (!dye) return;
        dye.time += seconds;
        passer.paints = dyed(dye.from, dye.to, dye.time / dye.took);
        if (dye.time >= dye.took) passer.dye = undefined;
    };

    /** What it says, written, taken along with it, and gone once it has faded out. */
    const speak = (passer: Passer, seconds: number) => {
        const { crossing, reach, talk, visitor } = passer;
        const { surface } = world.tank;
        const drift = parallax.shift(visitor.depth);
        const at = { x: crossing.x + drift.x, y: crossing.y + drift.y };
        const isSeen = at.x > 0 && at.x < size.width && at.y > surface && at.y < size.height;
        // Under the bar's controls, wherever they stand: a line behind them would not be read
        const top = Math.max(surface, world.tank.bar?.bottom ?? 0);
        const water = { left: 0, top, width: size.width, height: size.height - top };
        const spot = (line: Pick<Line, 'width' | 'height' | 'isUnder'>) =>
            isSeen ? spotFor(line, at, reach, water, taken(), line.isUnder) : undefined;
        // One speaks at a time, where there is room for it
        const isFree = passers.every((other) => other === passer || !other.line);
        const text = talk.step(seconds, isFree && spot(LINE) !== undefined)?.[lang];
        if (text !== undefined && passer.line?.text !== text) {
            passer.line?.remove();
            passer.line = writeLine(tank, text);
        }
        const { line } = passer;
        if (!line || line.stand(text === undefined ? undefined : spot(line), seconds) || text !== undefined) return;
        line.remove();
        passer.line = undefined;
    };

    const leave = ({ drawing, line }: Passer) => {
        drawing.element.remove();
        line?.remove();
    };

    const swim = (passer: Passer, seconds: number) => {
        const { crossing, drawing, reach } = passer;
        crossing.step(seconds, roomFor(reach), passer.line !== undefined, flowAt(world, crossing.x));
        moveTo(drawing.element, crossing.x, crossing.y);
        colour(passer, seconds);
        if (drawing.pose(seconds, () => crossing.moment, passer.paints)) {
            const { style } = drawing.element;
            style.setProperty('--glow', crossing.glow.toFixed(2));
            style.opacity = clamp((crossing.y - SURFACE) / GLARE).toFixed(2);
        }
        speak(passer, seconds);
    };

    /** Those in the water, for the fish to look at (world/sim/sights.ts): one still to come waits out of it. */
    const show = () => {
        const { left, right, surface } = world.tank;
        world.passers = passers.flatMap(({ id, visitor: { kind }, crossing: { x, y }, reach: { far } }) =>
            x > left && x < right && y > surface && y < size.height ? [{ id, kind, x, y, reach: far }] : []
        );
    };

    return {
        frame(elapsed) {
            // A gap in the page's time is none of the tank's, as for the fish
            const seconds = Math.min(elapsed, MAX_GAP);
            if (passers.length === 0) {
                wait -= seconds;
                if (wait <= 0) passers = visits.next(device() === 'phone').map(letIn);
            }
            for (const passer of passers) {
                if (passer.after > 0) passer.after -= seconds;
                else swim(passer, seconds);
            }
            const gone = passers.filter(({ crossing }) => crossing.isOver);
            if (gone.length > 0) {
                for (const passer of gone) leave(passer);
                passers = passers.filter(({ crossing }) => !crossing.isOver);
                if (passers.length === 0) wait = visits.wait();
            }
            clouds.frame(seconds, world);
            show();
        },
        touch(target, x, y) {
            const passer = passers.find(({ drawing }) => drawing.element.contains(target));
            if (!passer || holdStill()) return false;
            if (passer.crossing.touch({ x, y })) passer.talk.answer();
            return true;
        },
        clear() {
            for (const passer of passers) leave(passer);
            clouds.clear();
            [passers, wait] = [[], visits.wait()];
            show();
        }
    };
}
