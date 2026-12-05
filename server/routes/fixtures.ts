// What the route tests share: settings with fixed keys around a store that records each call (a refused request must
// cost no Redis command), and requests as the page sends them.
import type { FishParts } from '../../shared/fish.ts';
import { setCookie } from '../cookie.ts';
import { issueToken } from '../form-token.ts';
import type { Settings } from '../settings.ts';
import { testSettings } from '../settings.ts';
import { MemoryStore } from '../store/memory.ts';
import type { Counter, FishState, ReportInput, ReportOutcome, Store } from '../store/store.ts';
import type { Fish } from '../../shared/fish.ts';

const ORIGIN = 'https://asciarium.nexlein.dev';
/** 12:30 UTC: 1800 seconds to the next hour, 41400 to the next day. */
export const NOW = Date.UTC(2026, 11, 5, 12, 30);
export const PARTS: FishParts = {
    tail: '><',
    body: '(',
    eye: '°',
    size: 3,
    colours: { tail: 30, body: 200, eye: 'ink' }
};

/** A memory store that records the name of each call. */
export class WatchedStore implements Store {
    readonly calls: string[] = [];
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

    spendNonce(nonce: string, ttl: number): Promise<boolean> {
        this.calls.push('spendNonce');
        return this.inner.spendNonce(nonce, ttl);
    }

    count(counters: readonly Counter[]): Promise<number[]> {
        this.calls.push('count');
        return this.inner.count(counters);
    }

    report(input: ReportInput): Promise<ReportOutcome> {
        this.calls.push('report');
        return this.inner.report(input);
    }

    needsOwner(): Promise<boolean> {
        this.calls.push('needsOwner');
        return this.inner.needsOwner();
    }
}

/** A store where every fish has been removed by the owner. */
export class RemovedStore extends WatchedStore {
    override find(id: string): Promise<FishState | undefined> {
        this.calls.push('find');
        return Promise.resolve({ status: 'removed', id, number: 4 });
    }
}

export function watched(store = new WatchedStore()): { settings: Settings; store: WatchedStore } {
    return { settings: testSettings(store, [ORIGIN]), store };
}

/** The `Cookie` header of a browser that made this fish. */
export function cookieFor(id: string, settings: Settings): string {
    return setCookie(id, settings.cookie).split(';')[0] ?? '';
}

/** A request as the page sends it, from 203.0.113.7; `null` in `changes` drops a header. */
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
    if (method === 'POST') {
        headers.set('origin', ORIGIN);
        headers.set('content-type', 'application/json');
    }
    for (const [name, value] of Object.entries(changes)) {
        if (value === null) headers.delete(name);
        else headers.set(name, value);
    }
    const text = body === undefined || typeof body === 'string' ? body : JSON.stringify(body);
    return new Request(`${ORIGIN}${path}`, { method, headers, ...(text === undefined ? {} : { body: text }) });
}

/** The body of a new fish, with a token issued 10 seconds ago. */
export function newFishBody(settings: Settings, more: Record<string, unknown> = {}): Record<string, unknown> {
    return { name: 'Nemo', ...PARTS, token: issueToken(settings.formKey, NOW - 10_000), website: '', ...more };
}
