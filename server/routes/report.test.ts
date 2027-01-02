import { describe, expect, it } from 'vitest';
import { REPORT_STORE_CALLS } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { DAY_MS } from '../../shared/time.ts';
import { hashNetwork, networksOf } from '../network.ts';
import { LIMITS, REPORTER_MIN_AGE_MS, REPORTS } from '../rules.ts';
import type { Settings } from '../settings.ts';
import type { ReportInput } from '../store/store.ts';
import { cookieFor, NOW, RemovedStore, request, watched, WatchedStore } from './fixtures.ts';
import { report } from './report.ts';
import { newFish } from '../../tests/fixtures.ts';

/** A report of `target` by the maker of `by`, from `ip`. */
const send = (settings: Settings, target: string, by: Fish | string, ip = '203.0.113.7', more = {}) =>
    report(
        request('/api/report', {
            body: { id: target },
            changes: { cookie: cookieFor(typeof by === 'string' ? by : by.id, settings), 'x-vercel-forwarded-for': ip },
            ...more
        }),
        settings,
        NOW
    );

/** A fish made a day before now: just old enough for its reports to count. */
const aged = (name: string) => ({ ...newFish(name), createdAt: new Date(NOW - REPORTER_MIN_AGE_MS).toISOString() });

describe('POST /api/report', () => {
    it.each([
        ['hides a fish reported from 3 blocks', 'hidden'],
        ["never hides the owner's fish, #0, which waits for him", 'swimming']
    ])('takes a report, and %s', async (_label, status) => {
        const { settings, store } = watched();
        const owners = await store.inner.create(newFish('Owner'));
        const other = await store.inner.create(newFish('Target'));
        const target = status === 'hidden' ? other : owners;
        const reporters = await Promise.all(['A', 'B', 'C'].map((name) => store.inner.create(aged(name))));
        const ips = ['203.0.113.7', '198.51.100.7', '192.0.2.7'];
        for (const [at, reporter] of reporters.entries()) {
            const response = await send(settings, target.id, reporter, ips[at]);
            expect(response.status).toBe(204);
            expect(response.headers.get('Cache-Control')).toBe('no-store');
        }
        expect((await store.inner.find(target.id))?.status).toBe(status);
        expect(await store.inner.needsOwner()).toBe(true);
    });

    it('answers 204 again when this visitor already reported that fish', async () => {
        const { settings, store } = watched();
        const target = await store.inner.create(newFish('Target'));
        const reporter = await store.inner.create(aged('A'));
        expect((await send(settings, target.id, reporter)).status).toBe(204);
        expect((await send(settings, target.id, reporter)).status).toBe(204);
    });

    it('answers 404 for a fish nobody made', async () => {
        const { settings, store } = watched();
        const reporter = await store.inner.create(aged('A'));
        const response = await send(settings, crypto.randomUUID(), reporter);
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'not-found' });
    });

    it('takes a maker reporting their own fish, and counts nothing, without a store call', async () => {
        const { settings, store } = watched();
        const mine = await store.inner.create(newFish('A'));
        expect((await send(settings, mine.id, mine)).status).toBe(204);
        expect(store.calls).toEqual([]);
    });

    it.each([
        ['a day old less a millisecond', new Date(NOW - REPORTER_MIN_AGE_MS + 1).toISOString()],
        ['of an age that cannot be read', 'not a date']
    ])('takes reports from fish %s: they hide nothing, and the fish waits for the owner', async (_label, createdAt) => {
        const { settings, store } = watched();
        const target = await store.inner.create(newFish('Target'));
        const young = await Promise.all(
            ['A', 'B', 'C'].map((name) => store.inner.create({ ...newFish(name), createdAt }))
        );
        const ips = ['203.0.113.7', '198.51.100.7', '192.0.2.7'];
        for (const [at, reporter] of young.entries()) {
            expect((await send(settings, target.id, reporter, ips[at])).status).toBe(204);
        }
        expect(store.calls.slice(0, 3)).toEqual(['find', 'take', 'flag']);
        expect(await store.inner.waiting(NOW, DAY_MS)).toEqual([
            { state: { status: 'swimming', fish: target }, blocks: 0, reporters: [] }
        ]);
    });

    it("takes a young fish's report of the owner's fish to him even once he has restored it, no other's", async () => {
        const { settings, store } = watched();
        const owners = await store.inner.create(newFish('Owner'));
        const other = await store.inner.create(newFish('Target'));
        const young = await store.inner.create(newFish('Young'));
        for (const { id } of [owners, other]) {
            await store.inner.restore(id, NOW);
            expect((await send(settings, id, young)).status).toBe(204);
        }
        expect((await store.inner.waiting(NOW, DAY_MS)).map(({ state }) => state)).toEqual([
            { status: 'swimming', fish: owners }
        ]);
    });

    it("answers 404 to a young fish's report of a fish that swims no more", async () => {
        const { settings, store } = watched();
        const target = await store.inner.create(newFish('Target'));
        await store.inner.hide(target.id);
        const young = await store.inner.create(newFish('Young'));
        expect((await send(settings, target.id, young)).status).toBe(404);
        expect((await send(settings, crypto.randomUUID(), young)).status).toBe(404);
    });

    it("counts a young fish's reports on its network's limits", async () => {
        const { settings, store } = watched();
        const young = await store.inner.create(newFish('Young'));
        const targets = await Promise.all(
            Array.from({ length: LIMITS.reportsPerAddress + 1 }, () => store.inner.create(newFish('Target')))
        );
        const answers = [];
        for (const target of targets) answers.push((await send(settings, target.id, young)).status);
        expect(answers).toEqual([...Array<number>(LIMITS.reportsPerAddress).fill(204), 429]);
    });

    it('counts a report from a fish exactly a day old, the most store calls in a row', async () => {
        const { settings, store } = watched();
        const target = await store.inner.create(newFish('Target'));
        const reporter = await store.inner.create(aged('A'));
        expect((await send(settings, target.id, reporter)).status).toBe(204);
        // The page waits for this many (src/tank/client/client.ts): one more, and it could give up on a report taken
        expect(store.calls).toEqual(['find', 'take', 'report']);
        expect(store.calls).toHaveLength(REPORT_STORE_CALLS);
    });

    it('keeps the network as hashes of the block, today and yesterday', async () => {
        const inputs: ReportInput[] = [];
        class Spy extends WatchedStore {
            override report(input: ReportInput) {
                inputs.push(input);
                return super.report(input);
            }
        }
        const { settings, store } = watched(new Spy());
        const target = await store.inner.create(newFish('Target'));
        const reporter = await store.inner.create(aged('A'));
        await send(settings, target.id, reporter);
        const { block } = networksOf('203.0.113.7');
        expect(inputs[0]).toMatchObject({
            target: target.id,
            reporter: reporter.id,
            block: hashNetwork(settings.ipKey, block, NOW),
            blockYesterday: hashNetwork(settings.ipKey, block, NOW - DAY_MS),
            ...REPORTS
        });
        expect(JSON.stringify(inputs)).not.toContain('203.0.113');
    });

    it.each<[string, { body?: unknown; changes?: Record<string, string | null> }, number, string]>([
        ['a body over 2 KB', { body: { id: 'x'.repeat(3000) } }, 400, 'bad-request'],
        ['no Origin', { changes: { origin: null } }, 403, 'bad-origin'],
        ['a body not declared as JSON', { changes: { 'content-type': 'text/plain' } }, 400, 'bad-request'],
        ['a body that is not JSON', { body: 'x' }, 400, 'bad-request'],
        ['no id', { body: {} }, 400, 'bad-request'],
        ['an id that is no fish id', { body: { id: 'fish-1' } }, 400, 'bad-request'],
        ['no cookie', { changes: { cookie: null } }, 403, 'no-fish'],
        [
            'a forged cookie',
            { changes: { cookie: `__Host-fish=v1.${crypto.randomUUID()}.${'A'.repeat(43)}` } },
            403,
            'no-fish'
        ]
    ])('refuses %s, without a store call', async (_label, more, status, error) => {
        const { settings, store } = watched();
        const changes = { cookie: cookieFor(crypto.randomUUID(), settings), ...more.changes };
        const response = await report(
            request('/api/report', { body: { id: crypto.randomUUID() }, ...more, changes }),
            settings,
            NOW
        );
        expect(response.status).toBe(status);
        expect(await response.json()).toEqual({ error });
        expect(store.calls).toEqual([]);
    });

    it('refuses a visitor whose fish does not swim: unknown, hidden or removed', async () => {
        const { settings, store } = watched();
        const target = await store.inner.create(newFish('Target'));
        const unknown = await send(settings, target.id, crypto.randomUUID());
        expect(unknown.status).toBe(403);
        expect(await unknown.json()).toEqual({ error: 'no-fish' });

        const hidden = await store.inner.create(newFish('Hidden'));
        await store.inner.hide(hidden.id);
        expect((await send(settings, target.id, hidden)).status).toBe(403);

        const removed = watched(new RemovedStore());
        expect((await send(removed.settings, target.id, crypto.randomUUID())).status).toBe(403);
        expect(removed.store.calls).toEqual(['find']);
    });

    it('takes 10 reports a day from one address, then says when to come back', async () => {
        const { settings, store } = watched();
        const target = await store.inner.create(newFish('Target'));
        const reporter = await store.inner.create(aged('A'));
        for (let sent = 0; sent < 10; sent += 1) {
            expect((await send(settings, target.id, reporter)).status).toBe(204);
        }
        const refused = await send(settings, target.id, reporter);
        expect(refused.status).toBe(429);
        expect(refused.headers.get('Retry-After')).toBe('41400');
        expect(await refused.json()).toEqual({ error: 'too-many' });
    });
});
