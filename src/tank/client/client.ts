// The tank's questions to the API (docs/api.md): the latest fish from `GET /api/fish`, the visitor's own from
// `GET /api/me` and the fish a link names from `GET /api/fish/{number}`, asked together, a fish reported with
// `POST /api/report`, a new fish sent with `POST /api/fish` and its form token, and the visitor's links changed with
// `PATCH /api/me`. The answers are read as untrusted: a fish whose shape is off is left out, never drawn.
import {
    ERRORS,
    FOUND_PATH,
    LINKS_STORE_CALLS,
    MAKE_STORE_CALLS,
    REPORT_STORE_CALLS,
    STORE_WAIT_MS,
    TOKEN_MAX_AGE_MS,
    TOKEN_MIN_AGE_MS,
    readFishList,
    readFoundFish,
    readMe
} from '../../../shared/api.ts';
import type {
    LinkRefusal,
    LinksChange,
    Me,
    NameRefusal,
    NewFish,
    OwnFish,
    Report,
    SentLinks
} from '../../../shared/api.ts';
import { readFish } from '../../../shared/fish.ts';
import type { Fish } from '../../../shared/fish.ts';
import { fieldsOf, isOneOf } from '../../../shared/json.ts';
import { LINK_ERRORS, LINK_KINDS } from '../../../shared/links.ts';
import { searchPath } from '../../../shared/search.ts';
import type { Search } from '../../../shared/search.ts';
import type { LinkKind } from '../../../shared/links.ts';
import { NAME_ERRORS } from '../../../shared/name.ts';
import { MINUTE_MS } from '../../../shared/time.ts';

/** How long the page waits for an answer from the API before it takes the request as failed, in milliseconds: a list
 * that never comes would leave the tank empty and silent. */
const API_WAIT = 10_000;

/** How long the page waits for a new fish: the server may wait `STORE_WAIT_MS` on each of its `MAKE_STORE_CALLS` store
 * calls, and make the fish in the last. An answer given up on sooner could lose a made fish's cookie. */
const MAKE_WAIT = API_WAIT + MAKE_STORE_CALLS * STORE_WAIT_MS;

/** How long the page waits for a report: the server may wait `STORE_WAIT_MS` on each of its `REPORT_STORE_CALLS`
 * store calls, and take the report in the last. */
const REPORT_WAIT = API_WAIT + REPORT_STORE_CALLS * STORE_WAIT_MS;
/** How long the page waits for its links to change: as for a report, over `LINKS_STORE_CALLS` store calls. */
const LINKS_WAIT = API_WAIT + LINKS_STORE_CALLS * STORE_WAIT_MS;

/** How long the fish wait for the answers beside the list, the visitor's own fish and the linked one while the list
 * holds it, in milliseconds, counted from the first request, unless the list or the page is slower: past it they come
 * without them (loadFish). Both may read the store, which may be slow, while the edge serves the list. */
export const EXTRA_WAIT = 1_500;

/** What `after` gives once its wait is over. */
const LATE = 'late';
const after = (wait: number) => new Promise<typeof LATE>((done) => setTimeout(() => done(LATE), wait));

export interface Catch {
    /** The latest fish, the highest number first. */
    pool: Fish[];
    /** The visitor's own fish as the API sees it: none, swimming, hidden by reports, or removed; undefined when its
     * answer cannot be had, or is late. */
    me: Me | undefined;
    /** The visitor's own fish, when its answer is later than the fish (`EXTRA_WAIT`): the same request, still on its
     * way; undefined when it cannot be had. */
    meLater?: Promise<Me | undefined>;
    /** The fish the page's link names (share/fish-link.ts): that fish, `missing` when none swims with its number
     * (hidden, removed or never made); undefined when the page asks for none, or its answer cannot be had or is
     * late. */
    linked?: Fish | 'missing' | undefined;
}

/** What became of a report: taken; too many from this network today; the fish swims no more; the visitor's own fish
 * swims no more, so they may not report; or no answer to read. */
export type ReportResult = 'reported' | 'too-many' | 'gone' | 'no-fish' | 'failed';

/** An answer that is not a success, with its status. */
class Refused extends Error {
    readonly status: number;
    constructor(path: string, status: number) {
        super(`${path}: ${status}`);
        this.status = status;
    }
}

