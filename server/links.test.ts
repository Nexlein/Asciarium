import { describe, expect, it, vi } from 'vitest';
import type { LinkKind } from '../shared/links.ts';
import { isRefusedLink, ownersLink, sentLinks } from './links.ts';

// A kind on a host of the visitor's choosing, as a Mastodon account (`name@server`) would be: LINKS has none but the
// site, so this test lends the server one, with only what isRefusedLink reads (vi.mock runs before this file's own
// lines: the kind is written out there)
const ANY_HOST = 'anyhost' as LinkKind;
vi.mock('../shared/links.ts', async (original) => {
    const real = await original<typeof import('../shared/links.ts')>();
    return {
        ...real,
        LINKS: {
            ...real.LINKS,
            anyhost: { shown: (value: string) => value, host: (value: string) => value.split('@')[1] }
        }
    };
});

describe('isRefusedLink', () => {
    it.each(['https://bit.ly', 'https://bit.ly/abc', 'https://www.tinyurl.com/x', 'https://lnkd.in/abc'])(
        'refuses a link shortener: %s',
        (site) => expect(isRefusedLink('site', site)).toBe(true)
    );

    it('refuses a link shortener as the host of any kind that names one, not the site alone', () => {
        expect(isRefusedLink(ANY_HOST, 'ada@bit.ly')).toBe(true);
        expect(isRefusedLink(ANY_HOST, 'ada@go.t.co')).toBe(true);
        expect(isRefusedLink(ANY_HOST, 'ada@mastodon.social')).toBe(false);
    });

    it('refuses a listed word in what the page shows, whatever the kind', () => {
        expect(isRefusedLink('github', 'B4stard')).toBe(true);
        expect(isRefusedLink('linkedin', 'big-bastard-99')).toBe(true);
        expect(isRefusedLink('site', 'https://nexlein.dev/fuck')).toBe(true);
        expect(isRefusedLink('site', 'https://shit.example.com')).toBe(true);
    });

    it('reads a percent-encoded path as the address bar shows it, each code a gap', () => {
        expect(isRefusedLink('site', 'https://example.com/f%75ck')).toBe(true);
        expect(isRefusedLink('site', 'https://example.com/%66uck')).toBe(true);
        expect(isRefusedLink('site', 'https://example.com/a%20b')).toBe(false);
        expect(isRefusedLink('site', 'https://example.com/%E0%A4%A')).toBe(false);
    });

    it.each([
        'https://www.pornhub.com',
        'https://pornhub.org/x',
        'https://xvideos.com',
        'https://xnxx.com',
        'https://xhamster46.desi',
        'https://onlyfans.com/x',
        'https://chaturbate.com',
        'https://erome.com',
        'https://redtube.com',
        'https://youporn.com',
        'https://spankbang.com',
        'https://bongacams.com',
        'https://fansly.com',
        'https://hqporner.com',
        'https://beeg.com',
        'https://txxx.com',
        'https://manyvids.com',
        'https://cam4.com',
        'https://tube8.com'
    ])('refuses a well-known adult site: %s', (site) => expect(isRefusedLink('site', site)).toBe(true));

    it.each([
        'https://asciarium.nexlein.dev.evil.com/claim',
        'https://nexlein.dev.example.com',
        'https://nexle1n.dev',
        'https://nexiein.dev',
        'https://nexlein-dev.com',
        'https://asciarium.com',
        'https://asc1arium.example.org',
        'https://www.nexlein.devs.io'
    ])('refuses a host that passes for the site’s: %s', (site) => expect(isRefusedLink('site', site)).toBe(true));

    it('refuses an account whose name passes for the site’s', () => {
        expect(isRefusedLink('github', 'asciarium')).toBe(true);
        expect(isRefusedLink('github', 'asciarium-staff')).toBe(true);
        expect(isRefusedLink('github', 'nexle1n')).toBe(true);
        expect(isRefusedLink('linkedin', 'asciarium-official')).toBe(true);
        // The owner's GitHub name is his account there only: on LinkedIn it would be someone else's
        expect(isRefusedLink('linkedin', 'nexlein')).toBe(true);
    });

    it('takes the owner’s own accounts', () => {
        expect(isRefusedLink('github', 'Nexlein')).toBe(false);
        expect(isRefusedLink('github', 'nexlein')).toBe(false);
        expect(isRefusedLink('linkedin', 'nielsen-cb')).toBe(false);
    });

    it('reads a number of 7 digits or more as an id, not a word; a shorter one may pad a code', () => {
        expect(isRefusedLink('site', 'https://x.com/someone/status/1814886012345678901')).toBe(false);
        expect(isRefusedLink('site', 'https://example.com/p/2148812')).toBe(false);
        expect(isRefusedLink('site', 'https://example.com/1488')).toBe(true);
        expect(isRefusedLink('site', 'https://example.com/14888')).toBe(true);
        expect(isRefusedLink('site', 'https://example.com/a148814')).toBe(true);
        // The cost: a short id that holds a code
        expect(isRefusedLink('site', 'https://example.com/item/21488')).toBe(true);
    });

    it.each(['marie-dupont-30612fa68', 'marie-dupont-1a553072', 'jean-7caca4123'])(
        'reads the code that ends a default LinkedIn address as no word: %s',
        (name) => expect(isRefusedLink('linkedin', name)).toBe(false)
    );

    it.each([
        ['in the readable part, before a code', 'big-bastard-30612fa68'],
        ['cut by the code', 'big-ass-30612fa68'],
        ['at the end, in letters', 'marie-dupont-bastard'],
        ['at the end, too short for a code', 'marie-dupont-fa6'],
        ['at the end, as long as a code, with other letters', 'marie-b4stards1'],
        ['alone, with nothing readable before it', '30612fa68']
    ])('still refuses a listed word in a LinkedIn address, %s: %s', (_label, name) =>
        expect(isRefusedLink('linkedin', name)).toBe(true)
    );

    it('takes a code on LinkedIn even when it spells a slur: a known limit', () => {
        expect(isRefusedLink('linkedin', 'joe-1488a1488')).toBe(false);
    });

    it('knows that code on LinkedIn alone', () => {
        expect(isRefusedLink('github', 'marie-dupont-30612fa68')).toBe(true);
        expect(isRefusedLink('site', 'https://example.com/marie-dupont-30612fa68')).toBe(true);
    });

    it('takes innocent words that a new entry could be read across', () => {
        expect(isRefusedLink('site', 'https://maxhamster.com')).toBe(false);
        expect(isRefusedLink('site', 'https://six-hamsters.fr')).toBe(false);
        expect(isRefusedLink('site', 'https://example.com/ratons-laveurs')).toBe(false);
        expect(isRefusedLink('site', 'https://pds.nasa.gov')).toBe(false);
        expect(isRefusedLink('github', 'marc-conner')).toBe(false);
    });

    it('takes the site’s own hosts, and hosts that only hold a staff word or the old name', () => {
        expect(isRefusedLink('site', 'https://nexlein.dev/projects')).toBe(false);
        expect(isRefusedLink('site', 'https://asciarium.nexlein.dev')).toBe(false);
        expect(isRefusedLink('site', 'https://staff.example.edu/ada')).toBe(false);
        expect(isRefusedLink('site', 'https://admin.example.com')).toBe(false);
        expect(isRefusedLink('site', 'https://my-aquarium.fr')).toBe(false);
        expect(isRefusedLink('site', 'https://jerome.example.com')).toBe(false);
    });

    it('takes a reserved name, the owner’s own site, and words that only hold a listed one', () => {
        expect(isRefusedLink('site', 'https://nexlein.dev')).toBe(false);
        expect(isRefusedLink('github', 'Nexlein')).toBe(false);
        expect(isRefusedLink('site', 'https://notbit.ly.example.com')).toBe(false);
        expect(isRefusedLink('site', 'https://scunthorpe-united.co.uk')).toBe(false);
    });
});

