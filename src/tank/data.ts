// The fish the tank shows (docs/api.md): the latest from `GET /api/fish`, and the visitor's own from `GET /api/me`,
// asked together. The answers are read as untrusted: a fish whose shape is off is left out, never drawn.
import { readFishList, readMe } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';

export interface Catch {
    /** The latest fish, the highest number first. */
    pool: Fish[];
    /** The visitor's own fish while it swims, or while it is hidden and only its maker sees it. */
    own: Fish | undefined;
}

async function getJson(path: string): Promise<unknown> {
    const response = await fetch(path, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
}

/** The fish to show. Rejects when the list cannot be had; without "my fish", the tank swims all the same. */
export async function loadFish(): Promise<Catch> {
    const [list, me] = await Promise.all([getJson('/api/fish'), getJson('/api/me').catch(() => undefined)]);
    const pool = readFishList(list);
    if (!pool) throw new Error('/api/fish: not a list');
    const mine = readMe(me);
    // A hidden fish still shows to its maker
    return { pool, own: mine?.status === 'swimming' || mine?.status === 'hidden' ? mine.fish : undefined };
}
