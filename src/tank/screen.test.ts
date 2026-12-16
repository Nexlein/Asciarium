import { afterEach, describe, expect, it, vi } from 'vitest';
import { device, screen } from './screen.ts';

/** A window of `width` by `height` CSS pixels, a finger its pointer when `touch`: its matchMedia reads the media
 * features screen.ts asks for, and fails on any other. */
function windowOf(width: number, height: number, touch: boolean) {
    const holds = (feature: string) => {
        const size = /^\((width|height) <= (\d+)px\)$/.exec(feature);
        if (size) return (size[1] === 'width' ? width : height) <= Number(size[2]);
        if (feature === '(pointer: coarse)') return touch;
        throw new Error(`no stub for ${feature}`);
    };
    vi.stubGlobal('window', {
        matchMedia: (query: string) => ({
            matches: query.split(', ').some((list) => list.split(' and ').every(holds))
        })
    });
    return { screen: screen(), device: device() };
}

describe('the screen and the device', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('takes a phone either way up for a phone, and lays a phone on its side out wide', () => {
        expect(windowOf(390, 844, true)).toEqual({ screen: 'phone', device: 'phone' });
        expect(windowOf(844, 390, true)).toEqual({ screen: 'wide', device: 'phone' });
        expect(windowOf(640, 360, true)).toEqual({ screen: 'phone', device: 'phone' });
    });

    it('keeps a computer as it was: a narrow window a phone, a short one wide', () => {
        expect(windowOf(1440, 900, false)).toEqual({ screen: 'wide', device: 'wide' });
        expect(windowOf(600, 900, false)).toEqual({ screen: 'phone', device: 'phone' });
        expect(windowOf(1280, 500, false)).toEqual({ screen: 'wide', device: 'wide' });
    });

    it('keeps a tablet wide either way up, a phone held side on up to 640 pixels high', () => {
        expect(windowOf(1024, 768, true)).toEqual({ screen: 'wide', device: 'wide' });
        expect(windowOf(768, 1024, true)).toEqual({ screen: 'wide', device: 'wide' });
        expect(windowOf(1000, 640, true)).toEqual({ screen: 'wide', device: 'phone' });
        expect(windowOf(1000, 641, true)).toEqual({ screen: 'wide', device: 'wide' });
    });
});
