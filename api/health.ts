// GET /api/health: the settings and the store, for the uptime check (docs/api.md).
import { health } from '../server/routes/health.ts';
import { settings } from '../server/settings.ts';

export function GET(request: Request): Promise<Response> {
    return health(request, settings());
}
