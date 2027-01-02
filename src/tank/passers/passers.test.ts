// The creatures that pass by, on the page (src/tank/passers/passers.ts), on made-up elements, without a DOM library:
// what their parts do is tested apart, and what a visitor sees in e2e/tank-passers.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { visitLight } from '../low-poly/light.ts';
import { STEPS, toned } from '../low-poly/tones.ts';
import type { Step } from '../low-poly/tones.ts';
import { tintsOf } from '../low-poly/tints.ts';
import type { Tint } from '../low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { MOTIF_STYLES, mixOf } from '../world/mix.ts';
import { HANDHELD } from '../world/screen-kind.ts';
import { blow, createWorld } from '../world/sim.ts';
import type { Box } from '../world/sim.ts';
import type { Current } from '../world/sim/types.ts';
import { TONES } from './draw/characters.ts';
import { createClouds } from './draw/clouds.ts';
import { HABITS } from './habits.ts';
import { INK, MURK } from './draw/ink.ts';
import { MIDWAY } from './parts.ts';
import type { Part } from './parts.ts';
import { startPassers } from './passers.ts';
import { drawIn } from './draw/sketch.ts';

/** An element, as far as a creature, its ink and its line ask. */
class FakeElement {
    className = '';
    textContent = '';
    dataset: Record<string, string> = {};
    children: FakeElement[] = [];
    parentElement: FakeElement | undefined;
    offsetWidth = 200;
    offsetHeight = 36;
    style: Record<string, unknown> = {
        setProperty: (name: string, value: string) => (this.style[name] = value),
        removeProperty: (name: string) => delete this.style[name]
    };
    classList = { toggle: () => undefined };
    attributes: Record<string, string> = {};
    setAttribute(name: string, value: string) {
        this.attributes[name] = value;
    }
    append(...added: FakeElement[]) {
        for (const each of added) each.parentElement = this;
        this.children.push(...added);
    }
    before(added: FakeElement) {
        const parent = this.parentElement!;
        added.remove();
        added.parentElement = parent;
        parent.children.splice(parent.children.indexOf(this), 0, added);
    }
    remove() {
        if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((one) => one !== this);
    }
    contains(other: FakeElement) {
        return other === this;
    }
}
const real = (element: FakeElement) => element as unknown as HTMLElement;

let isHandheld = false;
beforeEach(() => {
    isHandheld = false;
    vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: isHandheld && query === HANDHELD }) });
    vi.stubGlobal('document', {
        documentElement: { classList: { contains: () => false } },
        createElement: () => new FakeElement(),
        createElementNS: () => new FakeElement()
    });
});
afterEach(() => {
    vi.unstubAllGlobals();
});

const SIZE = { width: 1440, height: 900 };
/** The bar's controls, all along the top of the tank. */
const BAR = { left: 0, right: SIZE.width, bottom: 210 };
const FRAME = 0.25;
const SEEDS = Array.from({ length: 80 }, (_, seed) => seed + 1);

/** Where an element was moved to. */
function placeOf(element: FakeElement | undefined): { x: number; y: number } | undefined {
    const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(String(element?.style['transform'])) ?? [];
    return x === undefined ? undefined : { x: Number(x), y: Number(y) };
}

/** A visit: the tank, its planes and what is in them, where its words are, none unless told, and how far its planes
 * have drifted. */
function visit(seed: number) {
    const [tank, far, mid, near] = [new FakeElement(), new FakeElement(), new FakeElement(), new FakeElement()];
    const world = createWorld(seed, { left: 16, right: 1424, top: 130, bottom: 710, surface: 26, bar: BAR });
    const words: { box: Box | undefined } = { box: undefined };
    const drift = { x: 0, y: 0 };
    const passers = startPassers(seed, {
        tank: real(tank),
        planes: [real(far), real(mid), real(near)],
        world,
        size: SIZE,
        taken: () => words.box,
        parallax: { shift: () => drift },
        mix: mixOf(seed),
        lang: 'en'
    });
    const named = (name: string) => [far, mid, near].flatMap(({ children }) => children.filter(isNamed(name)));
    return {
        tank,
        far,
        world,
        words,
        drift,
        passers,
        creatures: () => named('passer'),
        ink: () => named('passer-ink')
    };
}
const isNamed =
    (name: string) =>
    ({ className }: FakeElement) =>
        className === name;

