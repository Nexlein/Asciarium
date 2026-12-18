// The owner's moderation, from his own machine ([ADR 0004](../docs/adr/0004-moderation.md)): it reads `.env.local`
// (KV_REST_API_URL and KV_REST_API_TOKEN, copied from the Upstash console; ignored by Git) and talks to Upstash
// directly. No route of the site can do any of this. Each change shows the fish and asks before it is made.
//
//   npm run moderate -- list                the fish that wait for you, with their ids
//   npm run moderate -- find <number>...    swimming fish by their public number, with their ids
//   npm run moderate -- hide <id>...        takes fish out of the tank until you decide
//   npm run moderate -- delete <id>...      deletes them for good; their numbers stay taken
//   npm run moderate -- restore <id>...     puts them back in the tank; hiding one again takes new reporters
//   npm run moderate -- unlink <id>...      takes their links off for good, and leaves them as they are (ADR 0033)
//   npm run moderate -- swap <id> <id>      gives two fish each other's number (your fish takes #0, ADR 0012)
//   npm run moderate -- export <file>       writes every fish to the file, replacing it: the backup (ADR 0017)
//   npm run moderate -- import <file>       loads that file into an empty database, after asking
//
// Several ids take one answer, so a wave of spam goes in one run. A swimming fish's id is also in `/api/fish` (the
// latest only: `find` reaches the older ones by number), and your own fish's in `/api/me`.
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { inspect, parseEnv } from 'node:util';
import type { Fish } from '../shared/fish.ts';
import { drawFish, isFishId } from '../shared/fish.ts';
import { LINK_KINDS, LINKS } from '../shared/links.ts';
import { REPORTS } from '../server/rules.ts';
import { oddNames, readBackup, summary } from '../server/store/backup.ts';
import { RedisStore } from '../server/store/redis.ts';
import type { Backup, FishState, OwnerOutcome, OwnerStore } from '../server/store/store.ts';

const USAGE =
    'Usage: npm run moderate -- list | find <number>... | hide <id>... | delete <id>... | restore <id>... | ' +
    'unlink <id>... | swap <id> <id> | export <file> | import <file>';

const OUTCOMES: Readonly<Record<OwnerOutcome, string>> = {
    done: 'Done.',
    unknown: 'No fish has that id.',
    removed: 'That fish was deleted: nothing left to change.',
    changed: 'A fish changed meanwhile: nothing done, look again.'
};

interface Change {
    /** The question, about `what`: "it", or "these 3 fish". */
    question: (what: string) => string;
    /** How many ids it takes; any number from one when unset. */
    ids?: number;
    /** One outcome per fish, or one for them all. */
    run: (store: OwnerStore, ids: readonly string[], now: number) => Promise<OwnerOutcome[]>;
}

/** A change made to each fish named, one by one. */
function each(change: (store: OwnerStore, id: string, now: number) => Promise<OwnerOutcome>): Change['run'] {
    return (store, ids, now) => Promise.all(ids.map((id) => change(store, id, now)));
}

const CHANGES = new Map<string, Change>([
    ['hide', { question: (what) => `Hide ${what}?`, run: each((store, id) => store.hide(id)) }],
    ['delete', { question: (what) => `Delete ${what} for good?`, run: each((store, id) => store.remove(id)) }],
    [
        'restore',
        { question: (what) => `Put ${what} back in the tank?`, run: each((store, id, now) => store.restore(id, now)) }
    ],
    ['unlink', { question: (what) => `Take the links off ${what}?`, run: each((store, id) => store.unlink(id)) }],
    [
        'swap',
        {
            question: () => 'Swap their numbers?',
            ids: 2,
            run: async (store, [first = '', second = '']) => [await store.swap(first, second)]
        }
    ]
]);

/** What the script reads and writes: the terminal and the files, or a test. */
export interface Io {
    ask: (question: string) => Promise<boolean>;
    print: (text: string) => void;
    read: (file: string) => Promise<string>;
    /** Replaces the file whole, or leaves it as it was. */
    write: (file: string, text: string) => Promise<void>;
}

/** One line per fish: its number, name, drawing, state and id; under it, the addresses of its links, one a line. */
function line(state: FishState): string {
    if (state.status === 'removed') return `#${state.number}  (deleted)  ${state.id}`;
    const { fish } = state;
    const links = LINK_KINDS.flatMap((kind) => {
        const value = fish.links?.[kind];
        return value === undefined ? [] : [LINKS[kind].href(value)];
    });
    return [`#${fish.number}  ${fish.name}  ${drawFish(fish)}  ${state.status}  ${fish.id}`, ...links].join('\n    ');
}

