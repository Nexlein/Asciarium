// The production store: Upstash Redis over its REST API, with fetch and no client library
// ([ADR 0002](../../docs/adr/0002-upstash-redis-over-rest.md)). Every call is one POST to /pipeline; the steps that
// must not interleave (a number for a new fish, a report that may hide one, the owner's changes) are Lua scripts, which
// Redis runs whole.
//
// Keys: `fish:<id>` (hash: status, json, number; `restored`, when the owner last restored it, until its visitor
// changes its links; `unlinked`, once the owner took its links off), `unlinked` (set of those fish's ids, for the
// export), `tank` (sorted set of the swimming fish's JSON by number),
// `fish-made` (counter), `nonce:<nonce>`, the limit counters, `reports:<id>:by` and `reports:<id>:blocks` (hashes of
// reporter or block to the report's time, each field expiring on its own after the window: a network hash is never kept
// longer, ADR 0006), `auto-hidden:<day>`, `moderation` (set of the ids that wait for the owner), `restoring` (while an
// import runs).
import { createHash } from 'node:crypto';
import { STORE_WAIT_MS } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Links } from '../../shared/links.ts';
import type { Search } from '../../shared/search.ts';
import { fieldsOf, parseJson } from '../../shared/json.ts';
import { windowEnd } from '../../shared/time.ts';
import { utcDay } from '../network.ts';
import { WRITES_REFUSED_SHOWN_MS } from '../rules.ts';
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
import { AUTO_HIDDEN_TTL_S, byNumber, cleanFish, idAndNumber, LOADED_TTL_S, StoreUnavailable } from './store.ts';

type Command = (string | number)[];

const CREATE = `
if redis.call('EXISTS', KEYS[2]) == 1 then return redis.error_reply('fish exists') end
local number = redis.call('INCR', KEYS[1]) - 1
local json = ARGV[1] .. number .. ARGV[2]
redis.call('HSET', KEYS[2], 'status', 'swimming', 'json', json, 'number', number)
redis.call('ZADD', KEYS[3], number, json)
return number`;

// Adds one to every counter, or to none when one is full: the index of the first full one (from 0), or -1. A new
// counter gets its lifetime in the same step, so none outlives its window. A refused attempt costs 2 commands.
// KEYS: the counters; ARGV: each one's max, then each one's lifetime in seconds
const TAKE = `
local values = redis.call('MGET', unpack(KEYS))
for i = 1, #KEYS do
    if tonumber(values[i] or '0') >= tonumber(ARGV[i]) then return i - 1 end
end
for i = 1, #KEYS do
    if redis.call('INCR', KEYS[i]) == 1 then redis.call('EXPIRE', KEYS[i], ARGV[#KEYS + i]) end
end
return -1`;

// A field counts while its time is inside the window: Redis drops it when its own lifetime ends, and the time read here
// also makes the window exact to the millisecond. A block that reported before the owner restored the fish no longer
// counts towards hiding it (field `restored` of the fish)
const REPORT = `
local status, number = unpack(redis.call('HMGET', KEYS[1], 'status', 'number'))
if status ~= 'swimming' then return 'gone' end
local now, window = tonumber(ARGV[4]), tonumber(ARGV[5])
local since = math.max(now - window, tonumber(redis.call('HGET', KEYS[1], 'restored') or '0'))
local function live(key, field)
    local at = redis.call('HGET', key, field)
    return at and tonumber(at) > now - window
end
local function keep(key, field)
    redis.call('HSET', key, field, ARGV[4])
    redis.call('HPEXPIRE', key, ARGV[5], 'FIELDS', 1, field)
end
if live(KEYS[3], ARGV[1]) then return 'already' end
keep(KEYS[3], ARGV[1])
if not live(KEYS[4], ARGV[2]) and not live(KEYS[4], ARGV[3]) then keep(KEYS[4], ARGV[2]) end
if number == ARGV[10] then
    redis.call('SADD', KEYS[6], ARGV[8])
    return 'waiting'
end
local blocks, entries = 0, redis.call('HGETALL', KEYS[4])
for i = 2, #entries, 2 do
    if tonumber(entries[i]) > since then blocks = blocks + 1 end
end
if blocks < tonumber(ARGV[6]) then return 'counted' end
redis.call('SADD', KEYS[6], ARGV[8])
local hidden = redis.call('INCR', KEYS[5])
if hidden == 1 then redis.call('EXPIRE', KEYS[5], ARGV[9]) end
if hidden > tonumber(ARGV[7]) then return 'waiting' end
redis.call('HSET', KEYS[1], 'status', 'hidden')
redis.call('ZREM', KEYS[2], redis.call('HGET', KEYS[1], 'json'))
return 'hidden'`;

