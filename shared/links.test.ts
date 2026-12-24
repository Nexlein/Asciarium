import { describe, expect, it } from 'vitest';
import { LINKS, LINK_INPUT_MAX, LINK_KINDS, checkLinks, readLink, readLinks } from './links.ts';
import type { LinkKind } from './links.ts';

const kept = (kind: LinkKind, input: string) => {
    const result = readLink(kind, input);
    return result.ok ? result.value : `refused: ${result.error}`;
};

describe('a LinkedIn link', () => {
    it.each([
        ['nielsen-cb', 'nielsen-cb'],
        ['in/nielsen-cb', 'nielsen-cb'],
        ['linkedin.com/in/nielsen-cb', 'nielsen-cb'],
        ['https://www.linkedin.com/in/Nielsen-CB/', 'nielsen-cb'],
        ['https://fr.linkedin.com/in/nielsen-cb?originalSubdomain=fr', 'nielsen-cb'],
        ['  www.linkedin.com/in/jean-dupont-a1b2c3  ', 'jean-dupont-a1b2c3']
    ])('keeps the profile name of %j', (input, name) => expect(kept('linkedin', input)).toBe(name));

    it.each([
        ['ab', 'not-a-link'],
        ['a'.repeat(101), 'not-a-link'],
        ['https://www.linkedin.com/company/acme', 'not-a-link'],
        ['https://evil.com/in/nielsen-cb', 'not-a-link'],
        ['https://linkedin.com.evil.com/in/nielsen-cb', 'not-a-link'],
        ['niels%C3%A9n', 'not-a-link'],
        ['nielsen cb', 'not-a-link'],
        ['https://user@linkedin.com/in/nielsen-cb', 'not-a-link'],
        ['https://:pass@linkedin.com/in/nielsen-cb', 'not-a-link'],
        ['https://linkedin.com:8443/in/nielsen-cb', 'not-a-link'],
        ['javascript:alert(1)', 'not-a-link']
    ])('refuses %j', (input, error) => expect(kept('linkedin', input)).toBe(`refused: ${error}`));

    it('leads to the profile, and shows its short form', () => {
        expect(LINKS.linkedin.href('nielsen-cb')).toBe('https://www.linkedin.com/in/nielsen-cb');
        expect(LINKS.linkedin.shown('nielsen-cb')).toBe('nielsen-cb');
    });
});

describe('a GitHub link', () => {
    it.each([
        ['Nexlein', 'Nexlein'],
        ['@Nexlein', 'Nexlein'],
        ['github.com/Nexlein', 'Nexlein'],
        ['https://github.com/Nexlein/', 'Nexlein'],
        ['https://www.github.com/a-b-c?tab=repositories', 'a-b-c'],
        ['a'.repeat(39), 'a'.repeat(39)]
    ])('keeps the account name of %j', (input, name) => expect(kept('github', input)).toBe(name));

    it.each([
        ['a'.repeat(40), 'not-a-link'],
        ['-nexlein', 'not-a-link'],
        ['nexlein-', 'not-a-link'],
        ['nex--lein', 'not-a-link'],
        ['https://github.com/Nexlein/Asciarium', 'not-a-link'],
        ['https://gist.github.com/Nexlein', 'not-a-link'],
        ['https://github.com.evil.com/Nexlein', 'not-a-link'],
        ['nex_lein', 'not-a-link']
    ])('refuses %j', (input, error) => expect(kept('github', input)).toBe(`refused: ${error}`));

    it('leads to the account, and shows its handle', () => {
        expect(LINKS.github.href('Nexlein')).toBe('https://github.com/Nexlein');
        expect(LINKS.github.shown('Nexlein')).toBe('Nexlein');
    });
});

