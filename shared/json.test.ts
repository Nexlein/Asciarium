import { describe, expect, it } from 'vitest';
import { fieldsOf, keysOf, parseJson, recordOf } from './json.ts';

describe('parseJson and fieldsOf', () => {
    it('take a JSON object', () => {
        expect(fieldsOf(parseJson('{"a":1}'))).toEqual({ a: 1 });
    });

    it.each([['[]'], ['"fish"'], ['null'], ['1'], ['{'], ['']])('refuse %s', (text) => {
        expect(fieldsOf(parseJson(text))).toBeUndefined();
    });

    it('read any JSON value, and only broken text as undefined', () => {
        expect(parseJson('[]')).toEqual([]);
        expect(parseJson('null')).toBeNull();
        expect(parseJson('{')).toBeUndefined();
    });
});

describe('keysOf and recordOf', () => {
    it('keep the keys in their order: the API sends a fish’s parts in it', () => {
        expect(keysOf({ tail: 1, body: 2, eye: 3 })).toEqual(['tail', 'body', 'eye']);
        const record = recordOf(['b', 'a'], (key) => key.toUpperCase());
        expect(record).toEqual({ b: 'B', a: 'A' });
        expect(Object.keys(record)).toEqual(['b', 'a']);
    });
});
