// What the world is made of (world.ts): the tank, the fish, the bubbles, the ripples and the vents. Plain data, no
// DOM; the modules beside it move them.
import type { Random } from '../chance.ts';
import type { Bubbling } from './bubbles.ts';
import type { Crumb, Pinch } from './crumbs.ts';
import type { Personality } from '../personality.ts';
import type { Turn, TurnStyle } from '../turns.ts';

/** A box in the tank, in pixels from its top left corner: a fish's, the words', the list's. */
export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

/**
 * Where a fish may swim, and where a bubble pops: pixels from the tank's top left corner. A fish's left edge stays
 * from `left`, its right edge up to `right`; its line's top from `top` to `bottom`, so the renderer sets `bottom` a
 * line above the floor.
 */
export interface Tank {
    left: number;
    right: number;
    top: number;
    bottom: number;
    surface: number;
    /** The bar's controls, floating on the water: a bubble that rises beneath them pops at their foot, never behind
     * their words. */
    bar?: { left: number; right: number; bottom: number };
    /** The sand's top, where a crumb comes to rest: pixels down, one every `step` pixels across from `left`. Without
     * it (a floor not drawn yet), crumbs rest a little under the fish's lowest line. */
    sand?: { left: number; step: number; tops: readonly number[] };
}

/** The plane a fish swims in: far (small, slow, hazed), middle, near (big, quick). */
export type Depth = 0 | 1 | 2;

export interface Swimmer {
    id: string;
    /** The fish's left edge and its line's top. */
    x: number;
    y: number;
    facing: 'right' | 'left';
    /** Measured by the renderer, in pixels, and again when the font or its size changes (then it calls `resize`). */
    width: number;
    /** Its line's height, in pixels: its font size, set by the renderer with its width. */
    height: number;
    /** How many characters its line has, all as wide. */
    count: number;
    /** How many of them are its head, which turns in one piece: one, but on the owner's fish. */
    head: number;
    /** Its ways (`personalityOf`): how it turns round and how it swims. */
    personality: Personality;
    /** The style of its next half-turn: its personality's, or one drawn after each turn (`nextStyle`, turning.ts). */
    style: TurnStyle;
    /** How far that turn may reach ahead of its head, in pixels (`aheadOf`, turns.ts): measured with its size. */
    reach: number;
    depth: Depth;
    /** Pixels per second at cruise, on its plane. */
    speed: number;
    /** The half-turn under way, as drawn when it started (turns.ts), in its style; none as it cruises
     * along its line. It faces its old way until the turn ends, then swims off from rest. */
    turn: Turn | undefined;
    /** Seconds into the turn. */
    turning: number;
    /** Its place in the height, 0 the top, 1 the bottom: the line follows it when the tank is resized. */
    lane: number;
    /** The line it bobs around, and how: pixels, and a phase so no two fish bob together. */
    line: number;
    bob: number;
    phase: number;
    /** The newest fish: its bubbles are marked, drawn in the signal colour, and always find room. */
    marked: boolean;
    /** The owner's fish: its bubbles are gold, and always find room. */
    gold: boolean;
    /** The visitor's fish, or the owner's: its name shows under it. */
    named: boolean;
    /** Seconds to its next bubble. */
    nextBubble: number;
    /** The gold bubbles still to rise as it comes in, one after another (FANFARE, bubbles.ts); none for the others. */
    fanfare: number;
    /** Seconds of a dash still to go: from a tap or a fright (frights.ts), or a sprint of its own. */
    dash: number;
    /** How much of its speed it swims at: 1 free, easing down to 0 while it is held, and back up once let go, or from 0
     * once let into the water. */
    going: number;
    /** Where in its bob it was last free, from -1 (top) to 1 (bottom): held, it floats about there. */
    rest: number;
    /** Where its body's wave is, in radians: it beats with its pace, faster as it darts off, slower as it brakes. */
    beat: number;
    /** Its pace this step, all told: the share of its speed it swims at, which its body's wave follows (`swimAt`,
     * line-element.ts). */
    pace: number;
    /** Where its gait has it now: going, gliding or at rest, for this many seconds more. */
    stride: { kind: Stride; left: number };
    /** The share of its speed its gait and its moves ask for now, eased toward: 1 at cruise. */
    drive: number;
    /** Where its mood's two cycles start, in radians. */
    moods: readonly [number, number];
    /** A pause or a hop under way: seconds left of how many, and how high a hop goes, in pixels. Seconds to the next
     * move. */
    move: { now: { kind: 'pause' | 'hop'; left: number; took: number; height: number } | undefined; next: number };
    /** How far a hop lifts it now, in pixels. */
    lift: number;
    /** On its way to another height: from and to which lane, seconds into it and how long it takes. Seconds
     * to the next. */
    roam: { now: { from: number; to: number; time: number; took: number } | undefined; next: number };
    /** How far its nose is up, in degrees: below 0, down. */
    pitch: number;
    /** A dive in from the surface under way (addFish): from how many pixels above its line (below 0, below it: a rise
     * from the floor), its nose down as far as `nose` degrees (below 0, up), seconds into it and how long it takes.
     * Falling from the sky first, it drops `fall.height` pixels more, gathering speed, for `fall.took` seconds, and
     * dives once it splashes in, `fall.bubbles` rising where it went in. */
    dive:
        | {
              height: number;
              nose: number;
              time: number;
              took: number;
              fall?: { height: number; time: number; took: number; bubbles: number };
          }
        | undefined;
    /** On its way out of the tank, swapped out (leaveBy): past the wall it heads for, or up to the surface or down to
     * the floor, `height` pixels from its line (below 0, down), its nose down as far as `nose` degrees (below 0, up),
     * `time` seconds into `took`. It swims no other way meanwhile: no turn, move, roam or crumb, nor a tap's dash. */
    exit:
        | { way: 'side'; toward: Swimmer['facing']; beyond: number }
        | { way: 'up' | 'down'; height: number; nose: number; time: number; took: number }
        | undefined;
    /** What it eats, and when (meals.ts). */
    eating: {
        /** How hungry it is, from 0 (full) to 1 (starving): it grows back in its own time (`appetite.regrow`). */
        hunger: number;
        /** The crumb it goes for, by id, if any (crumbs.ts). */
        meal: number | undefined;
        /** Seconds left of its gulp, its mouth open then shut on a crumb; seconds it still swims slower, full. */
        gulp: number;
        sated: number;
    };
    /** The lane it swam in before it went for a crumb or had something in mind, to go back to after; none once it is
     * back. */
    home: number | undefined;
    /** The world's time when it came in. */
    came: number;
    /** What it has in mind (minds.ts). */
    mind: Mind;
}

