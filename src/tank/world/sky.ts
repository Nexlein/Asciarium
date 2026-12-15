// The sky over the water as the page arrives (docs/adr/0036-the-page-arrives-from-above-the-water.md): the visitor's
// own hour sets the light (dawn, day, dusk or night) and where the sun or the moon stands, the date the moon's phase;
// the weather and every piece of the sky are drawn at random, within ranges, so no two arrivals look alike. The hour is
// the browser's: nothing about the visitor leaves the page. Pure: descent-view.ts paints it.
import { drawCount, drawNear, drawOne, drawWeighted, within } from './chance.ts';
import type { Random, Range } from './chance.ts';
import type { Screen } from './screen-kind.ts';

type Phase = 'dawn' | 'day' | 'dusk' | 'night';
type Weather = 'clear' | 'clouds' | 'overcast' | 'rain';
/** A sight now and then: a rainbow while the sun is up, in rain or broken cloud; a shooting star on a night with stars
 * out. */
export type Rare = 'rainbow' | 'shooting-star';

/** The local hour each light starts at. The sun is up from dawn until night, the moon from night until dawn. */
export const PHASE_START = { dawn: 5.5, day: 8, dusk: 18, night: 20.5 } as const;

/** The weather, each as likely as its weight, in this order: a draw of 0.5 gives a few clouds, the visual tests' sky
 * (e2e/picture.ts fixes Math.random at 0.5), which leaves the light under the water as it was. */
export const WEATHER: readonly { weather: Weather; weight: number }[] = [
    { weather: 'clear', weight: 0.35 },
    { weather: 'clouds', weight: 0.35 },
    { weather: 'overcast', weight: 0.15 },
    { weather: 'rain', weight: 0.15 }
];

/** How likely a rare sight is, where the sky allows one. */
export const RARE_CHANCE = 0.05;

/** How many of each piece a wide screen's sky holds, by weather, and how they are drawn; a phone's holds PHONE_SHARE
 * of the clouds, stars and drops. Clouds have `bumps` humps each; stars come out at night, a few at dawn and dusk. */
export const SKY = {
    clouds: { clear: [0, 1], clouds: [2, 5], overcast: [5, 8], rain: [5, 8] },
    bumps: { clear: [1, 3], clouds: [1, 4], overcast: [3, 6], rain: [3, 6] },
    stars: { clear: [40, 80], clouds: [15, 35], overcast: [0, 0], rain: [0, 0] },
    twilightStars: [0, 8],
    birds: [0, 3],
    drops: [50, 90],
    /** Rain's slant, as much across as down, with the wind (below 0, against it); the wind blows either way, to the
     * left at a draw of a half and above. */
    slant: [-0.1, 0.35],
    /** Pixels a cloud drifts as the camera goes down, either way; a bird flies further. */
    drift: [-40, 40],
    fly: [40, 120]
} as const;

/** The share of a wide screen's clouds, stars and drops a phone's sky holds. */
export const PHONE_SHARE = 0.55;

/** A piece of the sky: its characters, how far across (0 left, 1 right) and how high (0 on the horizon, 1 at the top),
 * and how many pixels it drifts sideways while it shows. */
export interface SkyPiece {
    text: string;
    across: number;
    up: number;
    drift: number;
}

export interface SkyPlan {
    phase: Phase;
    weather: Weather;
    rare: Rare | undefined;
    /** The sun by day, the moon by night, where the hour has it; veiled by an overcast or rainy sky. */
    body: { kind: 'sun' | 'moon'; across: number; up: number; veiled: boolean };
    /** The moon's age, a share of its month: 0 new, 0.5 full. */
    moon: number;
    clouds: SkyPiece[];
    birds: SkyPiece[];
    /** Each star twinkles over `twinkle` seconds. */
    stars: { glyph: string; across: number; up: number; twinkle: number }[];
    /** The rain, slanted as one, each drop starting `delay` seconds in. */
    rain: { slant: number; drops: { across: number; delay: number }[] } | undefined;
}

