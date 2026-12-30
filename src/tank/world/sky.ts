// The sky over the water as the page arrives (docs/adr/0036-the-page-arrives-from-above-the-water.md): the visitor's
// own hour sets the light (dawn, day, dusk or night) and where the sun or the moon stands, the date the moon's phase;
// the weather and every piece of the sky are drawn at random, within ranges, so no two arrivals look alike. The hour is
// the browser's, and so are the season and the half of the world (season.ts): nothing about the visitor leaves the
// page. Pure: descent-view.ts paints it, and what falls goes on at the surface (surface.ts).
import { drawCount, drawNear, drawOne, drawWeighted, within } from './chance.ts';
import type { Random, Range } from './chance.ts';
import { TWINKLE, constellations } from './constellations.ts';
import type { Constellation, Room } from './constellations.ts';
import type { Screen } from './screen-kind.ts';
import { seasonOf } from './season.ts';
import type { Season } from './season.ts';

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
    stars: { clear: [40, 80], clouds: [15, 35], overcast: [0, 0], rain: [0, 0], snow: [0, 0] },
    constellations: { clear: [1, 3], clouds: [0, 2], overcast: [0, 0], rain: [0, 0], snow: [0, 0] },
    twilightStars: [0, 8],
    birds: [0, 3],
    /** What falls, from the lightest drizzle or flurry to the hardest: rain's drops, snow's flakes. */
    falls: { rain: [20, 110], snow: [25, 100] },
    /** Its slant, as much across as down, with the wind (below 0, against it); the wind blows either way, to the
     * left at a draw of a half and above. */
    slant: [-0.1, 0.35],
    /** Pixels a cloud drifts as the camera goes down, either way; a bird flies further. */
    drift: [-40, 40],
    fly: [40, 120]
} as const;

/** The share of a wide screen's clouds, stars, constellations, drops and flakes a phone's sky holds. */
export const PHONE_SHARE = 0.55;

/** The room a constellation has, in characters: each its own part of the sky's width. */
const ROOM: Record<Screen, Room> = { wide: { columns: 30, rows: 10 }, phone: { columns: 19, rows: 8 } };

/** A piece of the sky: its characters, how far across (0 left, 1 right) and how high (0 on the horizon, 1 at the top),
 * and how many pixels it drifts sideways while it shows. */
export interface SkyPiece {
    text: string;
    across: number;
    up: number;
    drift: number;
}

/** What falls from the sky: how hard, from 0, a drizzle or a flurry, to 1; slanted as one; each drop or flake starting
 * `delay` seconds in, below 0 for one on its way as the page opens. */
export interface Fall {
    kind: 'rain' | 'snow';
    strength: number;
    slant: number;
    pieces: { across: number; delay: number }[];
}

export interface SkyPlan {
    phase: Phase;
    weather: Weather;
    rare: Rare | undefined;
    /** The sun by day, the moon by night, where the hour has it; veiled by a grey sky. */
    body: { kind: 'sun' | 'moon'; across: number; up: number; veiled: boolean };
    /** The moon's age, a share of its month: 0 new, 0.5 full. */
    moon: number;
    /** Seen from the southern half: the moon is lit on its other side. */
    southern: boolean;
    clouds: SkyPiece[];
    birds: SkyPiece[];
    /** Each star twinkles over `twinkle` seconds. */
    stars: { glyph: string; across: number; up: number; twinkle: number }[];
    /** Each in its own part of the sky's width: how far across the sky's room for it, and how far down (0 to 1). */
    constellations: (Constellation & { across: number; down: number })[];
    fall: Fall | undefined;
}

/** The length of the moon's month, in days, and a new moon it is counted from (2000-01-06, 18:14 UTC). */
const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

/** A star's characters, and how high it shines (as SkyPiece's `up`). */
const STAR_GLYPHS = ['.', '.', '·', '+', '*'] as const;
const STAR_UP = [0.1, 1] as const;
/** How long the cloud humps are, in characters; a bird's wings, and how often a bird is seen without them. */
const HUMP = [2, 6] as const;
const WINGS = ['~', '^', '-'] as const;
const WINGLESS = 0.3;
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

/** A cloud of `bumps` humps, each of its own length, in three lines of characters. */
export function cloudText(random: Random, bumps: number): string {
    const humps = Array.from({ length: bumps }, () => `.${'-'.repeat(drawCount(random, HUMP))}.`);
    const top = ` ${humps.join('')}`;
    return `${top}\n(${' '.repeat(top.length - 1)})\n \`${'-'.repeat(top.length - 3)}'`;
}

/** A bird, seen far off: a body under its wings, or the body alone. */
function birdText(random: Random): string {
    const wing = drawOne(random, WINGS);
    return random() < WINGLESS ? 'v' : `${wing}v${wing}`;
}

/** A whole count drawn from a range, its ends scaled by `share`: a wide sky's whole ends each as likely, a phone's
 * share of them, no longer whole, near a draw within it. */
function count(random: Random, [least, most]: Range, share = 1): number {
    return share === 1 ? drawCount(random, [least, most]) : drawNear(random, [least * share, most * share]);
}

/** What falls, of a strength drawn, as many pieces as it has. */
function drawFall(random: Random, kind: Fall['kind'], share: number): Fall {
    const slant = within(random, SKY.slant) * (random() < 0.5 ? 1 : -1);
    const strength = random();
    const [least, most] = SKY.falls[kind];
    const pieces = Array.from({ length: Math.round((least + strength * (most - least)) * share) }, () => ({
        across: random(),
        delay: within(random, FALL_DELAY[kind])
    }));
    return { kind, strength, slant, pieces };
}

/** The sky at `now`, for this screen and this half of the world, its weather and pieces drawn with `random`. */
export function planSky(now: Date, random: Random, screen: Screen, southern = false): SkyPlan {
    const hours = now.getHours() + now.getMinutes() / 60;
    const phase = phaseAt(hours);
    const weather = drawWeather(random, seasonOf(now, southern));
    const rare = drawRare(random, phase, weather);
    const share = screen === 'phone' ? PHONE_SHARE : 1;
    const grey = weather !== 'clear' && weather !== 'clouds';
    const piece = (text: string, drift: number): SkyPiece => ({
        text,
        across: random(),
        up: within(random, UP),
        drift
    });
    const clouds = Array.from({ length: count(random, SKY.clouds[weather], share) }, () =>
        piece(cloudText(random, count(random, SKY.bumps[weather])), within(random, SKY.drift))
    );
    const birds =
        phase === 'night' || grey
            ? []
            : Array.from({ length: count(random, SKY.birds) }, () =>
                  piece(birdText(random), within(random, SKY.fly) * (random() < 0.5 ? -1 : 1))
              );
    const starRange =
        phase === 'night' ? SKY.stars[weather] : phase === 'day' || grey ? ([0, 0] as const) : SKY.twilightStars;
    const stars = Array.from({ length: count(random, starRange, share) }, () => ({
        glyph: drawOne(random, STAR_GLYPHS),
        across: random(),
        up: within(random, STAR_UP),
        twinkle: within(random, TWINKLE)
    }));
    const fall = weather === 'rain' || weather === 'snow' ? drawFall(random, weather, share) : undefined;
    const figures =
        phase === 'night'
            ? constellations(random, count(random, SKY.constellations[weather], share), ROOM[screen], southern)
            : [];
    return {
        phase,
        weather,
        rare,
        body: { ...bodyAt(hours, southern), veiled: grey },
        moon: moonAge(now),
        southern,
        clouds,
        birds,
        stars,
        constellations: figures.map((figure) => Object.assign(figure, { across: random(), down: random() })),
        fall
    };
}
