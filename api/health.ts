// GET /api/health: answers while the functions run, for the uptime check (.github/workflows/uptime.yml).
export function GET(): Response {
    return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
}
