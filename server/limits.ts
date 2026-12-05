// The limits per network and for the whole tank ([ADR 0007](../docs/adr/0007-no-captcha.md)): fixed windows on UTC
// hours and days, counted in the store under keyed hashes of the network only, never the IP
// ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)).
import { ERRORS } from '../shared/api.ts';
import { json } from './http.ts';
import type { Network } from './network.ts';
import { hashNetwork, utcDay, utcHour } from './network.ts';
import { LIMITS } from './rules.ts';
import type { Store } from './store/store.ts';

const HOUR_S = 60 * 60;
const DAY_S = 24 * HOUR_S;

/** 429, with the seconds left in the window that refused: a UTC hour or day. */
function refuse(error: 'too-many' | 'tank-full', now: number, windowS: number): Response {
    const windowMs = windowS * 1000;
    const end = (Math.floor(now / windowMs) + 1) * windowMs;
    return json({ error }, ERRORS[error], { 'Retry-After': String(Math.ceil((end - now) / 1000)) });
}

/** Counts a new fish against its network's limits, then the tank's: the error answer, or undefined when it may swim.
 * The tank counts only fish that passed their network, so one network cannot fill it. */
export async function limitFish(
    store: Store,
    ipKey: Uint8Array,
    network: Network,
    now: number
): Promise<Response | undefined> {
    const address = hashNetwork(ipKey, network.address, now);
    const block = hashNetwork(ipKey, network.block, now);
    const [hour, day] = [utcHour(now), utcDay(now)];
    const [addressHour = 0, addressDay = 0, blockHour = 0, blockDay = 0] = await store.count([
        { key: `limit:fish:address:${hour}:${address}`, ttl: HOUR_S },
        { key: `limit:fish:address:${day}:${address}`, ttl: DAY_S },
        { key: `limit:fish:block:${hour}:${block}`, ttl: HOUR_S },
        { key: `limit:fish:block:${day}:${block}`, ttl: DAY_S }
    ]);
    const { fishPerAddress, fishPerBlock } = LIMITS;
    if (addressDay > fishPerAddress.day || blockDay > fishPerBlock.day) return refuse('too-many', now, DAY_S);
    if (addressHour > fishPerAddress.hour || blockHour > fishPerBlock.hour) return refuse('too-many', now, HOUR_S);
    const [tank = 0] = await store.count([{ key: `limit:tank:${day}`, ttl: DAY_S }]);
    return tank > LIMITS.tankPerDay ? refuse('tank-full', now, DAY_S) : undefined;
}

/** Counts a report against its address's limit: the error answer, or undefined when it may be taken. */
export async function limitReports(
    store: Store,
    ipKey: Uint8Array,
    network: Network,
    now: number
): Promise<Response | undefined> {
    const address = hashNetwork(ipKey, network.address, now);
    const [reports = 0] = await store.count([{ key: `limit:report:${utcDay(now)}:${address}`, ttl: DAY_S }]);
    return reports > LIMITS.reportsPerDay ? refuse('too-many', now, DAY_S) : undefined;
}