// A report from a fish under a day old: the fish waits for the owner, if it swims and he never kept it (`restored`:
// then only counted reports bring it back; the owner's own, the number spared, always waits again). KEYS: the fish,
// `moderation`; ARGV: its id, the number spared
const FLAG = `
if redis.call('HGET', KEYS[1], 'status') ~= 'swimming' then return 'gone' end
local kept = redis.call('HEXISTS', KEYS[1], 'restored') == 1
if kept and redis.call('HGET', KEYS[1], 'number') ~= ARGV[2] then return 'flagged' end
redis.call('SADD', KEYS[2], ARGV[1])
return 'flagged'`;

// The owner's changes (scripts/moderate.ts). KEYS: the fish, the tank, `moderation`, its two report keys, `unlinked`;
// ARGV[1]: its id. A fish hidden by the owner waits for him like one hidden by reports
const HIDE = `
local status = redis.call('HGET', KEYS[1], 'status')
if not status then return 'unknown' end
if status == 'removed' then return 'removed' end
redis.call('HSET', KEYS[1], 'status', 'hidden')
redis.call('ZREM', KEYS[2], redis.call('HGET', KEYS[1], 'json'))
redis.call('SADD', KEYS[3], ARGV[1])
return 'done'`;

// The removal record keeps the status and the number: the number stays taken, and the maker's cookie reads `removed`.
// The links lock goes too, from the record and the set `unlinked`: a deleted fish has no links to lock (ADR 0062)
const REMOVE = `
local status = redis.call('HGET', KEYS[1], 'status')
if not status then return 'unknown' end
if status == 'removed' then return 'removed' end
redis.call('ZREM', KEYS[2], redis.call('HGET', KEYS[1], 'json'))
redis.call('HSET', KEYS[1], 'status', 'removed')
redis.call('HDEL', KEYS[1], 'json', 'restored', 'unlinked')
redis.call('SREM', KEYS[3], ARGV[1])
redis.call('SREM', KEYS[6], ARGV[1])
redis.call('DEL', KEYS[4], KEYS[5])
return 'done'`;

const RESTORE = `
local status = redis.call('HGET', KEYS[1], 'status')
if not status then return 'unknown' end
if status == 'removed' then return 'removed' end
-- The reports stay until their window ends: their reporters cannot report it again, their blocks no longer count
redis.call('HSET', KEYS[1], 'status', 'swimming', 'restored', ARGV[2])
redis.call('ZADD', KEYS[2], redis.call('HGET', KEYS[1], 'number'), redis.call('HGET', KEYS[1], 'json'))
redis.call('SREM', KEYS[3], ARGV[1])
return 'done'`;

