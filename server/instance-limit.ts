// The first guard of every route but health, before any Redis call ([ADR 0007](../docs/adr/0007-no-captcha.md)): how
// many requests one network sends to this function instance in a UTC hour. Vercel's firewall rule counts each IP; this
// one counts an IPv6 /64 and /48 as one, and costs no command, so a loop from one network cannot spend the month's
// Upstash commands. It lives in this instance's memory, as keyed hashes of the networks, never an IP
// ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)): each instance counts on its own, so it is a floor, not an exact
// limit.
import { refuse } from './limits.ts';
import type { Network } from './network.ts';
import { HOUR_S, hashNetwork, utcHour } from './network.ts';
import { INSTANCE_LIMITS } from './rules.ts';

/** What an instance counts by: INSTANCE_LIMITS, or smaller numbers in a test. */
type Limits = Readonly<Record<keyof typeof INSTANCE_LIMITS, number>>;

export class InstanceLimit {
    #hour = '';
    readonly #counts = new Map<string, number>();
    readonly #limits: Limits;

    constructor(limits: Limits = INSTANCE_LIMITS) {
        this.#limits = limits;
    }

    /** Counts a request: undefined when it may go on, or the 429 to send. */
    admit(network: Network, ipKey: Uint8Array, now: number): Response | undefined {
        const hour = utcHour(now);
        if (hour !== this.#hour) {
            this.#hour = hour;
            this.#counts.clear();
        }
        const keys = [
            { key: `block:${hashNetwork(ipKey, network.block, now)}`, max: this.#limits.perBlockHour },
            { key: `address:${hashNetwork(ipKey, network.address, now)}`, max: this.#limits.perAddressHour }
        ];
        if (keys.some(({ key, max }) => (this.#counts.get(key) ?? 0) >= max)) return refuse('too-many', now, HOUR_S);
        for (const { key } of keys) {
            // Past this many networks in an hour (addresses rotated inside a block), only networks already seen are
            // counted: the memory stays small; a known block still holds, a new one waits for the next hour
            if (this.#counts.has(key) || this.#counts.size < this.#limits.networksKept) {
                this.#counts.set(key, (this.#counts.get(key) ?? 0) + 1);
            }
        }
        return undefined;
    }
}
