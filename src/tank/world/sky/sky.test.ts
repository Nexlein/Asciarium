// The sky over the water as the page arrives: the light and the sun or moon by the hour, the moon's phase by the date,
// the weather and the pieces drawn (src/tank/world/sky/sky.ts). Painted: e2e/tank-descent.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { MOTIF_STYLES, mixOf } from '../mix.ts';
import { DESCENT } from '../ways/descent.ts';
import type { Season } from './season.ts';
import {
    LOOKS,
    PHASE_START,
    PHONE_SHARE,
    RARE_CHANCE,
    SKY,
    WEATHER,
    bodyAt,
    drawRare,
    drawWeather,
    moonAge,
    phaseAt,
    planSky
} from './sky.ts';
import type { Look, SkyPlan, Weather } from './sky.ts';

/** A local time on a day of December, the 13th unless told, at `hours` (and minutes after the point). */
function at(hours: number, day = 13): Date {
    return new Date(2026, 11, day, Math.floor(hours), Math.round((hours % 1) * 60));
}

/** How wide each screen is, in pixels. */
const WIDTHS = { wide: 1440, phone: 390, desk: 2560 };

/** Plans drawn on many visits at this hour, on this screen: a computer's, a phone's or a very wide one's. */
function plans(hours: number, kind: keyof typeof WIDTHS = 'wide', visits = 600, southern = false): SkyPlan[] {
    const random = seeded(11);
    const screen = kind === 'phone' ? 'phone' : 'wide';
    return Array.from({ length: visits }, (_, visit) =>
        planSky(at(hours), random, { screen, wide: WIDTHS[kind], southern, mix: mixOf(visit) })
    );
}

/** How many clouds, stars, drops and flakes the plans hold in all. */
function pieces(all: SkyPlan[]): number {
    return all.reduce(
        (sum, { clouds, stars, fall }) => sum + clouds.length + stars.length + (fall?.pieces.length ?? 0),
        0
    );
}

describe('phaseAt', () => {
    it('gives the light of each part of the day, each starting at its hour', () => {
        expect(phaseAt(0)).toBe('night');
        expect(phaseAt(PHASE_START.dawn - 0.01)).toBe('night');
        expect(phaseAt(PHASE_START.dawn)).toBe('dawn');
        expect(phaseAt(PHASE_START.day)).toBe('day');
        expect(phaseAt(12)).toBe('day');
        expect(phaseAt(PHASE_START.dusk)).toBe('dusk');
        expect(phaseAt(PHASE_START.night)).toBe('night');
        expect(phaseAt(23.99)).toBe('night');
    });
});

describe('bodyAt', () => {
    it('raises the sun at dawn on the left, highest halfway through the day, and sets it on the right at night', () => {
        expect(bodyAt(PHASE_START.dawn)).toEqual({ kind: 'sun', across: 0, up: 0 });
        const halfway = (PHASE_START.dawn + PHASE_START.night) / 2;
        expect(bodyAt(halfway)).toEqual({ kind: 'sun', across: 0.5, up: 1 });
        const late = bodyAt(PHASE_START.night - 0.01);
        expect(late.kind).toBe('sun');
        expect(late.across).toBeCloseTo(1, 2);
        expect(late.up).toBeCloseTo(0, 2);
    });

    it('has the moon up from night until dawn, past midnight on its way down', () => {
        expect(bodyAt(PHASE_START.night)).toEqual({ kind: 'moon', across: 0, up: 0 });
        const midnight = bodyAt(0);
        expect(midnight.kind).toBe('moon');
        expect(midnight.across).toBeGreaterThan(0);
        expect(midnight.across).toBeLessThan(1);
        expect(bodyAt(PHASE_START.dawn - 0.01).across).toBeCloseTo(1, 2);
    });

    it('crosses the southern sky the other way, as high at each hour', () => {
        for (const hours of [0, 6, 9, 13, 19, 22]) {
            const [north, south] = [bodyAt(hours), bodyAt(hours, true)];
            expect(south).toEqual({ ...north, across: 1 - north.across });
        }
    });
});

describe('moonAge', () => {
    // Moon phases from the US Naval Observatory (https://aa.usno.navy.mil/data/MoonPhases)
    it('is about 0 at a new moon and 0.5 at a full one', () => {
        const atNew = moonAge(new Date(Date.UTC(2024, 0, 11, 11, 57)));
        expect(Math.min(atNew, 1 - atNew)).toBeLessThan(0.02);
        expect(moonAge(new Date(Date.UTC(2024, 0, 25, 17, 54)))).toBeCloseTo(0.5, 1);
    });

    it('stays between 0 and 1 before the new moon it counts from', () => {
        const age = moonAge(new Date(Date.UTC(1990, 0, 1)));
        expect(age).toBeGreaterThanOrEqual(0);
        expect(age).toBeLessThan(1);
    });
});

