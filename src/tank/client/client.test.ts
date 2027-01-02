import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    LINKS_STORE_CALLS,
    MAKE_STORE_CALLS,
    REPORT_STORE_CALLS,
    STORE_WAIT_MS,
    TOKEN_MIN_AGE_MS
} from '../../../shared/api.ts';
import type { NewFish } from '../../../shared/api.ts';
import {
    EXTRA_WAIT,
    TOKEN_KEEP_MS,
    createFishSender,
    loadFish,
    loadMe,
    loadNews,
    saveLinks,
    searchLink,
    sendReport
} from './client.ts';
import type { Draft, FishSender } from './client.ts';
import { NEMO, numbered } from '../../../tests/fixtures.ts';

type Answer = [number, unknown];

/** A server that answers each path with this status and body (none: no body), or with what the function gives at each
 * request; a body of `Error` makes the request fail. The requests it took, with their options. */
function serve(answers: Record<string, Answer | (() => Answer)>): { path: string; init?: RequestInit }[] {
    const asked: { path: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
        asked.push({ path, init });
        const answer = answers[path];
        const [status, body] = (typeof answer === 'function' ? answer() : answer) ?? [404, { error: 'not-found' }];
        if (body instanceof Error) throw body;
        return new Response(body === undefined ? null : JSON.stringify(body), { status });
    });
    return asked;
}

/** A request the server never answers: it fails when its time limit runs out. */
const unanswered = (init?: RequestInit) =>
    new Promise<Response>((_done, fail) => init?.signal?.addEventListener('abort', () => fail(init.signal?.reason)));
/** What a time limit that runs out aborts with. */
const timedOut = () => new DOMException('The operation timed out.', 'TimeoutError');

/** A server that never answers, and the page's time limit, run out at once by `late()`. */
function hang(): { late: () => void } {
    const limit = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
    vi.stubGlobal('fetch', (_path: string, init?: RequestInit) => unanswered(init));
    return { late: () => limit.abort(timedOut()) };
}

/** The API: a new form token at each ask, numbered from 1, and these answers to the new fish in turn, the last one
 * again. The requests it took. */
function api(...made: Answer[]) {
    let tokens = 0;
    let posts = 0;
    return serve({
        '/api/form-token': () => [200, { token: `token-${++tokens}` }],
        '/api/fish': () => made[Math.min(posts++, made.length - 1)] ?? [500, { error: 'server-error' }]
    });
}

