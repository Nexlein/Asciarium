import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { briefly, copyText } from './outcome.ts';

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('what a press says for a moment', () => {
    it('goes after it, and what is said meanwhile stays as long', () => {
        let line: string | undefined;
        const say = briefly<string>((said) => {
            line = said;
        });
        say('Link copied.');
        vi.advanceTimersByTime(1500);
        say('Text copied.');
        vi.advanceTimersByTime(1500);
        expect(line).toBe('Text copied.');
        vi.advanceTimersByTime(600);
        expect(line).toBeUndefined();
    });
});

describe('a copy', () => {
    it('says whether the browser let it, one with no clipboard too', async () => {
        const writeText = vi.fn(() => Promise.resolve());
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        expect(await copyText('a fish')).toBe(true);
        expect(writeText).toHaveBeenCalledWith('a fish');
        writeText.mockReturnValue(Promise.reject(new Error('refused')));
        expect(await copyText('a fish')).toBe(false);
        vi.stubGlobal('navigator', {});
        expect(await copyText('a fish')).toBe(false);
    });
});
