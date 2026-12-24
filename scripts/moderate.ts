// The owner's moderation, from his own machine ([ADR 0004](../docs/adr/0004-moderation.md)): it reads `.env.local`
// (KV_REST_API_URL and KV_REST_API_TOKEN, copied from the Upstash console; ignored by Git) and talks to Upstash
// directly. No route of the site can do any of this. Each change shows the fish and asks before it is made.
//
//   npm run moderate -- list                the fish that wait for you, with their ids and who reported them
//   npm run moderate -- find <number>...    swimming fish by their public number, with their ids
//   npm run moderate -- hide <id>...        takes fish out of the tank until you decide; numbers too
//   npm run moderate -- delete <id>...      deletes them for good, numbers too; their numbers stay taken
//   npm run moderate -- restore <id>...     puts them back in the tank; hiding one again takes new reporters
//   npm run moderate -- unlink <id>...      takes their links off for good, and leaves them as they are (ADR 0033)
//   npm run moderate -- swap <id> <id>      gives two fish each other's number (your fish takes #0, ADR 0012)
//   npm run moderate -- rename <id> <name>  gives a fish another name, by its number too: yours, which the site
//                                           refuses to all (ADR 0067)
//   npm run moderate -- export <file>       writes every fish to the file, replacing it: the backup (ADR 0017)
//   npm run moderate -- import <file>       loads that file into an empty database, after asking
//
// Several ids take one answer, so a wave of spam goes in one run. Where a number goes, a range goes too: `140-239`,
// at most `RANGE_MOST` numbers, so a typo cannot reach the whole tank; a range leaves your fish #0 out. A `#` before a
// number is taken, but a shell may read it as a comment. A swimming fish's id is also in `/api/fish` (the latest
// only: `find` reaches the older ones by number), and your own fish's in `/api/me`.
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { inspect, parseEnv } from 'node:util';
import type { Fish } from '../shared/fish.ts';
import { drawFish, isFishId } from '../shared/fish.ts';
import { fieldsOf } from '../shared/json.ts';
import { LINK_KINDS, LINKS } from '../shared/links.ts';
import { checkName } from '../shared/name.ts';
import { REPORTS } from '../server/rules.ts';
import { BEARER_TOKEN } from '../server/settings.ts';
import { oddNames, readBackup, summary } from '../server/store/backup.ts';
import { RedisStore } from '../server/store/redis.ts';
import type { Backup, FishState, OwnerOutcome, OwnerStore } from '../server/store/store.ts';
import { idAndNumber } from '../server/store/store.ts';

const USAGE =
    'Usage: npm run moderate -- list | find <number>... | hide <id or number>... | delete <id or number>... | ' +
    'restore <id>... | unlink <id>... | swap <id> <id> | rename <id or number> <name> | export <file> | import <file>';

/** The most numbers one range takes: a typo such as `140-2390` cannot hide or delete the whole tank. */
const RANGE_MOST = 100;

/** A number or a range of them, each with a `#` or not: `140`, `#140`, `140-239`, `#140-#239`. */
const NUMBERS = /^#?(\d{1,15})(?:-#?(\d{1,15}))?$/;

/** The numbers an argument names, in order: `wide` for a range past `RANGE_MOST`, undefined when it names none (an id,
 * a word, a range the wrong way round). */
function numbersIn(argument: string): number[] | 'wide' | undefined {
    const [, from, to] = NUMBERS.exec(argument) ?? [];
    if (from === undefined) return undefined;
    const [first, last] = [Number(from), Number(to ?? from)];
    if (last < first) return undefined;
    if (last - first >= RANGE_MOST) return 'wide';
    return Array.from({ length: last - first + 1 }, (_, at) => first + at);
}

const OUTCOMES: Readonly<Record<OwnerOutcome, string>> = {
    done: 'Done.',
    unknown: 'No fish has that id.',
    removed: 'That fish was deleted: nothing left to change.',
    changed: 'A fish changed meanwhile: nothing done, look again.'
};

/** A change the store gave no outcome for: its error, in words. It may be made or not. */
interface Failed {
    error: string;
}

interface Change {
    /** The question, about `what`: "it", or "these 3 fish". */
    question: (what: string) => string;
    /** How many ids it takes; any number from one when unset. */
    ids?: number;
    /** Takes numbers and ranges as well as ids: the fish that swim or wait with them. */
    byNumber?: true;
    /** One outcome per fish, or one for them all. */
    run: (store: OwnerStore, ids: readonly string[], now: number) => Promise<(OwnerOutcome | Failed)[]>;
}

/** A change made to each fish named, on its own: one that fails stops no other, and hides none of their outcomes. */
function each(change: (store: OwnerStore, id: string, now: number) => Promise<OwnerOutcome>): Change['run'] {
    return (store, ids, now) =>
        Promise.all(
            ids.map((id) => change(store, id, now).catch((error: unknown): Failed => ({ error: errorText(error) })))
        );
}

