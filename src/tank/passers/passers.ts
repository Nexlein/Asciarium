// The creatures that pass by, on the page (docs/adr/0077-passers-by.md): who comes and when (visits.ts), each on its
// way through the tank (crossing.ts), drawn in a style of its own from the visit's mix (sketch.ts), the clouds of ink
// and the bubbles they leave, and what they say (talk.ts). They move with the tank's frames alone: none on a page held
// still. Looks only, hidden from assistive technology: nothing here tells more than there is to see.
import type { Lang } from '../../core/lang.ts';
import { holdStill } from '../../ui/motion.ts';
import { SURFACE } from '../bounds.ts';
import { moveTo } from '../draw/move.ts';
import type { Parallax } from '../draw/parallax.ts';
import { toned } from '../low-poly/tones.ts';
import { tintsOf } from '../seabed/low-poly/tints.ts';
import { screen } from '../screen.ts';
import { drawUpTo, seeded, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix, MotifStyle } from '../world/mix.ts';
import { blow } from '../world/sim.ts';
import type { Box, World } from '../world/sim.ts';
import { startCrossing } from './crossing.ts';
import type { Crossing, Waters } from './crossing.ts';
import { dyed } from './dye.ts';
import type { Paints } from './dye.ts';
import { HABITS } from './habits.ts';
import { THINS, inkCloud } from './ink.ts';
import { writeLine } from './line.ts';
import type { Line } from './line.ts';
import { MIDWAY } from './parts.ts';
import type { Creature } from './parts.ts';
import { sketchIn } from './sketch.ts';
import type { Sketch } from './sketch.ts';
import { openPhraseBook, spotFor, startTalk } from './talk.ts';
import type { Talk } from './talk.ts';
import { startVisits } from './visits.ts';
import type { Visitor } from './visits.ts';

/** Sets the creatures' sequence apart from any other drawn from the same seed. */
const SALT = 0x51d7_0c4b;
/** How many poses a second each is drawn in, in each style: it moves on at every frame between two. */
const POSES = { ascii: [12, 20], pixel: [9, 15], facets: [14, 22] } as const;
/** Seconds a creature takes from its colours to others. */
const DYES = [0.6, 1.8] as const;
/** A bubble it lets out starts so far off its middle, the way it looks, as a share of its reach. */
const MOUTH = 0.7;
/** How far under the surface the glare still hides some of one that comes or leaves by it, in pixels. */
const GLARE = 80;
/** How far past its own reach a creature goes, in pixels, for nothing of it to show: a plane drifts with the mouse. */
const PAST = 40;
/** A line's size, about, in pixels: whether there is room for one, before it is written. */
const LINE = { width: 200, height: 40 } as const;

/** What they pass through: the tank, its planes and its world, its size and its words as last laid out, how the planes
 * drift, the visit's mix of styles and the page's language. */
