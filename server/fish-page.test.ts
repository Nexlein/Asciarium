// The page of a fish: the home as the build renders it, its title and its share preview's words the fish's; whatever
// the API answers but the fish, the home as it is.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Fish } from '../shared/fish.ts';
import { SITE } from '../shared/site.ts';
import type { Lang } from '../src/core/lang.ts';
import { newFish } from '../tests/fixtures.ts';
import { pageForPath, renderPage } from '../vite-plugins/pages.ts';
import { answerFishPage, fishAsked, named } from './fish-page.ts';
import { InstanceLimit } from './instance-limit.ts';
import { drawPicture } from './picture/draw.ts';
import { answer } from './router.ts';
import { request, watched, WatchedStore } from './routes/fixtures.ts';
import { INSTANCE_LIMITS, LIST_CACHE, MISSING_CACHE } from './rules.ts';
import { StoreUnavailable } from './store/store.ts';

const template = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const spec = pageForPath('/')!.page;
const homes = { en: renderPage(template, spec, 'en'), fr: renderPage(template, spec, 'fr') };
const home = (lang: Lang) => Promise.resolve(homes[lang]);

/** The lines of a page that the other does not have. */
const only = (html: string, other: string) => {
    const others = new Set(other.split('\n'));
    return html.split('\n').flatMap((line) => (others.has(line) ? [] : [line.trim()]));
};

let store: WatchedStore;
let limit: InstanceLimit;
/** The answer at this address, from a site with one fish, Nemo, #0. */
const at = (path: string, options: Parameters<typeof request>[1] = {}) => {
    const { settings } = watched(store);
    const sent = request(path, options);
    return answerFishPage(sent, fishAsked(new URL(sent.url).pathname)!, home, (asked) =>
        answer(asked, () => ({ ok: true, settings }), limit)
    );
};

beforeEach(async () => {
    store = new WatchedStore();
    limit = new InstanceLimit();
    await store.inner.create(newFish());
});

