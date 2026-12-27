// PNG files with Node's own zlib, for the picture of a fish (draw.ts) and what it is made from (sheets.ts): 8 bits a
// channel, one channel of grey or three of colour, every row as it is (filter 0). Reads the files it writes, no other.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

/** A drawing: its pixels row after row, `channels` bytes each. */
export interface Pixels {
    width: number;
    height: number;
    channels: 1 | 3;
    data: Uint8Array;
}

const SIGNATURE = Buffer.from('\u0089PNG\r\n\u001A\n', 'latin1');
/** What a PNG calls each number of channels. */
const COLOUR_TYPE = { 1: 0, 3: 2 } as const;
/** Where the header's fields and the first chunk after it start: a signature, a length, a name, 13 bytes, a sum. */
const [HEADER, AFTER_HEADER] = [16, 33];

function chunk(type: string, data: Uint8Array): Buffer {
    const named = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const ends = Buffer.alloc(8);
    ends.writeUInt32BE(data.length, 0);
    ends.writeUInt32BE(crc32(named), 4);
    return Buffer.concat([ends.subarray(0, 4), named, ends.subarray(4)]);
}

export function writePng({ width, height, channels, data }: Pixels, level = 6): Buffer<ArrayBuffer> {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, COLOUR_TYPE[channels]], 8);
    const row = width * channels;
    const rows = Buffer.alloc((row + 1) * height);
    for (let y = 0; y < height; y += 1) rows.set(data.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
    return Buffer.concat([
        SIGNATURE,
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(rows, { level })),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

export function readPng(file: Buffer): Pixels {
    const [width, height] = [file.readUInt32BE(HEADER), file.readUInt32BE(HEADER + 4)];
    const channels = file[HEADER + 9] === COLOUR_TYPE[3] ? 3 : 1;
    const row = width * channels;
    const rows = inflateSync(file.subarray(AFTER_HEADER + 8, AFTER_HEADER + 8 + file.readUInt32BE(AFTER_HEADER)));
    const data = new Uint8Array(row * height);
    for (let y = 0; y < height; y += 1) data.set(rows.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)), y * row);
    return { width, height, channels, data };
}
