// A backup file of `npm run moderate -- export`, read back for `import`
// ([ADR 0017](../../docs/adr/0017-backup-the-fish-only.md)): the file sits on the owner's machine, so nothing in it is
// trusted before every fish is whole. Neither the word list nor the name rules are applied again: a name they let
// through must still load once they grow stricter (ADR 0004,
// [ADR 0052](../../docs/adr/0052-the-backup-reads-the-tank-by-pages-and-keeps-old-names.md)); `oddNames` lists the
// ones they now refuse.
import type { Fish } from '../../shared/fish.ts';
import { isFishId, readFish } from '../../shared/fish.ts';
import { fieldsOf, parseJson } from '../../shared/json.ts';
import { checkName } from '../../shared/name.ts';
import { DAY_MS } from '../../shared/time.ts';
import type { Backup, FishState } from './store.ts';
import { idAndNumber } from './store.ts';

/** Numbers stay under a trillion: the Redis store writes a fish's number into its JSON as Lua prints it, exactly up to
 * 14 digits only. */
const MAX_COUNT = 1e12;

/** The owner's clock may run behind the server's: a fish counts as made after the import only past a day. */
const CLOCK_MARGIN_MS = DAY_MS;

/** Longest name a backup may hold, in UTF-16 code units: the site's input bound when backups began. Frozen apart from
 * `NAME_INPUT_MAX`, one of today's rules: were that to shrink, an older name must still load. */
export const BACKUP_NAME_MAX = 64;

/** What no name rule ever let through, so no backed-up name holds it: control, format, zero-width, bidi and unassigned
 * characters, and line or paragraph separators. Nothing in a name can then reorder or break the owner's terminal or a
 * sentence of the page. */
const NEVER_IN_A_NAME = /[\p{C}\p{Zl}\p{Zp}]/u;

const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < MAX_COUNT;

/** Whether a backed-up name is one some name rule could have let through: not blank, within `BACKUP_NAME_MAX`, and
 * with nothing `NEVER_IN_A_NAME` refuses. Today's rules are not run (`oddNames` lists what they would refuse). */
const isBackedUpName = (name: string): boolean =>
    name.trim() !== '' && name.length <= BACKUP_NAME_MAX && !NEVER_IN_A_NAME.test(name);

/** A fish as the site makes it: whole (readFish), a number Redis keeps exactly, a name some rule let through, a date
 * before the import (give or take the owner's clock). */
function backedUpFish(value: unknown, now: number): Fish | undefined {
    const fish = readFish(value);
    if (!fish || !isCount(fish.number) || !isBackedUpName(fish.name)) return undefined;
    return Date.parse(fish.createdAt) > now + CLOCK_MARGIN_MS ? undefined : fish;
}

/** A fish in its state. `unlinked` (the owner took its links off, ADR 0062) is true or absent: a backup without it, as
 * every one written before it, reads as not locked. A marked fish has no links: one that has was read before an
 * `unlink` that ran during the export. A deleted fish keeps its id and number only. */
function readState(value: unknown, now: number): FishState | undefined {
    const { status, id, number, fish, unlinked } = fieldsOf(value) ?? {};
    if (unlinked !== undefined && unlinked !== true) return undefined;
    if (status === 'removed') return isFishId(id) && isCount(number) ? { status, id, number } : undefined;
    if (status !== 'swimming' && status !== 'hidden') return undefined;
    const read = backedUpFish(fish, now);
    if (!read || (unlinked && read.links)) return undefined;
    return { status, fish: read, ...(unlinked && { unlinked }) };
}

/** A backup's content, or undefined when it is not one `export` wrote: every fish whole, each id and number once and
 * already taken, each hidden fish waiting, and each one that waits not deleted. */
export function readBackup(text: string, now: number): Backup | undefined {
    const { version, made, fish: listed, waiting: queued } = fieldsOf(parseJson(text)) ?? {};
    if (version !== 1 || !isCount(made) || !Array.isArray(listed) || !Array.isArray(queued)) return undefined;
    // Array.isArray types them any[]: read as unknown, every entry is checked before use
    const fish: unknown[] = listed;
    const waiting: unknown[] = queued;
    const states = fish.map((state) => readState(state, now));
    if (!states.every((state) => state !== undefined)) return undefined;
    const ids = states.map((state) => idAndNumber(state).id);
    const numbers = states.map((state) => idAndNumber(state).number);
    if (new Set(ids).size !== ids.length || new Set(numbers).size !== numbers.length) return undefined;
    if (numbers.some((number) => number >= made)) return undefined;
    const waits = new Set(waiting);
    const canWait = new Set(states.flatMap((state) => (state.status === 'removed' ? [] : [state.fish.id])));
    if (!waiting.every(isFishId) || waits.size !== waiting.length || !waiting.every((id) => canWait.has(id)))
        return undefined;
    // The site never hides a fish without telling the owner: a hidden fish that did not wait would stay out of sight
    if (states.some((state) => state.status === 'hidden' && !waits.has(state.fish.id))) return undefined;
    return { version, made, fish: states, waiting };
}

/** The fish whose names today's name rules (`checkName`) would refuse or change: an import loads them as they are,
 * and names them to the owner. */
export function oddNames(backup: Backup): Fish[] {
    return backup.fish.flatMap((state) => {
        if (state.status === 'removed') return [];
        const checked = checkName(state.fish.name);
        return checked.ok && checked.name === state.fish.name ? [] : [state.fish];
    });
}

/** "3 fish (1 swimming, 1 hidden, 1 deleted), the next one #4". */
export function summary(backup: Backup): string {
    const count = (status: FishState['status']) => backup.fish.filter((state) => state.status === status).length;
    return (
        `${backup.fish.length} fish (${count('swimming')} swimming, ${count('hidden')} hidden, ` +
        `${count('removed')} deleted), the next one #${backup.made}`
    );
}
