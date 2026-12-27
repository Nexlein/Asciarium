// The page plugin: every template renders in every language with the shared bar and each key filled and escaped, the
// canonical and alternate links and the share preview's tags on listed pages only, and a template that asks for a
// missing text fails the build.
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGS } from '../src/core/lang.ts';
import { OG_SIZE, ogImage } from '../src/core/share-image.ts';
import { DICTIONARIES } from '../src/i18n/dictionaries.ts';
import vercel from '../vercel.json' with { type: 'json' };
import type { PageSpec } from './pages.ts';
import { SITE } from '../shared/site.ts';
import { homeSlash, outputFile, pageForPath, PAGES, renderPage, sitemap } from './pages.ts';

const ROOT = resolve(import.meta.dirname, '..');
const template = (page: PageSpec) => readFileSync(resolve(ROOT, page.template), 'utf8');
const home = PAGES.find((page) => page.template === 'index.html')!;
const legal = PAGES.find((page) => page.template === 'legal.html')!;
const notFound = PAGES.find((page) => page.template === '404.html')!;

/** The canonical and alternate links in a page, in order. */
const links = (html: string) => [...html.matchAll(/<link rel="(?:canonical|alternate)"[^>]*>/g)].map(([tag]) => tag);

/** The share preview's tags in a page (Open Graph, X's card), in order. */
const shareTags = (html: string) =>
    [...html.matchAll(/<meta (?:property="og:|name="twitter:)[^>]*>/g)].map(([tag]) => tag);

/** The language link's tag in a page. */
const langLink = (html: string) => /<a class="bar-lang"[^>]*>/.exec(html)?.[0] ?? '';

/** A small template, with what renderPage requires: a title and a description for a listed page's share preview. */
const mini = (body: string) =>
    [
        '<html lang="en">',
        '    <head>',
        '        <title>{{page.title}}</title>',
        '        <meta name="description" content="{{page.description}}" />',
        '        <!-- seo -->',
        '    </head>',
        '    <!-- bar -->',
        `${body}</html>`
    ].join('\n');

