// The sky over the water as the page arrives: the light and the sun or moon by the hour, the moon's phase by the date,
// the weather and the pieces drawn (src/tank/world/sky.ts). Painted: e2e/tank-descent.spec.ts.
import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import {
    PHASE_START,
    PHONE_SHARE,
    RARE_CHANCE,
    SKY,
    WEATHER,
    bodyAt,
    cloudText,
    drawRare,
    drawWeather,
    moonAge,
    phaseAt,
    planSky
} from './sky.ts';
import type { SkyPlan } from './sky.ts';

/** A local time on a day, at `hours` (and minutes after the point). */
function at(hours: number): Date {
    return new Date(2026, 11, 13, Math.floor(hours), Math.round((hours % 1) * 60));
}

/** Plans drawn on many visits at this hour, on this screen. */
function plans(hours: number, screen: 'wide' | 'phone' = 'wide', visits = 600): SkyPlan[] {
    const random = seeded(11);
    return Array.from({ length: visits }, () => planSky(at(hours), random, screen));
}

/** How many clouds, stars and drops the plans hold in all. */
function pieces(all: SkyPlan[]): number {
    return all.reduce((sum, plan) => sum + plan.clouds.length + plan.stars.length + (plan.rain?.drops.length ?? 0), 0);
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

describe('drawWeather', () => {
    it('draws each weather about as often as its weight', () => {
        const random = seeded(3);
        const drawn = Array.from({ length: 6000 }, () => drawWeather(random));
        for (const { weather, weight } of WEATHER)
            expect(drawn.filter((each) => each === weather).length / drawn.length).toBeCloseTo(weight, 1);
    });

    it('gives a few clouds for a draw of 0.5, the sky of the visual tests', () => {
        expect(drawWeather(() => 0.5)).toBe('clouds');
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
    });

    it('is rare', () => {
        expect(drawRare(() => RARE_CHANCE, 'night', 'clear')).toBeUndefined();
    });
});

describe('cloudText', () => {
    it('draws a closed cloud of as many humps, its lines about as long', () => {
        const random = seeded(5);
        for (let bumps = 1; bumps <= 6; bumps++) {
            const [top, middle, bottom] = cloudText(random, bumps).split('\n') as [string, string, string];
            expect(top.match(/\.-+\./g)).toHaveLength(bumps);
            expect(middle).toMatch(/^\( +\)$/);
            expect(bottom).toMatch(/^ `-+'$/);
            expect(Math.abs(middle.length - top.length)).toBeLessThanOrEqual(1);
            expect(bottom.length).toBe(top.length);
        }
    });
});

describe('planSky', () => {
    it('puts out the sun by day and the moon by night, veiled in overcast or rain, with the moon of the date', () => {
        for (const plan of plans(12)) {
            expect(plan.phase).toBe('day');
            expect(plan.body.kind).toBe('sun');
            expect(plan.body.veiled).toBe(plan.weather === 'overcast' || plan.weather === 'rain');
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

    it('rains only in the rain, slanted as one, and flies birds only by day under a dry sky', () => {
        for (const plan of plans(12)) {
            expect(plan.rain !== undefined).toBe(plan.weather === 'rain');
            if (plan.rain) {
                expect(Math.abs(plan.rain.slant)).toBeLessThanOrEqual(SKY.slant[1]);
                expect(plan.rain.drops.length).toBeGreaterThanOrEqual(SKY.drops[0]);
            }
            if (plan.weather === 'overcast' || plan.weather === 'rain') expect(plan.birds).toEqual([]);
        }
        expect(plans(23).every((plan) => plan.birds.length === 0)).toBe(true);
        expect(plans(12).some((plan) => plan.birds.length > 0)).toBe(true);
    });

    it('slants the rain with a wind that blows either way, about as often', () => {
        const slants = plans(12, 'wide', 2000).flatMap(({ rain }) => (rain ? [rain.slant] : []));
        const left = slants.filter((slant) => slant < 0).length / slants.length;
        expect(slants.length).toBeGreaterThan(100);
        expect(left).toBeGreaterThan(0.35);
        expect(left).toBeLessThan(0.65);
        // Into the wind a little at most, as far as a third across with it
        for (const slant of slants) expect(Math.abs(slant)).toBeLessThanOrEqual(0.35);
        expect(slants.some((slant) => Math.abs(slant) > 0.3)).toBe(true);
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

    it("puts fewer clouds, stars and drops in a phone's narrower sky", () => {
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
