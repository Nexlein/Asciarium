import { describe, expect, it } from 'vitest';
import type { Pixels } from './png.ts';
import { readPng, writePng } from './png.ts';

describe('a PNG', () => {
    it.each([1, 3] as const)('of %i channels reads back as it was written', (channels) => {
        const [width, height] = [5, 3];
        const data = Uint8Array.from({ length: width * height * channels }, (_, at) => (at * 47) % 256);
        const pixels: Pixels = { width, height, channels, data };
        const file = writePng(pixels);
        expect(file.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        // The last chunk is the same in every PNG: no length, its name, and its checksum, which a browser checks
        expect(file.subarray(-12).toString('hex')).toBe('0000000049454e44ae426082');
        expect(readPng(file)).toEqual(pixels);
    });
});
