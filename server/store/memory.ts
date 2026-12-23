// The store of previews, local runs and tests: the same behaviour as the Redis scripts (redis.ts), in one process's
// memory. Preview fish live as long as the function instance
// ([ADR 0011](../../docs/adr/0011-environments-and-local-api.md)).
import type { Fish } from '../../shared/fish.ts';
import type { Links } from '../../shared/links.ts';
import { finds } from '../../shared/search.ts';
import type { Search } from '../../shared/search.ts';
import { utcDay } from '../network.ts';
import type {
    Backup,
    Counter,
    FishState,
    LoadOutcome,
    OwnerOutcome,
    OwnerStore,
    ReportInput,
    ReportOutcome,
    Waiting
} from './store.ts';
import { AUTO_HIDDEN_TTL_S, byNumber, cleanFish, idAndNumber, LOADED_TTL_S } from './store.ts';

interface Expiring<T> {
    value: T;
    expiresAt: number;
}

export class MemoryStore implements OwnerStore {
    readonly #now: () => number;
    readonly #fish = new Map<string, FishState>();
    /** The fish whose links the owner took off: their visitors' links no longer change. */
    readonly #unlinked = new Set<string>();
    #made = 0;
    readonly #expiring = new Map<string, Expiring<number>>();
    readonly #reports = new Map<string, { by: Map<string, number>; blocks: Map<string, number> }>();
    readonly #moderation = new Set<string>();
    /** When the owner restored a fish, until its visitor changes its links: blocks that reported it before no longer
     * count. */
    readonly #restored = new Map<string, number>();
    /** The last backup loaded, as JSON, and until when the same one loaded again says done (as Redis's mark). */
    #loaded: Expiring<string> | undefined;

    constructor(now: () => number = Date.now) {
        this.#now = now;
    }

