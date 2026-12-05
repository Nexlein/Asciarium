// GET /api/me: the visitor's own fish (docs/api.md).
import { me } from '../server/routes/me.ts';
import { serve } from '../server/serve.ts';

export function GET(request: Request): Promise<Response> {
    return serve(request, me);
}