describe('the templates', () => {
    it.each(PAGES.flatMap((page) => LANGS.map((lang) => [page.template, lang, page] as const)))(
        '%s renders in %s with every mark filled',
        (_file, lang, page) => {
            const html = renderPage(template(page), page, lang);
            expect(html).toContain(`<html lang="${lang}"`);
            expect(html).not.toMatch(/\{\{|<!-- seo -->|<!-- bar -->/);
            expect(html).toContain('<header class="bar">');
        }
    );

    it('the home: its title, words and links in each language', () => {
        for (const lang of LANGS) {
            const html = renderPage(template(home), home, lang);
            const words = DICTIONARIES[lang];
            expect(html).toContain(`<title>${words.page.title}</title>`);
            expect(html).toContain(words.page.intro);
            expect(html).toContain(words.page.noScript);
        }
        expect(langLink(renderPage(template(home), home, 'en'))).toContain('href="/fr/" hreflang="fr"');
        expect(langLink(renderPage(template(home), home, 'fr'))).toContain('href="/" hreflang="en"');
    });

    it.each([home, notFound])(
        '$template: the footer links to the portfolio and to the legal notice in each language',
        (page) => {
            const hrefs = {
                en: ['https://nexlein.dev/', '/legal.html'],
                fr: ['https://nexlein.dev/fr/', '/fr/legal.html']
            };
            for (const lang of LANGS) {
                const html = renderPage(template(page), page, lang);
                expect(html).toContain(`<a href="${hrefs[lang][0]}">${DICTIONARIES[lang].page.footer}</a>`);
                expect(html).toContain(`<a href="${hrefs[lang][1]}">${DICTIONARIES[lang].page.legal}</a>`);
            }
        }
    );

    it('the legal page: listed, its own title, words and canonical, the switch to itself in the other language, a way home', () => {
        for (const lang of LANGS) {
            const html = renderPage(template(legal), legal, lang);
            const words = DICTIONARIES[lang].legal;
            expect(html).toContain(`<title>${words.title}</title>`);
            expect(html).toContain(`<h1 class="frame-title">${words.heading}</h1>`);
            expect(html).toContain(
                `<link rel="canonical" href="https://asciarium.nexlein.dev${lang === 'en' ? '' : '/fr'}/legal.html" />`
            );
            expect(shareTags(html)).toContain(`<meta property="og:title" content="${words.title}" />`);
            expect(html).not.toContain('noindex');
            expect(html).toContain(`<a href="${lang === 'en' ? 'https://nexlein.dev/' : 'https://nexlein.dev/fr/'}">`);
        }
        expect(langLink(renderPage(template(legal), legal, 'en'))).toContain('href="/fr/legal.html" hreflang="fr"');
        expect(langLink(renderPage(template(legal), legal, 'fr'))).toContain('href="/legal.html" hreflang="en"');
        expect(renderPage(template(legal), legal, 'fr')).toContain('<a class="legal-home" href="/fr/">');
    });

    it('the legal page has no data-static: as on the home, the head script sends a French browser to the French one', () => {
        expect(template(legal)).toContain('<html lang="en">');
        expect(template(legal)).not.toContain('data-static');
    });

    it('the home: a canonical link to itself, and an alternate in each language plus x-default', () => {
        expect(links(renderPage(template(home), home, 'en'))).toEqual([
            '<link rel="canonical" href="https://asciarium.nexlein.dev/" />',
            '<link rel="alternate" hreflang="en" href="https://asciarium.nexlein.dev/" />',
            '<link rel="alternate" hreflang="fr" href="https://asciarium.nexlein.dev/fr/" />',
            '<link rel="alternate" hreflang="x-default" href="https://asciarium.nexlein.dev/" />'
        ]);
        expect(links(renderPage(template(home), home, 'fr'))[0]).toBe(
            '<link rel="canonical" href="https://asciarium.nexlein.dev/fr/" />'
        );
    });

    it("the home: a share preview in each language, with the page's title and description, its own picture and the picture's description", () => {
        expect(shareTags(renderPage(template(home), home, 'en'))).toEqual([
            '<meta property="og:type" content="website" />',
            '<meta property="og:site_name" content="Asciarium" />',
            '<meta property="og:url" content="https://asciarium.nexlein.dev/" />',
            `<meta property="og:title" content="${DICTIONARIES.en.page.title}" />`,
            `<meta property="og:description" content="${DICTIONARIES.en.page.description}" />`,
            '<meta property="og:image" content="https://asciarium.nexlein.dev/og-image.png" />',
            '<meta property="og:image:width" content="1200" />',
            '<meta property="og:image:height" content="630" />',
            `<meta property="og:image:alt" content="${DICTIONARIES.en.page.shareImageAlt}" />`,
            '<meta property="og:locale" content="en_GB" />',
            '<meta property="og:locale:alternate" content="fr_FR" />',
            '<meta name="twitter:card" content="summary_large_image" />',
            `<meta name="twitter:image:alt" content="${DICTIONARIES.en.page.shareImageAlt}" />`
        ]);
        const fr = shareTags(renderPage(template(home), home, 'fr'));
        expect(fr).toContain('<meta property="og:url" content="https://asciarium.nexlein.dev/fr/" />');
        expect(fr).toContain(`<meta property="og:title" content="${DICTIONARIES.fr.page.title}" />`);
        expect(fr).toContain('<meta property="og:image" content="https://asciarium.nexlein.dev/og-image-fr.png" />');
        expect(fr).toContain(`<meta property="og:image:alt" content="${DICTIONARIES.fr.page.shareImageAlt}" />`);
        expect(fr).toContain(`<meta name="twitter:image:alt" content="${DICTIONARIES.fr.page.shareImageAlt}" />`);
        expect(fr).toContain('<meta property="og:locale" content="fr_FR" />');
        expect(fr).toContain('<meta property="og:locale:alternate" content="en_GB" />');
    });

    it('the share pictures are in public/, one per language, at the size the tags give', () => {
        for (const lang of LANGS) {
            const png = readFileSync(resolve(ROOT, 'public', ogImage(lang)));
            // A PNG's width and height, in its IHDR chunk
            expect([png.readUInt32BE(16), png.readUInt32BE(20)], ogImage(lang)).toEqual([
                OG_SIZE.width,
                OG_SIZE.height
            ]);
        }
    });

    it('the 404: not indexed, no canonical, no share preview, and its switch and home link lead to a page that exists', () => {
        for (const lang of LANGS) {
            const html = renderPage(template(notFound), notFound, lang);
            expect(html).toContain('<meta name="robots" content="noindex" />');
            expect(html).not.toContain('rel="canonical"');
            expect(html).not.toContain('rel="alternate"');
            expect(shareTags(html)).toEqual([]);
            expect(html).toContain(`<title>${DICTIONARIES[lang].notFound.title}</title>`);
        }
        expect(langLink(renderPage(template(notFound), notFound, 'en'))).toContain('href="/fr/"');
        expect(langLink(renderPage(template(notFound), notFound, 'fr'))).toContain('href="/"');
        expect(renderPage(template(notFound), notFound, 'fr')).toContain('<a class="lost-home" href="/fr/">');
    });

    it('the 404 keeps data-static, so the head script never sends it to /fr/<bad address>', () => {
        expect(template(notFound)).toContain('<html lang="en" data-static>');
        expect(template(home)).not.toContain('data-static');
    });
});

describe('renderPage', () => {
    it('escapes every text, so a quote or a bracket in the words never becomes markup', () => {
        const html = renderPage(mini('<p title="{{page.skip}}">{{page.skip}}</p>'), home, 'fr');
        expect(html).toContain('<p title="Aller à l&#39;aquarium">Aller à l&#39;aquarium</p>');
    });

    it("puts the bar at its mark, each line with the mark's indent, its keys filled", () => {
        const html = renderPage(mini(''), home, 'fr');
        expect(html).toContain('\n    <header class="bar">\n        <nav class="bar-controls" aria-label="Affichage">');
        expect(html).toContain('\n    </header>\n</html>');
    });

    it('puts the seo links at the mark, with its indent', () => {
        expect(renderPage(mini(''), home, 'en')).toContain(
            ' />\n        <link rel="canonical" href="https://asciarium.nexlein.dev/" />\n        <link rel="alternate"'
        );
        expect(renderPage(mini(''), notFound, 'en')).toMatch(/ \/>\n    <\/head>/);
    });

    it("gives the share preview the template's own title, escaped as every text", () => {
        const quoted = mini('').replace('{{page.title}}', '{{page.skip}}');
        expect(shareTags(renderPage(quoted, home, 'fr'))).toContain(
            '<meta property="og:title" content="Aller à l&#39;aquarium" />'
        );
    });

    it.each([
        ['a key with no text', '{{page.nope}}', /no fr text for \{\{page\.nope\}\}/],
        ['a key that is a group of texts', '{{page}}', /no fr text for \{\{page\}\}/],
        ['a key out of the object prototype', '{{constructor}}', /no fr text/],
        ['a mark that is no key', '{{ page.title }}', /a \{\{ mark that is no key/]
    ])('fails on %s', (_case, mark, error) => {
        expect(() => renderPage(mini(mark), home, 'fr')).toThrow(error);
    });

    it('fails on a template with no <html lang>, no bar line or no seo line', () => {
        expect(() => renderPage('<html>\n<!-- bar -->\n<!-- seo -->\n</html>', home, 'en')).toThrow(/no <html lang>/);
        expect(() => renderPage('<html lang="en">\n<!-- seo -->\n</html>', home, 'en')).toThrow(/no <!-- bar --> line/);
        expect(() => renderPage(mini('').replace('<!-- seo -->', ''), home, 'en')).toThrow(/no <!-- seo --> line/);
    });

    it('fails on a listed page with no title or no description for its share preview', () => {
        expect(() => renderPage(mini('').replace(/ *<title>.*\n/, ''), home, 'en')).toThrow(
            /no <title> or description/
        );
        expect(() => renderPage(mini('').replace(/ *<meta name.*\n/, ''), home, 'en')).toThrow(
            /no <title> or description/
        );
        expect(() => renderPage(mini('').replace(/ *<title>.*\n/, ''), notFound, 'en')).not.toThrow();
    });
});

describe('the files and addresses', () => {
    it.each([
        ['/', 'index.html'],
        ['/fr/', 'fr/index.html'],
        ['/legal.html', 'legal.html'],
        ['/fr/legal.html', 'fr/legal.html'],
        ['/404.html', '404.html'],
        ['/fr/404.html', 'fr/404.html']
    ])('%s is written to %s', (path, file) => {
        expect(outputFile(path)).toBe(file);
    });

    it.each([
        ['/', 'index.html', 'en'],
        ['/index.html', 'index.html', 'en'],
        ['/fr/', 'index.html', 'fr'],
        ['/fr/index.html', 'index.html', 'fr'],
        ['/legal.html', 'legal.html', 'en'],
        ['/fr/legal.html', 'legal.html', 'fr'],
        ['/404.html', '404.html', 'en'],
        ['/fr/404.html', '404.html', 'fr']
    ])('the dev server renders %s from %s in %s', (path, file, lang) => {
        const match = pageForPath(path);
        expect(match?.page.template).toBe(file);
        expect(match?.lang).toBe(lang);
    });

    it.each(['/nope', '/fr/nope', '/src/pages/home.ts', '/api/fish', '/fr'])(
        'the dev server leaves %s to Vite',
        (path) => {
            expect(pageForPath(path)).toBeUndefined();
        }
    );
});

/** What homeSlash answers for `url`: its status and Location, or `next` when it lets the request go on. */
function answer(url: string) {
    const headers = new Map<string, string>();
    const res = { statusCode: 200, setHeader: (name: string, value: string) => headers.set(name, value), end() {} };
    let passed = false;
    homeSlash({ url }, res as unknown as ServerResponse, () => {
        passed = true;
    });
    return passed ? 'next' : `${res.statusCode} ${headers.get('Location')}`;
}

/** A sitemap entry: one page at `path`, with the alternates of its English and French addresses. */
const sitemapUrl = (path: string, english: string, french: string) => [
    '  <url>',
    `    <loc>${SITE}${path}</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${english}"/>`,
    `    <xhtml:link rel="alternate" hreflang="fr" href="${SITE}${french}"/>`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${english}"/>`,
    '  </url>'
];

describe('the sitemap', () => {
    it('lists the home and the legal page in each language, with the alternates their links give, and not the 404', () => {
        expect(sitemap().split('\n')).toEqual([
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
            ...sitemapUrl('/', '/', '/fr/'),
            ...sitemapUrl('/fr/', '/', '/fr/'),
            ...sitemapUrl('/legal.html', '/legal.html', '/fr/legal.html'),
            ...sitemapUrl('/fr/legal.html', '/legal.html', '/fr/legal.html'),
            '</urlset>',
            ''
        ]);
    });

    it('is named in robots.txt, at the site address, which keeps crawlers off the API', () => {
        const robots = readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8');
        expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
        expect(robots).toMatch(/^Disallow: \/api\/$/m);
    });
});

describe('homeSlash, on the dev server and the preview', () => {
    it('moves each address as vercel.json has Vercel move it (host rules aside)', () => {
        const redirects = vercel.redirects.filter((rule) => !('has' in rule));
        expect(redirects.length).toBeGreaterThan(0);
        for (const { source, destination, permanent } of redirects) {
            expect(permanent).toBe(true);
            expect(answer(source), source).toBe(`308 ${destination}`);
        }
    });

    it('keeps the query, and lets every other address go on', () => {
        expect(answer('/fr?from=mail')).toBe('308 /fr/?from=mail');
        for (const url of ['/', '/fr/', '/frozen', '/fr/404.html', '/en', '/api/fish'])
            expect(answer(url), url).toBe('next');
    });
});
