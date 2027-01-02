// The numbers of the ADRs, once: the guards, the limits, the reports and the caches read them from here, and the stores
// take them as arguments, so the memory store and the Redis scripts can never disagree. The form token's window is in
// shared/api.ts, as part of the API's contract: a client waits for it.
import { OWNER_NUMBER } from '../shared/owner.ts';
import { DAY_MS, DAY_S, MINUTE_MS } from '../shared/time.ts';

/** Largest request body, in bytes ([ADR 0007](../docs/adr/0007-no-captcha.md)). */
export const BODY_MAX = 2048;

/** The "my fish" cookie lives 400 days, renewed on each visit
 * ([ADR 0003](../docs/adr/0003-one-fish-per-browser-signed-cookie.md)). */
export const COOKIE_MAX_AGE_S = 400 * DAY_S;

/** New fish and reports per network and window, and new fish a UTC day for the whole tank
 * ([ADR 0007](../docs/adr/0007-no-captcha.md)). Fixed windows on UTC hours and days. Guards against scripts, never a
 * limit a person meets ([ADR 0015](../docs/adr/0015-one-fish-per-browser-limits-only-against-scripts.md)). */
export const LIMITS = {
    /** An IPv4 address, an IPv6 /64. */
    fishPerAddress: { hour: 10, day: 30 },
    /** An IPv4 /24, an IPv6 /48. */
    fishPerBlock: { hour: 30, day: 100 },
    /** A brake against scripts: its fish take at most about 285K of the free 500K commands a month; refused attempts
     * and reads come on top, guarded by the count per instance, not by this cap
     * ([ADR 0020](../docs/adr/0020-command-budget-per-network.md)). */
    tankPerDay: 500,
    /** Reports a UTC day from an IPv4 address, an IPv6 /64. */
    reportsPerAddress: 10,
    /** Reports a UTC day from an IPv4 /24, an IPv6 /48: one block cannot pass its 1500 requests a day as reports, each
     * up to 24 commands ([ADR 0021](../docs/adr/0021-reports-per-block.md)). */
    reportsPerBlock: 30,
    /** Changes of links a UTC day ([ADR 0033](../docs/adr/0033-links-on-a-fish.md)): a fish's, enough to fix a typo
     * many times over and too few for a link that changes all day; an IPv4 address's or IPv6 /64's, and an IPv4
     * /24's or IPv6 /48's, so a block's fish cannot spend the command budget on them. */
    linksPerFish: 10,
    linksPerAddress: 20,
    linksPerBlock: 60
} as const;

/** Requests that one network sends to one function instance in a UTC day, before any Redis call, and how many
 * networks an instance keeps count of in a day ([ADR 0020](../docs/adr/0020-command-budget-per-network.md)). A visit
 * takes a few, and one more for each list asked again as it watches (NEWS_WAIT, src/tank/client/news.ts), those the
 * edge answers aside ([ADR 0074](../docs/adr/0074-new-fish-come-in-as-they-are-made.md)). */
export const INSTANCE_LIMITS = {
    /** An IPv4 address (a whole NAT: an office, a mobile carrier), an IPv6 /64. */
    perAddressDay: 300,
    /** An IPv4 /24, an IPv6 /48. */
    perBlockDay: 1500,
    /** Keys (an address or a block each) kept in a day; past them, the networks not seen yet share one `perBlockDay`
     * ([ADR 0023](../docs/adr/0023-unseen-networks-share-a-count.md)). */
    networksKept: 100_000
} as const;

/** When reports hide a fish ([ADR 0004](../docs/adr/0004-moderation.md)). They never hide the owner's (`spared`, its
 * number): each one waits for him to judge ([ADR 0068](../docs/adr/0068-the-owner-s-fish.md)). */
export const REPORTS = {
    toHide: 3,
    windowMs: DAY_MS,
    autoHidePerDay: 5,
    spared: OWNER_NUMBER
} as const;

/** A fish reports only once it is a day old: a younger fish's report is taken and not counted
 * ([ADR 0004](../docs/adr/0004-moderation.md)); the fish it reports waits for the owner
 * ([ADR 0054](../docs/adr/0054-a-young-fish-s-report-reaches-the-owner.md)). */
export const REPORTER_MIN_AGE_MS = DAY_MS;

/** What the edge keeps: the list 15 seconds, then up to 45 more while it fetches the next, and a day while the store
 * fails ([ADR 0024](../docs/adr/0024-keep-the-list-when-the-store-fails.md)); the health 5 minutes, never past a
 * failure, so the uptime check sees one ([ADR 0002](../docs/adr/0002-upstash-redis-over-rest.md)). */
export const LIST_CACHE = 's-maxage=15, stale-while-revalidate=45, stale-if-error=86400';
/** How long an instance keeps the owner's fish for the list once newer fish fill it: a command then, not one for each
 * list ([ADR 0068](../docs/adr/0068-the-owner-s-fish.md)). */
export const OWNERS_KEPT_MS = 5 * MINUTE_MS;
/** How long an instance waits to ask for the owner's fish again once the store failed to give it. Else every list would
 * wait for it too, and two slow calls in a row (`STORE_WAIT_MS` each) can pass the page's own wait: the visitor would
 * lose a list the server has. */
export const OWNERS_RETRY_MS = MINUTE_MS;
/** A fish asked for by its number is kept as the list is (`LIST_CACHE`); none swimming with it, as long, never past a
 * failure: a fish made meanwhile shows within a minute, and a number asked again and again costs the store once a
 * quarter of a minute ([ADR 0039](../docs/adr/0039-a-link-to-a-fish.md)). A search is kept so too, found or not: a
 * link given meanwhile is found within a minute ([ADR 0043](../docs/adr/0043-search-by-link.md)). */
export const MISSING_CACHE = 's-maxage=15, stale-while-revalidate=45';
export const HEALTH_CACHE = 's-maxage=300';
/** How long health says `full` after this instance last saw Upstash refuse a write for the plan's data size: past four
 * uptime checks, at no command ([ADR 0053](../docs/adr/0053-signs-the-store-outgrows-its-plan.md)). */
export const WRITES_REFUSED_SHOWN_MS = DAY_MS;
/** A search answers this many fish at most, the latest: enough to tell a few that share a link apart
 * ([ADR 0043](../docs/adr/0043-search-by-link.md)). */
export const SEARCH_MOST = 10;
/** Searches that one network sends to one function instance in a UTC day, on top of its requests
 * (`INSTANCE_LIMITS`), as they count: a person looks for a few fish, a script for every link it knows
 * ([ADR 0043](../docs/adr/0043-search-by-link.md)). */
export const SEARCH_LIMITS = {
    perAddressDay: 60,
    perBlockDay: 300,
    networksKept: INSTANCE_LIMITS.networksKept
} as const;
