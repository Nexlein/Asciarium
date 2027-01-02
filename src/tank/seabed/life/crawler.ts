// The snails and the shrimps on the sand (docs/adr/0086-the-water-is-alive.md): each roams a little way the way it
// faces and back, resting at each end. Crumbs left near it may call it: it creeps along the sand to the nearest,
// turned that way, eats, goes on to the next, and roams on from there.
import { endless, holdAll } from '../../../ui/motion.ts';
import { between, within } from '../../world/chance.ts';
import type { Range } from '../../world/chance.ts';
import { smooth } from '../../world/easing.ts';
import { clamp } from '../../world/sim.ts';
import { reaches, whim } from './grazing.ts';
import type { Grazer, Spot, Way } from './grazing.ts';

/** How far off a crawler notices the crumbs, in pixels: its own. */
const NOTICES = [120, 320] as const;
/** How far it roams, a share of its reach, and the share of its round it rests at each end, from none to this: drawn
 * for each round. */
const ROAMS = [0.5, 1] as const;
const REST_AT_END = 0.25;

/** A creature that crawls: where it stands, and which way it faces; how wide it is, and how far it roams at most, in
 * pixels; the sand it may creep along, wholly in sight, a place per column, from left to right. */
export interface Crawling {
    element: HTMLElement | SVGSVGElement;
    foot: Spot;
    isLeftward: boolean;
    wide: number;
    reach: number;
    way: Way;
}

/** Sets a creature crawling, held where it is while `isHeld` says so: `round` how long it roams out and back, in
 * milliseconds, `speed` how fast it creeps to a crumb, in pixels a second. */
export function startCrawler(
    { element, foot, isLeftward, wide, reach, way }: Crawling,
    { round, speed }: { round: number; speed: Range },
    isHeld: () => boolean
): Grazer {
    const random = Math.random;
    const wants = whim(random);
    const notices = within(random, NOTICES);
    const [first, second] = way as [Spot, Spot];
    /** What it does now: its animation, how far in that started, and where it is across, by the time gone. */
    let doing: { motion: Animation; delay: number; across: (time: number) => number } | undefined;
    /** Its left there where it roams from, or goes to roam from. */
    let home = foot.x;
    let isCreeping = false;
    let isTurned = false;

    /** As near there as it may go. */
    const inSight = (x: number) => clamp(x, first.x, way.at(-1)!.x);

    /** Where it stands on the sand, its left there across. */
    const on = (x: number): Spot => {
        const column = clamp(Math.round((x - first.x) / (second.x - first.x)), 0, way.length - 1);
        return { x, y: way[column]!.y };
    };
    const here = () => {
        const { motion, delay, across } = doing!;
        return on(across(Number(motion.currentTime ?? 0) - delay));
    };

    /** Moves it through these places once, then on to what is next. */
    const move = (
        places: { x: number; offset: number }[],
        easing: string,
        timing: { duration: number; delay: number },
        across: (time: number) => number,
        next: () => void
    ) => {
        // Turned about its own middle
        const turned = isTurned ? ` translateX(${wide.toFixed(1)}px) scaleX(-1)` : '';
        const keyframes = places.map(({ x, offset }) => {
            const { y } = on(x);
            const to = `translate(${(x - foot.x).toFixed(1)}px, ${(y - foot.y).toFixed(1)}px)`;
            return { transform: to + turned, offset, easing };
        });
        const motion = endless(element, keyframes, { ...timing, iterations: 1, fill: 'forwards' });
        doing?.motion.cancel();
        doing = { motion, delay: timing.delay, across };
        if (isHeld()) motion.pause();
        motion.onfinish = () => {
            if (doing?.motion === motion) next();
        };
    };

    /** Out the way it faces and back, from here, resting a while at each end, round after round, each drawn anew; where
     * it has no room that way, it turns. */
    const roam = (from: number, delay: number) => {
        const far = reach * within(random, ROAMS);
        const ahead = () => (isLeftward === isTurned ? from + far : from - far);
        if (inSight(ahead()) !== ahead()) isTurned = !isTurned;
        const to = ahead();
        const [out, back] = [between(random, 0, REST_AT_END), between(random, 0, REST_AT_END)];
        const leg = (1 - out - back) / 2;
        const places = [
            { x: from, offset: 0 },
            { x: from, offset: out },
            { x: to, offset: out + leg },
            { x: to, offset: out + leg + back },
            { x: from, offset: 1 }
        ];
        const across = (time: number) => {
            const share = time / round;
            return from + (to - from) * (smooth((share - out) / leg) - smooth((share - out - leg - back) / leg));
        };
        move(places, 'ease-in-out', { duration: round, delay }, across, () => roam(from, 0));
    };

    /** Along the sand from here to there, and it roams there next: the seconds it takes. */
    const creep = (from: number, to: number): number => {
        const seconds = Math.abs(to - from) / within(random, speed);
        const duration = seconds * 1000;
        const steps = Math.max(Math.ceil(Math.abs(to - from) / (second.x - first.x)), 1);
        const places = Array.from({ length: steps + 1 }, (_, step) => {
            const offset = step / steps;
            return { x: from + (to - from) * offset, offset };
        });
        isTurned = to < from !== isLeftward;
        isCreeping = true;
        home = to;
        const across = (time: number) => from + (to - from) * Math.min(time / duration, 1);
        move(places, 'linear', { duration, delay: 0 }, across, () => {
            isCreeping = false;
            roam(to, 0);
        });
        return seconds;
    };

    roam(foot.x, -between(random, 0, round));

    return {
        graze(morsels, isKept) {
            const isCalled = wants(morsels);
            if (morsels.length === 0) return { eaten: [], awaited: [] };
            const spot = here();
            const eaten = morsels.filter((morsel) => reaches(spot, wide, morsel)).map(({ id }) => id);
            if (!isCalled || isCreeping) return { eaten, awaited: [] };
            // Its left where its middle is on the crumb; none up on a rock
            const [nearest] = morsels
                .filter((morsel) => !eaten.includes(morsel.id) && !isKept(morsel, wide))
                .map((morsel) => ({ morsel, to: inSight(morsel.x - wide / 2) }))
                .filter(({ morsel, to }) => reaches(on(to), wide, morsel))
                .map(({ morsel, to }) => ({ id: morsel.id, to, far: Math.abs(to - spot.x) }))
                .filter(({ far }) => far <= notices)
                .toSorted((one, other) => one.far - other.far);
            if (!nearest) return { eaten, awaited: [] };
            return { eaten, awaited: [{ id: nearest.id, seconds: creep(spot.x, nearest.to) }] };
        },
        // Two so wide side by side there, at the nearest
        keeps: ({ x }, other) => Math.abs(home + wide / 2 - x) < (wide + other) / 2,
        hold: (held) => holdAll([doing!.motion], held),
        stop: () => doing!.motion.cancel()
    };
}
