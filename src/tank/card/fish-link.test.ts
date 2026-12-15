import { describe, expect, it } from 'vitest';
import { fishLink, linkedNumber } from './fish-link.ts';

describe('a link to a fish', () => {
    it("is the page's address in its language, with the number and nothing else", () => {
        expect(fishLink(42, { origin: 'https://asciarium.nexlein.dev', pathname: '/' })).toBe(
            'https://asciarium.nexlein.dev/?fish=42'
        );
        expect(fishLink(0, { origin: 'https://asciarium.nexlein.dev', pathname: '/fr/' })).toBe(
            'https://asciarium.nexlein.dev/fr/?fish=0'
        );
    });

    it("stays on the page's own host, whatever its path", () => {
        expect(fishLink(1, { origin: 'https://asciarium.nexlein.dev', pathname: '//elsewhere.test/x' })).toBe(
            'https://asciarium.nexlein.dev//elsewhere.test/x?fish=1'
        );
    });

    it('brings the number it asks for, and reads its own link back', () => {
        expect(linkedNumber('?fish=42')).toBe(42);
        expect(linkedNumber(new URL(fishLink(7, { origin: 'https://a.test', pathname: '/fr/' })).search)).toBe(7);
        expect(linkedNumber('?utm_source=x&fish=3')).toBe(3);
    });

    it('asks for no fish without one, or with anything but a number as an address writes it', () => {
        for (const search of [
            '',
            '?',
            '?fish',
            '?fish=',
            '?fish=07',
            '?fish=-1',
            '?fish=1.5',
            '?fish=Nemo',
            '?fishy=4'
        ])
            expect(linkedNumber(search), search).toBeUndefined();
    });
});