const MIX = mixOf(1);

/** How often it snows in a season. */
const snowIn = (season: Season) => WEATHER[season].find(({ weather }) => weather === 'snow')?.weight ?? 0;

/** The share of a day's skies that snow. */
function snows(date: Date, southern: boolean): number {
    const random = seeded(7);
    const drawn = Array.from(
        { length: 1500 },
        () => planSky(date, random, { screen: 'wide', wide: WIDTHS.wide, southern, mix: MIX }).weather
    );
    return drawn.filter((weather) => weather === 'snow').length / drawn.length;
}

describe('drawWeather', () => {
    it.each(['usual', 'winter', 'holidays'] as const)(
        'draws each weather about as often as its weight: %s',
        (season) => {
            const random = seeded(3);
            const drawn = Array.from({ length: 6000 }, () => drawWeather(random, season));
            for (const { weather, weight } of WEATHER[season])
                expect(drawn.filter((each) => each === weather).length / drawn.length).toBeCloseTo(weight, 1);
            expect(WEATHER[season].reduce((sum, { weight }) => sum + weight, 0)).toBeCloseTo(1, 9);
        }
    );

    it('snows in winter only, twice as often or more in the holidays', () => {
        expect(snowIn('usual')).toBe(0);
        expect(snowIn('winter')).toBeGreaterThan(0);
        expect(snowIn('holidays')).toBeGreaterThanOrEqual(2 * snowIn('winter'));
    });

    it('gives a few clouds for a draw of 0.5 in every season, the sky of the visual tests', () => {
        for (const season of ['usual', 'winter', 'holidays'] as const)
            expect(drawWeather(() => 0.5, season)).toBe('clouds');
    });
});

/** A draw that always comes out: the rare sight shows wherever the sky allows it. */
const sure = () => 0;

describe('drawRare', () => {
    it('shows a shooting star only on a night with stars out, a rainbow only by day in rain or broken cloud', () => {
        expect(drawRare(sure, 'night', 'clear')).toBe('shooting-star');
        expect(drawRare(sure, 'night', 'rain')).toBeUndefined();
        expect(drawRare(sure, 'day', 'rain')).toBe('rainbow');
        expect(drawRare(sure, 'dusk', 'clouds')).toBe('rainbow');
        expect(drawRare(sure, 'day', 'clear')).toBeUndefined();
        expect(drawRare(sure, 'day', 'snow')).toBeUndefined();
        expect(drawRare(sure, 'night', 'snow')).toBeUndefined();
    });

    it('is rare', () => {
        expect(drawRare(() => RARE_CHANCE, 'night', 'clear')).toBeUndefined();
    });
});

/** The weathers that hide the sun, the moon, the stars and the birds. */
const GREY = new Set<Weather>(['overcast', 'rain', 'snow']);

