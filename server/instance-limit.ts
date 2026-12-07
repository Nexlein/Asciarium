// The first guard of every route, before any Redis call ([ADR 0020](../docs/adr/0020-command-budget-per-network.md)):
// how many requests one network sends to this function instance in a UTC day. It counts an IPv6 /64 and /48 as one,
// which Vercel's firewall rule per IP cannot, and costs no command. Past the limits on fish and reports, a request costs
// one command, two at most, so in one instance one network spends at most about twice this many commands a day. It
// lives in this instance's memory, as keyed hashes of the networks, never an IP
// ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)): each instance counts on its own, so it is a floor, not an exact
// limit.
import { refuse } from './limits.ts';
import type { Network } from './network.ts';
import { hashNetwork, utcDay } from './network.ts';
import { INSTANCE_LIMITS } from './rules.ts';
import { DAY_S } from '../shared/time.ts';

/** What an instance counts by: INSTANCE_LIMITS, or smaller numbers in a test. */
type Limits = Readonly<Record<keyof typeof INSTANCE_LIMITS, number>>;

export class InstanceLimit {
    #day = '';
    readonly #counts = new Map<string, number>();
    readonly #limits: Limits;

    constructor(limits: Limits = INSTANCE_LIMITS) {
        this.#limits = limits;
    }

    /** Counts a request: undefined when it may go on, or the 429 to send. */
    admit(network: Network, ipKey: Uint8Array, now: number): Response | undefined {
        const day = utcDay(now);
        if (day !== this.#day) {
            this.#day = day;
            this.#counts.clear();
        }
        const keys = [
            { key: `block:${hashNetwork(ipKey, network.block, now)}`, max: this.#limits.perBlockDay },
            { key: `address:${hashNetwork(ipKey, network.address, now)}`, max: this.#limits.perAddressDay }
        ];
        if (keys.some(({ key, max }) => (this.#counts.get(key) ?? 0) >= max)) return refuse('too-many', now, DAY_S);
        for (const { key } of keys) {
            // Past this many networks in a day (addresses rotated inside a block), only networks already seen are
            // counted: the memory stays small; a known block still holds, a new one waits for the next day
            if (this.#counts.has(key) || this.#counts.size < this.#limits.networksKept) {
                this.#counts.set(key, (this.#counts.get(key) ?? 0) + 1);
            }
        }
        return undefined;
    }
}
