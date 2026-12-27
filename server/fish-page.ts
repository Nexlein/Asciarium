// The page of a fish, `/fish/42` and `/fr/fish/42`
// ([ADR 0078](../docs/adr/0078-a-page-of-its-own-for-each-fish.md)): the home as built, its title and its share
// preview's words the fish's, for the networks and messages that show a link, whose crawlers run no script. The fish is
// the API's own answer, `GET /api/fish/{number}` (router.ts), with its count per network and its cache; with none, the
// home goes out as it is, and its script says what became of the fish. A failure keeps its status, so that the edge
// sends the page it still holds, as it does the list.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FoundFish } from '../shared/api.ts';
import { FOUND_PATH } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { escapeHtml } from '../shared/html.ts';
import { SITE } from '../shared/site.ts';
import { fishOnPage, fishPage } from '../src/core/fish-page.ts';
import type { Lang } from '../src/core/lang.ts';
import { langOf, localizedPath } from '../src/core/lang.ts';
import { DICTIONARIES } from '../src/i18n/dictionaries.ts';
import { answer } from './router.ts';

/** The home in a language, as the site serves it. */
export type Home = (lang: Lang) => Promise<string>;

/** The home as built: vercel.json puts it beside the function (`includeFiles`). */
export const builtHome: Home = (lang) => readFile(resolve(`dist${localizedPath('/', lang)}index.html`), 'utf8');

/** The home with this fish's title, description and address in its head, in place of its own; no canonical link nor
 * alternates, which would send a network to the home's preview. */
export function named(home: string, fish: Fish, lang: Lang): string {
    const { page, tank } = DICTIONARIES[lang];
    const fill = (text: string) =>
        escapeHtml(
            text
                .replace('{number}', () => tank.number.replace('{number}', String(fish.number)))
                .replace('{name}', () => fish.name)
        );
    const [title, description] = [fill(page.fishTitle), fill(page.fishDescription)];
    const values: [start: string, value: string][] = [
        ['<title>', title],
        ['<meta name="description" content="', description],
        ['<meta property="og:title" content="', title],
        ['<meta property="og:description" content="', description],
        ['<meta property="og:url" content="', `${SITE}${fishPage(fish.number, lang)}`]
    ];
    return values.reduce(
        (html, [start, value]) => html.replace(new RegExp(`${start}[^"<]*`), () => `${start}${value}`),
        home.replace(/^[ \t]*<link rel="(?:canonical|alternate)".*\n/gm, '')
    );
}

/** The answer at a fish's page. Every answer of the API but the fish itself, a limit or a failure too, gives the home:
 * a visitor who follows a link gets the tank, whatever became of the fish. */
export async function answerFishPage(request: Request, home: Home = builtHome, api = answer): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD')
        return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    const path = new URL(request.url).pathname;
    const lang = langOf(path.split('/')[1] ?? '');
    // As the page's own script asks for it: a browser's Accept, or a query a network added, would be refused
    const headers = new Headers(request.headers);
    headers.delete('accept');
    headers.delete('authorization');
    const found = await api(new Request(new URL(`${FOUND_PATH}${fishOnPage(path)}`, request.url), { headers }));
    const html = await home(lang);
    return new Response(found.ok ? named(html, ((await found.json()) as FoundFish).fish, lang) : html, {
        status: found.status < 500 ? 200 : found.status,
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': found.headers.get('cache-control') ?? 'no-store',
            // One page for each fish, all the home: the home alone is for search engines
            'X-Robots-Tag': 'noindex'
        }
    });
}