// A fish's links changed (docs/adr/0033-links-on-a-fish.md). KEYS: the fish, the tank, `unlinked`; ARGV: its number as
// read, its JSON as it becomes, "owner" when the owner takes them off, which a hidden fish allows too, and which marks
// the fish `unlinked`: its visitor's changes are refused from then on, and its name as read, as its JSON writes it. The
// set `unlinked` names it for the export (ADR 0062). Only the links, the number and the name (RENAME) ever change in a
// fish's JSON: the same number and name mean the rest is as read
const SET_LINKS = `
local status = redis.call('HGET', KEYS[1], 'status')
local owner = ARGV[3] == 'owner'
if status ~= 'swimming' and (not owner or status ~= 'hidden') then return 'gone' end
local before = redis.call('HGET', KEYS[1], 'json')
if redis.call('HGET', KEYS[1], 'number') ~= ARGV[1] or not string.find(before, ARGV[4], 1, true) then
    return 'changed'
end
if owner then
    redis.call('HSET', KEYS[1], 'unlinked', 1)
    redis.call('SADD', KEYS[3], string.sub(KEYS[1], 6))
elseif redis.call('HEXISTS', KEYS[1], 'unlinked') == 1 then return 'locked'
-- New links are not what the owner kept: his restore stops counting (REPORT, FLAG)
else redis.call('HDEL', KEYS[1], 'restored') end
redis.call('HSET', KEYS[1], 'json', ARGV[2])
if status == 'swimming' then
    redis.call('ZREM', KEYS[2], before)
    redis.call('ZADD', KEYS[2], ARGV[1], ARGV[2])
end
return 'done'`;

// The swimming fish whose links a search finds, the highest number first. The match is `finds` (shared/search.ts),
// which the page and the memory store run; here it is text: a link as cleanFish's JSON writes it, `"github":"<name>"`,
// in the lowercased member. The key names are cleanFish's, a link's value is letters, digits and hyphens, which JSON
// never escapes, and any quote in a name or a site is escaped or encoded, so only that very link holds the text; no
// member is decoded. KEYS: the tank; ARGV: the search's kind and name, the most to answer
const SEARCH = `
local found = {}
local most = tonumber(ARGV[3])
if most <= 0 then return found end
local either = ARGV[1] == 'name'
local linkedin = (ARGV[1] == 'linkedin' or either) and '"linkedin":"' .. ARGV[2] .. '"'
local github = (ARGV[1] == 'github' or either) and '"github":"' .. ARGV[2] .. '"'
for _, member in ipairs(redis.call('ZREVRANGE', KEYS[1], 0, -1)) do
    local lower = string.lower(member)
    if (linkedin and string.find(lower, linkedin, 1, true)) or (github and string.find(lower, github, 1, true)) then
        found[#found + 1] = member
        if #found == most then break end
    end
end
return found`;

// KEYS: both fish, the tank; ARGV: each fish's JSON as read, then as it becomes, then its new number. A fish changed
// since it was read (swapped, deleted) leaves both alone; one hidden meanwhile is fine: its status is read here
const SWAP = `
for i = 1, 2 do
    if redis.call('HGET', KEYS[i], 'json') ~= ARGV[i] then return 'changed' end
end
for i = 1, 2 do
    local swimming = redis.call('HGET', KEYS[i], 'status') == 'swimming'
    redis.call('ZREM', KEYS[3], ARGV[i])
    redis.call('HSET', KEYS[i], 'json', ARGV[i + 2], 'number', ARGV[i + 4])
    if swimming then redis.call('ZADD', KEYS[3], ARGV[i + 4], ARGV[i + 2]) end
end
return 'done'`;

// KEYS: the fish, the tank; ARGV: its JSON as read, then as it becomes, its number. A fish changed since it was read is
// left alone; one hidden meanwhile is fine: its status is read here
const RENAME = `
if redis.call('HGET', KEYS[1], 'json') ~= ARGV[1] then return 'changed' end
redis.call('HSET', KEYS[1], 'json', ARGV[2])
if redis.call('HGET', KEYS[1], 'status') == 'swimming' then
    redis.call('ZREM', KEYS[2], ARGV[1])
    redis.call('ZADD', KEYS[2], ARGV[3], ARGV[2])
end
return 'done'`;