/** What a request sent as JSON. */
const sent = (init?: RequestInit): unknown => (typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
/** The tokens the new fish went with, in order. */
const tokensSent = (asked: { path: string; init?: RequestInit }[]) =>
    asked.filter(({ path }) => path === '/api/fish').map(({ init }) => (sent(init) as NewFish).token);

/** The answers to a page asking for fish #2 too, which gets this answer. */
const withLinked = (found: Answer): Record<string, Answer> => ({
    '/api/fish': [200, { fish: [numbered(9)] }],
    '/api/me': [200, { status: 'none' }],
    '/api/fish/2': found
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

/** The page loading the fish on made-up timers: the list, `listed`, answers after `listWait` ms, the page is ready
 * after `readyWait` ms, /api/me and fish #2, asked when `linked`, once the test answers them. What came, and the
 * requests made. */
function slowAnswers({ listWait = 0, readyWait = 0, linked = false, listed = [numbered(9)] } = {}) {
    vi.useFakeTimers();
    const answers: { me?: (response: Response) => void; numbered?: (response: Response) => void } = {};
    const asked: string[] = [];
    vi.stubGlobal('fetch', (path: string) => {
        asked.push(path);
        if (path === '/api/me') return new Promise<Response>((answer) => (answers.me = answer));
        if (path === '/api/fish/2') return new Promise<Response>((answer) => (answers.numbered = answer));
        const list = new Response(JSON.stringify({ fish: listed }));
        return new Promise<Response>((answer) => setTimeout(() => answer(list), listWait));
    });
    const ready = new Promise((done) => setTimeout(done, readyWait));
    const caught: { now?: Awaited<ReturnType<typeof loadFish>> } = {};
    void loadFish(linked ? 2 : undefined, ready).then((answer) => (caught.now = answer));
    return { answers, caught, asked };
}

/** An answer of the API, as JSON. */
const json = (body: unknown) => new Response(JSON.stringify(body));

describe('the list asked again during the visit', () => {
    it('is the latest fish', async () => {
        serve({ '/api/fish': [200, { fish: [numbered(2), numbered(1)] }] });
        expect(await loadNews()).toEqual([numbered(2), numbered(1)]);
    });

    it.each([
        ['holds a fish this page cannot read', { fish: [{ ...numbered(2), tail: 'made of tomorrow' }, numbered(1)] }],
        ['is not a list', { fish: 'none' }]
    ])('is refused when it %s: it would seem to miss fish that swim', async (_label, body) => {
        serve({ '/api/fish': [200, body] });
        await expect(loadNews()).rejects.toThrow('/api/fish');
    });
});

describe('loading the fish', () => {
    it("brings the latest fish and the visitor's own, each asked with a time limit", async () => {
        const asked = serve({
            '/api/fish': [200, { fish: [numbered(2), numbered(1)] }],
            '/api/me': [200, { status: 'swimming', fish: numbered(1) }]
        });
        expect(await loadFish()).toEqual({
            pool: [numbered(2), numbered(1)],
            me: { status: 'swimming', fish: numbered(1) }
        });
        expect(asked.map(({ path }) => path).toSorted()).toEqual(['/api/fish', '/api/me']);
        expect(asked.every(({ init }) => init?.signal instanceof AbortSignal)).toBe(true);
    });

    it.each([{ status: 'hidden', fish: numbered(1) }, { status: 'none' }, { status: 'removed' }])(
        "brings the visitor's fish as the API sees it: $status",
        async (me) => {
            serve({ '/api/fish': [200, { fish: [numbered(2)] }], '/api/me': [200, me] });
            expect(await loadFish()).toEqual({ pool: [numbered(2)], me });
        }
    );

    it("swims when /api/me fails, the visitor's fish unknown: never taken for none", async () => {
        serve({ '/api/fish': [200, { fish: [numbered(2)] }], '/api/me': [503, { error: 'unavailable' }] });
        expect(await loadFish()).toEqual({ pool: [numbered(2)], me: undefined });
        serve({ '/api/fish': [200, { fish: [numbered(2)] }], '/api/me': [200, new Error('offline')] });
        expect((await loadFish()).me).toBeUndefined();
        serve({ '/api/fish': [200, { fish: [numbered(2)] }], '/api/me': [200, { status: 'swimming' }] });
        expect((await loadFish()).me).toBeUndefined();
    });

    it('leaves out a fish whose shape is off', async () => {
        serve({
            '/api/fish': [200, { fish: [numbered(3), { ...numbered(2), tail: '<script>' }, 'fish', numbered(1)] }]
        });
        expect((await loadFish()).pool).toEqual([numbered(3), numbered(1)]);
    });

    it('rejects when the list cannot be had', async () => {
        serve({ '/api/fish': [503, { error: 'unavailable' }] });
        await expect(loadFish()).rejects.toThrow('/api/fish: 503');
        serve({ '/api/fish': [200, { list: [] }] });
        await expect(loadFish()).rejects.toThrow('not a list');
        serve({ '/api/fish': [200, new Error('offline')] });
        await expect(loadFish()).rejects.toThrow('offline');
    });

    it('brings the fish a link names by its number, with the rest', async () => {
        const asked = serve(withLinked([200, { fish: numbered(2) }]));
        expect(await loadFish(2)).toEqual({ pool: [numbered(9)], me: { status: 'none' }, linked: numbered(2) });
        expect(asked.map(({ path }) => path).toSorted()).toEqual(['/api/fish', '/api/fish/2', '/api/me']);
    });

    it('says a linked fish is missing only when the API says none swims with its number', async () => {
        serve(withLinked([404, { error: 'not-found' }]));
        expect((await loadFish(2)).linked).toBe('missing');
        for (const failed of [
            [503, { error: 'unavailable' }],
            [200, new Error('offline')],
            [200, { fish: 'Nemo' }]
        ] satisfies Answer[]) {
            serve(withLinked(failed));
            const caught = await loadFish(2);
            expect(caught).toHaveProperty('linked', undefined);
            expect(caught.pool).toEqual([numbered(9)]);
        }
    });

    describe("the visitor's own fish and the linked one, slower than the list", () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        it('waits EXTRA_WAIT at most, then hands the own fish over once it comes, no request more', async () => {
            const { answers, caught, asked } = slowAnswers();
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT - 1);
            expect(caught.now).toBeUndefined();
            await vi.advanceTimersByTimeAsync(1);
            expect(caught.now).toMatchObject({ pool: [numbered(9)], me: undefined });
            answers.me?.(json({ status: 'none' }));
            await expect(caught.now?.meLater).resolves.toEqual({ status: 'none' });
            expect(asked.toSorted()).toEqual(['/api/fish', '/api/me']);
        });

        it('takes an answer that came before the list, however late', async () => {
            const { answers, caught } = slowAnswers({ listWait: EXTRA_WAIT * 2 });
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT * 1.5);
            answers.me?.(json({ status: 'none' }));
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT / 2);
            expect(caught.now).toEqual({ pool: [numbered(9)], me: { status: 'none' } });
        });

        it('takes an answer that came before the page was ready to cast the fish, however late', async () => {
            const { answers, caught } = slowAnswers({ readyWait: EXTRA_WAIT * 2 });
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT * 1.5);
            answers.me?.(json({ status: 'none' }));
            expect(caught.now).toBeUndefined();
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT / 2);
            expect(caught.now).toEqual({ pool: [numbered(9)], me: { status: 'none' } });
        });

        it('takes the list for a linked fish it holds whose answer is late, with no request more', async () => {
            const { answers, caught, asked } = slowAnswers({ linked: true, listed: [numbered(9), numbered(2)] });
            answers.me?.(json({ status: 'none' }));
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT);
            expect(caught.now).toMatchObject({ pool: [numbered(9), numbered(2)], me: { status: 'none' } });
            expect(caught.now?.linked).toBeUndefined();
            answers.numbered?.(json({ fish: numbered(2) }));
            await vi.advanceTimersByTimeAsync(0);
            expect(asked.toSorted()).toEqual(['/api/fish', '/api/fish/2', '/api/me']);
        });

        it('waits on for a linked fish older than the list: only its answer brings it', async () => {
            const { answers, caught } = slowAnswers({ linked: true });
            answers.me?.(json({ status: 'none' }));
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT * 3);
            expect(caught.now).toBeUndefined();
            answers.numbered?.(json({ fish: numbered(2) }));
            await vi.advanceTimersByTimeAsync(0);
            expect(caught.now).toEqual({ pool: [numbered(9)], me: { status: 'none' }, linked: numbered(2) });
        });

        it('takes a linked fish whose answer came before the list, however late', async () => {
            const { answers, caught } = slowAnswers({ listWait: EXTRA_WAIT * 2, linked: true, listed: [numbered(2)] });
            answers.me?.(json({ status: 'none' }));
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT * 1.5);
            answers.numbered?.(json({ fish: numbered(2) }));
            await vi.advanceTimersByTimeAsync(EXTRA_WAIT / 2);
            expect(caught.now).toMatchObject({ linked: numbered(2) });
        });
    });

    it('rejects when the list does not come in time', async () => {
        const { late } = hang();
        const loading = loadFish();
        late();
        await expect(loading).rejects.toThrow('timed out');
    });
});

