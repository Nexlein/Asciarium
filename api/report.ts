// POST /api/report: report a fish (docs/api.md).
import { report } from '../server/routes/report.ts';
import { serve } from '../server/serve.ts';

export function POST(request: Request): Promise<Response> {
    return serve(request, report);
}