async function list(store: OwnerStore, io: Io): Promise<number> {
    const waiting = await store.waiting(Date.now(), REPORTS.windowMs);
    if (waiting.length === 0) io.print('Nothing waits for you.');
    for (const { state, blocks } of waiting) io.print(`${line(state)}  reported from ${blocks} blocks`);
    return 0;
}

/** The swimming fish with each number, with their ids: a notice may name a fish by its number only. */
async function find(store: OwnerStore, numbers: readonly string[], io: Io): Promise<number> {
    if (numbers.length === 0 || !numbers.every((number) => /^\d{1,15}$/.test(number))) {
        io.print(USAGE);
        return 1;
    }
    const found = await Promise.all(numbers.map((number) => store.numbered(Number(number))));
    for (const [at, fish] of found.entries()) {
        const number = Number(numbers[at]);
        io.print(fish ? line({ status: 'swimming', fish }) : `#${number}: no fish swims with that number (see list)`);
    }
    return found.includes(undefined) ? 1 : 0;
}

/** What to ask before replacing the file: when it is not a backup, when it took more numbers than this database
 * (numbers never go back: this database is another one, or a new one waiting for that backup), or when it holds more
 * fish (a partial loss: fish gone while the numbers stay); nothing otherwise. */
async function replaceQuestion(file: string, backup: Backup, io: Io): Promise<string | undefined> {
    const previous = await io.read(file).catch(() => undefined);
    if (previous === undefined) return undefined;
    const old = readBackup(previous, Date.now());
    if (!old) return `${file} is not a backup: replace it?`;
    if (old.made > backup.made) return `${file} holds ${summary(old)}: more numbers than this database. Replace it?`;
    if (old.fish.length > backup.fish.length)
        return `${file} holds ${summary(old)}: more fish than this database. Replace it?`;
    return undefined;
}

/** The most odd names printed: a stricter rule may list thousands. */
const ODD_SHOWN = 20;

/** "2 names", "1 name". */
const names = (count: number) => `${count} ${count === 1 ? 'name' : 'names'}`;

/** The fish whose names today's rules would refuse or change (`oddNames`), one a line under `heading`, the first
 * `ODD_SHOWN` only. JSON quotes each name, and a backup holds no control or separator character (backup.ts), so each
 * stays on its own line as it reads. */
function printOdd(odd: readonly Fish[], heading: string, io: Io): void {
    if (odd.length === 0) return;
    io.print(heading);
    for (const fish of odd.slice(0, ODD_SHOWN)) io.print(`  #${fish.number} ${JSON.stringify(fish.name)} ${fish.id}`);
    if (odd.length > ODD_SHOWN) io.print(`  and ${odd.length - ODD_SHOWN} more`);
}

/** Writes every fish to the file, which it replaces: one backup, so a fish deleted since leaves it. */
async function exportTo(store: OwnerStore, file: string, io: Io): Promise<number> {
    const backup = await store.backup();
    const text = `${JSON.stringify(backup, undefined, 2)}\n`;
    // A fish that changed between two reads (made, hidden, swapped) can make a backup that would not load back
    const written = readBackup(text, Date.now());
    if (!written) {
        io.print('The database changed during the export: nothing written. Run it again.');
        return 1;
    }
    const question = await replaceQuestion(file, backup, io);
    if (question !== undefined && !(await io.ask(question))) {
        io.print('Nothing done.');
        return 0;
    }
    await io.write(file, text);
    io.print(`Saved ${summary(backup)}, to ${file}.`);
    const odd = oddNames(written);
    const kept = odd.length === 1 ? 'kept as it is' : 'kept as they are';
    printOdd(odd, `${names(odd.length)} today's name rules would refuse or change, ${kept}:`, io);
    return 0;
}

/** Loads a backup into an empty database, after asking. */
async function importFrom(store: OwnerStore, file: string, io: Io): Promise<number> {
    const backup = readBackup(await io.read(file), Date.now());
    if (!backup) {
        io.print(`${file}: not a backup from \`npm run moderate -- export\`.`);
        return 1;
    }
    const odd = oddNames(backup);
    printOdd(odd, `${names(odd.length)} today's name rules would refuse or change:`, io);
    // "those 2 names as they are", "that name as it is": said with the question, then once they are loaded
    const asIs = odd.length === 1 ? 'that name as it is' : `those ${names(odd.length)} as they are`;
    if (!(await io.ask(`Load ${summary(backup)}, into this database${odd.length === 0 ? '' : `, ${asIs}`}?`))) {
        io.print('Nothing done.');
        return 0;
    }
    if ((await store.load(backup)) === 'not-empty') {
        io.print('This database already holds fish: nothing done. Import only into an empty one.');
        return 1;
    }
    io.print(
        odd.length === 0
            ? OUTCOMES.done
            : `Done, ${asIs}. Delete any you would not keep: npm run moderate -- delete <id>.`
    );
    return 0;
}

