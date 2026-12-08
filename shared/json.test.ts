import { describe, expect, it } from 'vitest';
import { fieldsOf, parseJson } from './json.ts';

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