async function getJson(path: string): Promise<unknown> {
    const response = await fetch(path, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(API_WAIT)
    });
    if (!response.ok) throw new Refused(path, response.status);
    return response.json();
}

/** Sends this body as JSON with this method, and gives up after `wait` milliseconds; `keepalive`, it goes on though the
 * visitor leaves the page. */
function sendJson(
    method: 'POST' | 'PATCH',
    path: string,
    body: unknown,
    wait: number,
    keepalive = false
): Promise<Response> {
    return fetch(path, {
        method,
        keepalive,
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(wait)
    });
}

/** The visitor's own fish, as the API sees it now; undefined when the answer cannot be had, never "none": a browser
 * with a fish would be offered another. */
export async function loadMe(): Promise<Me | undefined> {
    return readMe(await getJson('/api/me').catch(() => undefined));
}

/** The swimming fish with this number, `missing` when none swims with it; undefined when the answer cannot be had. */
async function loadNumbered(number: number): Promise<Fish | 'missing' | undefined> {
    try {
        return readFoundFish(await getJson(`${FOUND_PATH}${number}`));
    } catch (error) {
        return error instanceof Refused && error.status === 404 ? 'missing' : undefined;
    }
}

/** The latest fish, the highest number first, and how many the API sent. Rejects when the list cannot be had. */
async function readLatest(): Promise<{ pool: Fish[]; sent: number }> {
    const answer = await getJson('/api/fish');
    const pool = readFishList(answer);
    const sent = fieldsOf(answer)?.fish;
    if (!pool || !Array.isArray(sent)) throw new Error('/api/fish: not a list');
    return { pool, sent: sent.length };
}

const loadList = async () => (await readLatest()).pool;

/** The list asked again during the visit (news.ts). Rejects too when it holds a fish this page cannot read: made on a
 * site newer than the page, whose fish then swim on as they are, since that list would seem to miss some. */
export async function loadNews(): Promise<Fish[]> {
    const { pool, sent } = await readLatest();
    if (pool.length < sent) throw new Error('/api/fish: not a list read whole');
    return pool;
}

/** The fish to show, and the one numbered `linked` if a link names it, once the page is `ready` to cast them too.
 * Rejects when the list cannot be had; without "my fish" or the linked one, the tank swims all the same. "My fish" is
 * waited for `EXTRA_WAIT` at most, or until the list and the page are in, and late comes after (`meLater`). So is the
 * linked one while the list holds it, the list's copy then taken; older than the list, only its answer brings it, so
 * it is waited for as long as that takes. */
export async function loadFish(linked?: number, ready?: Promise<unknown>): Promise<Catch> {
    const asking = loadMe();
    const numbering = linked === undefined ? undefined : loadNumbered(linked);
    const waited = after(EXTRA_WAIT);
    const [pool] = await Promise.all([loadList(), ready]);
    // Answers in by now win, however late the list or the page: each comes first in its race
    const [me, found] = await Promise.all([Promise.race([asking, waited]), Promise.race([numbering, waited])]);
    // Late, the linked fish comes from the list if the list holds it; else its answer is waited for
    const answer = found !== LATE ? found : pool.some((fish) => fish.number === linked) ? undefined : await numbering;
    return me === LATE ? { pool, me: undefined, meLater: asking, linked: answer } : { pool, me, linked: answer };
}

/** What a search by link found: the swimming fish with that link, the latest first; `too-many` past the network's
 * searches of the day; `failed` when the answer cannot be had. */
export type Found = Fish[] | 'too-many' | 'failed';

/** The swimming fish with this link (docs/adr/0043-search-by-link.md). Never rejects. */
export async function searchLink(search: Search): Promise<Found> {
    try {
        return readFishList(await getJson(searchPath(search))) ?? 'failed';
    } catch (error) {
        return error instanceof Refused && error.status === 429 ? 'too-many' : 'failed';
    }
}

/** Reports this fish, as a visitor whose own fish swims. Never rejects: a request that fails, or takes too long, is
 * "failed". */
