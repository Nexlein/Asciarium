// What the API asks of its store, whatever holds the data: Upstash Redis in production, memory everywhere else
// ([ADR 0011](../../docs/adr/0011-environments-and-local-api.md)). Both pass the same contract tests (contract.ts).
import type { Fish } from '../../shared/fish.ts';
import type { Links } from '../../shared/links.ts';
import type { Search } from '../../shared/search.ts';
import { linksOf, partsOf } from '../../shared/fish.ts';
import { DAY_S } from '../../shared/time.ts';

/** A fish as the store knows it. A removed fish keeps only its id and number: the owner deleted the rest. */
export type FishState =
    { status: 'swimming' | 'hidden'; fish: Fish; unlinked?: true } | { status: 'removed'; id: string; number: number };

/** A fixed-window counter: its key names the window, so a new window starts from zero. */
export interface Counter {
    key: string;
    /** The window's length in seconds; windows start at multiples of it (UTC hours and days). The store drops the
     * counter at most this long after it starts. */
    ttl: number;
    /** How many the window takes. */
    max: number;
}

/** A report, with the rules it is judged by (server/rules.ts). */
export interface ReportInput {
    target: string;
    reporter: string;
    /** The reporter's block hashed with today's key, then with yesterday's: the same block counts once across UTC
     * midnight ([ADR 0006](../../docs/adr/0006-ip-hash-24-hours.md)). */
    block: string;
    blockYesterday: string;
    now: number;
    windowMs: number;
    toHide: number;
    autoHidePerDay: number;
    /** The number of the one fish that no report hides: each puts it in the owner's list. */
    spared: number;
}

/**
 * What a report did.
 * - gone: the fish does not swim (unknown, hidden or removed);
 * - already: this reporter had reported it within the window;
 * - counted: taken, not enough blocks yet (or a block already counted);
 * - hidden: enough blocks: the fish hides and waits for the owner;
 * - waiting: enough blocks, but the day's automatic hides are spent, or the fish is the one spared: it swims on and
 *   waits for the owner.
 */
export type ReportOutcome = 'gone' | 'already' | 'counted' | 'hidden' | 'waiting';

export interface Store {
    /** The latest swimming fish, the highest number first. */
    list(count: number): Promise<Fish[]>;
    find(id: string): Promise<FishState | undefined>;
    /** Takes the next number (the first fish is #0) and puts the fish in the tank, in one step. */
    create(fish: Omit<Fish, 'number'>): Promise<Fish>;
    /** Gives a swimming fish, as it was read, these links in place of its own (none takes them all off): the fish as it
     * now is; `gone` when it swims no more; `changed` when its number or its name changed since it was read (the
     * owner's swap, or rename); `locked` once the owner took its links off (`unlink`). */
    setLinks(fish: Fish, links: Links): Promise<Fish | 'gone' | 'changed' | 'locked'>;
    /** The swimming fish with that public number, or undefined: a hidden or removed fish is not found either. A page's
     * address names a fish by it (`GET /api/fish/{number}`), and so does a notice to the owner, the list showing the
     * latest only. */
    numbered(number: number): Promise<Fish | undefined>;
    /** The swimming fish whose links the search finds (`finds`, shared/search.ts), the highest number first, `most` at
     * most: a hidden or removed fish is not found either ([ADR 0043](../../docs/adr/0043-search-by-link.md)). */
    search(search: Search, most: number): Promise<Fish[]>;
    /** True the first time a form token's nonce is seen; it is kept `ttl` seconds. */
    spendNonce(nonce: string, ttl: number): Promise<boolean>;
    /** Adds one to every counter, or to none: when one is already at its max, nothing moves and the answer is its
     * index (the first in order); otherwise -1. A refused attempt never counts against the limits. `now` is when the
     * request arrived, which the counters' keys name: midnight may have passed since. */
    take(counters: readonly Counter[], now: number): Promise<number>;
    report(input: ReportInput): Promise<ReportOutcome>;
    /** A report from a fish under a day old: the fish, if it swims and the owner never restored it, joins his list, and
     * no report counts ([ADR 0054](../../docs/adr/0054-a-young-fish-s-report-reaches-the-owner.md)). The one `spared`,
     * his own, joins it even restored: every report on it reaches him. Nothing of the reporter is kept. */
    flag(target: string, spared: number): Promise<'flagged' | 'gone'>;
    /** True while a hidden or reported fish waits for the owner. Also proves the store answers. */
    needsOwner(): Promise<boolean>;
    /** True when this instance saw the store refuse a write for the plan's data size within `WRITES_REFUSED_SHOWN_MS`
     * (server/rules.ts) of `now`: health says `full`, at no command. Reads still answer then, so nothing else tells. */
    writesRefused(now: number): boolean;
    /** Drops what this instance keeps beside the store once its window ends: each request asks it first, so a network
     * hash kept in memory goes at the first request past its window
     * ([ADR 0006](../../docs/adr/0006-ip-hash-24-hours.md)). */
    forget(now: number): void;
}

