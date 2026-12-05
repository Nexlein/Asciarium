// The owner's moderation, from his own machine ([ADR 0004](../docs/adr/0004-moderation.md)): it reads `.env.local`
// (KV_REST_API_URL and KV_REST_API_TOKEN, copied from the Upstash console; ignored by Git) and talks to Upstash
// directly. No route of the site can do any of this. Each change shows the fish and asks before it is made.
//
//   npm run moderate -- list              the fish that wait for you, with their ids
//   npm run moderate -- hide <id>         takes a fish out of the tank until you decide
//   npm run moderate -- delete <id>       deletes it for good; its number stays taken
//   npm run moderate -- restore <id>      puts it back in the tank; hiding it again takes new reporters
//   npm run moderate -- swap <id> <id>    gives two fish each other's number (your fish takes #0, ADR 0012)
//
// A swimming fish's id is also in `/api/fish`, and your own fish's in `/api/me`.
import { createInterface } from 'node:readline/promises';
import { drawFish, isFishId } from '../shared/fish.ts';
import { REPORTS } from '../server/rules.ts';
import { RedisStore } from '../server/store/redis.ts';
import type { FishState, OwnerOutcome, OwnerStore } from '../server/store/store.ts';

const USAGE = 'Usage: npm run moderate -- list | hide <id> | delete <id> | restore <id> | swap <id> <id>';

const OUTCOMES: Readonly<Record<OwnerOutcome, string>> = {
    done: 'Done.',
    unknown: 'No fish has that id.',
    removed: 'That fish was deleted: nothing left to change.',
    changed: 'A fish changed meanwhile: nothing done, look again.'
};

interface Change {
    question: string;
    run: (store: OwnerStore, id: string) => Promise<OwnerOutcome>;
}

const CHANGES = new Map<string, Change>([
    ['hide', { question: 'Hide it?', run: (store, id) => store.hide(id) }],
    ['delete', { question: 'Delete it for good?', run: (store, id) => store.remove(id) }],
    ['restore', { question: 'Put it back in the tank?', run: (store, id) => store.restore(id) }]
]);

/** What the script reads and writes: the terminal, or a test. */
export interface Io {
    ask: (question: string) => Promise<boolean>;
    print: (text: string) => void;
}

/** One line per fish: its number, name, drawing, state and id. */
function line(state: FishState): string {
    if (state.status === 'removed') return `#${state.number}  (deleted)  ${state.id}`;
    const { fish } = state;
    return `#${fish.number}  ${fish.name}  ${drawFish(fish)}  ${state.status}  ${fish.id}`;
}

async function list(store: OwnerStore, io: Io): Promise<number> {
    const waiting = await store.waiting(Date.now(), REPORTS.windowMs);
    if (waiting.length === 0) io.print('Nothing waits for you.');
    for (const { state, blocks } of waiting) io.print(`${line(state)}  reported from ${blocks} blocks`);
    return 0;
}

/** Runs one command against a store, and answers the exit code. */
export async function moderate(args: readonly string[], store: OwnerStore, io: Io): Promise<number> {
    const [command = '', ...ids] = args;
    if (command === 'list' && ids.length === 0) return list(store, io);
    const change = CHANGES.get(command);
    const [first = '', second = ''] = ids;
    const valid = command === 'swap' ? ids.length === 2 && first !== second : change !== undefined && ids.length === 1;
    if (!valid || !ids.every((id) => isFishId(id))) {
        io.print(USAGE);
        return 1;
    }
    const states = await Promise.all(ids.map((id) => store.find(id)));
    for (const [at, state] of states.entries()) io.print(state ? line(state) : `${ids[at]}: no fish has that id`);
    if (states.includes(undefined)) return 1;
    if (states.some((state) => state?.status === 'removed')) {
        io.print(OUTCOMES.removed);
        return 1;
    }
    if (!(await io.ask(change?.question ?? 'Swap their numbers?'))) {
        io.print('Nothing done.');
        return 0;
    }
    const outcome = await (change ? change.run(store, first) : store.swap(first, second));
    io.print(OUTCOMES[outcome]);
    return outcome === 'done' ? 0 : 1;
}

/** A yes from the terminal; input that ends before an answer is a no. */
async function ask(question: string): Promise<boolean> {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const ended = new Promise<string>((resolve) => {
        prompt.once('close', () => {
            resolve('');
        });
    });
    const answer = await Promise.race([prompt.question(`${question} [y/N] `), ended]);
    prompt.close();
    return /^y(es)?$/i.test(answer.trim());
}

if (import.meta.main) {
    try {
        process.loadEnvFile('.env.local');
    } catch {
        console.error('No .env.local: copy KV_REST_API_URL and KV_REST_API_TOKEN from the Upstash console into it.');
        process.exit(1);
    }
    const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
    if (!url || !token) {
        console.error('.env.local needs KV_REST_API_URL and KV_REST_API_TOKEN (Upstash console).');
        process.exit(1);
    }
    try {
        process.exitCode = await moderate(process.argv.slice(2), new RedisStore(url, token), {
            ask,
            print: console.log
        });
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}
