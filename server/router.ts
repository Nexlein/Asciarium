// Every route of the API, one table: `api/index.ts` answers all of them as one Vercel Function (vercel.json rewrites
// every address under /api to it, with the URL as sent), and the local API plugin (vite-plugins/api.ts) answers through
// the same table ([API](../docs/api.md)). One function means one instance for all routes: one warm instance in
// production, and one memory store on a preview ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)).
import { FOUND_PATH, SEARCH_PATH } from '../shared/api.ts';
import { fail } from './http.ts';
import type { InstanceLimit } from './instance-limit.ts';
import { createFish, findFish, listFish } from './routes/fish.ts';
import { formToken } from './routes/form-token.ts';
import { health, misconfigured } from './routes/health.ts';
import { changeLinks, me } from './routes/me.ts';
import { report } from './routes/report.ts';
import { searchFish } from './routes/search.ts';
import type { Route } from './serve.ts';
import { forgetPast, serve } from './serve.ts';
import type { SettingsResult } from './settings.ts';
import { settings } from './settings.ts';

/** A route's answer to a method, with the settings of where it runs and its count per network (serve's own when
 * undefined). */
type Handler = (request: Request, read: () => SettingsResult, limit?: InstanceLimit) => Promise<Response>;

const run =
    (route: Route, answerMisconfigured?: () => Response): Handler =>
    (request, read, limit) =>
        serve(request, route, { read, limit, misconfigured: answerMisconfigured });

/** The address of a fish by its number, as docs/api.md writes it: the route of every address past `/api/fish/`. */
const FOUND_ROUTE = `${FOUND_PATH}{number}`;
/** The address of a search, as docs/api.md writes it: the route of every address past `/api/search/`. */
const SEARCH_ROUTE = `${SEARCH_PATH}{kind}/{name}`;

/** Each address of docs/api.md and its methods (tests/api.test.ts checks both tables agree). */
export const ROUTES: ReadonlyMap<string, Readonly<Record<string, Handler>>> = new Map<
    string,
    Readonly<Record<string, Handler>>
>([
    ['/api/fish', { GET: run(listFish()), POST: run(createFish) }],
    [FOUND_ROUTE, { GET: run(findFish) }],
    [SEARCH_ROUTE, { GET: run(searchFish()) }],
    ['/api/me', { GET: run(me), PATCH: run(changeLinks) }],
    ['/api/report', { POST: run(report) }],
    ['/api/form-token', { GET: run(formToken) }],
    ['/api/health', { GET: run(health, misconfigured) }]
]);

/** The routes that answer every address past their path, each its own: a fish by its number, a search. */
const PAST: readonly (readonly [string, string])[] = [
    [FOUND_PATH, FOUND_ROUTE],
    [SEARCH_PATH, SEARCH_ROUTE]
];

/** The route of an address: its own, or the one of the path it goes past (the route answers 404 for one that is not
 * the address of a fish's number, or of a search). */
function routeOf(path: string): Readonly<Record<string, Handler>> | undefined {
    const exact = ROUTES.get(path);
    if (exact) return exact;
    const past = PAST.find(([start]) => path.startsWith(start) && path.length > start.length);
    return past && ROUTES.get(past[1]);
}

/** The answer of the route at the request's address: 404 for an address no route has (`/api/fish/`, `/api/a/b`
 * neither), 405 with the methods it takes for a method the route does not. */
export function answer(
    request: Request,
    read: () => SettingsResult = settings,
    limit?: InstanceLimit
): Promise<Response> {
    const handlers = routeOf(new URL(request.url).pathname);
    // Own keys only: a method named like an object's property (`constructor`) is no route's
    const handler = handlers && Object.hasOwn(handlers, request.method) ? handlers[request.method] : undefined;
    if (handler) return handler(request, read, limit);
    // No route runs serve, so this request forgets the past itself, as every request does
    const result = read();
    if (result.ok) forgetPast(result.settings, Date.now(), limit);
    if (!handlers) return Promise.resolve(fail({ error: 'not-found' }));
    return Promise.resolve(new Response(null, { status: 405, headers: { Allow: Object.keys(handlers).join(', ') } }));
}