describe("a fish's page", () => {
    it("is the home, its title, words and address the fish's, no canonical link nor alternates", async () => {
        const page = await at('/fish/0');
        expect(page.status).toBe(200);
        expect(Object.fromEntries(page.headers)).toEqual({
            'content-type': 'text/html; charset=utf-8',
            'cache-control': LIST_CACHE,
            'x-robots-tag': 'noindex'
        });
        const says =
            'Nemo swims in a shared ASCII aquarium: every visitor adds one fish, and everyone watches them swim.';
        const shows = 'Nemo, #0, a fish in a dark aquarium, under the word Asciarium.';
        const html = await page.text();
        const added = only(html, homes.en);
        expect(added).toEqual([
            '<title>Nemo #0 · Asciarium</title>',
            `<meta name="description" content="${says}" />`,
            `<meta property="og:url" content="${SITE}/fish/0" />`,
            '<meta property="og:title" content="Nemo #0 · Asciarium" />',
            `<meta property="og:description" content="${says}" />`,
            `<meta property="og:image" content="${SITE}/fish/0.png" />`,
            `<meta property="og:image:alt" content="${shows}" />`,
            `<meta name="twitter:image:alt" content="${shows}" />`
        ]);
        // As many lines of the home replaced, and its canonical link and three alternates
        expect(only(homes.en, html)).toHaveLength(added.length + 4);
    });

    it('speaks its language', async () => {
        const added = only(await (await at('/fr/fish/0')).text(), homes.fr);
        expect(added).toContain('<title>Nemo n°\u00a00 · Asciarium</title>');
        expect(added).toContain(`<meta property="og:url" content="${SITE}/fr/fish/0" />`);
        expect(added).toContain(`<meta property="og:image" content="${SITE}/fr/fish/0.png" />`);
        expect(added.join('\n')).toContain('Nemo nage dans un aquarium ASCII partagé');
    });

    it('takes a name as text, whatever it holds', () => {
        const odd = { ...newFish(`"><b>$&{number}`), number: 3 } satisfies Fish;
        const html = named(homes.en, odd, 'en');
        expect(html).toContain('<title>&#34;&#62;&#60;b&#62;$&#38;{number} #3 · Asciarium</title>');
        expect(html).not.toContain('<b>');
    });

    it('is the home as it is when no fish swims with that number, kept as short as that answer', async () => {
        const page = await at('/fish/7');
        expect(page.status).toBe(200);
        expect(page.headers.get('cache-control')).toBe(MISSING_CACHE);
        expect(await page.text()).toBe(homes.en);
    });

    it('is the home as it is, kept by no cache, when the network asks too much, or the store fails: an error then, which has the edge send the page it holds', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.spyOn(store, 'numbered').mockRejectedValueOnce(new StoreUnavailable('down'));
        const down = await at('/fish/0');
        const asked = Array.from({ length: INSTANCE_LIMITS.perAddressDay - 1 }, () => at('/fish/0'));
        expect((await Promise.all(asked)).every(({ headers }) => headers.get('cache-control') === LIST_CACHE)).toBe(
            true
        );
        const over = await at('/fish/0');
        expect([down.status, over.status]).toEqual([503, 200]);
        for (const page of [down, over]) {
            expect(page.headers.get('cache-control')).toBe('no-store');
            expect(await page.text()).toBe(homes.en);
        }
        vi.restoreAllMocks();
    });

    it('answers a browser and a crawler alike: their Accept, a query added to the link, a HEAD', async () => {
        const accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8';
        const asked: [string, Parameters<typeof request>[1]][] = [
            ['/fish/0', { changes: { accept, authorization: 'Bearer x' } }],
            ['/fish/0?fbclid=x', {}],
            ['/fish/0', { method: 'HEAD' }]
        ];
        for (const [path, options] of asked)
            expect(await (await at(path, options)).text(), path).toContain('<title>Nemo #0 · Asciarium</title>');
        expect(store.calls).toEqual(['numbered', 'numbered', 'numbered']);
    });

    it('has its picture, a PNG kept as the page is, in its language', async () => {
        const [english, french] = await Promise.all([at('/fish/0.png'), at('/fr/fish/0.png?fbclid=x')]);
        expect(english.status).toBe(200);
        expect(Object.fromEntries(english.headers)).toEqual({
            'content-type': 'image/png',
            'cache-control': LIST_CACHE,
            'x-robots-tag': 'noindex'
        });
        const nemo = (await store.inner.numbered(0))!;
        // As a whole: Vitest would take minutes to list every byte that differs
        expect((await drawPicture(nemo, 'en')).equals(await english.bytes())).toBe(true);
        expect((await drawPicture(nemo, 'fr')).equals(await french.bytes())).toBe(true);
    });

    it("shows the site's own picture for no fish or too many requests; a failure is an error, as its page's", async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const none = await at('/fr/fish/7.png');
        expect([none.status, none.headers.get('location')]).toEqual([302, '/og-image-fr.png']);
        expect(none.headers.get('cache-control')).toBe(MISSING_CACHE);
        vi.spyOn(store, 'numbered').mockRejectedValueOnce(new StoreUnavailable('down'));
        const down = await at('/fish/0.png');
        expect([down.status, await down.text()]).toEqual([503, '']);
        expect(down.headers.get('cache-control')).toBe('no-store');
        limit = new InstanceLimit({ ...INSTANCE_LIMITS, perAddressDay: 0 });
        const over = await at('/fish/0.png');
        expect([over.status, over.headers.get('location')]).toEqual([302, '/og-image.png']);
        expect(over.headers.get('cache-control')).toBe('no-store');
        vi.restoreAllMocks();
    });

    it("is the site's own for a fish the store holds broken", async () => {
        const nemo = (await store.inner.numbered(0))!;
        vi.spyOn(store, 'numbered').mockResolvedValue({ ...nemo, size: 2000 } as unknown as Fish);
        expect(await (await at('/fish/0')).text()).toBe(homes.en);
        const picture = await at('/fish/0.png');
        expect([picture.status, picture.headers.get('location')]).toEqual([302, '/og-image.png']);
        vi.restoreAllMocks();
    });

    it('is only read', async () => {
        const refused = await at('/fish/0', { method: 'POST', body: {} });
        expect([refused.status, refused.headers.get('allow')]).toEqual([405, 'GET, HEAD']);
        expect(store.calls).toEqual([]);
    });
});
