// What each creature that passes by is like (docs/adr/0077-passers-by.md): how large, how fast, how it holds itself as
// it swims and as it rests, where it comes in, and what it does when the visitor touches it. Ranges and weights only:
// each creature draws its own from them (crossing.ts). Pure: no page.
import type { Random, Range } from '../world/chance.ts';
import type { Sight } from '../world/sim.ts';
import { jellyfish } from './kinds/jellyfish.ts';
import { octopus } from './kinds/octopus.ts';
import type { Creature, Posture } from './parts.ts';
import { shrimp } from './kinds/shrimp.ts';
import { turtle } from './kinds/turtle.ts';

/** Who may pass by: all the fish may look at but a mouse and one of them. */
export type Kind = Exclude<Sight['kind'], 'mouse' | 'fish'>;

/** A way through the tank: straight through, from place to place, in and back out, in a hurry, at home for a while, or
 * a look in from the edge. */
export type Way = 'through' | 'about' | 'back' | 'hurry' | 'home' | 'peek';

/** A side of the tank a creature comes in by, or leaves by: a wall, the floor, the surface. */
type Edge = 'side' | 'foot' | 'top';

/** A way to hold itself, each part of it drawn between these, level where not told. */
export type Held = { readonly [Part in keyof Posture]?: Range };

/** What a creature does when touched, how often beside its others, for how many seconds. Meanwhile it holds itself so,
 * makes so many whole turns, is off one way at so many times its speed, strokes so many times faster and lets out so
 * many bubbles; and it may leave a cloud of ink, change colour or light up, so many times over. None that glows changes
 * colour: its halo keeps the one it came in. */
export interface Reaction {
    weight: number;
    seconds: Range;
    held?: Held;
    spins?: Range;
    dash?: { pace: Range; way: 'back' | 'up' | 'down' | 'away' };
    hurry?: Range;
    bubbles?: Range;
    ink?: true;
    dye?: true;
    glow?: Range;
}

export interface Habit {
    /** Draws one: its parts at any moment. */
    draw: (random: Random) => Creature;
    /** How many times as large as drawn. */
    size: Range;
    /** Seconds one stroke takes; and one sway of what trails after it. */
    beat: Range;
    sway: Range;
    /** Its speed, in pixels a second, and how much of it comes and goes with its strokes, from 0 to 1. */
    speed: Range;
    surge: Range;
    /** Whether it looks the way it goes, or at the visitor; and how far it leans the way it goes, from 0 to 1. */
    looks: 'ahead' | 'out';
    follows: Range;
    /** How often it comes alone, in twos, in threes. */
    company: readonly [number, number, number];
    /** How many times as readily as another it takes a way through the tank (WAYS, crossing.ts): once unless told. */
    ways?: Partial<Record<Way, number>>;
    /** Which edge it comes in and leaves by, how often each. */
    edges: Readonly<Record<Edge, number>>;
    /** How much it glows of itself, from 0 to 1: how often it does at all, and how much then. */
    glows?: { chance: number; by: Range };
    /** How it holds itself as it swims, and as it rests. One that looks where it goes is never tilted past upright: its
     * head would come last. */
    swims: readonly ({ weight: number } & Held)[];
    rests: readonly ({ weight: number } & Held)[];
    reactions: readonly Reaction[];
}

