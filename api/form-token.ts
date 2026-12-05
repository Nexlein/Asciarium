// GET /api/form-token: a token for the fish form (docs/api.md).
import { formToken } from '../server/routes/form-token.ts';
import { serve } from '../server/serve.ts';

export function GET(request: Request): Promise<Response> {
    return serve(request, formToken);
}