export interface Setting {
    tank: HTMLElement;
    planes: readonly [HTMLElement, HTMLElement, HTMLElement];
    world: World;
    size: { width: number; height: number };
    words: () => Box | undefined;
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

/** A drawing on its element, and seconds to its next pose. */
interface Drawn {
    element: HTMLElement;
    sketch: Sketch;
    every: number;
    due: number;
}

interface Passer extends Drawn {
    visitor: Visitor;
    crossing: Crossing;
    talk: Talk;
    style: MotifStyle;
    random: Random;
    /** How far it reaches, in pixels: from its middle to the furthest of it, up and down. */
    reach: { far: number; up: number; down: number };
    paints: Paints;
    dye: { from: Paints; to: Paints; time: number; took: number } | undefined;
    dyes: number;
    after: number;
    line: Line | undefined;
}

interface Cloud extends Drawn {
    paints: Paints;
    time: number;
    took: number;
}

/** How far this creature reaches at rest, `size` times as large. */
function reachOf(creature: Creature, size: number): Passer['reach'] {
    const places = creature(MIDWAY).flatMap((part) => {
        if (part.kind === 'hull') return part.outline.map(([x, y]) => [x, y] as const);
        return part.kind === 'limb' ? part.line : [part.at];
    });
    return {
        far: size * Math.max(...places.map(([x, y]) => Math.hypot(x, y))),
        up: size * Math.max(...places.map(([, y]) => -y)),
        down: size * Math.max(...places.map(([, y]) => y))
    };
}

/** A new element of this class in a plane. */
function elementIn(plane: HTMLElement, name: string): HTMLElement {
    const element = document.createElement('span');
    element.className = name;
    plane.append(element);
    return element;
}

/** Its halo's colour in each theme, as its own is now. */
function lightUp({ element, paints }: Pick<Passer, 'element' | 'paints'>): void {
    element.style.setProperty('--halo-night', toned(paints.body.night, 4, 0));
    element.style.setProperty('--halo-day', toned(paints.body.day, 4, 0));
}

/** Whether it is time for its next pose. */
function isDue(drawn: Drawn, seconds: number): boolean {
    drawn.due -= seconds;
    if (drawn.due > 0) return false;
    drawn.due = Math.max(drawn.due + drawn.every, 0);
    return true;
}

export function startPassers(seed: number, setting: Setting): Passers {
    const { tank, planes, world, size, words, parallax, mix, lang } = setting;
    const random = seeded(seed ^ SALT);
    const visits = startVisits(random);
    const book = openPhraseBook(random);
    let passers: Passer[] = [];
    let clouds: Cloud[] = [];
    let wait = visits.wait();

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
        words: words()
    });

    const letIn = (visitor: Visitor): Passer => {
        const own = seeded(visitor.seed);
        const habit = HABITS[visitor.kind];
        const creature = habit.draw(own);
        const style = styleOf(mix, own, MOTIF_STYLES);
        const paints = tintsOf(own);
        const element = elementIn(planes[visitor.depth], 'passer');
        element.dataset['kind'] = visitor.kind;
        const reach = reachOf(creature, visitor.size);
        element.style.setProperty('--reach', `${reach.far.toFixed(0)}px`);
        const passer: Passer = {
            visitor,
            element,
            style,
            random: own,
            reach,
            paints,
            sketch: sketchIn(element, style, creature, visitor.size, visitor.seed),
            every: 1 / within(own, POSES[style]),
            due: 0,
            talk: startTalk(visitor.kind, own, book),
            dye: undefined,
            dyes: 0,
            after: visitor.after,
            line: undefined,
            crossing: startCrossing(habit, own, watersFor(reach), {
                bubble: (x, y, look) =>
                    blow(
                        world,
                        x + look * MOUTH * reach.far,
                        y - (look ? 0 : reach.up * MOUTH),
                        { marked: false, gold: false },
                        own
                    ),
                ink: (x, y) => clouds.push(inked(passer, x, y))
            })
        };
        lightUp(passer);
        return passer;
    };

    /** The ink this one leaves here, under it, in its colours. */
    const inked = ({ element: of, style, paints, visitor, random: own }: Passer, x: number, y: number): Cloud => {
        const element = elementIn(planes[visitor.depth], 'passer-ink');
        of.before(element);
        moveTo(element, x, y);
        return {
            element,
            paints,
            sketch: sketchIn(element, style, inkCloud(own), visitor.size, drawUpTo(own, 2 ** 31)),
            every: 1 / within(own, POSES[style]),
            due: 0,
            time: 0,
            took: within(own, THINS)
        };
    };

    const colour = (passer: Passer, seconds: number) => {
        const { crossing, random: own } = passer;
        if (crossing.dyes !== passer.dyes) {
            passer.dyes = crossing.dyes;
            passer.dye = { from: passer.paints, to: tintsOf(own), time: 0, took: within(own, DYES) };
        }
        const { dye } = passer;
        if (!dye) return;
        dye.time += seconds;
        passer.paints = dyed(dye.from, dye.to, dye.time / dye.took);
        lightUp(passer);
        if (dye.time >= dye.took) passer.dye = undefined;
    };

    /** What it says, written, taken along with it, and gone once it has faded out. */
    const speak = (passer: Passer, seconds: number) => {
        const { crossing, reach, talk, visitor } = passer;
        const { surface } = world.tank;
        const drift = parallax.shift(visitor.depth);
        const at = { x: crossing.x + drift.x, y: crossing.y + drift.y };
        const isSeen = at.x > 0 && at.x < size.width && at.y > surface && at.y < size.height;
        const water = { left: 0, top: surface, width: size.width, height: size.height - surface };
        const spot = (line: Pick<Line, 'width' | 'height'>) =>
            isSeen ? spotFor(line, at, reach, water, words()) : undefined;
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

    const leave = ({ element, line }: Passer) => {
        element.remove();
        line?.remove();
    };

    const swim = (passer: Passer, seconds: number) => {
        const { crossing, element, sketch, reach } = passer;
        crossing.step(seconds, roomFor(reach), passer.line !== undefined);
        moveTo(element, crossing.x, crossing.y);
        colour(passer, seconds);
        if (isDue(passer, seconds)) {
            sketch(crossing.moment, passer.paints);
            element.style.setProperty('--glow', crossing.glow.toFixed(2));
            element.style.opacity = Math.min(1, Math.max(0, (crossing.y - SURFACE) / GLARE)).toFixed(2);
        }
        speak(passer, seconds);
    };

    return {
        frame(seconds) {
            if (passers.length === 0) {
                wait -= seconds;
                if (wait <= 0) passers = visits.next(screen() === 'phone').map(letIn);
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
            for (const cloud of clouds) {
                cloud.time += seconds;
                const spread = Math.min(1, cloud.time / cloud.took);
                if (!isDue(cloud, seconds)) continue;
                cloud.sketch({ ...MIDWAY, stroke: spread }, cloud.paints);
                cloud.element.style.opacity = (1 - spread ** 1.6).toFixed(2);
            }
            for (const { element } of clouds.filter(({ time, took }) => time >= took)) element.remove();
            clouds = clouds.filter(({ time, took }) => time < took);
        },
        touch(target, x, y) {
            const passer = passers.find(({ element }) => element.contains(target));
            if (!passer || holdStill()) return false;
            if (passer.crossing.touch({ x, y })) passer.talk.answer();
            return true;
        },
        clear() {
            for (const passer of passers) leave(passer);
            for (const { element } of clouds) element.remove();
            [passers, clouds, wait] = [[], [], visits.wait()];
        }
    };
}
