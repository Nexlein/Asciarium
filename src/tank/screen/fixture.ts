// What the unit tests of the screen and the device share (screen.test.ts, draw/water/light.test.ts): a made-up
// matchMedia that reads the media features src/tank/screen/screen.ts asks for.

/** A window's matchMedia, `width` by `height` CSS pixels, a finger its pointer when `touch`: it reads a width or height
 * up to a size and a coarse pointer, joined by "and" and listed by commas, and fails on any other feature. */
export function mediaOf(size: { width: number; height: number; touch: boolean }) {
    const holds = (feature: string) => {
        const range = /^\((width|height) <= (\d+)px\)$/.exec(feature);
        if (range) return size[range[1] as 'width' | 'height'] <= Number(range[2]);
        if (feature === '(pointer: coarse)') return size.touch;
        throw new Error(`no stub for ${feature}`);
    };
    return (query: string) => ({ matches: query.split(', ').some((list) => list.split(' and ').every(holds)) });
}