export const HABITS: Readonly<Record<Kind, Habit>> = {
    octopus: {
        draw: octopus,
        size: [0.82, 1.2],
        beat: [1.2, 2.4],
        sway: [3, 6],
        speed: [32, 62],
        surge: [0.65, 1],
        looks: 'out',
        follows: [0.25, 1],
        company: [0.9, 0.08, 0.02],
        ways: { home: 1.4, peek: 1.5 },
        edges: { side: 0.68, foot: 0.22, top: 0.1 },
        swims: [
            { weight: 0.35, spread: [-0.3, 0.3], lean: [-0.4, 0.4] },
            { weight: 0.25, spread: [-1, -0.6], lean: [-0.6, 0.6] },
            { weight: 0.2, spread: [0.5, 1], lean: [-0.3, 0.3] },
            { weight: 0.15, tuck: [0.25, 0.5], lean: [-1, 1] },
            { weight: 0.05, tilt: [2.7, 3.5], spread: [0, 0.8] }
        ],
        rests: [
            { weight: 0.35, spread: [0.6, 1], lean: [-0.5, 0.5] },
            { weight: 0.3, spread: [-1, -0.5], lean: [-1, 1], tilt: [-0.3, 0.3] },
            { weight: 0.2, tuck: [0.7, 1], tilt: [-0.5, 0.5] },
            { weight: 0.15, spread: [0.2, 0.9], tilt: [-1.2, 1.2] }
        ],
        reactions: [
            {
                weight: 0.35,
                seconds: [1.6, 2.6],
                ink: true,
                held: { tuck: [0.5, 0.9] },
                dash: { pace: [4, 6], way: 'away' }
            },
            { weight: 0.25, seconds: [2, 3.4], dye: true, held: { spread: [0.6, 1] } },
            { weight: 0.25, seconds: [2, 3.2], held: { spread: [0.9, 1], lean: [-1, 1] }, hurry: [2, 3] },
            { weight: 0.15, seconds: [1.8, 2.8], held: { tuck: [0.9, 1] }, spins: [1, 1], bubbles: [2, 5] }
        ]
    },
    shrimp: {
        draw: shrimp,
        size: [0.62, 1],
        beat: [0.7, 1.4],
        sway: [2, 4.5],
        speed: [40, 84],
        surge: [0.1, 0.45],
        looks: 'ahead',
        follows: [0.4, 1],
        company: [0.78, 0.15, 0.07],
        ways: { hurry: 1.8, peek: 1.3, home: 0.7 },
        edges: { side: 0.78, foot: 0.22, top: 0 },
        swims: [
            { weight: 0.45, spread: [0.1, 0.7], lean: [-0.4, 0.6] },
            { weight: 0.25, spread: [0.7, 1], tilt: [0, 0.35] },
            { weight: 0.2, spread: [-0.6, 0], lean: [-0.6, 0.2] },
            { weight: 0.1, tuck: [0.2, 0.45], lean: [0.2, 1], tilt: [-0.4, 0] }
        ],
        rests: [
            { weight: 0.4, spread: [-0.3, 0.5], tilt: [-0.4, 0.2] },
            { weight: 0.3, tuck: [0.4, 0.8], tilt: [-0.3, 0.3] },
            { weight: 0.3, spread: [0.2, 0.8], lean: [0.4, 1], tilt: [0.2, 0.7] }
        ],
        reactions: [
            {
                weight: 0.4,
                seconds: [0.9, 1.5],
                held: { tuck: [0.8, 1] },
                dash: { pace: [5, 8], way: 'back' },
                bubbles: [0, 2]
            },
            { weight: 0.25, seconds: [2, 3.6], held: { tuck: [1, 1] }, dash: { pace: [0.3, 0.6], way: 'down' } },
            { weight: 0.2, seconds: [1.2, 2], spins: [1, 2], bubbles: [2, 5] },
            {
                weight: 0.15,
                seconds: [1.4, 2.4],
                held: { spread: [0.8, 1] },
                hurry: [2, 3.4],
                dash: { pace: [1.6, 2.6], way: 'up' }
            }
        ]
    },
    jellyfish: {
        draw: jellyfish,
        size: [0.7, 1.25],
        beat: [1.8, 3.6],
        sway: [4, 8],
        speed: [20, 42],
        surge: [0.7, 1],
        looks: 'out',
        follows: [0.2, 0.8],
        company: [0.68, 0.2, 0.12],
        ways: { through: 1.3, hurry: 0.25, back: 0.6 },
        edges: { side: 0.42, foot: 0.4, top: 0.18 },
        glows: { chance: 0.6, by: [0.15, 0.5] },
        swims: [
            { weight: 0.4, spread: [-0.4, 0.4], lean: [-0.3, 0.3] },
            { weight: 0.25, spread: [0, 0.6], lean: [-1, 1] },
            { weight: 0.2, spread: [-1, -0.5], lean: [-0.4, 0.4] },
            { weight: 0.15, spread: [0.6, 1], tilt: [-0.4, 0.4] }
        ],
        rests: [
            { weight: 0.45, spread: [0.4, 1], lean: [-0.8, 0.8] },
            { weight: 0.35, spread: [-0.6, 0.2], lean: [-0.5, 0.5], tilt: [-0.5, 0.5] },
            // One that lies upside down on the floor, its arms to the light
            { weight: 0.2, spread: [0.3, 1], tilt: [2.8, 3.4] }
        ],
        reactions: [
            { weight: 0.45, seconds: [2.4, 4], glow: [1, 3], held: { spread: [0.4, 1] } },
            { weight: 0.3, seconds: [2, 3.2], held: { tuck: [0.9, 1] }, dash: { pace: [1.4, 2.4], way: 'down' } },
            { weight: 0.25, seconds: [1.6, 2.6], hurry: [2, 3], dash: { pace: [2, 3.4], way: 'up' }, glow: [1, 1] }
        ]
    },
    turtle: {
        draw: turtle,
        size: [0.85, 1.35],
        beat: [1.8, 3.4],
        sway: [3, 6],
        speed: [26, 56],
        surge: [0.2, 0.55],
        looks: 'ahead',
        follows: [0.5, 1],
        company: [0.88, 0.1, 0.02],
        ways: { through: 1.3, about: 1.3, hurry: 0.5 },
        edges: { side: 0.86, foot: 0, top: 0.14 },
        swims: [
            { weight: 0.45, spread: [-0.3, 0.4], lean: [-0.4, 0.3] },
            { weight: 0.25, spread: [-1, -0.6], lean: [-0.3, 0.2] },
            { weight: 0.2, spread: [0.3, 0.9], lean: [-1, -0.3], tilt: [-0.3, 0] },
            { weight: 0.1, spread: [-0.8, 0], lean: [0.4, 1], tilt: [0, 0.25] }
        ],
        rests: [
            { weight: 0.4, spread: [0.2, 0.8], lean: [-0.8, 0.4] },
            { weight: 0.3, tuck: [0.75, 1], tilt: [-0.15, 0.15] },
            { weight: 0.3, spread: [-0.8, -0.2], lean: [-1, 1], tilt: [-0.35, 0.35] }
        ],
        reactions: [
            { weight: 0.35, seconds: [2.4, 4.2], held: { tuck: [1, 1] }, dash: { pace: [0.3, 0.7], way: 'down' } },
            { weight: 0.25, seconds: [2.2, 3.4], held: { spread: [-1, -0.4] }, spins: [1, 1] },
            { weight: 0.2, seconds: [1.8, 3], held: { lean: [-1, -0.6] }, bubbles: [4, 9] },
            { weight: 0.2, seconds: [1.6, 2.8], hurry: [2, 3], dash: { pace: [2, 3], way: 'away' } }
        ]
    }
};

/** All of them. */
export const KINDS = Object.keys(HABITS) as Kind[];
