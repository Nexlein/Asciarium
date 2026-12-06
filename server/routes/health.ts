// GET /api/health, for the uptime check (.github/workflows/uptime.yml): whether the settings hold and the store answers,
// and whether something waits for the owner ([API](../../docs/api.md#health)). Never the error shape, but for a query
// string or an `Authorization` header, refused so the edge cache holds.
import type { Health } from '../../shared/api.ts';
import { json, refuseUncached } from '../http.ts';
import { HEALTH_CACHE } from '../rules.ts';
import type { SettingsResult } from '../settings.ts';
import { logProblems } from '../settings.ts';

export async function health(request: Request, result: SettingsResult): Promise<Response> {
    const refused = refuseUncached(request);
    if (refused) return refused;
    if (!result.ok) {
        logProblems(result.problems);
        return json({ status: 'misconfigured' } satisfies Health, 500);
    }
    try {
        const waiting = await result.settings.store.needsOwner();
        return json({ status: waiting ? 'moderation' : 'ok' } satisfies Health, 200, { 'Cache-Control': HEALTH_CACHE });
    } catch (error) {
        console.error(error);
        return json({ status: 'unavailable' } satisfies Health, 503);
    }
}
