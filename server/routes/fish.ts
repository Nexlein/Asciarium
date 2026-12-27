// GET /api/fish, the latest fish, GET /api/fish/{number}, one by its number, and POST /api/fish, a new one
// ([API](../../docs/api.md)). The checks that need no Redis come first, in the order of
// [ADR 0007](../../docs/adr/0007-no-captcha.md): a refused fish costs no command.
import { randomUUID } from 'node:crypto';
import type { Created, FishList, FoundFish } from '../../shared/api.ts';
import { FOUND_PATH, LIST_SIZE, TOKEN_MAX_AGE_MS } from '../../shared/api.ts';
import { readParts } from '../../shared/fish.ts';
import { readFishNumber } from '../../shared/fish-number.ts';
import type { Fish } from '../../shared/fish.ts';
import { checkName } from '../../shared/name.ts';
import { isOwners, OWNER_NUMBER } from '../../shared/owner.ts';
import { readCookie, setCookie } from '../cookie.ts';
import { checkToken } from '../form-token.ts';
import { fail, json, readWrite, refuseUncached } from '../http.ts';
import { limitFish } from '../limits.ts';
import { ownersLink, sentLinks } from '../links.ts';
import { clientNetworks } from '../network.ts';
import { LIST_CACHE, MISSING_CACHE, OWNERS_KEPT_MS, OWNERS_RETRY_MS } from '../rules.ts';
import type { Route } from '../serve.ts';
import type { Settings } from '../settings.ts';
import { StoreUnavailable } from '../store/store.ts';
import { isRefusedName } from '../words.ts';

/** The latest fish, and the owner's after them once newer ones fill the list: it swims for everyone, however many come
 * ([ADR 0068](../../docs/adr/0068-the-owner-s-fish.md)). The route keeps it between two lists, in this instance. */
export function listFish(): Route {
    let owners: Fish | undefined;
    let keptUntil = 0;
    return async (request, settings, now) => {
        const refused = refuseUncached(request);
        if (refused) return refused;
        const fish = await settings.store.list(LIST_SIZE);
        // A list with room left holds every fish that swims
        if (fish.length === LIST_SIZE && !fish.some(isOwners)) {
            if (now >= keptUntil) {
                try {
                    owners = await settings.store.numbered(OWNER_NUMBER);
                    keptUntil = now + OWNERS_KEPT_MS;
                } catch (error) {
                    // The list is in: it goes out with that fish as last read, and the lists of the next minute too,
                    // without a second wait on the store
                    keptUntil = now + OWNERS_RETRY_MS;
                    if (!(error instanceof StoreUnavailable)) throw error;
                }
            }
            // Kept as #0, it may swim in the list under another number since the owner swapped it
            if (owners && !fish.some(({ id }) => id === owners?.id)) fish.push(owners);
        }
        return json({ fish } satisfies FishList, 200, { 'Cache-Control': LIST_CACHE });
    };
}

/** The swimming fish a page's address names by its number (`/fish/42`). A hidden, removed or unknown fish is not found,
 * all three alike: nothing tells a hidden fish from one never made. Only a number as an address writes it costs a
 * store call, and the edge keeps either answer apart for each number. */
export async function findFish(request: Request, settings: Settings): Promise<Response> {
    const refused = refuseUncached(request);
    if (refused) return refused;
    const number = readFishNumber(new URL(request.url).pathname.slice(FOUND_PATH.length));
    if (number === undefined) return fail({ error: 'not-found' });
    const fish = await settings.store.numbered(number);
    if (!fish) return fail({ error: 'not-found' }, { 'Cache-Control': MISSING_CACHE });
    return json({ fish } satisfies FoundFish, 200, { 'Cache-Control': LIST_CACHE });
}

export async function createFish(request: Request, settings: Settings, now: number): Promise<Response> {
    const body = await readWrite(request, settings.origins);
    if (body instanceof Response) return body;
    if (body.website !== '') return fail({ error: 'bad-request' });
    const nonce = checkToken(body.token, settings.formKey, now);
    if (nonce === undefined) return fail({ error: 'bad-token' });
    if (typeof body.name !== 'string') return fail({ error: 'bad-request' });
    const name = checkName(body.name);
    if (!name.ok) return fail({ error: 'bad-name', reason: name.error });
    if (isRefusedName(name.name)) return fail({ error: 'bad-name', reason: 'refused' });
    const parts = readParts(body);
    if (!parts) return fail({ error: 'bad-request' });
    const links = body.links === undefined ? {} : sentLinks(body.links);
    if (links instanceof Response) return links;
    // His fish is made already; made again after a lost database, it takes his links once it swims (me.ts)
    const his = ownersLink(links);
    if (his) return fail({ error: 'bad-link', kind: his, reason: 'refused' });

    // Redis from here on. A cookie whose fish the store no longer holds makes no difference: a new fish replaces it
    const { store } = settings;
    const mine = readCookie(request.headers.get('cookie'), settings.cookie);
    const state = mine ? await store.find(mine.id) : undefined;
    if (state?.status === 'removed') return fail({ error: 'fish-removed' });
    if (state) return fail({ error: 'has-fish', fish: state.fish, status: state.status });
    // The token before the limits: a replayed one never counts on a limit, and one refused by a limit is spent
    if (!(await store.spendNonce(nonce, TOKEN_MAX_AGE_MS / 1000))) return fail({ error: 'bad-token' });
    const limited = await limitFish(store, settings.ipKey, clientNetworks(request), now);
    if (limited) return limited;
    // The id comes first: Redis may make the fish and its answer be lost on the way back, so the 503 gives the cookie
    // too. The browser's next try then gets that fish (has-fish), or makes one when none was made
    const id = randomUUID();
    const cookie = { 'Set-Cookie': setCookie(id, settings.cookie) };
    try {
        const createdAt = new Date(now).toISOString();
        const fish = await store.create({ id, name: name.name, ...parts, createdAt, links });
        return json({ fish } satisfies Created, 201, cookie);
    } catch (error) {
        if (!(error instanceof StoreUnavailable)) throw error;
        console.error(error);
        return fail({ error: 'unavailable' }, cookie);
    }
}
