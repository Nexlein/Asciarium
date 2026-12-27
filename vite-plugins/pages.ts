// The pages, rendered at build time once per language, English at / and French at /fr/, as the portfolio does
// (docs/architecture.md). A template marks each text with `{{key}}`: a dotted key of the dictionaries (src/i18n/), or
// a link this plugin works out for the page (`link.home`, `link.other`, `lang.other`, `link.portfolio`,
// `link.legal`). Every value is escaped, and a key with no text fails the build. `<!-- bar -->` takes the bar every
// page shares (src/ui/bar.html), `<!-- seo -->` the canonical and alternate links and the share preview's tags (Open
// Graph, X's card). The build also writes sitemap.xml (named in public/robots.txt) from the listed pages. The dev
// server renders the same addresses on the fly; it and the preview move `/fr` to `/fr/`, as Vercel does. Relative
// imports only: this runs in Node.
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import type { Lang } from '../src/core/lang.ts';
import { DEFAULT_LANG, LANGS, localizedPath } from '../src/core/lang.ts';
import { lookup } from '../src/i18n/dictionaries.ts';
import { escapeHtml } from '../shared/html.ts';
import { OWNER_SITE, SITE } from '../shared/site.ts';

export interface PageSpec {
    /** The template, at the project root, and a build input (vite.config.ts). */
    template: string;
    /** Its path in the default language. */
    path: string;
    /** Not indexed: no canonical or alternate links (the 404). */
    unlisted?: boolean;
    /** Where the language switch leads, in the other language, when not to this same page (the 404: the home). */
    switchTo?: string;
}

export const PAGES: readonly PageSpec[] = [
    { template: 'index.html', path: '/' },
    { template: 'legal.html', path: '/legal.html' },
    { template: '404.html', path: '/404.html', unlisted: true, switchTo: '/' }
];

/** The file a path is written to: '/' is 'index.html', '/fr/' 'fr/index.html', '/fr/404.html' 'fr/404.html'. */
export function outputFile(path: string): string {
    return (path.endsWith('/') ? `${path}index.html` : path).slice(1);
}

/** The share preview of a language, in public/ (drawn by scripts/brand-images.ts): og-image.png for the default
 * language, og-image-<lang>.png for the others. */
export const ogImage = (lang: Lang) => (lang === DEFAULT_LANG ? 'og-image.png' : `og-image-${lang}.png`);

/** The share preview's size, in pixels: what LinkedIn, X and the others show whole. */
export const OG_SIZE = { width: 1200, height: 630 } as const;

/** What the share preview shows, for those who cannot see it: a mark, filled with the page's other words. */
const SHARE_IMAGE_ALT = '{{page.shareImageAlt}}';

/** Each language's Open Graph locale. */
const OG_LOCALE: Record<Lang, string> = { en: 'en_GB', fr: 'fr_FR' };

/** A page's full address in a language. */
const pageUrl = (page: PageSpec, lang: Lang) => `${SITE}${localizedPath(page.path, lang)}`;

/** What a page's share preview says: its template's title and description, marks still in (filled with the rest). */
function shareWords(html: string, template: string): { title: string; description: string } {
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1];
    const description = /<meta name="description" content="([^"]*)" \/>/.exec(html)?.[1];
    if (title === undefined || description === undefined) throw new Error(`${template}: no <title> or description`);
    return { title, description };
}

/** A page's alternates: one per language, plus x-default; the same in its links and in the sitemap. */
const alternates = (page: PageSpec) => [
    ...LANGS.map((to) => ({ hreflang: to, href: pageUrl(page, to) })),
    { hreflang: 'x-default', href: pageUrl(page, DEFAULT_LANG) }
];

/** A listed page's canonical link, its alternates, and its share preview's tags; none for an unlisted one. */
function seoTags(page: PageSpec, lang: Lang, html: string): string[] {
    if (page.unlisted) return [];
    const { title, description } = shareWords(html, page.template);
    const openGraph = {
        type: 'website',
        site_name: 'Asciarium',
        url: pageUrl(page, lang),
        title,
        description,
        image: `${SITE}/${ogImage(lang)}`,
        'image:width': String(OG_SIZE.width),
        'image:height': String(OG_SIZE.height),
        'image:alt': SHARE_IMAGE_ALT,
        locale: OG_LOCALE[lang]
    };
    return [
        `<link rel="canonical" href="${pageUrl(page, lang)}" />`,
        ...alternates(page).map(
            ({ hreflang, href }) => `<link rel="alternate" hreflang="${hreflang}" href="${href}" />`
        ),
        ...Object.entries(openGraph).map(([name, content]) => `<meta property="og:${name}" content="${content}" />`),
        ...LANGS.filter((to) => to !== lang).map(
            (to) => `<meta property="og:locale:alternate" content="${OG_LOCALE[to]}" />`
        ),
        '<meta name="twitter:card" content="summary_large_image" />',
        `<meta name="twitter:image:alt" content="${SHARE_IMAGE_ALT}" />`
    ];
}

