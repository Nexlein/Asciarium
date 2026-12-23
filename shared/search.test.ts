import { describe, expect, it } from 'vitest';
import { finds, readSearch, readSearchPath, searchPath } from './search.ts';

describe('what a visitor types to search', () => {
    it.each([
        ['https://www.linkedin.com/in/Nielsen-CB/', { kind: 'linkedin', name: 'nielsen-cb' }],
        ['fr.linkedin.com/in/nielsen-cb', { kind: 'linkedin', name: 'nielsen-cb' }],
        ['in/nielsen-cb', { kind: 'linkedin', name: 'nielsen-cb' }],
        ['https://github.com/Nexlein', { kind: 'github', name: 'nexlein' }],
        ['@Nexlein', { kind: 'github', name: 'nexlein' }],
        ['  Nexlein ', { kind: 'name', name: 'nexlein' }],
        // Too short for LinkedIn, too long or with a double hyphen for GitHub: the one site it may be a name on
        ['ab', { kind: 'github', name: 'ab' }],
        ['a'.repeat(40), { kind: 'linkedin', name: 'a'.repeat(40) }],
        ['jean--dupont', { kind: 'linkedin', name: 'jean--dupont' }]
    ])('reads %j as one search', (input, search) => expect(readSearch(input)).toEqual(search));

    it.each(['', 'https://nexlein.dev', 'nexlein.dev', 'https://evil.com/in/nielsen-cb', 'jean dupont', '@', '-a'])(
        'reads %j as no search: no site, nothing either site takes',
        (input) => expect(readSearch(input)).toBeUndefined()
    );
});

describe('the address of a search', () => {
    it('is one for each search, and reads back to it', () => {
        for (const input of ['in/nielsen-cb', '@Nexlein', 'nexlein', 'ab']) {
            const search = readSearch(input)!;
            expect(readSearchPath(searchPath(search))).toEqual(search);
        }
        expect(searchPath({ kind: 'name', name: 'nexlein' })).toBe('/api/search/name/nexlein');
    });

    it.each([
        '/api/search/name/Nexlein',
        '/api/search/name/ab',
        '/api/search/linkedin/ab',
        '/api/search/github/jean--dupont',
        '/api/search/site/nexlein.dev',
        '/api/search/name/nexlein/more',
        '/api/search/name/',
        '/api/search/name',
        '/api/search/',
        '/api/fish/name/nexlein'
    ])('reads %j as no search: not the one address of any', (path) => expect(readSearchPath(path)).toBeUndefined());
});

describe('which links a search finds', () => {
    const links = { linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev' };

    it('finds a LinkedIn name, and a GitHub one whatever its case; a bare name, on either', () => {
        expect(finds({ kind: 'linkedin', name: 'nielsen-cb' }, links)).toBe(true);
        expect(finds({ kind: 'github', name: 'nexlein' }, links)).toBe(true);
        expect(finds({ kind: 'name', name: 'nexlein' }, links)).toBe(true);
        expect(finds({ kind: 'name', name: 'nielsen-cb' }, links)).toBe(true);
    });

    it('finds nothing on the other site, in a site, or without links', () => {
        expect(finds({ kind: 'github', name: 'nielsen-cb' }, links)).toBe(false);
        expect(finds({ kind: 'linkedin', name: 'nexlein' }, links)).toBe(false);
        expect(finds({ kind: 'name', name: 'nexlein-dev' }, { site: 'https://nexlein-dev.com' })).toBe(false);
        expect(finds({ kind: 'name', name: 'nexlein' }, undefined)).toBe(false);
    });
});