const FILE_COMMANDS = new Map([
    ['export', exportTo],
    ['import', importFrom]
]);

/** Runs one command against a store, and answers the exit code. */
export async function moderate(args: readonly string[], store: OwnerStore, io: Io): Promise<number> {
    const [command = '', ...ids] = args;
    if (command === 'list' && ids.length === 0) return list(store, io);
    if (command === 'find') return find(store, ids, io);
    const fileCommand = FILE_COMMANDS.get(command);
    if (fileCommand) {
        const [file] = ids;
        if (ids.length !== 1 || file === undefined) {
            io.print(USAGE);
            return 1;
        }
        return fileCommand(store, file, io);
    }
    return changeFish(command, ids, store, io);
}

/** Hides, shows, removes or swaps the fish named, after showing them and asking. */
async function changeFish(command: string, ids: readonly string[], store: OwnerStore, io: Io): Promise<number> {
    const change = CHANGES.get(command);
    const distinct = new Set(ids).size === ids.length;
    const valid = change !== undefined && (change.ids === undefined ? ids.length > 0 : ids.length === change.ids);
    if (!valid || !distinct || !ids.every((id) => isFishId(id))) {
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
    const what = ids.length === 1 ? 'it' : `these ${ids.length} fish`;
    if (!(await io.ask(change.question(what)))) {
        io.print('Nothing done.');
        return 0;
    }
    const outcomes = await change.run(store, ids, Date.now());
    for (const [at, outcome] of outcomes.entries()) {
        io.print(outcomes.length === 1 ? OUTCOMES[outcome] : `${ids[at]}: ${OUTCOMES[outcome]}`);
    }
    return outcomes.every((outcome) => outcome === 'done') ? 0 : 1;
}

/** What stopped the script, and why: the store's error carries the network's reason (a name not found, a timeout) as
 * its cause, and fetch's own error carries the system's. */
export function errorText(error: unknown): string {
    const reasons: string[] = [];
    for (let at: unknown = error; at !== undefined; at = at instanceof Error ? at.cause : undefined) {
        reasons.push(at instanceof Error ? at.message : inspect(at));
    }
    return reasons.join(': ');
}

/** Writes the file beside it, then moves it over it: a cut write leaves the last backup whole. A full disk, or a file
 * held open (Windows: an editor, a sync tool) that refuses the move, leaves no draft. */
export async function writeWhole(file: string, text: string): Promise<void> {
    const draft = `${file}.tmp`;
    try {
        await writeFile(draft, text);
        await rename(draft, file);
    } catch (error) {
        // The draft goes, whatever stopped it; the error said is the one that stopped the write
        await rm(draft, { force: true }).catch(() => undefined);
        throw error;
    }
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

/** The variables of a `.env` file. A Windows editor may save it in UTF-16, or in UTF-8 with a byte order mark, which
 * `process.loadEnvFile` keeps in the first name: the script would say that variable is missing. */
export function readEnv(bytes: Uint8Array): Record<string, string | undefined> {
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
    // A decoder drops the byte order mark
    return parseEnv(new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(bytes));
}

if (import.meta.main) {
    const local = await readFile('.env.local').then(readEnv, () => undefined);
    if (!local) {
        console.error('No .env.local: copy KV_REST_API_URL and KV_REST_API_TOKEN from the Upstash console into it.');
        process.exit(1);
    }
    // A variable set in the shell wins, as with process.loadEnvFile: a restore drill points the script elsewhere
    const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = { ...local, ...process.env };
    if (!url || !token) {
        console.error('.env.local needs KV_REST_API_URL and KV_REST_API_TOKEN (Upstash console).');
        process.exit(1);
    }
    try {
        process.exitCode = await moderate(process.argv.slice(2), new RedisStore(url, token), {
            ask,
            print: console.log,
            read: (file) => readFile(file, 'utf8'),
            write: writeWhole
        });
    } catch (error) {
        console.error(errorText(error));
        process.exitCode = 1;
    }
}
