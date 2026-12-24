// The button that shows the fish just made to someone (src/tank/panes/share-button.ts), in a browser made up: the
// share menu under a finger, a copy of the link else. The browser test (e2e/tank-fish-link.spec.ts) makes the fish.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COPY, SHARE } from '../pixel-art/icons.ts';
import { showIcon } from './pill.ts';
import { createShare } from './share-button.ts';
import type { shareParts } from './share-button.ts';

vi.mock('./pill.ts', () => ({ showIcon: vi.fn() }));

const BULLE = { name: 'Bulle', number: 43 };
const LINK = 'https://asciarium.nexlein.dev/?fish=43';

/** The visitor's pointer, a finger or not; what the browser's menu does with what it is given; what was copied. */
let finger: boolean;
let share: ReturnType<typeof vi.fn<(data: ShareData) => Promise<void>>>;
let copied: string[];
beforeEach(() => {
    vi.useFakeTimers();
    finger = true;
    share = vi.fn(() => Promise.resolve());
    copied = [];
    vi.stubGlobal('window', { matchMedia: () => ({ matches: finger }), setTimeout, clearTimeout });
    vi.stubGlobal('location', { origin: 'https://asciarium.nexlein.dev', pathname: '/' });
    vi.stubGlobal('navigator', {
        canShare: () => true,
        share,
        clipboard: { writeText: async (text: string) => void copied.push(text) }
    });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

/** A part of the page, hidden and empty. */
const part = () => Object.assign(new EventTarget(), { hidden: true, textContent: '', setAttribute: vi.fn() });

/** The button in the page, not offered yet: its parts, a press on it, and what the status line says. */
function start() {
    const parts = { button: part(), icon: part(), word: part(), said: part() };
    const made = createShare(parts as unknown as NonNullable<ReturnType<typeof shareParts>>, 'en');
    const press = async () => {
        parts.button.dispatchEvent(new Event('click'));
        await vi.advanceTimersByTimeAsync(0);
    };
    return { ...parts, offer: made.offer.bind(made), press };
}

describe('the fish just made', () => {
    it("goes to the device's share menu, under a finger", async () => {
        const { button, icon, word, said, offer, press } = start();
        offer(BULLE);
        expect([button.hidden, word.textContent]).toEqual([false, 'Share']);
        expect(button.setAttribute).toHaveBeenLastCalledWith('aria-label', 'Share (Bulle)');
        expect(showIcon).toHaveBeenLastCalledWith(icon, SHARE);
        await press();
        expect(share.mock.calls).toEqual([
            [{ title: 'Asciarium', text: 'My fish Bulle swims in Asciarium.', url: LINK }]
        ]);
        expect([copied, said.textContent]).toEqual([[], '']);
    });

    it('has its link copied with a mouse, or with no menu that takes it, and that is said for a moment', async () => {
        const { clipboard } = navigator;
        const without: [string, () => void][] = [
            ['a mouse', () => (finger = false)],
            ['refused', () => vi.stubGlobal('navigator', { canShare: () => false, share, clipboard })],
            ['no menu', () => vi.stubGlobal('navigator', { clipboard })]
        ];
        for (const [why, set] of without) {
            copied = [];
            finger = true;
            set();
            const { icon, word, said, offer, press } = start();
            offer(BULLE);
            expect(word.textContent, why).toBe('Copy link');
            await press();
            expect([copied, said.textContent], why).toEqual([[LINK], 'Link copied.']);
            await vi.advanceTimersByTimeAsync(2_000);
            expect(said.textContent, why).toBe('');
            expect(showIcon, why).toHaveBeenLastCalledWith(icon, COPY);
        }
        expect(share).not.toHaveBeenCalled();
    });

    it('has its link copied when the menu fails, not when the visitor closes it or has it open', async () => {
        const { icon, word, offer, press } = start();
        offer(BULLE);
        for (const quiet of ['AbortError', 'InvalidStateError']) {
            share.mockRejectedValueOnce(new DOMException('', quiet));
            await press();
            expect(copied, quiet).toEqual([]);
        }
        expect(word.textContent).toBe('Share');
        share.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
        await press();
        expect(copied).toEqual([LINK]);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(showIcon).toHaveBeenLastCalledWith(icon, COPY);
    });

    it('has a button that copies from then on once its menu failed, the copy tried so late after the press refused too', async () => {
        const { button, word, said, offer, press } = start();
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('no gesture'));
        offer(BULLE);
        share.mockRejectedValueOnce(new DOMException('', 'DataError'));
        await press();
        expect([copied, said.textContent]).toEqual([[], 'The link could not be copied.']);
        expect(word.textContent).toBe('Copy link');
        expect(button.setAttribute).toHaveBeenLastCalledWith('aria-label', 'Copy link (Bulle)');
        await press();
        expect([share.mock.calls.length, write.mock.calls.length, copied]).toEqual([1, 2, [LINK]]);
    });

    it('is the last one offered, and none once it swims no more', async () => {
        const { button, offer, press } = start();
        offer(BULLE);
        offer({ name: 'Ada', number: 44 });
        await press();
        expect(share.mock.calls.map(([{ url }]) => url)).toEqual([LINK.replace('43', '44')]);
        offer(undefined);
        expect(button.hidden).toBe(true);
    });
});
