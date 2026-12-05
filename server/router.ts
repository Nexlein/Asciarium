// Every route of the API, one table: `api/index.ts` answers all of them as one Vercel Function (vercel.json rewrites
// every address under /api to it, with the URL as sent), and the local API plugin (vite-plugins/api.ts) answers through
// the same table ([API](../docs/api.md)). One function means one instance for all routes: one warm instance in
// production, and one memory store on a preview ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)).
import { fail } from './http.ts';
import { createFish, listFish } from './routes/fish.ts';
import { formToken } from './routes/form-token.ts';
import { health } from './routes/health.ts';
import { me } from './routes/me.ts';
import { report } from './routes/report.ts';
import type { Route } from './serve.ts';
import { serve } from './serve.ts';
import type { SettingsResult } from './settings.ts';
import { settings } from './settings.ts';

/** A route's answer to a method, with the settings of where it runs. */
type Handler = (request: Request, read: () => SettingsResult) => Promise<Response>;

const run =
    (route: Route): Handler =>
    (request, read) =>
        serve(request, route, read);

/** Each address of docs/api.md and its methods (tests/api.test.ts checks both tables agree). */
export const ROUTES: ReadonlyMap<string, Readonly<Record<string, Handler>>> = new Map<
    string,
    Readonly<Record<string, Handler>>
>([
    ['/api/fish', { GET: run(listFish), POST: run(createFish) }],
    ['/api/me', { GET: run(me) }],
    ['/api/report', { POST: run(report) }],
    ['/api/form-token', { GET: run(formToken) }],
    // Health runs without the count per network: the uptime check reads it, and the edge answers it most of the time
    ['/api/health', { GET: (request, read) => health(request, read()) }]
]);

/** The answer of the route at the request's address: 404 for an address no route has (`/api/fish/`, `/api/a/b` neither),
 * 405 with the methods it takes for a method the route does not. */
export function answer(request: Request, read: () => SettingsResult = settings): Promise<Response> {
    const handlers = ROUTES.get(new URL(request.url).pathname);
    if (!handlers) return Promise.resolve(fail({ error: 'not-found' }));
    // Own keys only: a method named like an object's property (`constructor`) is no route's
    const handler = Object.hasOwn(handlers, request.method) ? handlers[request.method] : undefined;
    if (!handler) {
        return Promise.resolve(
            new Response(null, { status: 405, headers: { Allow: Object.keys(handlers).join(', ') } })
        );
    }
    return handler(request, read);
}
