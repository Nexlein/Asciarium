// The first guard of every route, before any Redis call ([ADR 0020](../docs/adr/0020-command-budget-per-network.md)):
// how many requests one network sends to this function instance in a UTC day. It counts an IPv6 /64 and /48 as one,
// which Vercel's firewall rule per IP cannot, and costs no command. What one network can then spend in a day, in one
// instance: [What a request costs](../docs/api.md#what-a-request-costs). It lives in this instance's memory, as keyed
// hashes of the networks, never an IP ([ADR 0006](../docs/adr/0006-ip-hash-24-hours.md)): each instance counts on its
// own, so it is a floor, not an exact limit.
import { refuse } from './limits.ts';
import type { Network } from './network.ts';
import { hashNetwork, utcDay } from './network.ts';
import { INSTANCE_LIMITS } from './rules.ts';
import { DAY_S } from '../shared/time.ts';

/** What an instance counts by: INSTANCE_LIMITS, or smaller numbers in a test. */
type Limits = Readonly<Record<keyof typeof INSTANCE_LIMITS, number>>;

/** The count the networks not seen yet share, once an instance keeps all the networks it may in a day. */
const UNSEEN = 'unseen';

export class InstanceLimit {
    #day = '';
    readonly #counts = new Map<string, number>();
    readonly #limits: Limits;

    constructor(limits: Limits = INSTANCE_LIMITS) {
        this.#limits = limits;
    }

    /** How many counts it keeps (a network's each), for the tests: none from a past day once `forget` ran. */
    get kept(): number {
        return this.#counts.size;
    }

    /** Drops every count once the UTC day changed. `admit` runs it, and every request runs it on both counts, the
     * requests' and the searches' (`forgetPast` in serve.ts), whatever its route: no count outlives its day past this
     * instance's next request, as the legal page says. */
    forget(now: number): void {
        const day = utcDay(now);
        if (day === this.#day) return;
        this.#day = day;
        this.#counts.clear();
    }

    /** Counts a request: undefined when it may go on, or the 429 to send. */
    admit(network: Network, ipKey: Uint8Array, now: number): Response | undefined {
        this.forget(now);
        const own = [
            { key: `block:${hashNetwork(ipKey, network.block, now)}`, max: this.#limits.perBlockDay },
            { key: `address:${hashNetwork(ipKey, network.address, now)}`, max: this.#limits.perAddressDay }
        ];
        // Past this many networks in a day (addresses rotated inside a block), the networks not seen yet share one
        // count, a block's: the memory stays small, and filling it frees no network. A known one keeps its own
        const seen = own.filter(({ key }) => this.#counts.has(key));
        const keys =
            this.#counts.size + own.length - seen.length <= this.#limits.networksKept
                ? own
                : [...seen, { key: UNSEEN, max: this.#limits.perBlockDay }];
        if (keys.some(({ key, max }) => (this.#counts.get(key) ?? 0) >= max)) return refuse('too-many', now, DAY_S);
        for (const { key } of keys) this.#counts.set(key, (this.#counts.get(key) ?? 0) + 1);
        return undefined;
    }
}
