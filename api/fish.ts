// GET /api/fish: the latest fish; POST /api/fish: a new fish (docs/api.md).
import { createFish, listFish } from '../server/routes/fish.ts';
import { serve } from '../server/serve.ts';

export function GET(request: Request): Promise<Response> {
    return serve(request, listFish);
}

export function POST(request: Request): Promise<Response> {
    return serve(request, createFish);
}