// A backup into an empty store (scripts/moderate.ts), in batches of fish. The first batch checks that the store holds
// no fish, then sets the numbers taken, so a visitor's fish made meanwhile takes the next one, and `restoring` to the
// backup's digest for a day. While it holds that digest, the same backup's batches go on: a cut import run again writes
// only the fish not there yet, so what the owner or a visitor changed since stays. The last batch leaves
// `done:<digest>` for a day, so a run whose answer was lost, run again, says done. KEYS: `fish-made`, the tank,
// `moderation`, `restoring`, `unlinked`, then this batch's fish. ARGV: the digest, the numbers taken, 1 on the first
// batch, 1 on the last, then each fish's status, JSON (empty for a removed one), number, 1 when it waits for the owner,
// and 1 when the owner took its links off
const LOAD = `
local marker = redis.call('GET', KEYS[4])
if marker == 'done:' .. ARGV[1] then return 'done' end
if marker ~= ARGV[1] then
    if ARGV[3] ~= '1' then return 'not-empty' end
    if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 or redis.call('EXISTS', KEYS[2], KEYS[3], KEYS[5]) > 0 then
        return 'not-empty'
    end
    for i = 6, #KEYS do
        if redis.call('EXISTS', KEYS[i]) == 1 then return 'not-empty' end
    end
    redis.call('SET', KEYS[1], ARGV[2])
    redis.call('SET', KEYS[4], ARGV[1], 'EX', ARGV[5])
end
for i = 6, #KEYS do
    if redis.call('EXISTS', KEYS[i]) == 0 then
        local at = 5 * (i - 6) + 6
        local status, json, number, id = ARGV[at], ARGV[at + 1], ARGV[at + 2], string.sub(KEYS[i], 6)
        if status == 'removed' then
            redis.call('HSET', KEYS[i], 'status', status, 'number', number)
        else
            redis.call('HSET', KEYS[i], 'status', status, 'json', json, 'number', number)
            if status == 'swimming' then redis.call('ZADD', KEYS[2], number, json) end
        end
        if ARGV[at + 3] == '1' then redis.call('SADD', KEYS[3], id) end
        if ARGV[at + 4] == '1' then
            redis.call('HSET', KEYS[i], 'unlinked', 1)
            redis.call('SADD', KEYS[5], id)
        end
    end
end
if ARGV[4] == '1' then redis.call('SET', KEYS[4], 'done:' .. ARGV[1], 'EX', ARGV[5]) end
return 'done'`;

/** Fish per request of an import: about 300 bytes each, far under Upstash's 10 MB a request. */
export const LOAD_BATCH = 1000;

/** How many fish, or keys, an export reads per request: a page of the tank is some 400 KB at most, so the export's
 * memory in Upstash and each answer stay small however large the tank grows. */
const EXPORT_PAGE = 1000;

function evalCommand(script: string, keys: string[], args: (string | number)[]): Command {
    return ['EVAL', script, keys.length, ...keys, ...args];
}

/** Whether an error from Upstash means a quota is spent (the month's commands, or the plan's data size): the store is
 * then unavailable, not broken (https://upstash.com/docs/redis/troubleshooting/max_requests_limit,
 * https://upstash.com/docs/redis/troubleshooting/db_capacity_quota_exceeded). */
function isQuota(message: string): boolean {
    return /max (requests|commands).*limit/i.test(message) || isFull(message);
}

/** Whether an error from Upstash refuses a write for the plan's data size: reads and deletes still answer
 * (https://upstash.com/docs/redis/troubleshooting/db_capacity_quota_exceeded). */
function isFull(message: string): boolean {
    return /capacity quota exceeded/i.test(message);
}

export class RedisStore implements OwnerStore {
    readonly #url: string;
    readonly #token: string;
    readonly #fetch: typeof fetch;
    /** The counters this instance found full, and when their windows end (ms). A full counter stays full until then,
     * as a refused attempt counts nowhere: asked again, it answers without a command
     * ([ADR 0020](../../docs/adr/0020-command-budget-per-network.md)). */
    readonly #full = new Map<string, number>();
    /** When this instance last saw Upstash refuse a write for the data size (ms): health tells it, at no command. */
    #refusedAt = Number.NEGATIVE_INFINITY;

    constructor(url: string, token: string, fetchFn: typeof fetch = fetch) {
        this.#url = url.replace(/\/+$/, '');
        this.#token = token;
        this.#fetch = fetchFn;
    }