/** A fish that waits for the owner, how many blocks reported it within the window, and the fish that did, by number: a
 * deleted one keeps its number and id. A brigade shows there, and one `hide` or `delete` of its fish ends it. */
export interface Waiting {
    state: FishState;
    blocks: number;
    reporters: FishState[];
}

/** What an owner's change found: done, or why not (`changed`: a fish changed meanwhile, so nothing was done). */
export type OwnerOutcome = 'done' | 'unknown' | 'removed' | 'changed';

/** The fish, as a backup keeps them on the owner's machine: never a network hash, a report, a counter or a nonce
 * ([ADR 0017](../../docs/adr/0017-backup-the-fish-only.md)). */
export interface Backup {
    /** The file's format: a later change to it reads this one, or refuses it. */
    version: 1;
    /** How many numbers were taken: the next fish's number. */
    made: number;
    /** Every fish in its state, by number. */
    fish: FishState[];
    /** The ids that wait for the owner, in order. */
    waiting: string[];
}

/** What loading a backup did: a store that already holds a fish takes none. */
export type LoadOutcome = 'done' | 'not-empty';

/** The owner's moderation (scripts/moderate.ts, [ADR 0004](../../docs/adr/0004-moderation.md)) on top of what the
 * routes use: the routes get a `Store`, so none of them can call these. */
export interface OwnerStore extends Store {
    /** Every fish that waits for the owner: hidden ones, and those whose reports came past the day's cap. */
    waiting(now: number, windowMs: number): Promise<Waiting[]>;
    /** Takes a fish out of the tank until the owner decides: like a fish hidden by reports, it waits for him. */
    hide(id: string): Promise<OwnerOutcome>;
    /** Deletes a fish for good: its name and parts go, a removal record keeps its number, its reports go. */
    remove(id: string): Promise<OwnerOutcome>;
    /** Puts a fish back in the tank with its number. Its reports stay until their window ends, but count no more:
     * hiding it again takes new reporters from three blocks that had not reported it. A removed fish has nothing left
     * to restore. */
    restore(id: string, now: number): Promise<OwnerOutcome>;
    /** Takes a swimming or hidden fish's links off for good, and leaves it as it is otherwise: its visitor can no
     * longer put links back ([ADR 0033](../../docs/adr/0033-links-on-a-fish.md)). */
    unlink(id: string): Promise<OwnerOutcome>;
    /** Swaps the numbers of two fish (the owner's fish takes #0, [ADR 0012](../../docs/adr/0012-fish-numbers.md)). */
    swap(first: string, second: string): Promise<OwnerOutcome>;
    /** Gives a swimming or hidden fish another name, already checked (`checkName`), and leaves it as it is otherwise:
     * how the owner's fish takes his own name, which the site refuses to all
     * ([ADR 0067](../../docs/adr/0067-the-owner-names-his-fish.md)). */
    rename(id: string, name: string): Promise<OwnerOutcome>;
    /** Every fish and what waits for the owner, for `npm run moderate -- export`. */
    backup(): Promise<Backup>;
    /** Puts a backup into an empty store, in one step. */
    load(backup: Backup): Promise<LoadOutcome>;
}

/** A fish state's id and number, whatever its status. */
export function idAndNumber(state: FishState): { id: string; number: number } {
    return state.status === 'removed' ? state : state.fish;
}

/** Puts fish states in the order of their numbers. */
export function byNumber(a: FishState, b: FishState): number {
    return idAndNumber(a).number - idAndNumber(b).number;
}

/** A fish from its own fields only, in the order the API sends them: nothing else a caller passes can slip into the
 * tank. Both stores build what they keep with it. */
export function cleanFish(fish: Omit<Fish, 'number'>, number: number): Fish {
    const { id, name, createdAt } = fish;
    return { id, number, name, ...partsOf(fish), createdAt, ...linksOf(fish.links) };
}

/** How long a loaded backup is remembered: the same backup loaded again within it says done (a cut or unanswered
 * import, run again). */
export const LOADED_TTL_S = DAY_S;

/** The day counter of automatic hides outlives its day, so the count stays right until the day ends. */
export const AUTO_HIDDEN_TTL_S = 2 * DAY_S;

/** The store did not answer (network, timeout, an outage): the API answers 503. */
export class StoreUnavailable extends Error {
    override name = 'StoreUnavailable';
}
