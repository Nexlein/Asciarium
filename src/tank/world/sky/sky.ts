// The sky over the water as the page arrives (docs/adr/0036-the-page-arrives-from-above-the-water.md): the visitor's
// own hour sets the light (dawn, day, dusk or night) and where the sun or the moon stands, the date the moon's phase;
// the weather and every piece of the sky are drawn at random, within ranges, so no two arrivals look alike. The hour is
// the browser's, and so are the season and the half of the world (season.ts): nothing about the visitor leaves the
// page. Pure: sky-view.ts and sea-view.ts paint it, and what falls goes on at the surface (surface.ts).
import { drawCount, drawNear, drawWeighted, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { MOTIF_STYLES, styleOf } from '../mix.ts';
import type { Mix, MotifStyle } from '../mix.ts';
import type { Screen } from '../screen-kind.ts';
import { seasonOf } from './season.ts';
import type { Season } from './season.ts';
import { drawStars } from './stars.ts';
import type { Star } from './stars.ts';
import { clamp } from '../geometry.ts';
import { DAY_MS } from '../../../../shared/time.ts';

type Phase = 'dawn' | 'day' | 'dusk' | 'night';
export type Weather = 'clear' | 'clouds' | 'overcast' | 'rain' | 'snow';
/** A sight now and then: a rainbow while the sun is up, in rain or broken cloud; a shooting star on a night with stars
 * out. */
export type Rare = 'rainbow' | 'shooting-star';

/** The local hour each light starts at. The sun is up from dawn until night, the moon from night until dawn. */
export const PHASE_START = { dawn: 5.5, day: 8, dusk: 18, night: 20.5 } as const;

/** The weather by season, each as likely as its weight, in this order: snow in winter, more often in the holidays. In
 * every season a draw of 0.5 gives a few clouds, the visual tests' sky (e2e/picture.ts fixes Math.random at 0.5),
 * which leaves the light under the water as it was. */
export const WEATHER: Record<Season, readonly { weather: Weather; weight: number }[]> = {
    usual: [
        { weather: 'clear', weight: 0.35 },
        { weather: 'clouds', weight: 0.35 },
        { weather: 'overcast', weight: 0.15 },
        { weather: 'rain', weight: 0.15 }
    ],
    winter: [
        { weather: 'clear', weight: 0.3 },
        { weather: 'clouds', weight: 0.3 },
        { weather: 'overcast', weight: 0.12 },
        { weather: 'rain', weight: 0.1 },
        { weather: 'snow', weight: 0.18 }
    ],
    holidays: [
        { weather: 'clear', weight: 0.2 },
        { weather: 'clouds', weight: 0.32 },
        { weather: 'overcast', weight: 0.04 },
        { weather: 'rain', weight: 0.04 },
        { weather: 'snow', weight: 0.4 }
    ]
};

/** How likely a rare sight is, where the sky allows one. */
export const RARE_CHANCE = 0.05;

/** How many of each piece a wide screen's sky holds, by weather, and how they are drawn; a phone's holds PHONE_SHARE
 * of the clouds, stars, constellations and what falls. Clouds have `bumps` humps each; stars come out at night, a few
 * at dawn and dusk. */
export const SKY = {
    clouds: { clear: [0, 1], clouds: [2, 5], overcast: [5, 8], rain: [5, 8], snow: [4, 8] },
    bumps: { clear: [1, 3], clouds: [1, 4], overcast: [3, 6], rain: [3, 6], snow: [3, 6] },
    stars: { clear: [30, 110], clouds: [8, 45], overcast: [0, 0], rain: [0, 0], snow: [0, 0] },
    constellations: { clear: [1, 4], clouds: [0, 2], overcast: [0, 0], rain: [0, 0], snow: [0, 0] },
    twilightStars: [0, 10],
    birds: [0, 3],
    /** What falls, from the lightest drizzle or flurry to the hardest: rain's drops, snow's flakes. */
    falls: { rain: [20, 110], snow: [25, 100] },
    /** Its slant, as much across as down, with the wind (below 0, against it); the wind blows either way, to the
     * left at a draw of a half and above. */
    slant: [-0.1, 0.35],
    /** Pixels a cloud drifts as the camera goes down, either way; a bird flies further. */
    drift: [-40, 40],
    fly: [40, 120],
    /** Seconds either drifts for: never less than the sky shows (`DESCENT` in world/ways/descent.ts). */
    driftFor: [4, 8],
    /** How high the sun or the moon goes that day, a share of the highest it can. */
    arc: [0.7, 1]
} as const;

/** The share of a wide screen's clouds, stars, constellations, drops and flakes a phone's sky holds; and how wide a
 * wide screen usually is, in pixels, a wider one holding as many more, up to `most` times. */
export const PHONE_SHARE = 0.55;
const WIDE = { usual: 1440, most: 1.7 } as const;

/** How a piece looks: its style, how large, as many times what is usual (src/tank/draw/arrival/sky-view.ts), and how
 * clear. */
export interface Look {
    style: MotifStyle;
    size: number;
    clear: number;
}

/** What each look is drawn from. */
export const LOOKS = {
    sun: { size: [0.75, 1.5], clear: [0.65, 1] },
    moon: { size: [0.75, 1.6], clear: [0.65, 1] },
    cloud: { size: [0.7, 1.5], clear: [0.7, 1] },
    bird: { size: [0.75, 1.5], clear: [0.65, 1] },
    rain: { size: [0.7, 1.5], clear: [0.35, 1] },
    snow: { size: [0.65, 1.4], clear: [0.5, 1] },
    rainbow: { size: [0.65, 1.35], clear: [0.2, 0.45] },
    'shooting-star': { size: [0.75, 1.4], clear: [0.75, 1] }
} as const satisfies Record<string, Record<'size' | 'clear', Range>>;

/** A piece of the sky: its look, how far across (0 left, 1 right) and how high (0 on the horizon, 1 at the top), and
 * how many pixels it drifts sideways while it shows. */
export interface SkyPiece extends Look {
    across: number;
    up: number;
    drift: number;
}

/** What falls from the sky: how hard, from 0, a drizzle or a flurry, to 1; slanted as one; each drop or flake of its
 * own look, starting `delay` seconds in, below 0 for one on its way as the page opens. */
export interface Fall {
    kind: 'rain' | 'snow';
    strength: number;
    slant: number;
    pieces: (Look & { across: number; delay: number })[];
}

export interface SkyPlan {
    phase: Phase;
    weather: Weather;
    /** How heavy a grey sky hangs, from 0 to 1, as hard as what falls from it: its grey, and the light under it. 0
     * under any other. */
    gloom: number;
    rare: (Look & { kind: Rare }) | undefined;
    /** The sun by day, the moon by night, where the hour has it; veiled by a grey sky. */
    body: Look & { kind: 'sun' | 'moon'; across: number; up: number; veiled: boolean };
    /** The moon's age, a share of its month: 0 new, 0.5 full. */
    moon: number;
    /** Seen from the southern half: the moon is lit on its other side. */
    southern: boolean;
    /** Each of so many humps. */
    clouds: (SkyPiece & { bumps: number })[];
    birds: SkyPiece[];
    /** What the sea under it all is drawn in, the same all over. */
    sea: MotifStyle;
    /** The loose ones: how far across each is, and how high, from 0 on the horizon to 1 at the top. */
    stars: (Star & { across: number; up: number })[];
    /** How many there are at most, and the seed they are drawn from: their script comes on such a night alone
     * (src/tank/draw/arrival/constellations-view.ts), and draws the same ones whenever it comes. */
    constellations: { count: number; seed: number } | undefined;
    fall: Fall | undefined;
}

/** The length of the moon's month, in days, and a new moon it is counted from (2000-01-06, 18:14 UTC). */
const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

/** How high a cloud or a bird flies, from just over the horizon to just under the top (SkyPiece's `up`). */
const UP = [0.25, 0.95] as const;
/** When what falls starts, in seconds: rain's drops in turn, snow's flakes some way down already, as slow as they
 * are. */
const FALL_DELAY = { rain: [0, 1.2], snow: [-6, 0] } as const;

/** The light at a local hour, 0 to 24. */
export function phaseAt(hours: number): Phase {
    if (hours >= PHASE_START.night || hours < PHASE_START.dawn) return 'night';
    if (hours < PHASE_START.day) return 'dawn';
    if (hours < PHASE_START.dusk) return 'day';
    return 'dusk';
}

/** Where the sun or the moon stands at a local hour: each rises on the left, as high as it gets halfway, and sets on
 * the right; in the southern half, whose sun and moon stand in the north, the other way. */
export function bodyAt(hours: number, southern = false): { kind: 'sun' | 'moon'; across: number; up: number } {
    const { dawn, night } = PHASE_START;
    const sunUp = hours >= dawn && hours < night;
    const along = sunUp ? (hours - dawn) / (night - dawn) : ((hours - night + 24) % 24) / (24 - night + dawn);
    return {
        kind: sunUp ? 'sun' : 'moon',
        across: southern ? 1 - along : along,
        up: Math.sin(Math.PI * along)
    };
}

/** The moon's age at a time, a share of its month: 0 new, 0.5 full. */
export function moonAge(date: Date): number {
    const months = (date.getTime() - NEW_MOON_MS) / DAY_MS / SYNODIC_DAYS;
    return months - Math.floor(months);
}

/** The weather, drawn by the season's weights in WEATHER. */
export function drawWeather(random: Random, season: Season): Weather {
    return drawWeighted(random, WEATHER[season]).weather;
}

/** A rare sight, now and then, where the sky allows it: a shooting star on a night with stars out, a rainbow while
 * the sun is up, in rain or broken cloud. */
export function drawRare(random: Random, phase: Phase, weather: Weather): Rare | undefined {
    if (random() >= RARE_CHANCE) return undefined;
    if (phase === 'night') return weather === 'clear' || weather === 'clouds' ? 'shooting-star' : undefined;
    return weather === 'rain' || weather === 'clouds' ? 'rainbow' : undefined;
}

/** A look, drawn within its own ranges, its style from the visit's mix. */
function drawLook(random: Random, mix: Mix, kind: keyof typeof LOOKS): Look {
    const { size, clear } = LOOKS[kind];
    return { style: styleOf(mix, random, MOTIF_STYLES), size: within(random, size), clear: within(random, clear) };
}

/** A whole count drawn from a range, its ends scaled by `share`: a usual wide sky's whole ends each as likely, a
 * phone's share of them or a wider one's, no longer whole, near a draw within it. */
function count(random: Random, [least, most]: Range, share = 1): number {
    return share === 1 ? drawCount(random, [least, most]) : drawNear(random, [least * share, most * share]);
}

/** What falls, of a strength drawn, as many pieces as it has. */
function drawFall(random: Random, mix: Mix, kind: Fall['kind'], share: number): Fall {
    const slant = within(random, SKY.slant) * (random() < 0.5 ? 1 : -1);
    const strength = random();
    const [least, most] = SKY.falls[kind];
    const pieces = Array.from({ length: Math.round((least + strength * (most - least)) * share) }, () => ({
        ...drawLook(random, mix, kind),
        across: random(),
        delay: within(random, FALL_DELAY[kind])
    }));
    return { kind, strength, slant, pieces };
}

/** Whose sky it is: the screen it is for and how wide it is, in pixels; whether the visitor is in the southern half;
 * the visit's mix of styles. */
export interface Visit {
    screen: Screen;
    wide: number;
    southern: boolean;
    mix: Mix;
}

/** The sky at `now` for a visit, its weather and pieces drawn with `random`. */
export function planSky(now: Date, random: Random, { screen, wide, southern, mix }: Visit): SkyPlan {
    const hours = now.getHours() + now.getMinutes() / 60;
    const phase = phaseAt(hours);
    const weather = drawWeather(random, seasonOf(now, southern));
    const rare = drawRare(random, phase, weather);
    const share = screen === 'phone' ? PHONE_SHARE : clamp(wide / WIDE.usual, 1, WIDE.most);
    const grey = weather !== 'clear' && weather !== 'clouds';
    const piece = (kind: 'cloud' | 'bird', drift: number): SkyPiece => ({
        ...drawLook(random, mix, kind),
        across: random(),
        up: within(random, UP),
        drift
    });
    const clouds = Array.from({ length: count(random, SKY.clouds[weather], share) }, () => ({
        ...piece('cloud', within(random, SKY.drift)),
        bumps: count(random, SKY.bumps[weather])
    }));
    const birds =
        phase === 'night' || grey
            ? []
            : Array.from({ length: count(random, SKY.birds) }, () =>
                  piece('bird', within(random, SKY.fly) * (random() < 0.5 ? -1 : 1))
              );
    const starRange =
        phase === 'night' ? SKY.stars[weather] : phase === 'day' || grey ? ([0, 0] as const) : SKY.twilightStars;
    const stars = drawStars(random, mix, count(random, starRange, share));
    const fall = weather === 'rain' || weather === 'snow' ? drawFall(random, mix, weather, share) : undefined;
    const body = bodyAt(hours, southern);
    const figures = phase === 'night' ? count(random, SKY.constellations[weather], share) : 0;
    return {
        phase,
        weather,
        rare: rare && { kind: rare, ...drawLook(random, mix, rare) },
        body: { ...body, up: body.up * within(random, SKY.arc), ...drawLook(random, mix, body.kind), veiled: grey },
        moon: moonAge(now),
        southern,
        clouds,
        birds,
        sea: styleOf(mix, random, MOTIF_STYLES),
        stars,
        constellations: figures > 0 ? { count: figures, seed: Math.floor(random() * 2 ** 32) } : undefined,
        fall,
        gloom: fall?.strength ?? (grey ? random() : 0)
    };
}