/** Plays a visit until its first creatures are there. */
function meet(seed: number) {
    const met = visit(seed);
    while (met.creatures().length === 0) met.passers.frame(FRAME);
    return met;
}

/** A visit with an octopus, touched until it lets out its ink. */
function inked() {
    const seed = SEEDS.find((each) => meet(each).creatures()[0]!.dataset['kind'] === 'octopus')!;
    const met = meet(seed);
    const [octopus] = met.creatures();
    for (let time = 0; met.ink().length === 0 && time < 60; time += FRAME) {
        met.passers.touch(real(octopus!), 0, 0);
        met.passers.frame(FRAME);
    }
    expect(met.ink()).not.toHaveLength(0);
    return met;
}

/** A current that blows its hardest to the right, all over the tank at `t`. */
const steady = (t: number): Current => {
    const took = 100;
    return { way: 1, from: 0, t0: t - took / 2, force: 1, speed: 1e6, took, peak: 0.5, gusts: { count: 1, drop: 0 } };
};

/** The shapes a creature is drawn with, in its SVG's group. */
const shapesOf = (creature: FakeElement) => creature.children[0]!.children[1]!.children;

const isInCharacters = ({ children }: FakeElement) => children[0]!.attributes['class']!.endsWith('ascii');
/** The colours of what it is drawn with, by night, without the page's own. */
const nightOf = (creature: FakeElement) =>
    shapesOf(creature).flatMap(({ style }) => (style['--night'] === undefined ? [] : [style['--night']]));

/** How many come together at most, over many visits. */
const most = () => Math.max(...SEEDS.map((seed) => meet(seed).creatures().length));