/** The sitemap: every listed page in every language, each with the same alternates as its own links. */
export function sitemap(): string {
    const urls = PAGES.filter((page) => !page.unlisted).flatMap((page) =>
        LANGS.map((lang) =>
            [
                '  <url>',
                `    <loc>${pageUrl(page, lang)}</loc>`,
                ...alternates(page).map(
                    ({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`
                ),
                '  </url>'
            ].join('\n')
        )
    );
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        ...urls,
        '</urlset>',
        ''
    ].join('\n');
}

const BAR_FILE = resolve(import.meta.dirname, '../src/ui/bar.html');

/** The bar's markup, read on each render: the dev server reloads the page on an edit (sitePages below). */
const barLines = () => readFileSync(BAR_FILE, 'utf8').trimEnd().split('\n');

/** Puts `lines` at a template's `<!-- name -->` line, each with the mark's indent; a template without it fails. */
function fill(html: string, name: string, lines: readonly string[], template: string): string {
    const mark = new RegExp(`^([ \\t]*)<!-- ${name} -->\\n`, 'm');
    if (!mark.test(html)) throw new Error(`${template}: no <!-- ${name} --> line`);
    return html.replace(mark, (_line, indent: string) =>
        lines.map((line) => (line ? `${indent}${line}\n` : '\n')).join('')
    );
}

/** A template, built or served, in one language. */
export function renderPage(html: string, page: PageSpec, lang: Lang): string {
    const other = LANGS.find((to) => to !== lang) ?? DEFAULT_LANG;
    const computed: Record<string, string> = {
        'link.home': localizedPath('/', lang),
        'link.other': localizedPath(page.switchTo ?? page.path, other),
        'lang.other': other,
        // The portfolio in the same language
        'link.portfolio': `${OWNER_SITE}${localizedPath('/', lang)}`,
        // Asciarium's own legal page, in the same language
        'link.legal': localizedPath('/legal.html', lang)
    };
    if (!/<html lang="[a-z]+"/.test(html)) throw new Error(`${page.template}: no <html lang>`);
    const marked = fill(fill(html, 'bar', barLines(), page.template), 'seo', seoTags(page, lang, html), page.template);
    const rendered = marked
        .replace(/<html lang="[a-z]+"/, `<html lang="${lang}"`)
        .replace(/\{\{([\w.]+)\}\}/g, (_mark, key: string) => {
            const text = Object.hasOwn(computed, key) ? computed[key] : lookup(lang, key);
            if (text === undefined) throw new Error(`${page.template}: no ${lang} text for {{${key}}}`);
            return escapeHtml(text);
        });
    if (rendered.includes('{{')) throw new Error(`${page.template}: a {{ mark that is no key`);
    return rendered;
}

/** Each other language's home without its slash: `/fr`. */
const BARE_HOMES = new Set(LANGS.filter((lang) => lang !== DEFAULT_LANG).map((lang) => `/${lang}`));

/** `/fr` moves to `/fr/`, its query kept, with a 308 as vercel.json has Vercel do it; any other address goes on. */
export function homeSlash(req: { url?: string }, res: ServerResponse, next: () => void): void {
    const url = req.url ?? '';
    const query = url.indexOf('?');
    const path = query === -1 ? url : url.slice(0, query);
    if (!BARE_HOMES.has(path)) {
        next();
        return;
    }
    res.statusCode = 308;
    res.setHeader('Location', `${path}/${query === -1 ? '' : url.slice(query)}`);
    res.end();
}

interface LocalPage {
    page: PageSpec;
    lang: Lang;
}

/** The page and language a path serves, on the dev server. */
export function pageForPath(path: string): LocalPage | undefined {
    const wanted = path.replace(/\/index\.html$/, '/');
    for (const page of PAGES) {
        for (const lang of LANGS) if (localizedPath(page.path, lang) === wanted) return { page, lang };
    }
    return undefined;
}

/** A page as the dev server shows it at this address: its template through Vite, then in its language. */
export async function devPage(server: ViteDevServer, { page, lang }: LocalPage, url: string): Promise<string> {
    const source = readFileSync(resolve(server.config.root, page.template), 'utf8');
    return renderPage(await server.transformIndexHtml(url, source), page, lang);
}

export function sitePages(): Plugin {
    return {
        name: 'asciarium:pages',
        // After Vite's HTML plugin has written the built templates, with their scripts and styles
        enforce: 'post',
        generateBundle(_options, bundle) {
            for (const page of PAGES) {
                const built = bundle[page.template];
                if (built?.type !== 'asset') this.error(`no built template ${page.template}`);
                const source = String(built.source);
                for (const lang of LANGS) {
                    const fileName = outputFile(localizedPath(page.path, lang));
                    const rendered = renderPage(source, page, lang);
                    const existing = bundle[fileName];
                    if (existing?.type === 'asset') existing.source = rendered;
                    else this.emitFile({ type: 'asset', fileName, source: rendered });
                }
            }
            this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
        },
        configureServer(server) {
            // Vite reloads a page when its own HTML file changes, not when the bar it takes in does
            server.watcher.on('change', (file) => {
                if (resolve(file) === BAR_FILE) server.ws.send({ type: 'full-reload' });
            });
            server.middlewares.use(homeSlash);
            server.middlewares.use((req, res, next) => {
                const [path = ''] = (req.url ?? '').split(/[?#]/);
                const match = pageForPath(path);
                if (!match) {
                    next();
                    return;
                }
                devPage(server, match, req.url ?? path)
                    .then((html) => {
                        res.setHeader('Content-Type', 'text/html; charset=utf-8');
                        res.end(html);
                    })
                    // Shown in Vite's overlay, rather than a request that hangs
                    .catch(next);
            });
        },
        configurePreviewServer(server) {
            server.middlewares.use(homeSlash);
        }
    };
}
