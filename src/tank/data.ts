// The tank's questions to the API (docs/api.md): the latest fish from `GET /api/fish` and the visitor's own from
// `GET /api/me`, asked together, and a fish reported with `POST /api/report`. The answers are read as untrusted: a fish
// whose shape is off is left out, never drawn.
import { readFishList, readMe } from '../../shared/api.ts';
import type { Me, Report } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Own } from './cast.ts';

/** How long the page waits for an answer from the API before it takes the request as failed, in milliseconds: a list
 * that never comes would leave the tank empty and silent. */
const API_WAIT = 10_000;

export interface Catch {
    /** The latest fish, the highest number first. */
    pool: Fish[];
    /** The visitor's own fish while it swims, or while reports hide it and only its maker sees it. */
    own: Own | undefined;
    /** Where the visitor's own fish stands: none, swimming, hidden or removed. */
    status: Me['status'];
}

/** What became of a report: taken; too many from this network today; the fish swims no more; the visitor's own fish
 * swims no more, so they may not report; or no answer to read. */
export type ReportOutcome = 'reported' | 'too-many' | 'gone' | 'no-fish' | 'failed';

async function getJson(path: string): Promise<unknown> {
    const response = await fetch(path, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(API_WAIT)
    });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
}

/** The visitor's own fish, as the API sees it now. None when the answer cannot be had: the tank swims all the same. */
export async function loadMe(): Promise<Me> {
    const me = await getJson('/api/me').catch(() => undefined);
    return readMe(me) ?? { status: 'none' };
}

/** The fish to show. Rejects when the list cannot be had; without "my fish", the tank swims all the same. */
export async function loadFish(): Promise<Catch> {
    const [list, me] = await Promise.all([getJson('/api/fish'), loadMe()]);
    const pool = readFishList(list);
    if (!pool) throw new Error('/api/fish: not a list');
    // A hidden fish still shows to its maker
    const own =
        me.status === 'swimming' || me.status === 'hidden'
            ? { fish: me.fish, hidden: me.status === 'hidden' }
            : undefined;
    return { pool, own, status: me.status };
}

/** Reports this fish, as a visitor whose own fish swims. Never rejects: a request that fails, or takes too long, is
 * "failed". */
export async function sendReport(id: string): Promise<ReportOutcome> {
    const body: Report = { id };
    try {
        const response = await fetch('/api/report', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(API_WAIT)
        });
        if (response.status === 204) return 'reported';
        if (response.status === 429) return 'too-many';
        if (response.status === 404) return 'gone';
        if (response.status !== 403) return 'failed';
        // A 403 also answers a page from another origin: only "no-fish" says the visitor's fish swims no more
        const answer: unknown = await response.json();
        return typeof answer === 'object' && answer !== null && 'error' in answer && answer.error === 'no-fish'
            ? 'no-fish'
            : 'failed';
    } catch {
        return 'failed';
    }
}