export async function sendReport(id: string): Promise<ReportResult> {
    try {
        const response = await sendJson('POST', '/api/report', { id } satisfies Report, REPORT_WAIT);
        if (response.status === 204) return 'reported';
        if (response.status === 429) return 'too-many';
        if (response.status === 404) return 'gone';
        if (response.status !== 403) return 'failed';
        // A 403 also answers a page from another origin: only "no-fish" says the visitor's fish swims no more
        const answer: unknown = await response.json();
        return fieldsOf(answer)?.error === 'no-fish' ? 'no-fish' : 'failed';
    } catch {
        return 'failed';
    }
}

/** A new fish as the maker gives it: its parts, its name as typed, and the honeypot's value. The token is the
 * sender's. */
export type Draft = Omit<NewFish, 'token'>;

// The refusals the visitor is told of as they are, and every error the page acts on: any other answer is "failed"
const TOLD_REFUSALS = ['fish-removed', 'too-many', 'tank-full'] as const;
const HANDLED_ERRORS = ['bad-name', 'bad-link', 'bad-token', 'has-fish', ...TOLD_REFUSALS] as const;

/** A link refused, as an error answer says it: its kind and why, or undefined when the answer names no kind. A reason
 * the page does not know reads "refused". */
function refusedLink(answer: Record<string, unknown> | undefined): { kind: LinkKind; reason: LinkRefusal } | undefined {
    const kind = answer?.kind;
    if (!isOneOf(LINK_KINDS, kind)) return undefined;
    return { kind, reason: isOneOf(LINK_ERRORS, answer?.reason) ? answer.reason : 'refused' };
}

/** What became of a new fish: made, as the API keeps it; its name or a link refused, and why ("refused": a word the
 * server keeps to itself); this browser has a fish already, which the answer names, or had one the owner removed; too
 * many new fish from this network, or the tank full for the day; or no answer to read. */
export type MakeOutcome =
    | { outcome: 'made'; fish: Fish }
    | { outcome: 'bad-name'; reason: NameRefusal }
    | { outcome: 'bad-link'; kind: LinkKind; reason: LinkRefusal }
    | { outcome: 'has-fish'; mine: OwnFish }
    | { outcome: (typeof TOLD_REFUSALS)[number] | 'failed' };

const FAILED = { outcome: 'failed' } as const satisfies MakeOutcome;
const TOO_MANY = { outcome: 'too-many' } as const satisfies MakeOutcome;
const TANK_FULL = { outcome: 'tank-full' } as const satisfies MakeOutcome;

/** Sends a new fish once, with this token. "bad-token" when the server refused the token: spent, too fresh, too
 * old. */
async function postFish(fish: NewFish): Promise<MakeOutcome | 'bad-token'> {
    try {
        // Left before the answer (the other language's page), the browser still takes the cookie: the fish stays theirs
        const response = await sendJson('POST', '/api/fish', fish, MAKE_WAIT, true);
        const answer = fieldsOf(await response.json().catch(() => undefined));
        if (response.status === 201) {
            const made = readFish(answer?.fish);
            return made ? { outcome: 'made', fish: made } : FAILED;
        }
        // An error counts only with its own status: a proxy or a page from another origin answers too
        const error = answer?.error;
        // A 403 without the API's error is the firewall's: the owner pauses new fish there against a wave of spam
        // (docs/operations.md), and the visitor learns the tank takes none, rather than to try again
        if (response.status === 403 && typeof error !== 'string') return TANK_FULL;
        if (!isOneOf(HANDLED_ERRORS, error) || ERRORS[error] !== response.status) return FAILED;
        if (error === 'bad-token') return error;
        if (error === 'has-fish') {
            const mine = readMe(answer);
            return mine && 'fish' in mine ? { outcome: error, mine } : FAILED;
        }
        if (error === 'bad-link') {
            const link = refusedLink(answer);
            return link ? { outcome: error, ...link } : FAILED;
        }
        if (error !== 'bad-name') return { outcome: error };
        const reason = answer?.reason;
        return { outcome: 'bad-name', reason: isOneOf(NAME_ERRORS, reason) ? reason : 'refused' };
    } catch {
        return FAILED;
    }
}

/** How long the page sends with a form token after it came: 5 minutes under the server's `TOKEN_MAX_AGE_MS`, which
 * counts from before the trip. A computer asleep may stop the page's clock: the server then refuses the token, and the
 * page asks again. */
export const TOKEN_KEEP_MS = TOKEN_MAX_AGE_MS - 5 * MINUTE_MS;