describe('planSky', () => {
    it('puts out the sun by day and the moon by night, veiled by a grey sky, with the moon of the date', () => {
        for (const plan of plans(12)) {
            expect(plan.phase).toBe('day');
            expect(plan.body.kind).toBe('sun');
            expect(plan.body.veiled).toBe(GREY.has(plan.weather));
            expect(plan.moon).toBe(moonAge(at(12)));
        }
        expect(plans(23).every((plan) => plan.body.kind === 'moon')).toBe(true);
    });

    it('has stars out at night under a clear or broken sky, a few at dawn and dusk, none by day', () => {
        for (const plan of plans(23)) {
            const range = SKY.stars[plan.weather];
            expect(plan.stars.length).toBeGreaterThanOrEqual(range[0]);
            expect(plan.stars.length).toBeLessThanOrEqual(range[1]);
        }
        expect(plans(12).every((plan) => plan.stars.length === 0)).toBe(true);
        expect(plans(19).some((plan) => plan.stars.length > 0)).toBe(true);
    });

    it('has rain fall in the rain and snow in the snow, slanted as one, and flies birds only by day under a dry sky', () => {
        for (const plan of plans(12)) {
            expect(plan.fall?.kind).toBe(plan.weather === 'rain' || plan.weather === 'snow' ? plan.weather : undefined);
            if (GREY.has(plan.weather)) expect(plan.birds).toEqual([]);
        }
        expect(plans(23).every((plan) => plan.birds.length === 0)).toBe(true);
        expect(plans(12).some((plan) => plan.birds.length > 0)).toBe(true);
    });

    it('has its clouds and birds drift for as long as the sky can show', () => {
        const { start, sink } = DESCENT.full;
        expect(SKY.driftFor[0]).toBeGreaterThanOrEqual(start[1] + sink[1]);
    });

    it('rains and snows from the lightest to the hardest, as many drops and flakes as it is hard', () => {
        for (const kind of ['rain', 'snow'] as const) {
            const falls = plans(12, 'wide', 2000).flatMap(({ fall }) => (fall?.kind === kind ? [fall] : []));
            const [least, most] = SKY.falls[kind];
            for (const { strength, pieces: falling } of falls)
                expect(falling.length).toBe(Math.round(least + strength * (most - least)));
            expect(Math.min(...falls.map(({ strength }) => strength))).toBeLessThan(0.1);
            expect(Math.max(...falls.map(({ strength }) => strength))).toBeGreaterThan(0.9);
        }
    });

    it('hangs as heavy as what falls from it, or as drawn with nothing falling, and not at all under an open sky', () => {
        const skies = Map.groupBy(plans(12, 'wide', 2000), ({ weather }) => weather);
        for (const [weather, under] of skies) {
            const glooms = under.map(({ gloom }) => gloom);
            if (!GREY.has(weather)) {
                expect(new Set(glooms), weather).toEqual(new Set([0]));
                continue;
            }
            for (const { gloom, fall } of under) if (fall) expect(gloom).toBe(fall.strength);
            expect(Math.min(...glooms), weather).toBeLessThan(0.1);
            expect(Math.max(...glooms), weather).toBeGreaterThan(0.9);
        }
        expect([...skies.keys()].filter((weather) => GREY.has(weather))).toHaveLength(GREY.size);
    });

    it('has rain start in turn and snow on its way already, slow as it is', () => {
        const falls = plans(12).flatMap(({ fall }) => fall ?? []);
        const delays = Map.groupBy(
            falls.flatMap(({ kind, pieces: falling }) => falling.map(({ delay }) => ({ kind, delay }))),
            ({ kind }) => kind
        );
        for (const { delay } of delays.get('rain')!) expect(delay).toBeGreaterThanOrEqual(0);
        for (const { delay } of delays.get('snow')!) expect(delay).toBeLessThanOrEqual(0);
    });

    it('slants what falls with a wind that blows either way, about as often', () => {
        const slants = plans(12, 'wide', 2000).flatMap(({ fall }) => (fall ? [fall.slant] : []));
        const left = slants.filter((slant) => slant < 0).length / slants.length;
        expect(slants.length).toBeGreaterThan(100);
        expect(left).toBeGreaterThan(0.35);
        expect(left).toBeLessThan(0.65);
        // Into the wind a little at most, as far as a third across with it
        for (const slant of slants) expect(Math.abs(slant)).toBeLessThanOrEqual(0.35);
        expect(slants.some((slant) => Math.abs(slant) > 0.3)).toBe(true);
    });

    it('snows by the date and the half of the world: far more often in the holidays, never in a summer', () => {
        expect(snows(at(12), false)).toBeGreaterThan(0.1);
        expect(snows(at(12, 28), false)).toBeGreaterThan(1.7 * snows(at(12), false));
        expect(snows(at(12, 28), true)).toBe(0);
        const july = new Date(2026, 6, 14, 12);
        expect(snows(july, false)).toBe(0);
        expect(snows(july, true)).toBeGreaterThan(0.1);
    });

    it('has constellations on a night with stars out alone, fewer on a phone, drawn from another seed each time', () => {
        const [wide, phone] = (['wide', 'phone'] as const).map((screen) => {
            const nights = plans(23, screen);
            for (const { weather, constellations } of nights) {
                expect(constellations?.count ?? 1).toBeGreaterThan(0);
                expect(constellations?.count ?? 0).toBeLessThanOrEqual(SKY.constellations[weather][1]);
                if (weather === 'clear') expect(constellations).toBeDefined();
            }
            for (const hours of [12, 19])
                expect(plans(hours, screen).every(({ constellations }) => constellations === undefined)).toBe(true);
            const some = nights.flatMap(({ constellations }) => constellations ?? []);
            expect(new Set(some.map(({ seed }) => seed)).size).toBe(some.length);
            return some.reduce((sum, { count }) => sum + count, 0);
        });
        expect(phone!).toBeLessThan(wide!);
    });

    it('tells the southern half from the northern, for the moon, whose sun and moon cross the other way', () => {
        const [north, south] = [plans(9, 'wide', 1)[0]!, plans(9, 'wide', 1, true)[0]!];
        expect([north.southern, south.southern]).toEqual([false, true]);
        expect(south.body.across).toBeCloseTo(1 - north.body.across, 9);
    });

    it('draws as many clouds as the weather has, each piece in the sky and drifting a little', () => {
        for (const plan of plans(15)) {
            const range = SKY.clouds[plan.weather];
            expect(plan.clouds.length).toBeGreaterThanOrEqual(range[0]);
            expect(plan.clouds.length).toBeLessThanOrEqual(range[1]);
            for (const cloud of plan.clouds) expect(Math.abs(cloud.drift)).toBeLessThanOrEqual(SKY.drift[1]);
            for (const bird of plan.birds) expect(Math.abs(bird.drift)).toBeGreaterThanOrEqual(SKY.fly[0]);
            for (const piece of [...plan.clouds, ...plan.birds]) {
                expect(piece.across).toBeGreaterThanOrEqual(0);
                expect(piece.across).toBeLessThan(1);
                expect(piece.up).toBeGreaterThan(0);
                expect(piece.up).toBeLessThanOrEqual(1);
                expect(Math.abs(piece.drift)).toBeLessThanOrEqual(SKY.fly[1]);
            }
        }
    });

    it('has no star under a grey sky, and four constellations at most on a usual screen', () => {
        for (const { weather, stars, constellations } of plans(23)) {
            if (GREY.has(weather)) expect([stars, constellations]).toEqual([[], undefined]);
            expect(constellations?.count ?? 0).toBeLessThanOrEqual(4);
        }
    });

    it('raises the sun and the moon more or less high, never over the top of their way', () => {
        for (const hours of [12, 23]) {
            const heights = plans(hours).map(({ body }) => body.up);
            const { up } = bodyAt(hours);
            expect(Math.max(...heights)).toBeLessThanOrEqual(up);
            expect(Math.max(...heights)).toBeGreaterThan(0.98 * up);
            expect(Math.min(...heights)).toBeLessThan(0.72 * up);
            expect(Math.min(...heights)).toBeGreaterThanOrEqual(0.7 * up);
        }
    });

    it('draws each thing its own look: every style, larger or smaller, clearer or fainter, within its ranges', () => {
        const all = [...plans(12, 'wide', 2000), ...plans(23, 'wide', 2000)];
        const looks: Record<keyof typeof LOOKS, Look[]> = {
            sun: all.flatMap(({ body }) => (body.kind === 'sun' ? [body] : [])),
            moon: all.flatMap(({ body }) => (body.kind === 'moon' ? [body] : [])),
            cloud: all.flatMap(({ clouds }) => clouds),
            bird: all.flatMap(({ birds }) => birds),
            rain: all.flatMap(({ fall }) => (fall?.kind === 'rain' ? fall.pieces : [])),
            snow: all.flatMap(({ fall }) => (fall?.kind === 'snow' ? fall.pieces : [])),
            rainbow: all.flatMap(({ rare }) => (rare?.kind === 'rainbow' ? [rare] : [])),
            'shooting-star': all.flatMap(({ rare }) => (rare?.kind === 'shooting-star' ? [rare] : []))
        };
        for (const [kind, drawn] of Object.entries(looks) as [keyof typeof LOOKS, Look[]][]) {
            for (const style of MOTIF_STYLES) {
                const share = drawn.filter((look) => look.style === style).length / drawn.length;
                expect(share, `${kind} ${style}`).toBeGreaterThan(0.15);
            }
            for (const part of ['size', 'clear'] as const) {
                const [least, most] = LOOKS[kind][part];
                const values = drawn.map((look) => look[part]);
                expect(Math.min(...values), kind).toBeGreaterThanOrEqual(least);
                expect(Math.max(...values), kind).toBeLessThanOrEqual(most);
                expect(Math.max(...values) - Math.min(...values), kind).toBeGreaterThan(0.75 * (most - least));
            }
        }
        for (const style of MOTIF_STYLES)
            expect(all.filter(({ sea }) => sea === style).length / all.length).toBeGreaterThan(0.25);
    });

    it('puts more of everything in a very wide sky, up to its most', () => {
        const ratio = pieces(plans(23, 'desk')) / pieces(plans(23));
        expect(Math.abs(ratio - 1.7)).toBeLessThan(0.15);
    });

    it("puts fewer clouds, stars, drops and flakes in a phone's narrower sky", () => {
        const ratio = pieces(plans(23, 'phone')) / pieces(plans(23));
        expect(ratio).toBeGreaterThan(PHONE_SHARE - 0.1);
        expect(ratio).toBeLessThan(PHONE_SHARE + 0.1);
    });

    it('draws another sky on each visit, all but a clear one with nothing in it', () => {
        const drawn = plans(12, 'wide', 20).filter(
            ({ clouds, birds, stars }) => clouds.length + birds.length + stars.length
        );
        expect(drawn.length).toBeGreaterThanOrEqual(15);
        expect(new Set(drawn.map((plan) => JSON.stringify(plan))).size).toBe(drawn.length);
    });
});