/** The length of the moon's month, in days, and a new moon it is counted from (2000-01-06, 18:14 UTC). */
const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

/** A star's characters, how high it shines (as SkyPiece's `up`), and the length of a twinkle, in seconds. */
const STAR_GLYPHS = ['.', '.', '·', '+', '*'] as const;
const STAR_UP = [0.1, 1] as const;
const TWINKLE = [0.9, 2.6] as const;
/** How long the cloud humps are, in characters; a bird's wings, and how often a bird is seen without them. */
const HUMP = [2, 6] as const;
const WINGS = ['~', '^', '-'] as const;
const WINGLESS = 0.3;
/** How high a cloud or a bird flies, from just over the horizon to just under the top (SkyPiece's `up`). */
const UP = [0.25, 0.95] as const;
/** When rain drops start, in seconds, so they fall in turn. */
const DROP_DELAY = [0, 1.2] as const;

/** The light at a local hour, 0 to 24. */
export function phaseAt(hours: number): Phase {
    if (hours >= PHASE_START.night || hours < PHASE_START.dawn) return 'night';
    if (hours < PHASE_START.day) return 'dawn';
    if (hours < PHASE_START.dusk) return 'day';
    return 'dusk';
}

/** Where the sun or the moon stands at a local hour: each rises on the left, as high as it gets halfway, and sets on
 * the right. */
export function bodyAt(hours: number): { kind: 'sun' | 'moon'; across: number; up: number } {
    const { dawn, night } = PHASE_START;
    const sunUp = hours >= dawn && hours < night;
    const across = sunUp ? (hours - dawn) / (night - dawn) : ((hours - night + 24) % 24) / (24 - night + dawn);
    return { kind: sunUp ? 'sun' : 'moon', across, up: Math.sin(Math.PI * across) };
}

/** The moon's age at a time, a share of its month: 0 new, 0.5 full. */
export function moonAge(date: Date): number {
    const months = (date.getTime() - NEW_MOON_MS) / DAY_MS / SYNODIC_DAYS;
    return months - Math.floor(months);
}

/** The weather, drawn by WEATHER's weights. */
export function drawWeather(random: Random): Weather {
    return drawWeighted(random, WEATHER).weather;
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

/** The sky at `now`, for this screen, its weather and pieces drawn with `random`. */
export function planSky(now: Date, random: Random, screen: Screen): SkyPlan {
    const hours = now.getHours() + now.getMinutes() / 60;
    const phase = phaseAt(hours);
    const weather = drawWeather(random);
    const rare = drawRare(random, phase, weather);
    const share = screen === 'phone' ? PHONE_SHARE : 1;
    const wet = weather === 'overcast' || weather === 'rain';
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
        phase === 'night' || wet
            ? []
            : Array.from({ length: count(random, SKY.birds) }, () =>
                  piece(birdText(random), within(random, SKY.fly) * (random() < 0.5 ? -1 : 1))
              );
    const starRange =
        phase === 'night' ? SKY.stars[weather] : phase === 'day' || wet ? ([0, 0] as const) : SKY.twilightStars;
    const stars = Array.from({ length: count(random, starRange, share) }, () => ({
        glyph: drawOne(random, STAR_GLYPHS),
        across: random(),
        up: within(random, STAR_UP),
        twinkle: within(random, TWINKLE)
    }));
    const rain =
        weather === 'rain'
            ? {
                  slant: within(random, SKY.slant) * (random() < 0.5 ? 1 : -1),
                  drops: Array.from({ length: count(random, SKY.drops, share) }, () => ({
                      across: random(),
                      delay: within(random, DROP_DELAY)
                  }))
              }
            : undefined;
    return {
        phase,
        weather,
        rare,
        body: { ...bodyAt(hours), veiled: wet },
        moon: moonAge(now),
        clouds,
        birds,
        stars,
        rain
    };
}
