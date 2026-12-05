// Every route of docs/api.md, as one Vercel Function: the routes share its instance, so production keeps one warm and
// a preview one memory store ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)). The table: server/router.ts.
import { answer } from '../server/router.ts';

export function GET(request: Request): Promise<Response> {
    return answer(request);
}

export function POST(request: Request): Promise<Response> {
    return answer(request);
}
