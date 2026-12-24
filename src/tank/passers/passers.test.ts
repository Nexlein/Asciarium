// The creatures that pass by, on the page (src/tank/passers/passers.ts), on made-up elements, without a DOM library:
// what their parts do is tested apart, and what a visitor sees in e2e/tank-passers.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mixOf } from '../world/mix.ts';
import { HANDHELD } from '../world/screen-kind.ts';
import { blow, createWorld } from '../world/sim.ts';
import type { Box } from '../world/sim.ts';
import { startPassers } from './passers.ts';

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
    setAttribute() {}
    append(...added: FakeElement[]) {
        for (const each of added) each.parentElement = this;
        this.children.push(...added);
    }
    before(added: FakeElement) {
        this.parentElement!.append(added);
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

/** A visit: the tank, its planes and what is in them, and where its words are, none unless told. */
function visit(seed: number) {
    const [tank, far, mid, near] = [new FakeElement(), new FakeElement(), new FakeElement(), new FakeElement()];
    const world = createWorld(seed, { left: 16, right: 1424, top: 130, bottom: 710, surface: 26, bar: BAR });
    const words: { box: Box | undefined } = { box: undefined };
    const passers = startPassers(seed, {
        tank: real(tank),
        planes: [real(far), real(mid), real(near)],
        world,
        size: SIZE,
        words: () => words.box,
        parallax: { shift: () => ({ x: 0, y: 0 }) },
        mix: mixOf(seed),
        lang: 'en'
    });
    const named = (name: string) => [far, mid, near].flatMap(({ children }) => children.filter(isNamed(name)));
    return { tank, far, world, words, passers, creatures: () => named('passer'), ink: () => named('passer-ink') };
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

    it('leave ink that thins out and goes, or goes with them', () => {
        const { passers, ink } = inked();
        for (let time = 0; time < 10; time += FRAME) passers.frame(FRAME);
        expect(ink()).toEqual([]);
        const cleared = inked();
        cleared.passers.clear();
        expect(cleared.ink()).toEqual([]);
    });

    it('all go at once for a visitor who asks for less motion', () => {
        const { tank, passers, creatures, ink } = meet(3);
        for (let time = 0; time < 20; time += FRAME) passers.frame(FRAME);
        passers.clear();
        expect([...creatures(), ...ink(), ...tank.children]).toEqual([]);
        passers.frame(FRAME);
        expect(creatures()).toEqual([]);
    });
});
