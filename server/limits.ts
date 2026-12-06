// The limits per network and for the whole tank ([ADR 0007](../docs/adr/0007-no-captcha.md)): fixed windows on UTC
// hours and days, counted in the store under keyed hashes of the network only, never the IP
// ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)).
import { ERRORS } from '../shared/api.ts';
import { json } from './http.ts';
import type { Network } from './network.ts';
import { HOUR_S, hashNetwork, utcDay, utcHour } from './network.ts';
import { LIMITS } from './rules.ts';
import type { Counter, Store } from './store/store.ts';

const DAY_S = 24 * HOUR_S;

/** 429, with the seconds left in the window that refused: a UTC hour or day. */
export function refuse(error: 'too-many' | 'tank-full', now: number, windowS: number): Response {
    const windowMs = windowS * 1000;
    const end = (Math.floor(now / windowMs) + 1) * windowMs;
    return json({ error }, ERRORS[error], { 'Retry-After': String(Math.ceil((end - now) / 1000)) });
}

/** A counter, and what a full one answers. */
interface Limit extends Counter {
    error: 'too-many' | 'tank-full';
}

/** Takes from every limit, or answers the 429 of the first that is full. */
async function take(store: Store, limits: readonly Limit[], now: number): Promise<Response | undefined> {
    const full = limits[await store.take(limits)];
    return full ? refuse(full.error, now, full.ttl) : undefined;
}

/** Counts a new fish against its network's limits and the tank's, all or none: the 429 to answer, or undefined when it
 * may swim. A refused attempt counts nowhere, so one address cannot spend its block's quota, nor the tank's. */
export function limitFish(
    store: Store,
    ipKey: Uint8Array,
    network: Network,
    now: number
): Promise<Response | undefined> {
    const address = hashNetwork(ipKey, network.address, now);
    const block = hashNetwork(ipKey, network.block, now);
    const [hour, day] = [utcHour(now), utcDay(now)];
    const { fishPerAddress, fishPerBlock, tankPerDay } = LIMITS;
    // The store answers the first full counter: the tank first, then the days, then the hours
    // ([ADR 0015](../docs/adr/0015-one-fish-per-browser-limits-only-against-scripts.md)). A visitor whose hour and the tank are both full learns that the
    // tank is full until the day ends, not to wait an hour and meet it then
    return take(
        store,
        [
            { key: `limit:tank:${day}`, ttl: DAY_S, max: tankPerDay, error: 'tank-full' },
            { key: `limit:fish:address:${day}:${address}`, ttl: DAY_S, max: fishPerAddress.day, error: 'too-many' },
            { key: `limit:fish:block:${day}:${block}`, ttl: DAY_S, max: fishPerBlock.day, error: 'too-many' },
            { key: `limit:fish:address:${hour}:${address}`, ttl: HOUR_S, max: fishPerAddress.hour, error: 'too-many' },
            { key: `limit:fish:block:${hour}:${block}`, ttl: HOUR_S, max: fishPerBlock.hour, error: 'too-many' }
        ],
        now
    );
}

/** Counts a report against its address's limit: the 429 to answer, or undefined when it may be taken. */
export function limitReports(
    store: Store,
    ipKey: Uint8Array,
    network: Network,
    now: number
): Promise<Response | undefined> {
    const address = hashNetwork(ipKey, network.address, now);
    const key = `limit:report:${utcDay(now)}:${address}`;
    return take(store, [{ key, ttl: DAY_S, max: LIMITS.reportsPerDay, error: 'too-many' }], now);
}