/** What the maker sends with: a form token asked ahead, and the fish sent once it may be. */
export interface FishSender {
    /** Asks for a form token ahead, as the maker opens: its 3 seconds run while the visitor chooses. Nothing when one
     * fresh enough is kept, or on its way. */
    prepare(): void;
    /** Sends the new fish, once its token is old enough: the visitor never sees the wait. A refused token is the
     * page's business: a new one is asked, and the fish sent once more. Never rejects. */
    send(draft: Draft): Promise<MakeOutcome>;
}

/** The maker's link to the API: one form token at a time, timed on the page's clock from when it came, never read. */
export function createFishSender(): FishSender {
    // The token kept, and when it came, on the page's clock
    let kept: { value: string; came: number } | undefined;
    // A token, or what stopped it: too many requests from this network (the API's first guard, as for a fish), or no
    // answer to read
    let asking: Promise<NonNullable<typeof kept> | MakeOutcome> | undefined;
    const fresh = () => (kept && performance.now() - kept.came <= TOKEN_KEEP_MS ? kept : undefined);
    const ask = () =>
        (asking ??= getJson('/api/form-token')
            .then((answer) => {
                const value = fieldsOf(answer)?.token;
                return typeof value === 'string' ? { value, came: performance.now() } : FAILED;
            })
            .catch((error: unknown) => (error instanceof Refused && error.status === 429 ? TOO_MANY : FAILED))
            .then((token) => {
                asking = undefined;
                kept = 'outcome' in token ? undefined : token;
                return token;
            }));
    // A token old enough to send, or what stopped it
    const take = async () => {
        const token = fresh() ?? (await ask());
        if ('outcome' in token) return token;
        const wait = token.came + TOKEN_MIN_AGE_MS - performance.now();
        if (wait > 0) await new Promise((done) => setTimeout(done, wait));
        return token.value;
    };
    // The server checks the name and the links before it spends the token (server/routes/fish.ts): a refused one keeps
    // it for the next try. Any other answer drops it: spent, or not worth keeping (the form refused, or a fish there
    // already)
    const sendOnce = async (draft: Draft) => {
        const token = await take();
        if (typeof token !== 'string') return token;
        const answer = await postFish({ ...draft, token });
        if (answer === 'bad-token' || (answer.outcome !== 'bad-name' && answer.outcome !== 'bad-link'))
            kept = undefined;
        return answer;
    };
    return {
        prepare() {
            if (!fresh()) void ask();
        },
        async send(draft) {
            const answer = await sendOnce(draft);
            const again = answer === 'bad-token' ? await sendOnce(draft) : answer;
            return again === 'bad-token' ? FAILED : again;
        }
    };
}

// Every error the links' pane acts on: any other answer is "failed"
const LINKS_ERRORS = ['bad-link', 'no-fish', 'too-many', 'links-locked'] as const;

/** What became of the links sent: saved, the fish as the API now keeps it; a link refused, and why; the visitor's
 * fish swims no more; too many changes today; or no answer to read. */
export type LinksOutcome =
    | { outcome: 'saved'; fish: Fish }
    | { outcome: 'bad-link'; kind: LinkKind; reason: LinkRefusal }
    | { outcome: 'no-fish' | 'too-many' | 'links-locked' | 'failed' };

/** Gives the visitor's own fish these links in place of its own. Never rejects: a request that fails, or takes too
 * long, is "failed". */
export async function saveLinks(links: SentLinks): Promise<LinksOutcome> {
    try {
        const response = await sendJson('PATCH', '/api/me', { links } satisfies LinksChange, LINKS_WAIT);
        const answer = fieldsOf(await response.json());
        if (response.status === 200) {
            const me = readMe(answer);
            return me?.status === 'swimming' ? { outcome: 'saved', fish: me.fish } : FAILED;
        }
        // An error counts only with its own status: a proxy or a page from another origin answers too
        const error = answer?.error;
        if (!isOneOf(LINKS_ERRORS, error) || ERRORS[error] !== response.status) return FAILED;
        if (error !== 'bad-link') return { outcome: error };
        const link = refusedLink(answer);
        return link ? { outcome: error, ...link } : FAILED;
    } catch {
        return FAILED;
    }
}