describe('a site link', () => {
    it.each([
        ['nexlein.dev', 'https://nexlein.dev'],
        ['https://nexlein.dev/', 'https://nexlein.dev'],
        ['HTTPS://Nexlein.DEV/Projects/', 'https://nexlein.dev/Projects/'],
        ['https://nexlein.dev/projects?utm_source=x#top', 'https://nexlein.dev/projects'],
        ['https://my-site.co.uk/a/b', 'https://my-site.co.uk/a/b'],
        // https's own port, typed with no scheme: not taken for one
        ['nexlein.dev:443/projects', 'https://nexlein.dev/projects'],
        [`https://nexlein.dev/${'a'.repeat(80)}`, `https://nexlein.dev/${'a'.repeat(80)}`]
    ])('keeps %j as %j', (input, address) => expect(kept('site', input)).toBe(address));

    it.each([
        ['http://nexlein.dev', 'not-https'],
        ['ftp://nexlein.dev', 'not-https'],
        ['javascript:alert(1)', 'not-a-link'],
        ['data:text/html,hi', 'not-a-link'],
        ['https://user:pass@nexlein.dev', 'not-a-link'],
        ['https://user@nexlein.dev', 'not-a-link'],
        ['https://:pass@nexlein.dev', 'not-a-link'],
        ['https://nexlein.dev:8443', 'not-a-link'],
        ['nexlein.dev:8443', 'not-a-link'],
        ['https://192.168.0.1', 'not-a-link'],
        ['https://[::1]/', 'not-a-link'],
        ['https://localhost', 'not-a-link'],
        ['https://xn--nxlein-dva.dev', 'not-a-link'],
        ['https://nexléin.dev', 'not-a-link'],
        ['https://-bad.dev', 'not-a-link'],
        ['https://nexlein.d3v', 'not-a-link'],
        ['nexlein', 'not-a-link'],
        [`https://nexlein.dev/${'a'.repeat(81)}`, 'too-long'],
        ['', 'not-a-link']
    ])('refuses %j', (input, error) => expect(kept('site', input)).toBe(`refused: ${error}`));

    it('leads to the address kept, and shows it without its scheme', () => {
        expect(LINKS.site.href('https://nexlein.dev/projects')).toBe('https://nexlein.dev/projects');
        expect(LINKS.site.shown('https://nexlein.dev/projects')).toBe('nexlein.dev/projects');
    });
});

describe('every kind', () => {
    it('refuses an input too long before reading it', () => {
        for (const kind of LINK_KINDS) expect(kept(kind, 'a'.repeat(LINK_INPUT_MAX + 1))).toBe('refused: too-long');
    });

    it('keeps a value that reads back to itself, so a stored link is read again the same', () => {
        const inputs: Record<LinkKind, string> = {
            linkedin: 'https://www.linkedin.com/in/Nielsen-CB/',
            github: '@Nexlein',
            site: 'HTTPS://Nexlein.DEV/Projects/?a=1'
        };
        for (const kind of LINK_KINDS) {
            const first = readLink(kind, inputs[kind]);
            if (!first.ok) throw new Error(kind);
            expect(readLink(kind, first.value)).toEqual(first);
        }
    });

    it('reads what it shows back to the same value: the page fills its fields with it', () => {
        const values: Record<LinkKind, string> = {
            linkedin: 'nielsen-cb',
            github: 'Nexlein',
            site: 'https://nexlein.dev/projects'
        };
        for (const kind of LINK_KINDS)
            expect(readLink(kind, LINKS[kind].shown(values[kind]))).toEqual({ ok: true, value: values[kind] });
    });

    it('leads only to https', () => {
        const values: Record<LinkKind, string> = { linkedin: 'abc', github: 'abc', site: 'https://abc.dev' };
        for (const kind of LINK_KINDS) expect(LINKS[kind].href(values[kind])).toMatch(/^https:\/\/[a-z]/);
    });
});

describe('checkLinks, the links a visitor sends', () => {
    it('keeps the filled ones, read, and leaves the empty ones out', () => {
        expect(checkLinks({ linkedin: ' in/nielsen-cb ', github: '', site: 'nexlein.dev' })).toEqual({
            ok: true,
            links: { linkedin: 'nielsen-cb', site: 'https://nexlein.dev' }
        });
        expect(checkLinks({})).toEqual({ ok: true, links: {} });
    });

    it('says which link is refused, and why', () => {
        expect(checkLinks({ github: 'Nexlein', site: 'http://nexlein.dev' })).toEqual({
            ok: false,
            kind: 'site',
            error: 'not-https'
        });
    });

    it('takes nothing but an object of known kinds and strings', () => {
        for (const body of [undefined, null, 'x', [], { twitter: 'x' }, { github: 1 }, { github: null }]) {
            expect(checkLinks(body)).toBeUndefined();
        }
    });
});

describe('readLinks, the links of a stored fish or an API answer', () => {
    it('keeps every known kind whose value reads back to itself', () => {
        expect(readLinks({ linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev' })).toEqual({
            linkedin: 'nielsen-cb',
            github: 'Nexlein',
            site: 'https://nexlein.dev'
        });
    });

    it('drops what it does not know or what is not kept as read, so a dropped kind breaks no fish', () => {
        expect(readLinks({ twitter: 'x', github: '@Nexlein', site: 'http://nexlein.dev', linkedin: 3 })).toEqual({});
        expect(readLinks(undefined)).toEqual({});
        expect(readLinks('x')).toEqual({});
    });

    it('lists them in the order of the kinds', () => {
        const links = readLinks({ site: 'https://nexlein.dev', linkedin: 'nielsen-cb' });
        expect(Object.keys(links)).toEqual(['linkedin', 'site']);
    });
});