const CHANGES = new Map<string, Change>([
    ['hide', { question: (what) => `Hide ${what}?`, byNumber: true, run: each((store, id) => store.hide(id)) }],
    [
        'delete',
        { question: (what) => `Delete ${what} for good?`, byNumber: true, run: each((store, id) => store.remove(id)) }
    ],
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

/** One fish given another name. */
const renaming = (name: string): Change => ({
    question: (what) => `Rename ${what} ${JSON.stringify(name)}?`,
    ids: 1,
    byNumber: true,
    run: each((store, id) => store.rename(id, name))
});

/** What the script reads and writes: the terminal and the files, or a test. */
export interface Io {
    ask: (question: string) => Promise<boolean>;
    print: (text: string) => void;
    read: (file: string) => Promise<string>;
    /** Replaces the file whole, or leaves it as it was. */
    write: (file: string, text: string) => Promise<void>;
}

/** One line per fish: its number, name, drawing, state and id, then `more`; under it, the addresses of its links, one
 * a line, then `under`. */
function line(state: FishState, more = '', under: readonly string[] = []): string {
    if (state.status === 'removed') return `#${state.number}  (deleted)  ${state.id}${more}`;
    const { fish } = state;
    const links = LINK_KINDS.flatMap((kind) => {
        const value = fish.links?.[kind];
        return value === undefined ? [] : [LINKS[kind].href(value)];
    });
    const head = `#${fish.number}  ${fish.name}  ${drawFish(fish)}  ${state.status}  ${fish.id}${more}`;
    return [head, ...links, ...under].join('\n    ');
}

/** A reporter, on one line: its number, name, state and id. */
function reporterLine(state: FishState): string {
    if (state.status === 'removed') return `reported by #${state.number}  (deleted)  ${state.id}`;
    return `reported by #${state.fish.number}  ${state.fish.name}  ${state.status}  ${state.fish.id}`;
}

/** Each fish that waits, with the fish that reported it within the window: a brigade shows, and one `hide` or
 * `delete` of its fish ends it. */
async function list(store: OwnerStore, io: Io): Promise<number> {
    const waiting = await store.waiting(Date.now(), REPORTS.windowMs);
    if (waiting.length === 0) io.print('Nothing waits for you.');
    for (const { state, blocks, reporters } of waiting) {
        io.print(line(state, `  reported from ${blocks} blocks`, reporters.map(reporterLine)));
    }
    return 0;
}

/** The swimming fish with each number, with their ids: a notice may name a fish by its number only. */
async function find(store: OwnerStore, args: readonly string[], io: Io): Promise<number> {
    if (args.length === 0) {
        io.print(USAGE);
        return 1;
    }
    const named = readNamed(args, { ids: false, numbers: true }, io);
    if (!named) return 1;
    const numbers = numbersOf(named);
    const found = await Promise.all(numbers.map((number) => store.numbered(number)));
    for (const [at, fish] of found.entries()) {
        io.print(
            fish ? line({ status: 'swimming', fish }) : `#${numbers[at]}: no fish swims with that number (see list)`
        );
    }
    return found.includes(undefined) ? 1 : 0;
}

/** What each argument names: an id, or the numbers of a number or a range, as `takes` allows. Undefined, once said,
 * when one names nothing it takes, or is a range past `RANGE_MOST`. */
function readNamed(
    args: readonly string[],
    takes: { ids: boolean; numbers: boolean },
    io: Io
): (string | number[])[] | undefined {
    const named: (string | number[])[] = [];
    for (const arg of args) {
        const numbers = takes.numbers ? numbersIn(arg) : undefined;
        if (numbers === 'wide') {
            io.print(`${arg}: a range takes ${RANGE_MOST} numbers at most.`);
            return undefined;
        }
        const item = takes.ids && isFishId(arg) ? arg : numbers;
        if (item === undefined) {
            io.print(USAGE);
            return undefined;
        }
        named.push(item);
    }
    return named;
}

/** The numbers among what the arguments name. */
const numbersOf = (named: readonly (string | number[])[]) =>
    named.flatMap((item) => (typeof item === 'string' ? [] : item));

/** The ids the arguments name, each once, in order: a number names the fish that swims with it, or a hidden one that
 * waits (`list`); a number with neither (deleted, or not made yet), or #0 in a range, is said and left out. */
async function idsOf(store: OwnerStore, named: readonly (string | number[])[], io: Io): Promise<string[]> {
    const numbers = [...new Set(numbersOf(named))];
    const ids = new Map<number, string>();
    for (const fish of await Promise.all(numbers.map((number) => store.numbered(number)))) {
        if (fish) ids.set(fish.number, fish.id);
    }
    if (ids.size < numbers.length) {
        for (const { state } of await store.waiting(Date.now(), REPORTS.windowMs)) {
            if (state.status === 'hidden') ids.set(state.fish.number, state.fish.id);
        }
    }
    const found = new Set<string>();
    const leftOut = new Set<number>();
    for (const item of named) {
        if (typeof item === 'string') found.add(item);
        else {
            for (const number of item) {
                // Your fish is #0 (ADR 0012): in a range, it is more likely a slip than a wish to change it
                const mineInRange = number === 0 && item.length > 1;
                const id = mineInRange ? undefined : ids.get(number);
                if (id !== undefined) found.add(id);
                else if (!leftOut.has(number)) {
                    leftOut.add(number);
                    io.print(
                        mineInRange
                            ? '#0: your fish, left out of a range: name it alone to change it'
                            : `#${number}: no fish swims or waits with that number, left out`
                    );
                }
            }
        }
    }
    return [...found];
}

/** The most lost fish a question names. */
const LOST_SHOWN = 5;

/** What to ask before replacing the file: when it is not a backup, when it holds a fish this database does not know (a
 * database lost, replaced or cut: a deleted fish keeps its id, so it is no loss), or when it took more numbers than
 * this database (they never go back); nothing otherwise. A file that is there but cannot be read stops the export. */
async function replaceQuestion(file: string, backup: Backup, io: Io): Promise<string | undefined> {
    const previous = await io.read(file).catch((error: unknown) => {
        if (fieldsOf(error)?.code === 'ENOENT') return undefined;
        throw error;
    });
    if (previous === undefined) return undefined;
    const old = readBackup(previous, Date.now());
    if (!old) return `${file} is not a backup: replace it?`;
    const held = `${file} holds ${summary(old)}`;
    const ids = new Set(backup.fish.map((state) => idAndNumber(state).id));
    const lost = old.fish.filter((state) => !ids.has(idAndNumber(state).id));
    if (lost.length > 0) {
        const named = lost
            .slice(0, LOST_SHOWN)
            .map((state) =>
                state.status === 'removed'
                    ? `#${state.number} (deleted)`
                    : `#${state.fish.number} ${JSON.stringify(state.fish.name)}`
            )
            .join(', ');
        const more = lost.length > LOST_SHOWN ? ` and ${lost.length - LOST_SHOWN} more` : '';
        const they = lost.length === 1 ? 'It' : 'They';
        return (
            `${held}. This database does not have ${lost.length} of them: ${named}${more}. ` +
            `${they} will be lost for good. Replace it?`
        );
    }
    if (old.made > backup.made) return `${held}: more numbers than this database. Replace it?`;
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
    if (command === 'rename' && ids.length === 2) {
        const [fish = '', typed = ''] = ids;
        // The rules of any name, but not the reserved ones or the word list: this name is the owner's choice
        const checked = checkName(typed);
        if (checked.ok) return changeFish(renaming(checked.name), [fish], store, io);
        io.print(`${JSON.stringify(typed)} cannot be a name: ${checked.error}.`);
        return 1;
    }
    return changeFish(CHANGES.get(command), ids, store, io);
}

/** Makes a change to the fish named, after showing them and asking; the usage for no change. */
async function changeFish(
    change: Change | undefined,
    args: readonly string[],
    store: OwnerStore,
    io: Io
): Promise<number> {
    const distinct = new Set(args).size === args.length;
    const valid = change !== undefined && (change.ids === undefined ? args.length > 0 : args.length === change.ids);
    if (!valid || !distinct) {
        io.print(USAGE);
        return 1;
    }
    const named = readNamed(args, { ids: true, numbers: change.byNumber === true }, io);
    if (!named) return 1;
    // A range is one argument, and names several fish
    if (change.ids !== undefined && named.flat().length !== change.ids) {
        io.print(USAGE);
        return 1;
    }
    const ids = await idsOf(store, named, io);
    if (ids.length === 0) {
        io.print('Nothing done.');
        return 1;
    }
    const states = await Promise.all(ids.map((id) => store.find(id)));
    const left = ids.filter((_, at) => states[at]?.status !== 'removed');
    // A deleted fish is left out of several, as a number no fish has, so a run cut short can be run again. A swap
    // needs all its fish
    const leavesOut = change.ids === undefined && left.length > 0;
    for (const [at, state] of states.entries()) {
        const more = leavesOut && state?.status === 'removed' ? '  nothing left to change, left out' : '';
        io.print(state ? line(state, more) : `${ids[at]}: no fish has that id`);
    }
    if (states.includes(undefined)) return 1;
    if (left.length < ids.length && !leavesOut) {
        io.print(OUTCOMES.removed);
        return 1;
    }
    const what = left.length === 1 ? 'it' : `these ${left.length} fish`;
    if (!(await io.ask(change.question(what)))) {
        io.print('Nothing done.');
        return 0;
    }
    const outcomes = await change.run(store, left, Date.now());
    for (const [at, outcome] of outcomes.entries()) {
        const said = typeof outcome === 'string' ? OUTCOMES[outcome] : outcome.error;
        io.print(outcomes.length === 1 ? said : `${left[at]}: ${said}`);
    }
    if (outcomes.some((outcome) => typeof outcome !== 'string'))
        io.print('A fish with an error may be changed or not: run the same command again.');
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
    if (!url || !token || !BEARER_TOKEN.test(token)) {
        console.error('.env.local needs KV_REST_API_URL and KV_REST_API_TOKEN, copied whole (Upstash console).');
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
