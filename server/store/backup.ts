// A backup file of `npm run moderate -- export`, read back for `import` ([ADR 0017](../../docs/adr/0017-backup-the-fish-only.md)):
// the file sits on the owner's machine, so nothing in it is trusted before every fish is whole, as the site makes it.
import type { Fish } from '../../shared/fish.ts';
import { isFishId, readParts } from '../../shared/fish.ts';
import { checkName } from '../../shared/name.ts';
import type { Backup, FishState } from './store.ts';
import { cleanFish, idAndNumber } from './store.ts';

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** A fish as the site makes it: its parts in their lists, a name the name check keeps as it is, an ISO date. */
function readFish(value: unknown): Fish | undefined {
    const parts = readParts(value);
    if (!parts) return undefined;
    const { id, number, name, createdAt } = value as Record<string, unknown>;
    if (!isFishId(id) || !isCount(number) || typeof name !== 'string' || typeof createdAt !== 'string')
        return undefined;
    const checked = checkName(name);
    if (!checked.ok || checked.name !== name) return undefined;
    if (Number.isNaN(Date.parse(createdAt)) || new Date(createdAt).toISOString() !== createdAt) return undefined;
    return cleanFish({ id, name, ...parts, createdAt }, number);
}

function readState(value: unknown): FishState | undefined {
    if (typeof value !== 'object' || value === null) return undefined;
    const { status, id, number, fish } = value as Record<string, unknown>;
    if (status === 'removed') return isFishId(id) && isCount(number) ? { status, id, number } : undefined;
    if (status !== 'swimming' && status !== 'hidden') return undefined;
    const read = readFish(fish);
    return read && { status, fish: read };
}

/** A backup's content, or undefined when it is not one `export` wrote: every fish whole, each id and number once and
 * already taken, each waiting id a fish that is not deleted. */
export function readBackup(text: string): Backup | undefined {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return undefined;
    }
    if (typeof value !== 'object' || value === null) return undefined;
    const { version, made, fish, waiting } = value as Record<string, unknown>;
    if (version !== 1 || !isCount(made) || !Array.isArray(fish) || !Array.isArray(waiting)) return undefined;
    const states = fish.map((state) => readState(state));
    if (!states.every((state) => state !== undefined)) return undefined;
    const ids = states.map((state) => idAndNumber(state).id);
    const numbers = states.map((state) => idAndNumber(state).number);
    if (new Set(ids).size !== ids.length || new Set(numbers).size !== numbers.length) return undefined;
    if (numbers.some((number) => number >= made)) return undefined;
    const canWait = new Set(states.flatMap((state) => (state.status === 'removed' ? [] : [state.fish.id])));
    if (new Set(waiting).size !== waiting.length || !waiting.every((id) => canWait.has(id))) return undefined;
    return { version, made, fish: states, waiting: waiting as string[] };
}

/** "3 fish (1 swimming, 1 hidden, 1 deleted), the next one #4". */
export function summary(backup: Backup): string {
    const count = (status: FishState['status']) => backup.fish.filter((state) => state.status === status).length;
    return (
        `${backup.fish.length} fish (${count('swimming')} swimming, ${count('hidden')} hidden, ` +
        `${count('removed')} deleted), the next one #${backup.made}`
    );
}