    /** Sends commands in one request and answers their results, in order. */
    async run(commands: Command[]): Promise<unknown[]> {
        let response: Response;
        try {
            response = await this.#fetch(`${this.#url}/pipeline`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${this.#token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(commands),
                signal: AbortSignal.timeout(STORE_WAIT_MS)
            });
        } catch (cause) {
            throw new StoreUnavailable('Upstash did not answer', { cause });
        }
        let text: string;
        try {
            text = await response.text();
        } catch (cause) {
            throw new StoreUnavailable('Upstash stopped answering', { cause });
        }
        const body = parseJson(text);
        if (!response.ok) {
            const message = fieldsOf(body)?.error;
            const error = `Upstash answered ${response.status}${typeof message === 'string' ? `: ${message}` : ''}`;
            if (isFull(error)) this.#refusedAt = Date.now();
            if (response.status >= 500 || response.status === 429 || isQuota(error)) throw new StoreUnavailable(error);
            throw new Error(error);
        }
        if (!Array.isArray(body) || body.length !== commands.length) throw new Error('Upstash: unexpected answer');
        return body.map((entry: unknown) => {
            const item = fieldsOf(entry);
            if (!item) throw new Error('Upstash: unexpected answer');
            if (typeof item.error === 'string') {
                if (isFull(item.error)) this.#refusedAt = Date.now();
                throw isQuota(item.error) ? new StoreUnavailable(item.error) : new Error(`Redis: ${item.error}`);
            }
            return item.result;
        });
    }

    async #one(command: Command): Promise<unknown> {
        const [result] = await this.run([command]);
        return result;
    }

    /** One command's answer that is a list of strings: members, ids. */
    async #strings(command: Command): Promise<string[]> {
        return (await this.#one(command)) as string[];
    }

    /** One command's answer that is a list of the tank's members: each a fish's JSON. */
    async #fishList(command: Command): Promise<Fish[]> {
        return (await this.#strings(command)).map(parseFish);
    }

    writesRefused(now: number): boolean {
        return now - this.#refusedAt < WRITES_REFUSED_SHOWN_MS;
    }

    async list(count: number): Promise<Fish[]> {
        if (count <= 0) return [];
        return this.#fishList(['ZREVRANGE', 'tank', 0, count - 1]);
    }

    async find(id: string): Promise<FishState | undefined> {
        const fields = (await this.#one(['HMGET', `fish:${id}`, 'status', 'json', 'number', 'unlinked'])) as unknown[];
        const state = stateOf(id, fields);
        return state && state.status !== 'removed' && fields[3] ? { ...state, unlinked: true } : state;
    }

    async create(fish: Omit<Fish, 'number'>): Promise<Fish> {
        // The number goes between the two halves of cleanFish's JSON, in the script: the tank holds the very string its
        // record does, which every script removes it by. No id or name holds `"number":0`: JSON escapes
        // their quotes
        const json = JSON.stringify(cleanFish(fish, 0));
        const cut = json.indexOf('"number":0') + '"number":'.length;
        const [head, after] = [json.slice(0, cut), json.slice(cut + 1)];
        const number = await this.#one(evalCommand(CREATE, ['fish-made', `fish:${fish.id}`, 'tank'], [head, after]));
        return cleanFish(fish, Number(number));
    }

    async setLinks(fish: Fish, links: Links): Promise<Fish | 'gone' | 'changed' | 'locked'> {
        const changed = cleanFish({ ...fish, links }, fish.number);
        const outcome = await this.#setLinks(changed, 'visitor');
        return outcome === 'done' ? changed : outcome;
    }

    /** Writes a fish's JSON with its new links, as SET_LINKS checks it: only a visitor's change is ever `locked`. */
    async #setLinks(fish: Fish, by: 'visitor' | 'owner'): Promise<'done' | 'gone' | 'changed' | 'locked'> {
        const keys = [`fish:${fish.id}`, 'tank', 'unlinked'];
        const args = [fish.number, JSON.stringify(fish), by, `"name":${JSON.stringify(fish.name)}`];
        return (await this.#one(evalCommand(SET_LINKS, keys, args))) as 'done' | 'gone' | 'changed' | 'locked';
    }

    async spendNonce(nonce: string, ttl: number): Promise<boolean> {
        return (await this.#one(['SET', `nonce:${nonce}`, 1, 'EX', ttl, 'NX'])) === 'OK';
    }

    /** Each full counter's key holds a network hash: it goes at the first request past its window. */
    forget(now: number): void {
        for (const [key, ends] of this.#full) if (ends <= now) this.#full.delete(key);
    }

    async take(counters: readonly Counter[], now: number): Promise<number> {
        if (counters.length === 0) return -1;
        this.forget(now);
        // A counter before it may have filled since, in another instance: the answer then names a window that ends
        // sooner, and a script that comes back meets the other. A person never fills these
        const held = counters.findIndex(({ key }) => this.#full.has(key));
        if (held >= 0) return held;
        const keys = counters.map(({ key }) => key);
        const args = [...counters.map(({ max }) => max), ...counters.map(({ ttl }) => ttl)];
        const full = Number(await this.#one(evalCommand(TAKE, keys, args)));
        const counter = counters[full];
        if (counter) this.#full.set(counter.key, windowEnd(now, counter.ttl));
        return full;
    }

    async report(input: ReportInput): Promise<ReportOutcome> {
        const { target } = input;
        const keys = [
            `fish:${target}`,
            'tank',
            `reports:${target}:by`,
            `reports:${target}:blocks`,
            `auto-hidden:${utcDay(input.now)}`,
            'moderation'
        ];
        const args = [
            input.reporter,
            input.block,
            input.blockYesterday,
            input.now,
            input.windowMs,
            input.toHide,
            input.autoHidePerDay,
            target,
            AUTO_HIDDEN_TTL_S,
            input.spared
        ];
        return (await this.#one(evalCommand(REPORT, keys, args))) as ReportOutcome;
    }

    async flag(target: string, spared: number): Promise<'flagged' | 'gone'> {
        const args = [target, String(spared)];
        return (await this.#one(evalCommand(FLAG, [`fish:${target}`, 'moderation'], args))) as 'flagged' | 'gone';
    }

    async needsOwner(): Promise<boolean> {
        return Number(await this.#one(['SCARD', 'moderation'])) > 0;
    }

    async waiting(now: number, windowMs: number): Promise<Waiting[]> {
        const ids = await this.#strings(['SMEMBERS', 'moderation']);
        if (ids.length === 0) return [];
        const results = await this.run(
            ids.flatMap((id) => [
                ['HMGET', `fish:${id}`, 'status', 'json', 'number'],
                ['HVALS', `reports:${id}:blocks`],
                ['HGETALL', `reports:${id}:by`]
            ])
        );
        // Each value is the time of the block's or the reporter's report: count only those inside the window
        const inWindow = (time: string | undefined) => Number(time) > now - windowMs;
        const reportersOf = ids.map((_, at) => {
            const entries = results[3 * at + 2] as string[];
            return entries.filter((_entry, field) => field % 2 === 0 && inWindow(entries[field + 1]));
        });
        const reporters = new Map<string, FishState>();
        await this.#readInto([...new Set(reportersOf.flat())], reporters);
        return ids.flatMap((id, at) => {
            const state = stateOf(id, results[3 * at]);
            const blocks = (results[3 * at + 1] as string[]).filter(inWindow).length;
            const by = reportersOf[at]?.flatMap((reporter) => reporters.get(reporter) ?? []) ?? [];
            return state ? [{ state, blocks, reporters: by.toSorted(byNumber) }] : [];
        });
    }

    /** The tank's sorted set scores each swimming fish by its number. */
    async numbered(number: number): Promise<Fish | undefined> {
        const [fish] = await this.#fishList(['ZRANGE', 'tank', number, number, 'BYSCORE']);
        return fish;
    }

    async search({ kind, name }: Search, most: number): Promise<Fish[]> {
        return this.#fishList(evalCommand(SEARCH, ['tank'], [kind, name, most]));
    }

    async #change(script: string, id: string, ...more: number[]): Promise<OwnerOutcome> {
        const keys = [`fish:${id}`, 'tank', 'moderation', `reports:${id}:by`, `reports:${id}:blocks`, 'unlinked'];
        return (await this.#one(evalCommand(script, keys, [id, ...more]))) as OwnerOutcome;
    }

    hide(id: string): Promise<OwnerOutcome> {
        return this.#change(HIDE, id);
    }

    remove(id: string): Promise<OwnerOutcome> {
        return this.#change(REMOVE, id);
    }

    restore(id: string, now: number): Promise<OwnerOutcome> {
        return this.#change(RESTORE, id, now);
    }

    async unlink(id: string): Promise<OwnerOutcome> {
        const state = await this.find(id);
        if (!state) return 'unknown';
        if (state.status === 'removed') return 'removed';
        const outcome = await this.#setLinks(cleanFish({ ...state.fish, links: {} }, state.fish.number), 'owner');
        // Gone between the two calls: deleted meanwhile, as `remove` leaves it (the owner's change is never locked)
        return outcome === 'done' || outcome === 'changed' ? outcome : 'removed';
    }

    async swap(first: string, second: string): Promise<OwnerOutcome> {
        const read = (await this.run(
            [first, second].map((id) => ['HMGET', `fish:${id}`, 'status', 'json', 'number'])
        )) as (string | null)[][];
        const [a, b] = [stateOf(first, read[0]), stateOf(second, read[1])];
        if (!a || !b) return 'unknown';
        if (a.status === 'removed' || b.status === 'removed') return 'removed';
        // The JSON as stored, which a link no longer kept leaves unlike cleanFish's, then as it becomes, without it
        const before = read.map((fields) => fields[1] as string);
        const after = [cleanFish(a.fish, b.fish.number), cleanFish(b.fish, a.fish.number)].map((fish) =>
            JSON.stringify(fish)
        );
        const keys = [`fish:${first}`, `fish:${second}`, 'tank'];
        const args = [...before, ...after, b.fish.number, a.fish.number];
        return (await this.#one(evalCommand(SWAP, keys, args))) as OwnerOutcome;
    }

    async rename(id: string, name: string): Promise<OwnerOutcome> {
        const read = (await this.#one(['HMGET', `fish:${id}`, 'status', 'json', 'number'])) as (string | null)[];
        const state = stateOf(id, read);
        if (!state) return 'unknown';
        if (state.status === 'removed') return 'removed';
        const { number } = state.fish;
        const renamed = JSON.stringify(cleanFish({ ...state.fish, name }, number));
        const args = [read[1] as string, renamed, number];
        return (await this.#one(evalCommand(RENAME, [`fish:${id}`, 'tank'], args))) as OwnerOutcome;
    }

    async backup(): Promise<Backup> {
        const states = new Map<string, FishState>();
        // The swimming fish, from the tank by pages of numbers: one command a page, not one a fish
        let after = Number.NEGATIVE_INFINITY;
        for (;;) {
            const from = after === Number.NEGATIVE_INFINITY ? '-inf' : `(${after}`;
            // oxlint-disable-next-line no-await-in-loop -- each page starts past the last number of the one before
            const page = await this.#fishList(['ZRANGE', 'tank', from, '+inf', 'BYSCORE', 'LIMIT', 0, EXPORT_PAGE]);
            for (const fish of page) states.set(fish.id, { status: 'swimming', fish });
            const last = page.at(-1);
            // A page that does not move past the last one would come back for ever
            if (!last || page.length < EXPORT_PAGE || last.number <= after) break;
            after = last.number;
        }
        // Then every fish's key: only those the tank did not hold are read, the hidden and deleted ones, and a fish
        // made meanwhile. SCAN may name a key twice: the map keeps one state per id
        let cursor = '0';
        do {
            // oxlint-disable-next-line no-await-in-loop -- each page names the next
            const [next, keys] = (await this.#one(['SCAN', cursor, 'MATCH', 'fish:*', 'COUNT', EXPORT_PAGE])) as [
                string,
                string[]
            ];
            cursor = next;
            const others = keys.map((key) => key.slice('fish:'.length)).filter((id) => !states.has(id));
            // oxlint-disable-next-line no-await-in-loop -- one request per page keeps each one small
            await this.#readInto(others, states);
        } while (cursor !== '0');
        // Read last: a fish made meanwhile is left out, but its number stays taken
        const [made, read, unlinked] = await this.run([
            ['GET', 'fish-made'],
            ['SMEMBERS', 'moderation'],
            ['SMEMBERS', 'unlinked']
        ]);
        const waiting = (read as string[]).toSorted();
        // A fish hidden after its page of the tank was read waits for the owner: its own key says so
        await this.#readInto(
            waiting.filter((id) => states.get(id)?.status === 'swimming'),
            states
        );
        // The fish whose links the owner took off, from one set (ADR 0062): a deleted one keeps its id and number only
        for (const id of unlinked as string[]) {
            const state = states.get(id);
            if (state && state.status !== 'removed') states.set(id, { ...state, unlinked: true });
        }
        return { version: 1, made: Number(made ?? 0), fish: [...states.values()].toSorted(byNumber), waiting };
    }

    /** Reads these fish's own keys, in one request, into `states`: a key that holds no fish leaves its id out. */
    async #readInto(ids: readonly string[], states: Map<string, FishState>): Promise<void> {
        if (ids.length === 0) return;
        const fields = await this.run(ids.map((id) => ['HMGET', `fish:${id}`, 'status', 'json', 'number']));
        for (const [at, id] of ids.entries()) {
            const state = stateOf(id, fields[at]);
            if (state) states.set(id, state);
        }
    }

    async load(backup: Backup): Promise<LoadOutcome> {
        const digest = createHash('sha256').update(JSON.stringify(backup)).digest('base64url');
        const waits = new Set(backup.waiting);
        const batches = Math.max(1, Math.ceil(backup.fish.length / LOAD_BATCH));
        for (let batch = 0; batch < batches; batch += 1) {
            const fish = backup.fish.slice(batch * LOAD_BATCH, (batch + 1) * LOAD_BATCH);
            const ids = fish.map((state) => idAndNumber(state).id);
            const keys = ['fish-made', 'tank', 'moderation', 'restoring', 'unlinked', ...ids.map((id) => `fish:${id}`)];
            const args = [
                digest,
                backup.made,
                batch === 0 ? 1 : 0,
                batch === batches - 1 ? 1 : 0,
                LOADED_TTL_S,
                ...fish.flatMap((state, at) => {
                    const waiting = waits.has(ids[at] ?? '') ? 1 : 0;
                    return state.status === 'removed'
                        ? ['removed', '', state.number, waiting, 0]
                        : [
                              state.status,
                              JSON.stringify(cleanFish(state.fish, state.fish.number)),
                              state.fish.number,
                              waiting,
                              state.unlinked ? 1 : 0
                          ];
                })
            ];
            // oxlint-disable-next-line no-await-in-loop -- the first batch decides whether the next ones may run
            if ((await this.#one(evalCommand(LOAD, keys, args))) === 'not-empty') return 'not-empty';
        }
        return 'done';
    }
}

/** A fish's state from its hash fields (status, json, number), or undefined when the store holds no such fish. */
function stateOf(id: string, fields: unknown): FishState | undefined {
    const [status, json, number] = fields as (string | null)[];
    if (status === 'removed') return { status, id, number: Number(number) };
    if ((status === 'swimming' || status === 'hidden') && json) return { status, fish: parseFish(json) };
    return undefined;
}

/** A fish from its JSON, as the store keeps it. */
function parseFish(json: string): Fish {
    return JSON.parse(json) as Fish;
}
