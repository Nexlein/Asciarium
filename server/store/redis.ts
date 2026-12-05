// The production store: Upstash Redis over its REST API, with fetch and no client library
// ([ADR 0002](../../docs/adr/0002-upstash-redis-over-rest.md)). Every call is one POST to /pipeline; the steps that must
// not interleave (a number for a new fish, a report that may hide one) are Lua scripts, which Redis runs whole.
//
// Keys: `fish:<id>` (hash: status, json, number), `tank` (sorted set of the swimming fish's JSON by number),
// `fish-made` (counter), `nonce:<nonce>`, the limit counters, `reports:<id>:by` and `reports:<id>:blocks` (sorted sets by
// time), `auto-hidden:<day>`, `moderation` (set of the ids that wait for the owner).
import type { Fish } from '../../shared/fish.ts';
import { utcDay } from '../network.ts';
import type { Counter, FishState, ReportInput, ReportOutcome, Store } from './store.ts';
import { AUTO_HIDDEN_TTL_S, StoreUnavailable } from './store.ts';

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

const REPORT = `
if redis.call('HGET', KEYS[1], 'status') ~= 'swimming' then return 'gone' end
local now, window = tonumber(ARGV[4]), tonumber(ARGV[5])
redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', now - window)
redis.call('ZREMRANGEBYSCORE', KEYS[4], '-inf', now - window)
if redis.call('ZSCORE', KEYS[3], ARGV[1]) then return 'already' end
redis.call('ZADD', KEYS[3], now, ARGV[1])
redis.call('PEXPIRE', KEYS[3], window)
if not redis.call('ZSCORE', KEYS[4], ARGV[2]) and not redis.call('ZSCORE', KEYS[4], ARGV[3]) then
    redis.call('ZADD', KEYS[4], now, ARGV[2])
end
redis.call('PEXPIRE', KEYS[4], window)
if redis.call('ZCARD', KEYS[4]) < tonumber(ARGV[6]) then return 'counted' end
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

/** Whether an error from Upstash means the month's commands are spent: the store is then unavailable, not broken. */
function isQuota(message: string): boolean {
    return /max (requests|commands).*limit/i.test(message);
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
        const body: unknown = await response.json().catch(() => undefined);
        if (!response.ok) {
            const message = (body as { error?: unknown } | undefined)?.error;
            const text = `Upstash answered ${response.status}${typeof message === 'string' ? `: ${message}` : ''}`;
            if (response.status >= 500 || response.status === 429 || isQuota(text)) throw new StoreUnavailable(text);
            throw new Error(text);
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
        const { id, ...rest } = fish;
        // The number goes between the two halves of the JSON, in the script: the tank holds the very string it lists
        const head = `${JSON.stringify({ id }).slice(0, -1)},"number":`;
        const tail = `,${JSON.stringify(rest).slice(1)}`;
        const number = await this.#one(evalCommand(CREATE, ['fish-made', `fish:${id}`, 'tank'], [head, tail]));
        return { ...fish, number: Number(number) };
    }

    async spendNonce(nonce: string, ttl: number): Promise<boolean> {
        return (await this.#one(['SET', `nonce:${nonce}`, 1, 'EX', ttl, 'NX'])) === 'OK';
    }

    async count(counters: readonly Counter[]): Promise<number[]> {
        if (counters.length === 0) return [];
        const results = await this.run(
            counters.flatMap(({ key, ttl }) => [
                ['SET', key, 0, 'EX', ttl, 'NX'],
                ['INCR', key]
            ])
        );
        return results.filter((_, at) => at % 2 === 1).map(Number);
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