// Whole visits, played frame by frame
describe('the creatures that pass by', { timeout: 15_000 }, () => {
    it('come in the time the tank runs, not in that of a page left aside for an hour', () => {
        for (const seed of SEEDS) {
            const { passers, creatures } = visit(seed);
            passers.frame(FRAME);
            passers.frame(3600);
            expect(creatures(), `seed ${seed}`).toHaveLength(0);
        }
    });

    it('come up to three together, two on a phone, on its side too', () => {
        expect(most()).toBe(3);
        isHandheld = true;
        expect(most()).toBe(2);
    });

    it('are there for the fish to see while they are in the tank, each the same all along, and no longer once gone', () => {
        for (const seed of SEEDS.slice(0, 5)) {
            const { world, passers, creatures } = meet(seed);
            const seen = new Map<string, number>();
            for (let time = 0; creatures().length > 0 && time < 600; time += FRAME) {
                passers.frame(FRAME);
                expect(world.passers.length).toBeLessThanOrEqual(creatures().length);
                for (const { id, kind, x, y, reach } of world.passers) {
                    expect(id.startsWith(kind)).toBe(true);
                    expect([x > 16, x < 1424, y > 26, y < 900, reach > 0]).toEqual([true, true, true, true, true]);
                    // Where it swims: no jump from one frame to the next
                    if (seen.has(id)) expect(Math.abs(x - seen.get(id)!)).toBeLessThan(60);
                    seen.set(id, x);
                }
            }
            expect(seen.size, `seed ${seed}`).toBeGreaterThan(0);
            expect(world.passers).toEqual([]);
        }
    });

    it("speak one at a time, clear of the bar's controls, and leave nothing behind", () => {
        let said = 0;
        for (const seed of SEEDS.slice(0, 7)) {
            const { tank, passers, creatures, ink } = meet(seed);
            for (let time = 0; creatures().length > 0 && time < 600; time += FRAME) {
                passers.frame(FRAME);
                for (const line of tank.children) {
                    said++;
                    expect(placeOf(line)!.y, `seed ${seed}`).toBeGreaterThanOrEqual(BAR.bottom);
                }
                expect(tank.children.length).toBeLessThan(2);
            }
            expect([...creatures(), ...ink(), ...tank.children]).toEqual([]);
        }
        expect(said).toBeGreaterThan(50);
    });

    it('keep a line under them where it stood, once there is room over them too', () => {
        let kept = 0;
        for (const seed of SEEDS.slice(0, 12)) {
            const { tank, passers, creatures, words } = meet(seed);
            const y = () => placeOf(creatures()[0])!.y;
            // The words over all the water above it, until it speaks
            for (let time = 0; tank.children.length === 0 && creatures().length === 1 && time < 60; time += FRAME) {
                words.box = { left: 0, top: 0, width: SIZE.width, height: y() };
                passers.frame(FRAME);
            }
            const [line] = tank.children;
            if (!line) continue;
            words.box = undefined;
            for (let time = 0; time < 1 && tank.children.includes(line); time += FRAME) {
                expect(placeOf(line)!.y, `seed ${seed}`).toBeGreaterThan(y());
                passers.frame(FRAME);
                kept++;
            }
        }
        expect(kept).toBeGreaterThan(8);
    });

    it('answer a touch, with bubbles at times, never from the far plane: they would cross those before it', () => {
        const blown = { far: 0, nearer: 0 };
        for (const seed of SEEDS.slice(0, 40)) {
            const { far, world, passers, creatures } = meet(seed);
            const [first] = creatures();
            const from = far.children.includes(first!) ? 'far' : 'nearer';
            // Alone, so whose bubbles they are is sure
            if (creatures().length > 1) continue;
            // As many as the fish and the floor blow at most: a touched one's still show
            for (let i = 0; i < 20; i++) blow(world, 400, 500, { marked: false, gold: false }, world.random);
            for (let time = 0; creatures().length > 0 && time < 13; time += FRAME) {
                passers.frame(FRAME);
                if (time % 4 === 0) expect(passers.touch(real(first!), 0, 0)).toBe(true);
            }
            blown[from] += world.bubbles.length - 20;
        }
        expect(blown.far).toBe(0);
        expect(blown.nearer).toBeGreaterThan(20);
    });

    it('let their bubbles out at the head: ahead of a turtle, over an octopus', () => {
        const right = { turtle: [] as boolean[], octopus: [] as boolean[] };
        for (const seed of SEEDS) {
            const { passers, creatures, world } = meet(seed);
            const [first] = creatures();
            const kind = first!.dataset['kind'];
            if (creatures().length > 1 || (kind !== 'turtle' && kind !== 'octopus')) continue;
            for (let time = 0; creatures().length > 0 && time < 13; time += FRAME) {
                const [was, before] = [placeOf(first), world.bubbles.length];
                if (time % 4 === 0) passers.touch(real(first!), 0, 0);
                passers.frame(FRAME);
                const { x, y } = placeOf(first)!;
                for (const bubble of world.bubbles.slice(before))
                    right[kind].push(kind === 'turtle' ? bubble.x > x === x > was!.x : bubble.y < y - 5);
            }
        }
        for (const each of Object.values(right)) {
            expect(each.length).toBeGreaterThan(5);
            expect(each.filter(Boolean).length / each.length).toBeGreaterThan(0.8);
        }
    });

    it('take a press on themselves alone, the water none', () => {
        const { tank, passers, creatures } = meet(1);
        expect(passers.touch(real(tank), 0, 0)).toBe(false);
        expect(passers.touch(real(creatures()[0]!), 0, 0)).toBe(true);
    });

    it('take back a line once it has been read, and swim on', () => {
        const quiet = SEEDS.slice(0, 12).filter((seed) => {
            const { tank, passers, creatures } = meet(seed);
            while (tank.children.length === 0 && creatures().length > 0) passers.frame(FRAME);
            const [line] = tank.children;
            while (tank.children.includes(line!) && creatures().length > 0) passers.frame(FRAME);
            return line && creatures().length > 0;
        });
        expect(quiet.length).toBeGreaterThan(3);
    });

    it('take their lines along as their plane drifts, hidden from screen readers', () => {
        const moved = SEEDS.slice(0, 12).map((seed) => {
            const spots = [0, 1].map((drifts) => {
                const { tank, passers, creatures, drift } = meet(seed);
                while (tank.children.length === 0 && creatures().length > 0) passers.frame(FRAME);
                Object.assign(drift, { x: 12 * drifts, y: 20 * drifts });
                passers.frame(FRAME);
                const [line] = tank.children;
                if (line) expect(line.attributes['aria-hidden']).toBe('true');
                return placeOf(line) ?? { x: 0, y: 0 };
            });
            return [Math.round(spots[1]!.x - spots[0]!.x), Math.round(spots[1]!.y - spots[0]!.y)];
        });
        expect(moved).toContainEqual([12, 20]);
    });

    it('leave ink that thins out and goes, or goes with them', () => {
        const { passers, ink } = inked();
        for (let time = 0; time < 10; time += FRAME) passers.frame(FRAME);
        expect(ink()).toEqual([]);
        const cleared = inked();
        cleared.passers.clear();
        expect(cleared.ink()).toEqual([]);
    });

    it('are carried along by a current, and their ink with them', () => {
        const pushed = SEEDS.flatMap((seed) => {
            const [calm, swept] = [meet(seed), meet(seed)];
            swept.world.currents.now = steady(swept.world.t);
            const places = [calm, swept].map(({ passers, creatures }) => {
                passers.frame(FRAME);
                return placeOf(creatures()[0]);
            });
            // Not one that waits its turn to come in, nowhere yet
            return places[0] ? [places[1]!.x - places[0].x] : [];
        });
        expect(pushed.length).toBeGreaterThan(SEEDS.length / 2);
        expect(Math.min(...pushed)).toBeGreaterThan(0);
        const { world, passers, ink } = inked();
        expect(ink()[0]!.parentElement!.children.at(-1)!.className).toBe('passer');
        const before = placeOf(ink()[0])!.x;
        passers.frame(FRAME);
        expect(placeOf(ink()[0])!.x).toBeCloseTo(before);
        world.currents.now = steady(world.t);
        passers.frame(FRAME);
        expect(placeOf(ink()[0])!.x).toBeGreaterThan(before);
    });

    it('all go at once for a visitor who asks for less motion', () => {
        const { tank, world, passers, creatures, ink } = meet(3);
        for (let time = 0; time < 20; time += FRAME) passers.frame(FRAME);
        expect(world.passers).not.toEqual([]);
        passers.clear();
        // The fish look at them no more
        expect(world.passers).toEqual([]);
        expect([...creatures(), ...ink(), ...tank.children]).toEqual([]);
        passers.frame(FRAME);
        expect(creatures()).toEqual([]);
    });

    it('have a halo in their own colour, by night and by day, that no change of colour leaves behind', () => {
        for (const seed of SEEDS.slice(0, 20))
            for (const { style } of meet(seed).creatures()) {
                expect(style['--halo-night']).toMatch(/^oklch/);
                expect(style['--halo-day']).toMatch(/^oklch/);
            }
        for (const { reactions, glows } of Object.values(HABITS)) {
            const isGlowing = glows !== undefined || reactions.some(({ glow }) => glow);
            expect(isGlowing && reactions.some(({ dye }) => dye)).toBe(false);
        }
    });

    it('take other colours at a touch, an octopus at times', () => {
        const changed = SEEDS.filter((seed) => {
            const { passers, creatures } = meet(seed);
            const [creature] = creatures();
            if (creature!.dataset['kind'] !== 'octopus' || !isInCharacters(creature!)) return false;
            for (let time = 0; nightOf(creature!).length === 0 && time < 30; time += FRAME) passers.frame(FRAME);
            const before = nightOf(creature!);
            expect(before).not.toHaveLength(0);
            for (let time = 0; time < 20; time += FRAME) {
                passers.touch(real(creature!), 0, 0);
                passers.frame(FRAME);
            }
            const after = nightOf(creature!);
            expect(after).not.toHaveLength(0);
            return after.every((colour) => !before.includes(colour));
        });
        expect(changed).not.toHaveLength(0);
    });
});

