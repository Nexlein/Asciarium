// Runs a route of `api/` with the settings of this function instance, after its own count of the client's network
// (instance-limit.ts), and turns what breaks into the API's errors: a production setting missing is 500 (its name in the
// logs, never its value), a store that does not answer 503, anything else 500 ([API](../docs/api.md#errors)).
import { fail } from './http.ts';
import { InstanceLimit } from './instance-limit.ts';
import { clientNetworks } from './network.ts';
import type { Settings, SettingsResult } from './settings.ts';
import { settings } from './settings.ts';
import { StoreUnavailable } from './store/store.ts';

/** A route: the request, the settings it runs with, and the moment it is judged at. */
export type Route = (request: Request, current: Settings, now: number) => Response | Promise<Response>;

/** This function instance's count of requests per network. */
const INSTANCE = new InstanceLimit();

export async function serve(
    request: Request,
    route: Route,
    read: () => SettingsResult = settings,
    limit: InstanceLimit = INSTANCE
): Promise<Response> {
    const result = read();
    if (!result.ok) {
        console.error(`Asciarium settings: ${result.problems.join('; ')}`);
        return fail({ error: 'server-error' });
    }
    const now = Date.now();
    const refused = limit.admit(clientNetworks(request), result.settings.ipKey, now);
    if (refused) return refused;
    try {
        return await route(request, result.settings, now);
    } catch (error) {
        console.error(error);
        return fail({ error: error instanceof StoreUnavailable ? 'unavailable' : 'server-error' });
    }
}
