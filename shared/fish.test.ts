import { describe, expect, it } from 'vitest';
import { BODIES, COLOURS, EYES, SIZES, TAILS, drawFish, isFishId, readParts } from './fish.ts';
import type { FishParts } from './fish.ts';

const nemo: FishParts = { tail: '><', body: '(', eye: '°', size: 3, colour: 'sea' };

const everyShape = TAILS.flatMap((tail) =>
    BODIES.flatMap((body) =>
        EYES.flatMap((eye) => SIZES.map((size): FishParts => ({ tail, body, eye, size, colour: 'sea' })))
    )
);

describe('parts', () => {
    it.each([
        ['tails', TAILS],
        ['bodies', BODIES],
        ['eyes', EYES],
        ['sizes', SIZES],
        ['colours', COLOURS]
    ])('%s are unique', (_list, values) => {
        expect(new Set<unknown>(values).size).toBe(values.length);
    });

    it('make 648 shapes, before the colour', () => {
        expect(everyShape).toHaveLength(648);
    });

    it('use only characters that turn round cleanly: a pair, or one that looks the same both ways', () => {
        const turning = new Set('<>(){}[]');
        const symmetric = new Set('°oO*@x#=~-');
        const used = new Set([...TAILS, ...BODIES, ...EYES].flatMap((part) => Array.from(part)));
        expect([...used].filter((char) => !turning.has(char) && !symmetric.has(char))).toEqual([]);
    });
});

describe('drawFish', () => {
    it('draws tail, body times size, eye and mouth, swimming right', () => {
        expect(drawFish(nemo)).toBe('><(((°>');
        expect(drawFish({ ...nemo, tail: '}<', body: '{', eye: 'o', size: 2 })).toBe('}<{{o>');
    });

    it('turns the fish round to swim left', () => {
        expect(drawFish(nemo, 'left')).toBe('<°)))><');
        expect(drawFish({ ...nemo, tail: '}<', body: '{', eye: 'o', size: 2 }, 'left')).toBe('<o}}>{');
        expect(drawFish({ ...nemo, tail: ']<', body: '[', eye: '@', size: 4 }, 'left')).toBe('<@]]]]>[');
    });

    it('keeps every fish on one line of 8 characters at most, the same width both ways', () => {
        for (const parts of everyShape) {
            const right = drawFish(parts);
            expect(right.length).toBeLessThanOrEqual(8);
            expect(drawFish(parts, 'left')).toHaveLength(right.length);
        }
    });
});

describe('readParts', () => {
    it('takes the five parts of a valid value, and nothing else', () => {
        expect(readParts({ ...nemo, name: 'Nemo', number: 0 })).toEqual(nemo);
    });

    it.each([
        ['a missing part', { tail: '><', body: '(', eye: '°', size: 3 }],
        ['an unknown tail', { ...nemo, tail: '<>' }],
        ['an unknown colour', { ...nemo, colour: 'signal' }],
        ['a size out of the list', { ...nemo, size: 9 }],
        ['a size as text', { ...nemo, size: '3' }],
        ['a part as a list', { ...nemo, body: ['('] }],
        ['null', null],
        ['a string', '><(((°>'],
        ['a list', [nemo]],
        ['parts hidden in __proto__', JSON.parse(`{"__proto__": ${JSON.stringify(nemo)}}`)]
    ])('refuses %s', (_label, value) => {
        expect(readParts(value)).toBeUndefined();
    });
});

describe('isFishId', () => {
    it('accepts the ids the server makes', () => {
        expect(isFishId(crypto.randomUUID())).toBe(true);
    });

    it.each([
        ['upper case', crypto.randomUUID().toUpperCase()],
        ['another UUID version', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'],
        ['braces', `{${crypto.randomUUID()}}`],
        ['another UUID variant', crypto.randomUUID().replace(/-[89ab]([\da-f]{3}-[\da-f]{12})$/, '-c$1')],
        ['a number', 0],
        ['nothing', undefined]
    ])('refuses %s', (_label, value) => {
        expect(isFishId(value)).toBe(false);
    });
});