describe('the clouds in the water', () => {
    it.each([
        { name: 'ink', stuff: INK },
        { name: 'murk', stuff: MURK }
    ])('hide more or less of it, each its own, in $name', ({ name, stuff }) => {
        const plane = new FakeElement();
        const clouds = createClouds(name, stuff, () => 1);
        const random = seeded(1);
        const look = { style: 'ascii', size: 1, plane: real(plane), paints: tintsOf(random), random } as const;
        for (let i = 0; i < 40; i++) clouds.leave(look, 0, 0);
        clouds.frame(FRAME, visit(1).world);
        const hidden = plane.children.map(({ style }) => Number(style['opacity']));
        const [from, to] = stuff.hides;
        expect(new Set(hidden).size).toBeGreaterThan(10);
        expect(Math.min(...hidden)).toBeGreaterThanOrEqual(from);
        expect(Math.max(...hidden)).toBeLessThanOrEqual(to);
    });
});

describe('a drawing on the page', () => {
    const paints = tintsOf(seeded(1));
    const parts: readonly Part[] = [
        {
            kind: 'limb',
            tint: 'body',
            line: [
                [-40, 0],
                [0, 0]
            ],
            widths: [6, 6],
            text: '-'
        },
        { kind: 'mark', tint: 'tip', at: [20, 0], size: 8, text: 'o' },
        { kind: 'eye', at: [40, 0], size: 6, look: 'dark', text: '°' }
    ];
    /** A colour in each theme, at a tone. */
    const at = (tint: Tint, night: Step, day = night) => {
        const { warm } = visitLight();
        const { deep, ...paint } = paints[tint];
        return `${toned(paint.night, night, warm, deep)} ${toned(paint.day, day, warm, deep)}`;
    };
    const coloursIn = (style: (typeof MOTIF_STYLES)[number]) => {
        const plane = new FakeElement();
        const look = { style, creature: () => parts, size: 1 };
        const drawing = drawIn(real(plane), 'passer', look, seeded(1));
        expect(drawing.pose(1, () => MIDWAY, paints)).toBe(true);
        return shapesOf(plane.children[0]!).map(({ style: worn, textContent }) => ({
            text: textContent,
            colour: worn['--night'] ? `${worn['--night'] as string} ${worn['--day'] as string}` : undefined
        }));
    };

    it("has each of its characters in its part's colour, a tone by night and another by day, an eye in the page's", () => {
        const drawn = coloursIn('ascii');
        const { night, day } = TONES;
        const own = { '-': at('body', night, day), o: at('tip', night, day), '°': undefined };
        expect(new Set(drawn.map(({ text }) => text))).toEqual(new Set(Object.keys(own)));
        for (const { text, colour } of drawn) expect(colour).toBe(own[text as keyof typeof own]);
    });

    it('is drawn anew less often at a slower pace', () => {
        const drawings = [1, 0.25].map((pace) => {
            const look = { style: 'ascii', creature: () => parts, size: 1, pace } as const;
            const drawing = drawIn(real(new FakeElement()), 'murk', look, seeded(1));
            return Array.from({ length: 200 }, () => drawing.pose(0.05, () => MIDWAY, paints)).filter(Boolean).length;
        });
        expect(drawings[1]).toBeGreaterThan(1);
        expect(drawings[1]! / drawings[0]!).toBeCloseTo(0.25, 1);
    });

    it.each(['facets', 'pixel'] as const)('has each of its shapes in a tone of a part of it, in %s', (style) => {
        const drawn = coloursIn(style).map(({ colour }) => colour);
        const tones = (['body', 'tip', 'dark', 'white'] as const).map((tint) =>
            STEPS.map((_, step) => at(tint, step as Step))
        );
        for (const own of tones) expect(drawn.some((colour) => own.includes(colour!))).toBe(true);
        expect(drawn.every((colour) => tones.flat().includes(colour!))).toBe(true);
    });
});
