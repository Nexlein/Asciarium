// What the tank needs asked until it comes (src/tank/keep-loading.ts), on made-up timers and a made-up network: each
// request waits until the test answers it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepLoading } from './keep-loading.ts';

/** The window's `online` events. */
let network: EventTarget;

beforeEach(() => {
    vi.useFakeTimers();
    network = new EventTarget();
    vi.stubGlobal('window', {
        setTimeout: (run: () => void, wait: number) => setTimeout(run, wait),
        addEventListener: (type: string, listener: () => void) => network.addEventListener(type, listener)
    });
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

/** Starts asking: the requests made so far, each answered or failed by hand, and what was said. */
function start(failedOnce?: boolean) {
    const requests: { answer: (fish: string) => void; fail: () => void }[] = [];
    const said: string[] = [];
    keepLoading(
        () => new Promise<string>((answer, fail) => requests.push({ answer, fail: () => fail(new Error('503')) })),
        (fish) => said.push(fish),
        { failed: () => said.push('failed'), failedOnce }
    );
    return { requests, said };
}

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