/** What a fish does of its own will for a while, for `left` seconds more at most; how fast it climbs or dives for it at
 * most, in pixels a second. */
export type Aim = { left: number; climb: number } & (
    | {
          /** It swims along with another: the middle of its line `beside` pixels to the right of the other's middle
           * (below 0, to the left), and `below` pixels under it (below 0, over it). It turns round `lag` seconds
           * after the other does; `late`, how long it has let it go the other way. Its place moves ahead and back, as
           * far as `far` pixels, `rate` radians a second. */
          kind: 'follow';
          id: string;
          beside: number;
          below: number;
          lag: number;
          late: number;
          sway: { far: number; rate: number; phase: number };
      }
    | {
          /** It goes to look at a sight, this one and of this kind: its nose `near` pixels from it, its line's middle
           * `below` pixels under it. Once there, it stays `stay` seconds. `faces`, whether its nose is to it, as last
           * seen. */
          kind: 'look';
          id: string;
          at: Sight['kind'];
          near: number;
          below: number;
          stay: number;
          faces: boolean;
      }
    | {
          /** It rests low in the water, in this lane, at this share of its pace. */
          kind: 'rest';
          lane: number;
          pace: number;
      }
);

export interface Mind {
    /** What it is up to, if anything: else it swims about. */
    aim: Aim | undefined;
    /** Seconds to its next whim. */
    next: number;
    /** How tired it is, from 0 (fresh) to 1: it rests. */
    tired: number;
    /** The sights it has made up its mind about, by id, among those there are. */
    seen: readonly string[];
    /** Another's fright on its way to it: seconds until it is startled, from where across, and how hard, a share of a
     * tap's. */
    fright: { wait: number; x: number; force: number } | undefined;
    /** Seconds it is still shaken for: no other's fright takes it. */
    shaken: number;
}

/** Something the fish may go to look at: a mouse kept still, a creature passing by, a fish just come in. Where it is,
 * in the tank's pixels, and how far it reaches about that. */
export interface Sight {
    id: string;
    kind: 'mouse' | 'fish' | 'octopus' | 'shrimp' | 'jellyfish' | 'turtle';
    x: number;
    y: number;
    reach: number;
}

