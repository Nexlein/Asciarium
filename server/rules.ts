// The numbers of the ADRs, once: the guards, the limits, the reports and the caches read them from here, and the stores
// take them as arguments, so the memory store and the Redis scripts can never disagree. The form token's window is in
// shared/api.ts: the page waits for it too.

/** Largest request body, in bytes ([ADR 0007](../docs/adr/0007-no-captcha.md)). */
export const BODY_MAX = 2048;

/** The "my fish" cookie lives 400 days, renewed on each visit ([ADR 0003](../docs/adr/0003-one-fish-per-browser-signed-cookie.md)). */
export const COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60;

/** How many fish the list holds: the latest ([ADR 0002](../docs/adr/0002-upstash-redis-over-rest.md)). */
export const LIST_SIZE = 60;

/** New fish and reports per network and window, and new fish a UTC day for the whole tank
 * ([ADR 0007](../docs/adr/0007-no-captcha.md)). Fixed windows on UTC hours and days. Guards against scripts, never a
 * limit a person meets ([ADR 0015](../docs/adr/0015-one-fish-per-browser-limits-only-against-scripts.md)). */
export const LIMITS = {
    /** An IPv4 address, an IPv6 /64. */
    fishPerAddress: { hour: 10, day: 30 },
    /** An IPv4 /24, an IPv6 /48. */
    fishPerBlock: { hour: 30, day: 100 },
    /** A brake against scripts: its fish take at most about 285K of the free 500K commands a month; refused attempts
     * and reads come on top, guarded by the firewall and the count per instance, not by this cap
     * ([ADR 0015](../docs/adr/0015-one-fish-per-browser-limits-only-against-scripts.md)). */
    tankPerDay: 500,
    /** An IPv4 address, an IPv6 /64. */
    reportsPerDay: 10
} as const;

/** Requests that one network sends to one function instance in a UTC hour, before any Redis call, and how many
 * networks an instance keeps count of in an hour ([ADR 0007](../docs/adr/0007-no-captcha.md)). A visit takes a handful. */
export const INSTANCE_LIMITS = {
    /** An IPv4 address (a whole NAT: an office, a mobile carrier), an IPv6 /64. */
    perAddressHour: 300,
    /** An IPv4 /24, an IPv6 /48. */
    perBlockHour: 1500,
    networksKept: 100_000
} as const;

/** When reports hide a fish ([ADR 0004](../docs/adr/0004-moderation.md)). */
export const REPORTS = {
    toHide: 3,
    windowMs: 24 * 60 * 60 * 1000,
    autoHidePerDay: 5
} as const;

/** A fish reports only once it is a day old: a younger fish's report is taken and not counted
 * ([ADR 0004](../docs/adr/0004-moderation.md)). */
export const REPORTER_MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** What the edge keeps: the list 15 seconds, then up to 45 more while it fetches the next; the health 5 minutes
 * ([ADR 0002](../docs/adr/0002-upstash-redis-over-rest.md)). */
export const LIST_CACHE = 's-maxage=15, stale-while-revalidate=45';
export const HEALTH_CACHE = 's-maxage=300';
