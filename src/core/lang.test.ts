// The same page in the other language: English at /, French at /fr/.
import { describe, expect, it } from 'vitest';
import { localizedPath } from './lang.ts';

describe('localizedPath', () => {
    it.each([
        ['/', 'fr', '/fr/'],
        ['/', 'en', '/'],
        ['/fr/', 'en', '/'],
        ['/fr/', 'fr', '/fr/'],
        ['/404.html', 'fr', '/fr/404.html'],
        ['/fr/404.html', 'en', '/404.html'],
        ['/fr', 'en', '/'],
        ['/frozen', 'fr', '/fr/frozen'],
        ['/france/x', 'en', '/france/x']
    ] as const)('%s in %s is %s', (path, lang, expected) => {
        expect(localizedPath(path, lang)).toBe(expected);
    });
});
