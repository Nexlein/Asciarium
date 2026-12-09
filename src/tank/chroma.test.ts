import { describe, expect, it } from 'vitest';
import { HUE_MAX } from '../../shared/fish.ts';
import { hueSheet, vividChroma } from './chroma.ts';

// Worked limits, computed apart from this code (Björn Ottosson's OKLab, the CSS Color 4 matrices): the chroma where
// a hue leaves sRGB, at Midnight's lightness (0.74) and Daylight's (0.48)
const LIMITS: [lightness: number, hue: number, srgb: number][] = [
    [0.74, 195, 0.1263],
    [0.48, 90, 0.0982],
    [0.48, 270, 0.2945]
];

describe('vividChroma', () => {
    it.each(LIMITS)('at lightness %s, hue %s, goes up to where sRGB stops: %s', (lightness, hue, srgb) => {
        expect(vividChroma(lightness, 0.4, hue)).toBeCloseTo(srgb, 2);
        expect(vividChroma(lightness, 0.4, hue)).toBeLessThanOrEqual(srgb);
    });

    it('never goes past the most it is given, a hue sRGB holds brighter included', () => {
        // Hue 330 at 0.74 reaches 0.26 in sRGB
        expect(vividChroma(0.74, 0.17, 330)).toBe(0.17);
        expect(vividChroma(0.74, 0.17, 195)).toBeLessThan(0.17);
    });

    it('writes a chroma CSS can take as it is: three decimals at most, the most it is given included', () => {
        expect(vividChroma(0.74, 0.1789, 330)).toBe(0.178);
        for (let hue = 0; hue <= HUE_MAX; hue += 7) expect(String(vividChroma(0.48, 0.2, hue))).toMatch(/^0\.\d{1,3}$/);
    });
});

describe('hueSheet', () => {
    const sheet = hueSheet(0.74, 0.17);

    it('gives every hue up to HUE_MAX its rule: the hue and its chroma, on what carries data-hue', () => {
        const rules = [...sheet.matchAll(/\[data-hue='(\d+)'\] \{ --hue: (\d+); --chroma: ([\d.]+); \}/g)];
        expect(rules.map(([, hue]) => Number(hue))).toEqual(Array.from({ length: HUE_MAX + 1 }, (_, hue) => hue));
        for (const [, hue = '', again = '', chroma = ''] of rules) {
            expect(again).toBe(hue);
            expect(Number(chroma)).toBe(vividChroma(0.74, 0.17, Number(hue)));
        }
    });

    it("paints the maker's hue track round from 0 to 0 again, each stop at its own chroma", () => {
        const track = /\.maker-hue \{ --track: linear-gradient\(to right, (.+)\); \}/.exec(sheet);
        expect(track).not.toBeNull();
        const stops = [...(track?.[1] ?? '').matchAll(/oklch\(var\(--fish-l\) ([\d.]+) (\d+)deg\)/g)];
        expect(stops.map(([, , hue]) => Number(hue))).toEqual(
            Array.from({ length: 13 }, (_, run) => (run * (HUE_MAX + 1)) / 12)
        );
        for (const [, chroma = '', hue = ''] of stops)
            expect(Number(chroma)).toBe(vividChroma(0.74, 0.17, Number(hue) % (HUE_MAX + 1)));
    });
});
