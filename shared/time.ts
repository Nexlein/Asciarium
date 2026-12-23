// Time units, named once: seconds for what Redis keeps and Retry-After, milliseconds for the clock (`Date.now()`). In
// shared/ because the form token's window (shared/api.ts) counts in them too, and shared/ imports nothing of server/.

/** An hour and a day, in seconds: the windows of the limits. */
export const HOUR_S = 60 * 60;
export const DAY_S = 24 * HOUR_S;

/** A minute, an hour and a day, in milliseconds. */
export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = HOUR_S * 1000;
export const DAY_MS = DAY_S * 1000;

/** When the window of `windowS` seconds that holds `now` ends, in milliseconds: UTC hours and days start at multiples
 * of their length. */
export function windowEnd(now: number, windowS: number): number {
    const windowMs = windowS * 1000;
    return (Math.floor(now / windowMs) + 1) * windowMs;
}