/** Where a fish's gait has it: going, gliding (its body still) or at rest. */
export type Stride = 'go' | 'glide' | 'rest';

/** A ring on the water where the pointer passed or tapped: the light field draws it, spreading and fading. */
interface Ripple {
    x: number;
    y: number;
    /** The world's time when it started. */
    t0: number;
    /** How fast it spreads, in pixels a second; how bright its edge starts, from 0 to 1; how many seconds it lasts. */
    speed: number;
    light: number;
    life: number;
}

export interface Bubble {
    /** Unique in its world: the renderer keys its element on it. */
    id: number;
    x: number;
    y: number;
    /** What it shows now, one of its `looks`: four round things, smallest first, as it rises, then a star as it pops
     * at the surface. Each bubble draws its own. */
    glyph: string;
    looks: string;
    /** How far its halo spreads, 0 to 1. */
    glow: number;
    /** Blown by the newest fish; by the owner's. */
    marked: boolean;
    gold: boolean;
    /** Where it started, how long it has risen, how fast, the seconds it takes to get to that, and how much faster each
     * second (a share of its rise); its sway's phase, how quickly it sways, in radians a second, and how fast across at
     * most, in pixels a second; how fast the strongest current carries it, in pixels a second. */
    from: number;
    life: number;
    rise: number;
    start: number;
    speedUp: number;
    phase: number;
    swayRate: number;
    swayAcross: number;
    carried: number;
    /** How much later than the others it shows each next look, a share of its way up (less than 0, sooner). */
    late: number;
    /** How far up it pops, a share of its way: 1 at the surface, less on the way there. */
    pops: number;
    /** Seconds its star still shows, once it popped. */
    popping: number | undefined;
}

/** A spot on the floor that lets bubbles out now and then: an anemone. */
interface Vent {
    x: number;
    y: number;
    /** Seconds between two bursts, on average, and to the next one. */
    every: number;
    next: number;
}

/** A current that passes through the tank (currents.ts). */
export interface Current {
    /** The way it blows: 1 right, -1 left. */
    way: 1 | -1;
    /** Where its front starts across, and when, in the world's time; how fast it crosses, in pixels a second. */
    from: number;
    t0: number;
    speed: number;
    /** How strong it is, a share of the strongest. */
    force: number;
    /** Seconds it blows at a place, and when it blows hardest there, a share of them. */
    took: number;
    peak: number;
    /** It blows in so many gusts, weaker by `drop` between two, a share of its force. */
    gusts: { count: number; drop: number };
}

export interface World {
    tank: Tank;
    /** Seconds simulated. */
    t: number;
    fish: Swimmer[];
    /** The fish the visitor looks at (hovered, tapped, focused): it brakes to a stop and floats there, once in if it
     * still comes in past a wall. One at a time, like its card. */
    held: string | undefined;
    bubbles: Bubble[];
    /** What the visit's bubbles are (bubbles.ts). */
    bubbling: Bubbling;
    vents: Vent[];
    ripples: Ripple[];
    /** The id the next bubble takes. */
    bubbleId: number;
    random: () => number;
    /** The vents' own sequence, for their timing and their bubbles' looks: they are set at each layout and blow before
     * the fish list arrives, both when the page says, so drawing them from `random` would change the fish drawn
     * after. */
    ventRandom: Random;
    /** The minds' own sequence, so that a fish with nothing in mind swims as it would without one. */
    mindRandom: Random;
    /** The rings' own sequence: the mouse makes one every few steps, which would change all that is drawn after. */
    ringRandom: Random;
    /** The current passing, if any, and seconds to the next one: none comes till they are let to (letCurrents). They
     * have a sequence of their own, so the rest draws as it would without them. */
    currents: { now: Current | undefined; next: number; random: Random };
    /** The mouse over the open water, and since when it is still, in the world's time; none on a phone or elsewhere. */
    mouse: { x: number; y: number; since: number } | undefined;
    /** When the fish trust the mouse again, in the world's time: a while after a tap (frights.ts). */
    trust: number;
    /** The creatures passing by, as the page has them now (src/tank/passers/passers.ts). */
    passers: readonly Sight[];
    /** All there is to see this step (sights.ts). */
    sights: readonly Sight[];
    /** Time received but not simulated yet: less than one step. */
    pending: number;
    /** The crumbs in the water or on the sand, the pinches the visitor gave not yet told of, and the ids the next crumb
     * and the next pinch take. */
    crumbs: Crumb[];
    pinches: Pinch[];
    crumbId: number;
    pinchId: number;
}
