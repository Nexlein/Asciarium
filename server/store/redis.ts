// The production store: Upstash Redis over its REST API, with fetch and no client library
// ([ADR 0002](../../docs/adr/0002-upstash-redis-over-rest.md)). Every call is one POST to /pipeline; the steps that must
// not interleave (a number for a new fish, a report that may hide one) are Lua scripts, which Redis runs whole.
//
// Keys: `fish:<id>` (hash: status, json, number), `tank` (sorted set of the swimming fish's JSON by number),
// `fish-made` (counter), `nonce:<nonce>`, the limit counters, `reports:<id>:by` and `reports:<id>:blocks` (hashes of
// reporter or block to the report's time, each field expiring on its own after the window: a network hash is never kept
// longer, ADR 0006), `auto-hidden:<day>`, `moderation` (set of the ids that wait for the owner).
import type { Fish } from '../../shared/fish.ts';
import { utcDay } from '../network.ts';
import type { Counter, FishState, ReportInput, ReportOutcome, Store } from './store.ts';
import { AUTO_HIDDEN_TTL_S, cleanFish, StoreUnavailable } from './store.ts';

type Command = (string | number)[];

/** Longest wait for Upstash before the API answers 503. */
const TIMEOUT_MS = 5000;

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
// also makes the window exact to the millisecond
const REPORT = `
if redis.call('HGET', KEYS[1], 'status') ~= 'swimming' then return 'gone' end
local now, window = tonumber(ARGV[4]), tonumber(ARGV[5])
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
local blocks, entries = 0, redis.call('HGETALL', KEYS[4])
for i = 2, #entries, 2 do
    if tonumber(entries[i]) > now - window then blocks = blocks + 1 end
end
if blocks < tonumber(ARGV[6]) then return 'counted' end
redis.call('SADD', KEYS[6], ARGV[8])
local hidden = redis.call('INCR', KEYS[5])
if hidden == 1 then redis.call('EXPIRE', KEYS[5], ARGV[9]) end
if hidden > tonumber(ARGV[7]) then return 'waiting' end
redis.call('HSET', KEYS[1], 'status', 'hidden')
redis.call('ZREM', KEYS[2], redis.call('HGET', KEYS[1], 'json'))
return 'hidden'`;

function evalCommand(script: string, keys: string[], args: (string | number)[]): Command {
    return ['EVAL', script, keys.length, ...keys, ...args];
}

/** Whether an error from Upstash means a quota is spent (the month's commands, or the plan's data size): the store is
 * then unavailable, not broken (https://upstash.com/docs/redis/troubleshooting/max_requests_limit,
 * https://upstash.com/docs/redis/troubleshooting/db_capacity_quota_exceeded). */
function isQuota(message: string): boolean {
    return /max (requests|commands).*limit|capacity quota exceeded/i.test(message);
}

export class RedisStore implements Store {
    readonly #url: string;
    readonly #token: string;
    readonly #fetch: typeof fetch;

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
                signal: AbortSignal.timeout(TIMEOUT_MS)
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
        let body: unknown;
        try {
            body = JSON.parse(text);
        } catch {
            body = undefined;
        }
        if (!response.ok) {
            const message = (body as { error?: unknown } | undefined)?.error;
            const error = `Upstash answered ${response.status}${typeof message === 'string' ? `: ${message}` : ''}`;
            if (response.status >= 500 || response.status === 429 || isQuota(error)) throw new StoreUnavailable(error);
            throw new Error(error);
        }
        if (!Array.isArray(body) || body.length !== commands.length) throw new Error('Upstash: unexpected answer');
        return body.map((item: { result?: unknown; error?: unknown }) => {
            if (typeof item.error === 'string') {
                throw isQuota(item.error) ? new StoreUnavailable(item.error) : new Error(`Redis: ${item.error}`);
            }
            return item.result;
        });
    }

    async #one(command: Command): Promise<unknown> {
        const [result] = await this.run([command]);
        return result;
    }

    async list(count: number): Promise<Fish[]> {
        if (count <= 0) return [];
        const members = await this.#one(['ZREVRANGE', 'tank', 0, count - 1]);
        return (members as string[]).map((member) => JSON.parse(member) as Fish);
    }

    async find(id: string): Promise<FishState | undefined> {
        const [status, json, number] = (await this.#one(['HMGET', `fish:${id}`, 'status', 'json', 'number'])) as (
            string | null
        )[];
        if (status === 'removed') return { status, id, number: Number(number) };
        if ((status === 'swimming' || status === 'hidden') && json) return { status, fish: JSON.parse(json) as Fish };
        return undefined;
    }

    async create(fish: Omit<Fish, 'number'>): Promise<Fish> {
        const { id, name, tail, body, eye, size, colours, createdAt } = cleanFish(fish, 0);
        // The number goes between the two halves of the JSON, in the script: the tank holds the very string it lists
        const head = `${JSON.stringify({ id }).slice(0, -1)},"number":`;
        const after = `,${JSON.stringify({ name, tail, body, eye, size, colours, createdAt }).slice(1)}`;
        const number = await this.#one(evalCommand(CREATE, ['fish-made', `fish:${id}`, 'tank'], [head, after]));
        return cleanFish(fish, Number(number));
    }

    async spendNonce(nonce: string, ttl: number): Promise<boolean> {
        return (await this.#one(['SET', `nonce:${nonce}`, 1, 'EX', ttl, 'NX'])) === 'OK';
    }

    async take(counters: readonly Counter[]): Promise<number> {
        if (counters.length === 0) return -1;
        const keys = counters.map(({ key }) => key);
        const args = [...counters.map(({ max }) => max), ...counters.map(({ ttl }) => ttl)];
        return Number(await this.#one(evalCommand(TAKE, keys, args)));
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
            AUTO_HIDDEN_TTL_S
        ];
        return (await this.#one(evalCommand(REPORT, keys, args))) as ReportOutcome;
    }

    async needsOwner(): Promise<boolean> {
        return Number(await this.#one(['SCARD', 'moderation'])) > 0;
    }
}