    /** A counter or a mark that is still alive, or undefined. */
    #alive(key: string, now = this.#now()): number | undefined {
        const entry = this.#expiring.get(key);
        if (entry && entry.expiresAt > now) return entry.value;
        this.#expiring.delete(key);
        return undefined;
    }

    list(count: number): Promise<Fish[]> {
        const swimming = [...this.#fish.values()].flatMap((state) => (state.status === 'swimming' ? [state.fish] : []));
        return Promise.resolve(swimming.toSorted((a, b) => b.number - a.number).slice(0, Math.max(count, 0)));
    }

    async search(search: Search, most: number): Promise<Fish[]> {
        const swimming = await this.list(this.#fish.size);
        return swimming.filter((fish) => finds(search, fish.links)).slice(0, Math.max(most, 0));
    }

    find(id: string): Promise<FishState | undefined> {
        const state = this.#fish.get(id);
        return Promise.resolve(state && this.#marked(id, state));
    }

    /** A fish's state, marked `unlinked` once the owner took its links off; a deleted fish keeps id and number only. */
    #marked(id: string, state: FishState): FishState {
        return state.status !== 'removed' && this.#unlinked.has(id) ? { ...state, unlinked: true } : state;
    }

    create(fish: Omit<Fish, 'number'>): Promise<Fish> {
        // As the Redis script: an id taken is refused, and costs no number
        if (this.#fish.has(fish.id)) return Promise.reject(new Error('fish exists'));
        const made = cleanFish(fish, this.#made);
        this.#made += 1;
        this.#fish.set(made.id, { status: 'swimming', fish: made });
        return Promise.resolve(made);
    }

    setLinks(fish: Fish, links: Links): Promise<Fish | 'gone' | 'changed' | 'locked'> {
        const state = this.#fish.get(fish.id);
        if (state?.status !== 'swimming') return Promise.resolve('gone');
        if (state.fish.number !== fish.number || state.fish.name !== fish.name) return Promise.resolve('changed');
        if (this.#unlinked.has(fish.id)) return Promise.resolve('locked');
        const changed = cleanFish({ ...state.fish, links }, fish.number);
        this.#fish.set(fish.id, { status: 'swimming', fish: changed });
        // New links are not what the owner kept: his restore stops counting (report, flag)
        this.#restored.delete(fish.id);
        return Promise.resolve(changed);
    }

    spendNonce(nonce: string, ttl: number): Promise<boolean> {
        const key = `nonce:${nonce}`;
        if (this.#alive(key) !== undefined) return Promise.resolve(false);
        this.#expiring.set(key, { value: 1, expiresAt: this.#now() + ttl * 1000 });
        return Promise.resolve(true);
    }

    /** Nothing kept beside the store: a preview's counters are the store itself, and expire as Redis's keys do. */
    forget(): void {}

    /** The memory store has no data size to fill. */
    writesRefused(_now: number): boolean {
        return false;
    }

    take(counters: readonly Counter[], now: number): Promise<number> {
        const full = counters.findIndex(({ key, max }) => (this.#alive(key, now) ?? 0) >= max);
        if (full === -1) this.#countNow(counters, now);
        return Promise.resolve(full);
    }

    report(input: ReportInput): Promise<ReportOutcome> {
        const state = this.#fish.get(input.target);
        if (state?.status !== 'swimming') return Promise.resolve('gone');
        const since = input.now - input.windowMs;
        const reports = this.#reports.get(input.target) ?? { by: new Map(), blocks: new Map() };
        this.#reports.set(input.target, reports);
        for (const seen of [reports.by, reports.blocks]) {
            for (const [key, at] of seen) if (at <= since) seen.delete(key);
        }
        if (reports.by.has(input.reporter)) return Promise.resolve('already');
        reports.by.set(input.reporter, input.now);
        if (!reports.blocks.has(input.block) && !reports.blocks.has(input.blockYesterday)) {
            reports.blocks.set(input.block, input.now);
        }
        if (state.fish.number === input.spared) {
            this.#moderation.add(input.target);
            return Promise.resolve('waiting');
        }
        const counted = Math.max(since, this.#restored.get(input.target) ?? since);
        const blocks = [...reports.blocks.values()].filter((at) => at > counted).length;
        if (blocks < input.toHide) return Promise.resolve('counted');
        this.#moderation.add(input.target);
        const [hiddenToday = 0] = this.#countNow([{ key: `auto-hidden:${utcDay(input.now)}`, ttl: AUTO_HIDDEN_TTL_S }]);
        if (hiddenToday > input.autoHidePerDay) return Promise.resolve('waiting');
        this.#fish.set(input.target, { status: 'hidden', fish: state.fish });
        return Promise.resolve('hidden');
    }

    flag(target: string, spared: number): Promise<'flagged' | 'gone'> {
        const state = this.#fish.get(target);
        if (state?.status !== 'swimming') return Promise.resolve('gone');
        // A fish the owner kept takes counted reports to wait for him again, but his own
        if (!this.#restored.has(target) || state.fish.number === spared) this.#moderation.add(target);
        return Promise.resolve('flagged');
    }

    /** Adds one to each counter, kept `ttl` seconds from its first: the take's, or the day's automatic hides. */
    #countNow(counters: readonly { key: string; ttl: number }[], now = this.#now()): number[] {
        return counters.map(({ key, ttl }) => {
            const value = (this.#alive(key, now) ?? 0) + 1;
            this.#expiring.set(key, {
                value,
                expiresAt: this.#expiring.get(key)?.expiresAt ?? now + ttl * 1000
            });
            return value;
        });
    }

    needsOwner(): Promise<boolean> {
        return Promise.resolve(this.#moderation.size > 0);
    }

    waiting(now: number, windowMs: number): Promise<Waiting[]> {
        return Promise.resolve(
            [...this.#moderation].flatMap((id) => {
                const state = this.#fish.get(id);
                const reports = this.#reports.get(id);
                const times = [...(reports?.blocks.values() ?? [])];
                const reporters = [...(reports?.by ?? [])].flatMap(([by, at]) => {
                    const reporter = at > now - windowMs ? this.#fish.get(by) : undefined;
                    return reporter ? [reporter] : [];
                });
                const blocks = times.filter((at) => at > now - windowMs).length;
                return state ? [{ state, blocks, reporters: reporters.toSorted(byNumber) }] : [];
            })
        );
    }

    numbered(number: number): Promise<Fish | undefined> {
        const swimming = [...this.#fish.values()].flatMap((state) => (state.status === 'swimming' ? [state.fish] : []));
        return Promise.resolve(swimming.find((fish) => fish.number === number));
    }

    /** The fish, unless the owner can no longer change it: then the outcome to answer. */
    #changeable(id: string): Fish | OwnerOutcome {
        const state = this.#fish.get(id);
        if (!state) return 'unknown';
        return state.status === 'removed' ? 'removed' : state.fish;
    }

    hide(id: string): Promise<OwnerOutcome> {
        const fish = this.#changeable(id);
        if (typeof fish === 'string') return Promise.resolve(fish);
        this.#fish.set(id, { status: 'hidden', fish });
        this.#moderation.add(id);
        return Promise.resolve('done');
    }

    remove(id: string): Promise<OwnerOutcome> {
        const fish = this.#changeable(id);
        if (typeof fish === 'string') return Promise.resolve(fish);
        this.#fish.set(id, { status: 'removed', id, number: fish.number });
        this.#moderation.delete(id);
        this.#reports.delete(id);
        this.#restored.delete(id);
        // A deleted fish has no links to lock: its record keeps its id and number only (ADR 0062)
        this.#unlinked.delete(id);
        return Promise.resolve('done');
    }

    restore(id: string, now: number): Promise<OwnerOutcome> {
        const fish = this.#changeable(id);
        if (typeof fish === 'string') return Promise.resolve(fish);
        this.#fish.set(id, { status: 'swimming', fish });
        this.#moderation.delete(id);
        this.#restored.set(id, now);
        return Promise.resolve('done');
    }

    unlink(id: string): Promise<OwnerOutcome> {
        const state = this.#fish.get(id);
        if (!state) return Promise.resolve('unknown');
        if (state.status === 'removed') return Promise.resolve('removed');
        this.#fish.set(id, { status: state.status, fish: cleanFish({ ...state.fish, links: {} }, state.fish.number) });
        this.#unlinked.add(id);
        return Promise.resolve('done');
    }

    swap(first: string, second: string): Promise<OwnerOutcome> {
        const a = this.#changeable(first);
        const b = this.#changeable(second);
        if (typeof a === 'string') return Promise.resolve(a);
        if (typeof b === 'string') return Promise.resolve(b);
        this.#renumber(a, b.number);
        this.#renumber(b, a.number);
        return Promise.resolve('done');
    }

    rename(id: string, name: string): Promise<OwnerOutcome> {
        const state = this.#fish.get(id);
        if (!state) return Promise.resolve('unknown');
        if (state.status === 'removed') return Promise.resolve('removed');
        this.#fish.set(id, { status: state.status, fish: cleanFish({ ...state.fish, name }, state.fish.number) });
        return Promise.resolve('done');
    }

    backup(): Promise<Backup> {
        return Promise.resolve({
            version: 1,
            made: this.#made,
            fish: [...this.#fish].map(([id, state]) => this.#marked(id, state)).toSorted(byNumber),
            waiting: [...this.#moderation].toSorted()
        });
    }

    load(backup: Backup): Promise<LoadOutcome> {
        const json = JSON.stringify(backup);
        if (this.#loaded?.value === json && this.#loaded.expiresAt > this.#now()) return Promise.resolve('done');
        // As the Redis script: a number taken, or a fish, means the store is not empty
        if (this.#made > 0 || this.#fish.size > 0) return Promise.resolve('not-empty');
        this.#loaded = { value: json, expiresAt: this.#now() + LOADED_TTL_S * 1000 };
        this.#made = backup.made;
        for (const state of backup.fish) {
            this.#fish.set(
                idAndNumber(state).id,
                state.status === 'removed'
                    ? { status: 'removed', id: state.id, number: state.number }
                    : { status: state.status, fish: cleanFish(state.fish, state.fish.number) }
            );
            if (state.status !== 'removed' && state.unlinked) this.#unlinked.add(state.fish.id);
        }
        for (const id of backup.waiting) this.#moderation.add(id);
        return Promise.resolve('done');
    }

    /** Gives a fish another number, in the state it is in. */
    #renumber(fish: Fish, number: number): void {
        const state = this.#fish.get(fish.id);
        if (state && state.status !== 'removed') {
            this.#fish.set(fish.id, { status: state.status, fish: cleanFish(fish, number) });
        }
    }
}