describe("the visitor's own fish, asked again", () => {
    it('is where it stands now, or unknown when the answer cannot be had', async () => {
        serve({ '/api/me': [200, { status: 'hidden', fish: numbered(1) }] });
        expect(await loadMe()).toEqual({ status: 'hidden', fish: numbered(1) });
        serve({ '/api/me': [503, { error: 'unavailable' }] });
        expect(await loadMe()).toBeUndefined();
    });
});

describe('searching a fish by its link', () => {
    const search = { kind: 'name', name: 'nexlein' } as const;

    it('asks for the search at its one address, and keeps only whole fish', async () => {
        const asked = serve({ '/api/search/name/nexlein': [200, { fish: [numbered(3), { id: 'broken' }] }] });
        expect(await searchLink(search)).toEqual([numbered(3)]);
        expect(asked.map(({ path }) => path)).toEqual(['/api/search/name/nexlein']);
    });

    it('says too many past the searches of the day, and failed for anything else', async () => {
        serve({ '/api/search/name/nexlein': [429, { error: 'too-many' }] });
        expect(await searchLink(search)).toBe('too-many');
        serve({ '/api/search/name/nexlein': [503, { error: 'unavailable' }] });
        expect(await searchLink(search)).toBe('failed');
        serve({ '/api/search/name/nexlein': [200, { nope: [] }] });
        expect(await searchLink(search)).toBe('failed');
        serve({ '/api/search/name/nexlein': [200, new Error('offline')] });
        expect(await searchLink(search)).toBe('failed');
    });
});

