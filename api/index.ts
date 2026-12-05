// Every route of docs/api.md, as one Vercel Function: vercel.json rewrites every address under /api here, so the
// routes share one instance: production keeps one warm, and a preview one memory store
// ([ADR 0011](../docs/adr/0011-environments-and-local-api.md)). The table: server/router.ts. Every method comes in, so
// the router answers 405 with `Allow` itself, as the local API does.
import { answer } from '../server/router.ts';

export function GET(request: Request): Promise<Response> {
    return answer(request);
}

export function POST(request: Request): Promise<Response> {
    return answer(request);
}

export function PUT(request: Request): Promise<Response> {
    return answer(request);
}

export function PATCH(request: Request): Promise<Response> {
    return answer(request);
}

export function DELETE(request: Request): Promise<Response> {
    return answer(request);
}

export function HEAD(request: Request): Promise<Response> {
    return answer(request);
}

export function OPTIONS(request: Request): Promise<Response> {
    return answer(request);
}
