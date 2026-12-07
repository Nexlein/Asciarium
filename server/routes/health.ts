// GET /api/health, for the uptime check (.github/workflows/uptime.yml): whether the settings hold and the store answers,
// and whether something waits for the owner ([API](../../docs/api.md#health)). Never the error shape, but for a request
// that would get past the edge cache (refuseUncached), or one past its network's count, like every route.
import type { Health } from '../../shared/api.ts';
import { json, refuseUncached } from '../http.ts';
import { HEALTH_CACHE } from '../rules.ts';
import type { Settings } from '../settings.ts';

/** What health answers when a production setting is missing (serve logs its name). */
export function misconfigured(): Response {
    return json({ status: 'misconfigured' } satisfies Health, 500);
}

export async function health(request: Request, settings: Settings): Promise<Response> {
    const refused = refuseUncached(request);
    if (refused) return refused;
    try {
        const waiting = await settings.store.needsOwner();
        return json({ status: waiting ? 'moderation' : 'ok' } satisfies Health, 200, { 'Cache-Control': HEALTH_CACHE });
    } catch (error) {
        console.error(error);
        return json({ status: 'unavailable' } satisfies Health, 503);
    }
}
