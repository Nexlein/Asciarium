// Languages and paths: English at /, French at /fr/, and the same page in the other language.
import { describe, expect, it } from 'vitest';
import { langOfPath, localizedPath } from './lang.ts';

describe('langOfPath', () => {
    it.each([
        ['/', 'en'],
        ['/404.html', 'en'],
        ['/frozen', 'en'],
        ['/france/x', 'en'],
        ['/fr', 'fr'],
        ['/fr/', 'fr'],
        ['/fr/404.html', 'fr']
    ])('%s is %s', (path, lang) => {
        expect(langOfPath(path)).toBe(lang);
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
        ['/fr', 'en', '/'],
        ['/frozen', 'fr', '/fr/frozen']
    ] as const)('%s in %s is %s', (path, lang, expected) => {
        expect(localizedPath(path, lang)).toBe(expected);
    });
});
