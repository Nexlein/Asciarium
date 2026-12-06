// What every test shares, whatever it runs in (unit tests, store contract, local API, browser tests): one place, so
// the tests cannot drift apart.
import type { FishParts } from '../shared/fish.ts';

/** The fish the tests make when its parts are not what they test: name it Nemo. */
export const NEMO: FishParts = {
    tail: '><',
    body: '(',
    eye: '°',
    size: 3,
    colours: { tail: 30, body: 200, eye: 'ink' }
};
