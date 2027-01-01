// The buttons that show the fish just made to someone (src/tank/panes/share-button.ts), in a browser made up: the
// share menu under a finger, a copy of the link else. The browser test (e2e/tank-fish-link.spec.ts) makes the fish.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { numbered } from '../../../tests/fixtures.ts';
import { fetchPainter, fishFile } from '../card/download.ts';
import { offerToTake } from '../card/take-away.ts';
import { COPY, SHARE } from '../pixel-art/icons.ts';
import { showIcon } from './pill.ts';
import { createShare } from './share-button.ts';
import type { shareParts } from './share-button.ts';

vi.mock('./pill.ts', () => ({ showIcon: vi.fn() }));
vi.mock('../card/take-away.ts', () => ({ offerToTake: vi.fn(() => ({ hidePopover: closed })) }));
vi.mock('../card/download.ts', () => ({ fetchPainter: vi.fn(), fishFile: vi.fn(() => painting) }));

const closed = vi.fn();
const BULLE = { ...numbered(43), name: 'Bulle' };
const LINK = 'https://asciarium.nexlein.dev/fish/43';
const SAYS = 'My fish Bulle swims in Asciarium.';
const PICTURE = new File(['x'], 'asciarium-bulle-43.png', { type: 'image/png' });
/** What the browser's menu is handed, its link in the text beside the picture, or alone. */
const PICTURED = { title: 'Asciarium', text: `${SAYS} ${LINK}`, files: [PICTURE] };
const LINKED = { title: 'Asciarium', text: SAYS, url: LINK };

/** The visitor's pointer, a finger or not; what the browser's menu does with what it is given; what was copied. */
let finger: boolean;
let share: ReturnType<typeof vi.fn<(data: ShareData) => Promise<void>>>;
let copied: string[];
/** The picture on its way from the painter. */
let painting: Promise<File | undefined>;
beforeEach(() => {
    vi.clearAllMocks();
    painting = Promise.resolve(PICTURE);
    vi.useFakeTimers();
    finger = true;
    share = vi.fn(() => Promise.resolve());
    copied = [];
    vi.stubGlobal('window', { matchMedia: () => ({ matches: finger }), setTimeout, clearTimeout });
    vi.stubGlobal('location', { origin: 'https://asciarium.nexlein.dev' });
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
const part = () =>
    Object.assign(new EventTarget(), {
        hidden: true,
        textContent: '',
        setAttribute: vi.fn(),
        removeAttribute: vi.fn()
    });

/** The button in the page, not offered yet: its parts, a press on it, and what the status line says. */
function start() {
    const parts = {
        row: part(),
        button: part(),
        icon: part(),
        word: part(),
        download: part(),
        downloadIcon: part(),
        said: part()
    };
    const made = createShare(parts as unknown as NonNullable<ReturnType<typeof shareParts>>, 'en');
    const press = async () => {
        parts.button.dispatchEvent(new Event('click'));
        await vi.advanceTimersByTimeAsync(0);
    };
    return { ...parts, offer: made.offer.bind(made), press };
}

/** The fish the other button takes away. */
const taken = () => vi.mocked(offerToTake).mock.lastCall?.[0].fish();

describe('the fish just made', () => {
    it("goes to the device's share menu, its picture and its link, under a finger", async () => {
        const { row, button, icon, word, download, said, offer, press } = start();
        offer(BULLE);
        // What paints it comes before the press, which would have to wait for it
        expect(fetchPainter).toHaveBeenCalledOnce();
        expect(download.setAttribute).toHaveBeenLastCalledWith('aria-label', 'Download (Bulle)');
        expect([row.hidden, word.textContent]).toEqual([false, 'Share']);
        expect(button.setAttribute).toHaveBeenLastCalledWith('aria-label', 'Share (Bulle)');
        expect(showIcon).toHaveBeenLastCalledWith(icon, SHARE);
        await press();
        expect(share.mock.calls).toEqual([[PICTURED]]);
        expect([copied, said.textContent]).toEqual([[], '']);
    });

    it('goes by its link alone where the menu takes no picture, or none could be painted in time', async () => {
        const { offer, press } = start();
        offer(BULLE);
        vi.stubGlobal('navigator', { canShare: ({ files }: ShareData) => !files, share });
        await press();
        expect(fishFile).not.toHaveBeenCalled();
        vi.stubGlobal('navigator', { canShare: () => true, share });
        painting = Promise.resolve(undefined);
        await press();
        // What paints it still on its way, four seconds after the press
        painting = new Promise(() => undefined);
        await press();
        await vi.advanceTimersByTimeAsync(3_900);
        expect(share).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(200);
        expect(share.mock.calls).toEqual([[LINKED], [LINKED], [LINKED]]);
    });

    it('is painted once for two presses, the button unavailable meanwhile', async () => {
        const { button, offer, press } = start();
        const painted = Promise.withResolvers<File>();
        painting = painted.promise;
        offer(BULLE);
        await press();
        await press();
        expect(button.setAttribute).toHaveBeenLastCalledWith('aria-disabled', 'true');
        expect([vi.mocked(fishFile).mock.calls.length, share.mock.calls.length]).toEqual([1, 0]);
        painted.resolve(PICTURE);
        await vi.advanceTimersByTimeAsync(0);
        expect(button.removeAttribute).toHaveBeenLastCalledWith('aria-disabled');
        expect(share.mock.calls).toEqual([[PICTURED]]);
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

    it('leaves the button to the fish offered since, when the menu fails for the one before', async () => {
        const { button, word, offer, press } = start();
        const menu = Promise.withResolvers<void>();
        share.mockReturnValueOnce(menu.promise);
        offer(BULLE);
        await press();
        offer({ ...numbered(44), name: 'Ada' });
        menu.reject(new DOMException('', 'NotAllowedError'));
        await vi.advanceTimersByTimeAsync(0);
        expect([copied, word.textContent]).toEqual([[], 'Share']);
        expect(button.setAttribute).toHaveBeenLastCalledWith('aria-label', 'Share (Ada)');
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

    it('is the last one offered, to share and to take away, and none once it swims no more', async () => {
        const { row, offer, press } = start();
        offer(BULLE);
        expect(taken()).toBe(BULLE);
        const ada = { ...numbered(44), name: 'Ada' };
        offer(ada);
        await press();
        expect(vi.mocked(fishFile).mock.calls).toEqual([[ada, 'picture', 'en']]);
        expect(share.mock.lastCall?.[0].text).toContain(LINK.replace('43', '44'));
        expect(taken()).toBe(ada);
        closed.mockClear();
        offer(undefined);
        expect([row.hidden, taken()]).toEqual([true, undefined]);
        // Its menu with it
        expect(closed).toHaveBeenCalledOnce();
    });
});
