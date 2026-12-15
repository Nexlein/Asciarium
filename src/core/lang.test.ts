// The same page in the other language: English at /, French at /fr/.
import { describe, expect, it } from 'vitest';
import { langOf, localizedPath } from './lang.ts';

describe('langOf', () => {
    it.each([
        ['fr', 'fr'],
        ['en', 'en'],
        ['', 'en'],
        ['fr-FR', 'en'],
        ['de', 'en']
    ] as const)('%j is %s', (tag, expected) => {
        expect(langOf(tag)).toBe(expected);
    });
});

describe('localizedPath', () => {
    it.each([
        ['/', 'fr', '/fr/'],
        ['/', 'en', '/'],
        ['/fr/', 'en', '/'],
        ['/fr/', 'fr', '/fr/'],
        ['/404.html', 'fr', '/fr/404.html'],
        ['/fr/404.html', 'en', '/404.html'],
        ['/fr/legal.html', 'en', '/legal.html'],
        ['/fr/legal.html', 'fr', '/fr/legal.html'],
        ['/legal.html', 'fr', '/fr/legal.html'],
        ['/fr', 'en', '/'],
        ['/fr', 'fr', '/fr/'],
        ['/frozen', 'fr', '/fr/frozen'],
        ['/france/x', 'en', '/france/x']
    ] as const)('%s in %s is %s', (path, lang, expected) => {
        expect(localizedPath(path, lang)).toBe(expected);
    });
});
