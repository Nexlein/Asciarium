// What the tank needs asked until it comes (src/tank/client/keep-loading.ts), on made-up timers, a made-up network and
// a made-up page shown or hidden: each request waits until the test answers it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepLoading } from './keep-loading.ts';

/** The window's `online` events. */
let network: EventTarget;
/** The page, shown or hidden, and its `visibilitychange` events. */
let page: EventTarget & { hidden: boolean };

beforeEach(() => {
    vi.useFakeTimers();
    network = new EventTarget();
    page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('window', {
        setTimeout: (run: () => void, wait: number) => setTimeout(run, wait),
        addEventListener: (type: string, listener: () => void) => network.addEventListener(type, listener)
    });
    vi.stubGlobal('document', page);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const online = () => network.dispatchEvent(new Event('online'));

/** Node's process, which the page's types do not know: its listeners for an uncaught rejection. */
interface Uncaught {
    listeners(event: 'unhandledRejection'): ((reason: unknown) => void)[];
    removeAllListeners(event: 'unhandledRejection'): void;
    on(event: 'unhandledRejection', listener: (reason: unknown) => void): void;
}
const { process } = globalThis as unknown as { process: Uncaught };

/** The page hidden, or shown again. */
const show = (shown: boolean) => {
    page.hidden = !shown;
    page.dispatchEvent(new Event('visibilitychange'));
};

/** Starts asking: the requests made so far, each answered or failed by hand, and what was said. */
function start(failedOnce?: boolean, slowly?: boolean) {
    const requests: { answer: (fish: string) => void; fail: () => void }[] = [];
    const said: string[] = [];
    keepLoading(
        () => new Promise<string>((answer, fail) => requests.push({ answer, fail: () => fail(new Error('503')) })),
        (fish) => said.push(fish),
        { failed: () => said.push('failed'), failedOnce, slowly }
    );
    return { requests, said };
}

const MINUTE = 60_000;

describe('the list asked until it comes', () => {
    it('hands the answer over, then asks no more, the network back or not', async () => {
        const { requests, said } = start();
        requests[0]?.answer('fish');
        await vi.runAllTimersAsync();
        online();
        await vi.runAllTimersAsync();
        expect(said).toEqual(['fish']);
        expect(requests).toHaveLength(1);
    });

    it('says each failure, and asks again 10 s later, twice', async () => {
        const { requests, said } = start();
        requests[0]?.fail();
        await vi.advanceTimersByTimeAsync(9_999);
        expect(said).toEqual(['failed']);
        expect(requests).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(requests).toHaveLength(2);
        requests[1]?.fail();
        await vi.advanceTimersByTimeAsync(10_000);
        expect(requests).toHaveLength(3);
        requests[2]?.fail();
        await vi.runAllTimersAsync();
        expect(requests).toHaveLength(3);
        expect(said).toEqual(['failed', 'failed', 'failed']);
    });

    it('asks at once when the network comes back, the next try then 10 s after that one fails', async () => {
        const { requests, said } = start();
        requests[0]?.fail();
        await vi.advanceTimersByTimeAsync(5_000);
        online();
        expect(requests).toHaveLength(2);
        requests[1]?.fail();
        await vi.advanceTimersByTimeAsync(9_999);
        expect(requests).toHaveLength(2);
        await vi.advanceTimersByTimeAsync(1);
        expect(requests).toHaveLength(3);
        requests[2]?.answer('fish');
        await vi.runAllTimersAsync();
        expect(said).toEqual(['failed', 'failed', 'fish']);
    });

    it('asks one at a time: the network back during a request, asked again at once if it fails', async () => {
        const { requests, said } = start();
        online();
        expect(requests).toHaveLength(1);
        requests[0]?.fail();
        await vi.advanceTimersByTimeAsync(0);
        expect(requests).toHaveLength(2);
        requests[1]?.answer('fish');
        await vi.runAllTimersAsync();
        expect(said).toEqual(['failed', 'fish']);
        expect(requests).toHaveLength(2);
    });

    it('lets an error in what takes the answer through, uncaught: no failure said, not asked again', async () => {
        // Node's listeners for an uncaught rejection, Vitest's among them, set aside while this one is caught here
        const theirs = process.listeners('unhandledRejection');
        const uncaught: unknown[] = [];
        process.removeAllListeners('unhandledRejection');
        process.on('unhandledRejection', (reason) => uncaught.push(reason));
        try {
            const requests: (() => void)[] = [];
            const said: string[] = [];
            keepLoading(
                () => new Promise<void>((answer) => requests.push(answer)),
                () => {
                    throw new Error('startSchool broke');
                },
                { failed: () => said.push('failed') }
            );
            requests[0]?.();
            await vi.waitFor(() => expect(uncaught).toEqual([new Error('startSchool broke')]));
            await vi.runAllTimersAsync();
            expect(said).toEqual([]);
            expect(requests).toHaveLength(1);
        } finally {
            process.removeAllListeners('unhandledRejection');
            for (const listener of theirs) process.on('unhandledRejection', listener);
        }
    });

    it('asks no more when the network came back during a request that brought the answer', async () => {
        const { requests, said } = start();
        online();
        requests[0]?.answer('fish');
        await vi.runAllTimersAsync();
        expect(said).toEqual(['fish']);
        expect(requests).toHaveLength(1);
    });
});

describe('an answer that failed once already, elsewhere', () => {
    it('is asked again 10 s later, not at once, and that try counts: one more after it', async () => {
        const { requests, said } = start(true);
        expect(requests).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(9_999);
        expect(requests).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(requests).toHaveLength(1);
        requests[0]?.fail();
        await vi.advanceTimersByTimeAsync(10_000);
        expect(requests).toHaveLength(2);
        requests[1]?.fail();
        await vi.runAllTimersAsync();
        expect(requests).toHaveLength(2);
        expect(said).toEqual(['failed', 'failed']);
    });

    it('is asked at once when the network comes back', async () => {
        const { requests, said } = start(true);
        online();
        expect(requests).toHaveLength(1);
        requests[0]?.answer('fish');
        await vi.runAllTimersAsync();
        expect(said).toEqual(['fish']);
        expect(requests).toHaveLength(1);
    });
});

/** Asked slowly, its first request and both quick retries failed. */
async function failedQuickly() {
    const asking = start(false, true);
    for (let at = 0; at < 3; at++) {
        await vi.advanceTimersByTimeAsync(at ? 10_000 : 0);
        asking.requests[at]?.fail();
    }
    await vi.advanceTimersByTimeAsync(0);
    return asking;
}

describe('what the tank cannot swim without, asked slowly past the quick retries', () => {
    it('waits 2 minutes, then twice as long each time, 30 minutes at most, for as long as it fails', async () => {
        const { requests } = await failedQuickly();
        for (const wait of [2, 4, 8, 16, 30, 30]) {
            const before = requests.length;
            await vi.advanceTimersByTimeAsync(wait * MINUTE - 1);
            expect(requests).toHaveLength(before);
            await vi.advanceTimersByTimeAsync(1);
            expect(requests).toHaveLength(before + 1);
            requests.at(-1)?.fail();
            await vi.advanceTimersByTimeAsync(0);
        }
    });

    it('asks no more once it comes', async () => {
        const { requests, said } = await failedQuickly();
        await vi.advanceTimersByTimeAsync(2 * MINUTE);
        requests.at(-1)?.answer('fish');
        await vi.advanceTimersByTimeAsync(24 * 60 * MINUTE);
        show(false);
        show(true);
        expect(requests).toHaveLength(4);
        expect(said.at(-1)).toBe('fish');
    });

    it('asks nothing while the page is hidden: a try due then waits until it shows', async () => {
        const { requests } = await failedQuickly();
        show(false);
        await vi.advanceTimersByTimeAsync(60 * MINUTE);
        expect(requests).toHaveLength(3);
        show(true);
        expect(requests).toHaveLength(4);
        // Shown again before the next try is due: nothing more
        requests.at(-1)?.fail();
        await vi.advanceTimersByTimeAsync(0);
        show(false);
        show(true);
        expect(requests).toHaveLength(4);
    });
});