describe('sentLinks', () => {
    it('gives the links kept, or the answer that refuses them', async () => {
        expect(sentLinks({ github: '@Nexlein', site: '' })).toEqual({ github: 'Nexlein' });
        const refused = sentLinks({ site: 'https://t.co/x' });
        if (!(refused instanceof Response)) throw new Error('taken');
        expect(refused.status).toBe(400);
        expect(await refused.json()).toEqual({ error: 'bad-link', kind: 'site', reason: 'refused' });
        const odd = sentLinks(['x']);
        if (!(odd instanceof Response)) throw new Error('taken');
        expect(await odd.json()).toEqual({ error: 'bad-request' });
    });
});

describe('ownersLink', () => {
    it.each([
        [{ github: 'nexlein' }, 'github'],
        [{ site: 'https://nexlein.dev' }, 'site'],
        [{ linkedin: 'ada', site: 'https://asciarium.nexlein.dev/fish' }, 'site']
    ] as const)('finds the owner’s own account or site among the links of %j', (links, kind) => {
        expect(ownersLink(links)).toBe(kind);
    });

    it('finds none among anyone else’s', () => {
        expect(ownersLink({})).toBeUndefined();
        expect(ownersLink({ linkedin: 'nexlein', github: 'ada', site: 'https://ada.dev/nexlein.dev' })).toBeUndefined();
    });
});
