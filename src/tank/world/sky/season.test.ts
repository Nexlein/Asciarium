// The visitor's half of the world and their season, from their time zone and date (src/tank/world/sky/season.ts).
import { describe, expect, it } from 'vitest';
import { isSouthern, seasonOf } from './season.ts';

/** How far ahead of UTC a zone's clocks are on the 15th of a month of 2026, in minutes. */
function ahead(timeZone: string, month: number): number {
    const day = new Date(Date.UTC(2026, month, 15, 12));
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(day);
    const [, sign, hours, minutes] = /GMT([+-])(\d+):(\d+)/.exec(parts.at(-1)!.value) ?? ['', '+', '0', '0'];
    return (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
}

describe('isSouthern', () => {
    it.each([
        ['America/Argentina/Ushuaia', true],
        ['America/Buenos_Aires', true],
        ['America/Sao_Paulo', true],
        ['Africa/Johannesburg', true],
        ['Australia/Brisbane', true],
        ['Antarctica/Troll', true],
        ['Indian/Reunion', true],
        ['Pacific/Auckland', true],
        ['Pacific/Tahiti', true],
        ['Europe/Paris', false],
        ['America/Martinique', false],
        ['Pacific/Honolulu', false],
        // Near the equator, no winter: the north's sky
        ['Africa/Nairobi', false],
        ['Asia/Jakarta', false],
        // What a browser that hides its zone gives, and none at all
        ['UTC', false],
        ['', false]
    ])('%s: %s', (zone, southern) => {
        expect(isSouthern(zone)).toBe(southern);
    });

    it('agrees with the clocks: a zone in its summer time in January is in the south, one in July is not', () => {
        const zones = Intl.supportedValuesOf('timeZone');
        const southern = zones.filter((zone) => ahead(zone, 0) > ahead(zone, 6));
        const northern = zones.filter((zone) => ahead(zone, 0) < ahead(zone, 6));
        expect(southern.length).toBeGreaterThan(5);
        expect(northern.length).toBeGreaterThan(50);
        expect(southern.filter((zone) => !isSouthern(zone))).toEqual([]);
        // A Norwegian station in Antarctica, on Norway's summer time
        expect(northern.filter(isSouthern)).toEqual(['Antarctica/Troll']);
    });
});

describe('seasonOf', () => {
    it.each([
        [[11, 1], 'winter', 'usual'],
        [[11, 23], 'winter', 'usual'],
        [[11, 24], 'holidays', 'usual'],
        [[11, 31], 'holidays', 'usual'],
        [[0, 1], 'holidays', 'usual'],
        [[0, 2], 'winter', 'usual'],
        [[1, 28], 'winter', 'usual'],
        [[2, 1], 'usual', 'usual'],
        [[5, 1], 'usual', 'winter'],
        [[7, 31], 'usual', 'winter'],
        [[8, 1], 'usual', 'usual']
    ] as const)('%j: %s in the north, %s in the south', ([month, day], north, south) => {
        const date = new Date(2027, month, day, 12);
        expect(seasonOf(date, false)).toBe(north);
        expect(seasonOf(date, true)).toBe(south);
    });
});
