// GET /api/me: the visitor's own fish, found by the cookie, whose signature is checked before any Redis call
// ([API](../../docs/api.md#coming-back)). Each visit renews the cookie, signed with the current key.
import type { Me } from '../../shared/api.ts';
import { readCookie, setCookie } from '../cookie.ts';
import { json, PRIVATE } from '../http.ts';
import type { Settings } from '../settings.ts';

export async function me(request: Request, settings: Settings): Promise<Response> {
    const mine = readCookie(request.headers.get('cookie'), settings.cookie);
    const state = mine ? await settings.store.find(mine.id) : undefined;
    if (!mine || !state) return json({ status: 'none' } satisfies Me, 200, PRIVATE);
    const body: Me = state.status === 'removed' ? { status: 'removed' } : { status: state.status, fish: state.fish };
    return json(body, 200, { ...PRIVATE, 'Set-Cookie': setCookie(mine.id, settings.cookie) });
}
