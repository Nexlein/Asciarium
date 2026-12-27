// Runs a route of the API (router.ts) with the settings of this function instance, once the store has forgotten what it
// kept past its window and the instance has counted the client's network (instance-limit.ts), and turns what breaks
// into the API's errors: a production setting missing is 500 (its name in the logs, never its value; health says it in
// its own shape), a store that does not answer 503, anything else 500 ([API](../docs/api.md#errors)).
import { fail } from './http.ts';
import { InstanceLimit } from './instance-limit.ts';
import { clientNetworks } from './network.ts';
import { SEARCH_LIMITS } from './rules.ts';
import type { Settings, SettingsResult } from './settings.ts';
import { logProblems, settings } from './settings.ts';
import { StoreUnavailable } from './store/store.ts';

/** A route: the request, the settings it runs with, and the moment it is judged at. */
export type Route = (request: Request, current: Settings, now: number) => Response | Promise<Response>;

/** Where a route runs, each with its default: this instance's settings and count, and the API's error for a setting
 * missing. Health answers that in its own shape. */
export interface Context {
    read?: () => SettingsResult;
    limit?: InstanceLimit;
    misconfigured?: () => Response;
}

/** This function instance's count of requests per network. */
const INSTANCE = new InstanceLimit();

/** This function instance's count of searches per network (routes/search.ts). Every request has it forget a past day,
 * whatever the route: the search alone would keep a day's counts until the next search. */
export const SEARCHES = new InstanceLimit(SEARCH_LIMITS);

/** Has what this instance keeps of the networks drop what is past its window: the network hashes the store kept, and
 * the counts of a past UTC day, the request's (`limit`: this instance's, or a test's) and the searches'. Every request
 * to the API runs it first, whatever its route, a 404 or 405 too (router.ts). */
export function forgetPast(current: Settings, now: number, limit: InstanceLimit = INSTANCE): void {
    current.store.forget(now);
    limit.forget(now);
    SEARCHES.forget(now);
}

export async function serve(
    request: Request,
    route: Route,
    { read = settings, limit = INSTANCE, misconfigured = () => fail({ error: 'server-error' }) }: Context = {}
): Promise<Response> {
    const result = read();
    if (!result.ok) {
        logProblems(result.problems);
        return misconfigured();
    }
    const now = Date.now();
    // Whatever becomes of this request, what is past its window goes first
    forgetPast(result.settings, now, limit);
    const refused = limit.admit(clientNetworks(request), result.settings.ipKey, now);
    if (refused) return refused;
    try {
        return await route(request, result.settings, now);
    } catch (error) {
        console.error(error);
        return fail({ error: error instanceof StoreUnavailable ? 'unavailable' : 'server-error' });
    }
}
