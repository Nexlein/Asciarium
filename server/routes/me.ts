// GET /api/me: the visitor's own fish, found by the cookie, whose signature is checked before any Redis call
// ([API](../../docs/api.md#coming-back)). Each visit renews the cookie, signed with the current key. PATCH /api/me
// changes its links ([API](../../docs/api.md#changing-your-links)).
import type { Me } from '../../shared/api.ts';
import { isOwners } from '../../shared/owner.ts';
import { readCookie, setCookie } from '../cookie.ts';
import { fail, json, PRIVATE, readWrite } from '../http.ts';
import { limitLinks } from '../limits.ts';
import { ownersLink, sentLinks } from '../links.ts';
import { clientNetworks } from '../network.ts';
import type { Settings } from '../settings.ts';

export async function me(request: Request, settings: Settings): Promise<Response> {
    const mine = readCookie(request.headers.get('cookie'), settings.cookie);
    const state = mine ? await settings.store.find(mine.id) : undefined;
    if (!mine || !state) return json({ status: 'none' } satisfies Me, 200, PRIVATE);
    const body: Me = state.status === 'removed' ? { status: 'removed' } : { status: state.status, fish: state.fish };
    return json(body, 200, { ...PRIVATE, 'Set-Cookie': setCookie(mine.id, settings.cookie) });
}

/** The visitor's own fish takes the links sent in place of its own, while it swims: the same first checks as the other
 * writes, then the cookie, the day's count of changes, and the change. Only the links change: the name and the fish
 * stay as made ([ADR 0033](../../docs/adr/0033-links-on-a-fish.md)). */
export async function changeLinks(request: Request, settings: Settings, now: number): Promise<Response> {
    const body = await readWrite(request, settings.origins);
    if (body instanceof Response) return body;
    const links = sentLinks(body.links);
    if (links instanceof Response) return links;
    const mine = readCookie(request.headers.get('cookie'), settings.cookie);
    if (!mine) return fail({ error: 'no-fish' });

    const { store } = settings;
    const state = await store.find(mine.id);
    if (state?.status !== 'swimming') return fail({ error: 'no-fish' });
    const his = isOwners(state.fish) ? undefined : ownersLink(links);
    if (his) return fail({ error: 'bad-link', kind: his, reason: 'refused' });
    // Locked by the owner: refused before the day's count, which a change refused anyway would spend
    if (state.unlinked) return fail({ error: 'links-locked' });
    const limited = await limitLinks(store, settings.ipKey, clientNetworks(request), mine.id, now);
    if (limited) return limited;
    const fish = await store.setLinks(state.fish, links);
    if (fish === 'gone') return fail({ error: 'no-fish' });
    if (fish === 'locked') return fail({ error: 'links-locked' });
    // Renumbered or renamed by the owner since it was read, a moment ago: a new try reads it again
    if (fish === 'changed') return fail({ error: 'unavailable' });
    return json({ status: 'swimming', fish } satisfies Me, 200, PRIVATE);
}