describe('reporting a fish', () => {
    it("sends the fish's id as JSON, with a time limit, and says it is taken", async () => {
        const asked = serve({ '/api/report': [204, undefined] });
        expect(await sendReport(numbered(2).id)).toBe('reported');
        expect(asked).toHaveLength(1);
        const { init } = asked[0] ?? {};
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
        expect(init?.body).toBe(JSON.stringify({ id: numbered(2).id }));
        expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it.each([
        [429, { error: 'too-many' }, 'too-many'],
        [404, { error: 'not-found' }, 'gone'],
        [403, { error: 'no-fish' }, 'no-fish'],
        [403, { error: 'bad-origin' }, 'failed'],
        [400, { error: 'bad-request' }, 'failed'],
        [500, { error: 'server-error' }, 'failed'],
        [500, { error: 'no-fish' }, 'failed'],
        [503, { error: 'unavailable' }, 'failed'],
        [200, {}, 'failed']
    ])('answered %i %o, says %s', async (status, body, outcome) => {
        serve({ '/api/report': [status, body] });
        expect(await sendReport(numbered(2).id)).toBe(outcome);
    });

    it('says it failed when no answer comes, or one that is not JSON', async () => {
        serve({ '/api/report': [204, new Error('offline')] });
        expect(await sendReport(numbered(2).id)).toBe('failed');
        vi.stubGlobal('fetch', async () => new Response('<html>', { status: 403 }));
        expect(await sendReport(numbered(2).id)).toBe('failed');
    });

    it('says it failed when the answer does not come in time', async () => {
        const { late } = hang();
        const reporting = sendReport(numbered(2).id);
        late();
        expect(await reporting).toBe('failed');
    });

    it("waits out the server's slowest report, longer than the other questions", async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        serve({ '/api/report': [204, undefined] });
        await sendReport(numbered(2).id);
        // Each store call the server makes in a row may take its whole wait, on top of the other questions' 10 seconds
        expect(timeout).toHaveBeenCalledWith(10_000 + REPORT_STORE_CALLS * STORE_WAIT_MS);
    });
});

describe('making a fish', () => {
    const draft: Draft = { ...NEMO, name: 'Bulle', website: '' };

    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    /** Sends the fish, and lets the token's 3 seconds run. */
    const sendSoon = async (sender: FishSender) => {
        const making = sender.send(draft);
        await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS);
        return making;
    };

    it('sends the fish as JSON with a token, not before the token is 3 seconds old, and gives the fish made', async () => {
        const asked = api([201, { fish: numbered(7) }]);
        const sender = createFishSender();
        sender.prepare();
        const making = sender.send(draft);
        await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS - 1);
        expect(asked.map(({ path }) => path)).toEqual(['/api/form-token']);
        await vi.advanceTimersByTimeAsync(1);
        expect(await making).toEqual({ outcome: 'made', fish: numbered(7) });
        const { init } = asked[1] ?? {};
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
        expect(sent(init)).toEqual({ ...draft, token: 'token-1' });
        expect(init?.signal).toBeInstanceOf(AbortSignal);
        // The page left meanwhile, it goes on, or the fish made would be no one's
        expect(init?.keepalive).toBe(true);
    });

    it('asks one token for the pane and the send together, sends at once with one old enough, keeps it TOKEN_KEEP_MS, then asks again', async () => {
        const asked = api([400, { error: 'bad-name', reason: 'refused' }]);
        const sender = createFishSender();
        sender.prepare();
        sender.prepare();
        await vi.advanceTimersByTimeAsync(10_000);
        await sender.send(draft);
        expect(asked.map(({ path }) => path)).toEqual(['/api/form-token', '/api/fish']);
        // The token came at 0: kept until TOKEN_KEEP_MS, asked again 1 ms past it
        await vi.advanceTimersByTimeAsync(TOKEN_KEEP_MS - 10_000);
        await sender.send(draft);
        await vi.advanceTimersByTimeAsync(1);
        sender.prepare();
        const late = sender.send(draft);
        await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS);
        await late;
        expect(tokensSent(asked)).toEqual(['token-1', 'token-1', 'token-2']);
    });

    it('asks no second token for a pane that opens again while the one kept is fresh', async () => {
        const asked = api();
        const sender = createFishSender();
        sender.prepare();
        await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS);
        sender.prepare();
        await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS);
        expect(asked.map(({ path }) => path)).toEqual(['/api/form-token']);
    });

    it('keeps the token after a refused name or link, which the server checks before it spends one; a new one after any other answer', async () => {
        const asked = api(
            [400, { error: 'bad-name', reason: 'no-letter' }],
            [400, { error: 'bad-link', kind: 'site', reason: 'not-https' }],
            [429, { error: 'too-many' }],
            [201, { fish: numbered(7) }]
        );
        const sender = createFishSender();
        await sendSoon(sender);
        await sendSoon(sender);
        await sendSoon(sender);
        await sendSoon(sender);
        expect(tokensSent(asked)).toEqual(['token-1', 'token-1', 'token-1', 'token-2']);
    });

    it.each([
        [
            { error: 'bad-link', kind: 'github', reason: 'not-a-link' },
            { kind: 'github', reason: 'not-a-link' }
        ],
        // A word the server keeps to itself, or a reason the page does not know yet
        [
            { error: 'bad-link', kind: 'site', reason: 'refused' },
            { kind: 'site', reason: 'refused' }
        ],
        [
            { error: 'bad-link', kind: 'site', reason: 'too-new' },
            { kind: 'site', reason: 'refused' }
        ]
    ])('says which link was refused, and why: %o', async (body, refusal) => {
        api([400, body]);
        expect(await sendSoon(createFishSender())).toEqual({ outcome: 'bad-link', ...refusal });
    });

    it.each([
        [400, { error: 'bad-link', kind: 'not-a-kind', reason: 'refused' }],
        [400, { error: 'bad-link', reason: 'refused' }],
        [403, { error: 'bad-link', kind: 'site', reason: 'refused' }]
    ])(
        'failed when a refused link names no kind it knows, or comes with another status: %i %o',
        async (status, body) => {
            api([status, body]);
            expect(await sendSoon(createFishSender())).toEqual({ outcome: 'failed' });
        }
    );

    it('sends once more with a new token, unseen, when the token is refused; refused again, it failed', async () => {
        const asked = api([403, { error: 'bad-token' }], [201, { fish: numbered(7) }]);
        const sender = createFishSender();
        const making = sender.send(draft);
        await vi.advanceTimersByTimeAsync(2 * TOKEN_MIN_AGE_MS);
        expect(await making).toEqual({ outcome: 'made', fish: numbered(7) });
        expect(tokensSent(asked)).toEqual(['token-1', 'token-2']);

        const refused = api([403, { error: 'bad-token' }]);
        const again = createFishSender().send(draft);
        await vi.advanceTimersByTimeAsync(2 * TOKEN_MIN_AGE_MS);
        expect(await again).toEqual({ outcome: 'failed' });
        expect(tokensSent(refused)).toHaveLength(2);
    });

    it.each<[number, unknown, unknown]>([
        [400, { error: 'bad-name', reason: 'no-letter' }, { outcome: 'bad-name', reason: 'no-letter' }],
        [400, { error: 'bad-name', reason: 'refused' }, { outcome: 'bad-name', reason: 'refused' }],
        [400, { error: 'bad-name', reason: 'unheard-of' }, { outcome: 'bad-name', reason: 'refused' }],
        [
            409,
            { error: 'has-fish', status: 'hidden', fish: numbered(3) },
            { outcome: 'has-fish', mine: { status: 'hidden', fish: numbered(3) } }
        ],
        [409, { error: 'has-fish', fish: numbered(3) }, { outcome: 'failed' }],
        [409, { error: 'has-fish', status: 'removed' }, { outcome: 'failed' }],
        [409, { error: 'fish-removed' }, { outcome: 'fish-removed' }],
        [429, { error: 'too-many' }, { outcome: 'too-many' }],
        [429, { error: 'tank-full' }, { outcome: 'tank-full' }],
        [201, { fish: { ...numbered(7), tail: '<script>' } }, { outcome: 'failed' }],
        [400, { error: 'bad-request' }, { outcome: 'failed' }],
        [403, { error: 'bad-origin' }, { outcome: 'failed' }],
        [409, { error: 'too-many' }, { outcome: 'failed' }],
        [500, { error: 'server-error' }, { outcome: 'failed' }],
        [503, { error: 'unavailable' }, { outcome: 'failed' }],
        [200, {}, { outcome: 'failed' }],
        [429, new Error('offline'), { outcome: 'failed' }]
    ])('answered %i %o, says %o', async (status, body, outcome) => {
        api([status, body]);
        expect(await sendSoon(createFishSender())).toEqual(outcome);
    });

    it.each([
        ['a page', '<!doctype html><title>403 Forbidden</title>'],
        ["JSON that is not the API's", '{"error":{"code":"forbidden"}}'],
        ['nothing', '']
    ])(
        "says the tank takes no more fish when a 403 to a new fish is not the API's: %s, as the firewall's pause answers",
        async (_label, text) => {
            vi.stubGlobal('fetch', async (path: string) =>
                path === '/api/form-token'
                    ? new Response(JSON.stringify({ token: 'token-1' }), { status: 200 })
                    : new Response(text, { status: 403 })
            );
            expect(await sendSoon(createFishSender())).toEqual({ outcome: 'tank-full' });
        }
    );

    it("waits out the server's slowest make, longer than the other questions, before it says it failed", async () => {
        // The time limits run on the test's clock, and the new fish gets no answer
        vi.spyOn(AbortSignal, 'timeout').mockImplementation((wait) => {
            const limit = new AbortController();
            setTimeout(() => limit.abort(timedOut()), wait);
            return limit.signal;
        });
        vi.stubGlobal('fetch', async (path: string, init?: RequestInit) =>
            path === '/api/form-token' ? Response.json({ token: 'token-1' }) : unanswered(init)
        );
        let answer: unknown;
        void createFishSender()
            .send(draft)
            .then((made) => (answer = made));
        // Each store call the server makes in a row may take its whole wait, on top of the other questions' 10 seconds
        const slowest = 10_000 + MAKE_STORE_CALLS * STORE_WAIT_MS;
        await vi.advanceTimersByTimeAsync(TOKEN_MIN_AGE_MS + slowest - 1);
        expect(answer).toBeUndefined();
        await vi.advanceTimersByTimeAsync(1);
        expect(answer).toEqual({ outcome: 'failed' });
    });

    it('failed when no token can be had, and asks again at the next send', async () => {
        const asked = serve({ '/api/form-token': [503, { error: 'unavailable' }] });
        const sender = createFishSender();
        sender.prepare();
        expect(await sender.send(draft)).toEqual({ outcome: 'failed' });
        await sender.send(draft);
        expect(asked.map(({ path }) => path)).toEqual(['/api/form-token', '/api/form-token']);
    });

    it("says too many when the token is refused by the network's count, as a refused fish would", async () => {
        const asked = serve({ '/api/form-token': [429, { error: 'too-many' }] });
        expect(await createFishSender().send(draft)).toEqual({ outcome: 'too-many' });
        expect(asked.map(({ path }) => path)).toEqual(['/api/form-token']);
    });
});

