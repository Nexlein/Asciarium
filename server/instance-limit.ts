// The first guard of every route but health, before any Redis call ([ADR 0007](../docs/adr/0007-no-captcha.md)): how
// many requests one network sends to this function instance in a UTC hour. Vercel's firewall rule counts each IP; this
// one counts an IPv6 /64 and /48 as one, and costs no command, so a loop from one network cannot spend the month's
// Upstash commands. It lives in this instance's memory, as keyed hashes of the networks, never an IP
// ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)): each instance counts on its own, so it is a floor, not an exact
// limit.
import { refuse } from './limits.ts';
import type { Network } from './network.ts';
import { hashNetwork, utcHour } from './network.ts';
import { INSTANCE_LIMITS } from './rules.ts';

const HOUR_S = 60 * 60;

export class InstanceLimit {
    #hour = '';
    readonly #counts = new Map<string, number>();

    /** Counts a request: undefined when it may go on, or the 429 to send. */
    admit(network: Network, ipKey: Uint8Array, now: number): Response | undefined {
        const hour = utcHour(now);
        if (hour !== this.#hour) {
            this.#hour = hour;
            this.#counts.clear();
        }
        const keys = [
            { key: `block:${hashNetwork(ipKey, network.block, now)}`, max: INSTANCE_LIMITS.perBlockHour },
            { key: `address:${hashNetwork(ipKey, network.address, now)}`, max: INSTANCE_LIMITS.perAddressHour }
        ];
        if (keys.some(({ key, max }) => (this.#counts.get(key) ?? 0) >= max)) return refuse('too-many', now, HOUR_S);
        for (const { key } of keys) {
            // Past this many networks in an hour (addresses rotated inside a block), only the ones already seen and the
            // blocks are counted: the memory stays small, and the block still holds
            if (this.#counts.has(key) || this.#counts.size < INSTANCE_LIMITS.networksKept) {
                this.#counts.set(key, (this.#counts.get(key) ?? 0) + 1);
            }
        }
        return undefined;
    }
}
