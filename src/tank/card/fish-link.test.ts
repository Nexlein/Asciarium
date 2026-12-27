import { afterEach, describe, expect, it, vi } from 'vitest';
import { fishLink, linkedNumber } from './fish-link.ts';

/** The number the page reads at an address of the site. */
const at = (address: string) => linkedNumber(new URL(address, 'https://asciarium.nexlein.dev'));

describe('a link to a fish', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("is the fish's page in the visitor's language, on the site they are on", () => {
        vi.stubGlobal('location', { origin: 'https://asciarium.nexlein.dev' });
        expect(fishLink(42, 'en')).toBe('https://asciarium.nexlein.dev/fish/42');
        expect(fishLink(0, 'fr')).toBe('https://asciarium.nexlein.dev/fr/fish/0');
        expect(at(fishLink(7, 'fr'))).toBe(7);
    });

    it('brings the fish it names, whatever a network adds to it', () => {
        expect(at('/fish/42')).toBe(42);
        expect(at('/fr/fish/42?utm_source=x')).toBe(42);
    });

    it('as written before each fish had its page, still brings it', () => {
        expect(at('/?fish=42')).toBe(42);
        expect(at('/fr/?utm_source=x&fish=3')).toBe(3);
        // The page's own fish, should an address ever name two
        expect(at('/fish/42?fish=3')).toBe(42);
    });

    it('asks for no fish without one, or with anything but a number as an address writes it', () => {
        for (const address of [
            '/',
            '/?fish',
            '/?fish=',
            '/?fish=07',
            '/?fish=-1',
            '/?fish=1.5',
            '/?fish=Nemo',
            '/?fishy=4',
            '/legal.html'
        ])
            expect(at(address), address).toBeUndefined();
    });
});
