import { describe, expect, it } from 'vitest';
import {
    BODIES,
    EYES,
    HUE_MAX,
    SIZES,
    TAILS,
    drawFish,
    fishSegments,
    isFishId,
    readFish,
    readFishNumber,
    readParts
} from './fish.ts';
import type { FishParts } from './fish.ts';
import { NEMO } from '../tests/fixtures.ts';

const everyShape = TAILS.flatMap((tail) =>
    BODIES.flatMap((body) =>
        EYES.flatMap((eye) => SIZES.map((size): FishParts => ({ ...NEMO, tail, body, eye, size })))
    )
);

describe('parts', () => {
    it.each([
        ['tails', TAILS],
        ['bodies', BODIES],
        ['eyes', EYES],
        ['sizes', SIZES]
    ])('%s are unique', (_list, values) => {
        expect(new Set<unknown>(values).size).toBe(values.length);
    });

    it('make 648 shapes, before the colours', () => {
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
        expect(drawFish(NEMO)).toBe('><(((°>');
        expect(drawFish({ ...NEMO, tail: '}<', body: '{', eye: 'o', size: 2 })).toBe('}<{{o>');
    });

    it('turns the fish round to swim left', () => {
        expect(drawFish(NEMO, 'left')).toBe('<°)))><');
        expect(drawFish({ ...NEMO, tail: '}<', body: '{', eye: 'o', size: 2 }, 'left')).toBe('<o}}>{');
        expect(drawFish({ ...NEMO, tail: ']<', body: '[', eye: '@', size: 4 }, 'left')).toBe('<@]]]]>[');
    });

    it('keeps every fish on one line of 8 characters at most, the same width both ways', () => {
        for (const parts of everyShape) {
            const right = drawFish(parts);
            expect(right.length).toBeLessThanOrEqual(8);
            expect(drawFish(parts, 'left')).toHaveLength(right.length);
        }
    });
});

describe('fishSegments', () => {
    it('colours the tail, the body, the eye, and the mouth like the body', () => {
        expect(fishSegments(NEMO)).toEqual([
            { text: '><', colour: 30 },
            { text: '(((', colour: 200 },
            { text: '°', colour: 'ink' },
            { text: '>', colour: 200 }
        ]);
    });

    it('keeps each colour on its part when the fish swims left', () => {
        expect(fishSegments(NEMO, 'left')).toEqual([
            { text: '<', colour: 200 },
            { text: '°', colour: 'ink' },
            { text: ')))', colour: 200 },
            { text: '><', colour: 30 }
        ]);
    });
});

describe('readParts', () => {
    it('takes the parts and colours of a valid value, and nothing else', () => {
        expect(readParts({ ...NEMO, name: 'Nemo', number: 0, colours: { ...NEMO.colours, mouth: 90 } })).toEqual(NEMO);
    });

    it('takes every hue from 0 to HUE_MAX, and the text colour', () => {
        for (const colour of [0, HUE_MAX, 'ink'] as const) {
            expect(readParts({ ...NEMO, colours: { tail: colour, body: colour, eye: colour } })).toBeDefined();
        }
    });

    it.each([
        ['a missing part', { tail: '><', body: '(', size: 3, colours: NEMO.colours }],
        ['an unknown tail', { ...NEMO, tail: '<>' }],
        ['a size out of the list', { ...NEMO, size: 9 }],
        ['a size as text', { ...NEMO, size: '3' }],
        ['a part as a list', { ...NEMO, body: ['('] }],
        ['no colours', { ...NEMO, colours: undefined }],
        ['colours as a list', { ...NEMO, colours: [30, 200, 'ink'] }],
        ['a missing colour', { ...NEMO, colours: { tail: 30, body: 200 } }],
        ['a hue past HUE_MAX', { ...NEMO, colours: { ...NEMO.colours, eye: HUE_MAX + 1 } }],
        ['a negative hue', { ...NEMO, colours: { ...NEMO.colours, eye: -1 } }],
        ['a hue with decimals', { ...NEMO, colours: { ...NEMO.colours, eye: 12.5 } }],
        ['a hue as text', { ...NEMO, colours: { ...NEMO.colours, eye: '120' } }],
        ['a CSS colour', { ...NEMO, colours: { ...NEMO.colours, eye: 'red' } }],
        ['the signal colour', { ...NEMO, colours: { ...NEMO.colours, eye: 'signal' } }],
        ['not a number', { ...NEMO, colours: { ...NEMO.colours, eye: Number.NaN } }],
        ['null', null],
        ['a string', '><(((°>'],
        ['a list', [NEMO]],
        ['parts hidden in __proto__', JSON.parse(`{"__proto__": ${JSON.stringify(NEMO)}}`)]
    ])('refuses %s', (_label, value) => {
        expect(readParts(value)).toBeUndefined();
    });
});

describe('readFishNumber', () => {
    it('reads a number as an address writes it', () => {
        expect(['0', '7', '42', '9999999999'].map(readFishNumber)).toEqual([0, 7, 42, 9_999_999_999]);
    });

    it('reads nothing else, so one number has one address', () => {
        const others = ['', '01', '00', '-1', '+1', '1.0', '1e3', '0x1', ' 1', '1 ', '12345678901', 'a'];
        expect(others.map(readFishNumber)).toEqual(others.map(() => undefined));
    });
});

describe('readFish', () => {
    const fish = {
        ...NEMO,
        id: '00000000-0000-4000-8000-000000000007',
        number: 7,
        name: 'Nemo',
        createdAt: '2026-12-06T09:30:00.000Z'
    };

    it('takes a fish as the API sends it, and nothing else', () => {
        expect(readFish({ ...fish, owner: 'x', colours: { ...NEMO.colours, mouth: 90 } })).toEqual(fish);
    });

    it('takes its links, the ones it reads back, and no field when none is left', () => {
        const links = { github: 'Nexlein', site: 'https://nexlein.dev' };
        expect(readFish({ ...fish, links })).toEqual({ ...fish, links });
        expect(readFish({ ...fish, links: { github: 'Nexlein', twitter: 'x', site: 'http://x.dev' } })).toEqual({
            ...fish,
            links: { github: 'Nexlein' }
        });
        for (const odd of [{}, { site: 'javascript:alert(1)' }, 'x', null]) {
            expect(readFish({ ...fish, links: odd })).not.toHaveProperty('links');
        }
    });

    it('takes the number 0, the first fish', () => {
        expect(readFish({ ...fish, number: 0 })).toEqual({ ...fish, number: 0 });
    });

    it.each([
        ['bad parts', { ...fish, tail: '<>' }],
        ['no id', { ...fish, id: undefined }],
        ['an id the server never makes', { ...fish, id: 'nemo' }],
        ['a negative number', { ...fish, number: -1 }],
        ['a number with decimals', { ...fish, number: 1.5 }],
        ['a number as text', { ...fish, number: '7' }],
        ['a name that is not text', { ...fish, name: 7 }],
        ['no date', { ...fish, createdAt: undefined }],
        ['a date that is not one', { ...fish, createdAt: 'yesterday' }],
        ['a date not in the server form', { ...fish, createdAt: '2026-12-06' }],
        ['null', null]
    ])('refuses %s', (_label, value) => {
        expect(readFish(value)).toBeUndefined();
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
