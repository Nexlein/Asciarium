// GET /api/search/{kind}/{name}, the swimming fish with a link ([API](../../docs/api.md),
// [ADR 0043](../../docs/adr/0043-search-by-link.md)). Only a search's one address (shared/search.ts) reaches the store,
// once its network may search again in this instance.
import type { FishList } from '../../shared/api.ts';
import { readSearchPath } from '../../shared/search.ts';
import { fail, json, refuseUncached } from '../http.ts';
import { InstanceLimit } from '../instance-limit.ts';
import { clientNetworks } from '../network.ts';
import { MISSING_CACHE, SEARCH_LIMITS, SEARCH_MOST } from '../rules.ts';
import type { Route } from '../serve.ts';

/** The route, counting searches per network in `limit`: this instance's, or smaller numbers in a test. */
export function searchFish(limit = new InstanceLimit(SEARCH_LIMITS)): Route {
    return async (request, settings, now) => {
        const refused = refuseUncached(request);
        if (refused) return refused;
        const search = readSearchPath(new URL(request.url).pathname);
        if (!search) return fail({ error: 'not-found' });
        const full = limit.admit(clientNetworks(request), settings.ipKey, now);
        if (full) return full;
        const fish = await settings.store.search(search, SEARCH_MOST);
        return json({ fish } satisfies FishList, 200, { 'Cache-Control': MISSING_CACHE });
    };
}
