// What the route tests share: settings with fixed keys around a store that records each call (a refused request must
// cost no Redis command), and requests as the page sends them.
import { setCookie } from '../cookie.ts';
import { issueToken } from '../form-token.ts';
import type { Settings } from '../settings.ts';
import { testSettings } from '../settings.ts';
import { MemoryStore } from '../store/memory.ts';
import type { Counter, FishState, ReportInput, ReportOutcome, Store } from '../store/store.ts';
import { StoreUnavailable } from '../store/store.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Links } from '../../shared/links.ts';
import type { Search } from '../../shared/search.ts';
import { SITE } from '../../shared/site.ts';
import { NEMO } from '../../tests/fixtures.ts';

/** 12:30 UTC: 1800 seconds to the next hour, 41400 to the next day. */
export const NOW = Date.UTC(2026, 11, 5, 12, 30);

/** When the tests' form tokens were issued: 10 seconds before `NOW`, old enough to send and still fresh. */
export const ISSUED = NOW - 10_000;

/** A memory store that records the name of each call, how long it keeps each nonce, and when it was asked to forget
 * (serve.ts asks it for every request, before the route). */
export class WatchedStore implements Store {
    readonly calls: string[] = [];
    /** The time of each request that asked the store to forget, in order. */
    readonly forgotten: number[] = [];
    /** The seconds each spent nonce is kept, in order. */
    readonly nonceTtls: number[] = [];
    readonly inner = new MemoryStore(() => NOW);

    list(count: number): Promise<Fish[]> {
        this.calls.push('list');
        return this.inner.list(count);
    }

    find(id: string): Promise<FishState | undefined> {
        this.calls.push('find');
        return this.inner.find(id);
    }

    create(fish: Omit<Fish, 'number'>): Promise<Fish> {
        this.calls.push('create');
        return this.inner.create(fish);
    }

    setLinks(fish: Fish, links: Links): Promise<Fish | 'gone' | 'changed' | 'locked'> {
        this.calls.push('setLinks');
        return this.inner.setLinks(fish, links);
    }

    spendNonce(nonce: string, ttl: number): Promise<boolean> {
        this.calls.push('spendNonce');
        this.nonceTtls.push(ttl);
        return this.inner.spendNonce(nonce, ttl);
    }

    take(counters: readonly Counter[], now: number): Promise<number> {
        this.calls.push('take');
        return this.inner.take(counters, now);
    }

    report(input: ReportInput): Promise<ReportOutcome> {
        this.calls.push('report');
        return this.inner.report(input);
    }

    flag(target: string, spared: number): Promise<'flagged' | 'gone'> {
        this.calls.push('flag');
        return this.inner.flag(target, spared);
    }

    numbered(number: number): Promise<Fish | undefined> {
        this.calls.push('numbered');
        return this.inner.numbered(number);
    }

    search(search: Search, most: number): Promise<Fish[]> {
        this.calls.push('search');
        return this.inner.search(search, most);
    }

    needsOwner(): Promise<boolean> {
        this.calls.push('needsOwner');
        return this.inner.needsOwner();
    }

    /** No call recorded: it costs no command. */
    writesRefused(now: number): boolean {
        return this.inner.writesRefused(now);
    }

    forget(now: number): void {
        this.forgotten.push(now);
        this.inner.forget();
    }
}

/** A store where every fish has been removed by the owner. */
export class RemovedStore extends WatchedStore {
    override find(id: string): Promise<FishState | undefined> {
        this.calls.push('find');
        return Promise.resolve({ status: 'removed', id, number: 4 });
    }
}

/** A store whose first `create` throws `error`, after it made the fish (`made`) or before: by default Upstash that ran
 * the script, or not, and whose answer came too late. The next `create` answers. */
export class FailedCreateStore extends WatchedStore {
    readonly #made: boolean;
    readonly #error: Error;
    #failed = false;

    constructor(made: boolean, error: Error = new StoreUnavailable('Upstash did not answer')) {
        super();
        this.#made = made;
        this.#error = error;
    }

    override async create(fish: Omit<Fish, 'number'>): Promise<Fish> {
        if (this.#failed) return super.create(fish);
        this.#failed = true;
        if (this.#made) await super.create(fish);
        else this.calls.push('create');
        throw this.#error;
    }
}

export function watched(store = new WatchedStore()): { settings: Settings; store: WatchedStore } {
    return { settings: testSettings(store, [SITE]), store };
}

/** The `Cookie` header of a browser that made this fish. */
export function cookieFor(id: string, settings: Settings): string {
    return setCookie(id, settings.cookie).split(';')[0] ?? '';
}

/** A request as the page sends it, from 203.0.113.7, a write with its Origin and JSON type; `null` in `changes` drops
 * a header. */
export function request(
    path: string,
    {
        body,
        method = body === undefined ? 'GET' : 'POST',
        changes = {}
    }: {
        body?: unknown;
        method?: string;
        changes?: Record<string, string | null>;
    } = {}
): Request {
    const headers = new Headers({ 'x-vercel-forwarded-for': '203.0.113.7' });
    if (method !== 'GET') {
        headers.set('origin', SITE);
        headers.set('content-type', 'application/json');
    }
    for (const [name, value] of Object.entries(changes)) {
        if (value === null) headers.delete(name);
        else headers.set(name, value);
    }
    const text = body === undefined || typeof body === 'string' ? body : JSON.stringify(body);
    return new Request(`${SITE}${path}`, { method, headers, ...(text === undefined ? {} : { body: text }) });
}

/** The body of a new fish, with a token issued 10 seconds ago. */
export function newFishBody(settings: Settings, more: Record<string, unknown> = {}): Record<string, unknown> {
    return { name: 'Nemo', ...NEMO, token: issueToken(settings.formKey, ISSUED), website: '', ...more };
}
