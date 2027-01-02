// The atlas of the real constellations (src/tank/world/sky/star-atlas.ts): all of them, whole, their stars in their
// places.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ATLAS } from './star-atlas.ts';
import type { Asterism } from './star-atlas.ts';

/** The 88 abbreviations of the International Astronomical Union, written here on their own. */
const IAU = `And Ant Aps Aqr Aql Ara Ari Aur Boo Cae Cam Cnc CVn CMa CMi Cap Car Cas Cen Cep Cet Cha Cir Col Com CrA CrB
    Crv Crt Cru Cyg Del Dor Dra Equ Eri For Gem Gru Her Hor Hya Hyi Ind Lac Leo LMi Lep Lib Lup Lyn Lyr Men Mic Mon Mus
    Nor Oct Oph Ori Pav Peg Per Phe Pic Psc PsA Pup Pyx Ret Sge Sgr Sco Scl Sct Ser Sex Tau Tel Tri TrA Tuc UMa UMi Vel
    Vir Vol Vul`.split(/\s+/);

/** Stars everyone knows: right ascension and declination in degrees (J2000), magnitude. From Wikidata, not from what
 * the atlas comes from. */
const KNOWN = [
    ['Sirius', 'CMa', 101.287, -16.716, -1.46],
    ['Canopus', 'Car', 95.988, -52.696, -0.74],
    ['Arcturus', 'Boo', 213.915, 19.182, -0.05],
    ['Vega', 'Lyr', 279.235, 38.784, 0.03],
    ['Rigel', 'Ori', 78.634, -8.202, 0.13],
    ['Betelgeuse', 'Ori', 88.793, 7.407, 0.42],
    ['Achernar', 'Eri', 24.429, -57.237, 0.46],
    ['Acrux', 'Cru', 186.65, -63.099, 0.76],
    ['Antares', 'Sco', 247.352, -26.432, 0.91],
    ['Spica', 'Vir', 201.298, -11.161, 0.97],
    ['Fomalhaut', 'PsA', 344.413, -29.622, 1.16],
    ['Deneb', 'Cyg', 310.358, 45.28, 1.25],
    ['Regulus', 'Leo', 152.093, 11.967, 1.4],
    ['Alpha Centauri', 'Cen', 219.874, -60.832, -0.1],
    ['Cor Caroli', 'CVn', 194.007, 38.318, 2.88],
    ['Dubhe', 'UMa', 165.932, 61.751, 1.79],
    ['Polaris', 'UMi', 37.955, 89.264, 2.02]
] as const;

const byName = (name: string): Asterism => ATLAS.find((each) => each.name === name)!;

/** How many separate pieces the lines leave the stars in. */
function pieces({ stars, links }: Asterism): number {
    const piece = stars.map((_, at) => at);
    for (const [from, to] of links) {
        const [kept, gone] = [piece[from], piece[to]];
        for (const [at, each] of piece.entries()) if (each === gone) piece[at] = kept!;
    }
    return new Set(piece).size;
}

describe('ATLAS', () => {
    it('has the 88 constellations, each once', () => {
        expect(ATLAS.map(({ name }) => name).toSorted()).toEqual(IAU.toSorted());
        expect(ATLAS).toHaveLength(88);
    });

    it('has stars on the sky, as bright as the eye sees them, two or more each', () => {
        for (const { name, stars } of ATLAS) {
            expect(stars.length, name).toBeGreaterThanOrEqual(2);
            for (const { ascension, declination, magnitude } of stars) {
                expect(ascension, name).toBeGreaterThanOrEqual(0);
                expect(ascension, name).toBeLessThanOrEqual(360);
                expect(Math.abs(declination), name).toBeLessThanOrEqual(90);
                expect(magnitude, name).toBeGreaterThan(-1.5);
                expect(magnitude, name).toBeLessThan(6);
            }
        }
    });

    it('joins every star, to another of its own, once a pair, all in one piece but three', () => {
        for (const asterism of ATLAS) {
            const { name, stars, links } = asterism;
            expect(new Set(links.flat()), name).toEqual(new Set(stars.map((_, at) => at)));
            for (const [from, to] of links) expect(from, name).not.toBe(to);
            expect(new Set(links.map(([a, b]) => `${Math.min(a, b)} ${Math.max(a, b)}`)).size, name).toBe(links.length);
            // The Serpent is cut in two by its bearer; the Cross is two lines over each other; the Crane's neck and
            // its body end on the two stars of a close pair
            expect(pieces(asterism), name).toBe(['Ser', 'Cru', 'Gru'].includes(name) ? 2 : 1);
        }
    });

    it('is the chart as checked star by star on 2026-12-30: 767 stars and 743 lines, not a figure of it slipped', () => {
        expect(ATLAS.flatMap(({ stars }) => stars)).toHaveLength(767);
        expect(ATLAS.flatMap(({ links }) => links)).toHaveLength(743);
        const digest = createHash('sha256').update(JSON.stringify(ATLAS)).digest('hex').slice(0, 16);
        expect(digest).toBe('eb0ca5504682eb5e');
    });

    it.each(KNOWN)(
        'has %s in its place in %s, as bright as it is',
        (_name, where, ascension, declination, magnitude) => {
            const near = byName(where).stars.find(
                (star) =>
                    Math.abs(star.declination - declination) < 0.1 &&
                    Math.abs(star.ascension - ascension) * Math.cos((declination * Math.PI) / 180) < 0.1
            );
            expect(near).toBeDefined();
            expect(Math.abs(near!.magnitude - magnitude)).toBeLessThan(0.25);
        }
    );
});