describe("changing the visitor's links", () => {
    const own = { ...numbered(2), links: { github: 'Nexlein' } };

    it('sends every link as JSON with PATCH, with a time limit, and gives the fish as the API keeps it', async () => {
        const asked = serve({ '/api/me': [200, { status: 'swimming', fish: own }] });
        expect(await saveLinks({ github: '@Nexlein' })).toEqual({ outcome: 'saved', fish: own });
        expect(asked).toHaveLength(1);
        const { init } = asked[0] ?? {};
        expect(init?.method).toBe('PATCH');
        expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
        expect(sent(init)).toEqual({ links: { github: '@Nexlein' } });
        expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it.each([
        [
            400,
            { error: 'bad-link', kind: 'linkedin', reason: 'too-long' },
            { outcome: 'bad-link', kind: 'linkedin', reason: 'too-long' }
        ],
        [
            400,
            { error: 'bad-link', kind: 'site', reason: 'refused' },
            { outcome: 'bad-link', kind: 'site', reason: 'refused' }
        ],
        [
            400,
            { error: 'bad-link', kind: 'site', reason: 'too-new' },
            { outcome: 'bad-link', kind: 'site', reason: 'refused' }
        ],
        [403, { error: 'no-fish' }, { outcome: 'no-fish' }],
        [429, { error: 'too-many' }, { outcome: 'too-many' }],
        [403, { error: 'links-locked' }, { outcome: 'links-locked' }],
        // An error counts only with its own status: a proxy or a page from another origin answers too
        [400, { error: 'bad-link', kind: 'not-a-kind', reason: 'refused' }, { outcome: 'failed' }],
        [500, { error: 'bad-link', kind: 'site', reason: 'refused' }, { outcome: 'failed' }],
        [500, { error: 'no-fish' }, { outcome: 'failed' }],
        [400, { error: 'too-many' }, { outcome: 'failed' }],
        [429, { error: 'links-locked' }, { outcome: 'failed' }],
        [403, { error: 'bad-origin' }, { outcome: 'failed' }],
        [503, { error: 'unavailable' }, { outcome: 'failed' }],
        // A success that does not give the fish swimming
        [200, { status: 'hidden', fish: own }, { outcome: 'failed' }],
        [200, { status: 'swimming' }, { outcome: 'failed' }]
    ])('answered %i %o, says %o', async (status, body, outcome) => {
        serve({ '/api/me': [status, body] });
        expect(await saveLinks({})).toEqual(outcome);
    });

    it('says it failed when no answer comes, or one that is not JSON', async () => {
        serve({ '/api/me': [200, new Error('offline')] });
        expect(await saveLinks({})).toEqual({ outcome: 'failed' });
        vi.stubGlobal('fetch', async () => new Response('<html>', { status: 200 }));
        expect(await saveLinks({})).toEqual({ outcome: 'failed' });
    });

    it('says it failed when the answer does not come in time', async () => {
        const { late } = hang();
        const saving = saveLinks({});
        late();
        expect(await saving).toEqual({ outcome: 'failed' });
    });

    it("waits out the server's slowest change, longer than the other questions", async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        serve({ '/api/me': [200, { status: 'swimming', fish: own }] });
        await saveLinks({});
        expect(timeout).toHaveBeenCalledWith(10_000 + LINKS_STORE_CALLS * STORE_WAIT_MS);
    });
});
