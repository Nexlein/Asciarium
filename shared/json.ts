// JSON from outside the code (a request body, an API answer, a backup file, Upstash's answer), read as untrusted:
// nothing here throws, and what is not there reads as undefined. Then the keys and records of the code's own objects,
// typed as their keys, each with the one cast it needs.

/** The value of a JSON text, or undefined when the text is not JSON. */
export function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

/** The fields of an object, or undefined for anything else: null, a list, a string, a number. */
export function fieldsOf(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined;
}

/** Whether a value is one of a list's: a part, an error code. */
export function isOneOf<T>(list: readonly T[], value: unknown): value is T {
    return (list as readonly unknown[]).includes(value);
}

/** The keys of an object the code writes itself, in its order, typed as its keys: `Object.keys` types them as any
 * strings, as an object from outside may hold more than its type says. Never for JSON: read that with `fieldsOf`. */
export function keysOf<K extends string>(object: Readonly<Record<K, unknown>>): K[] {
    return Object.keys(object) as K[];
}

/** A record with a value for each of `keys`, made from it, in their order: `Object.fromEntries` types it as any
 * strings' record. */
export function recordOf<K extends string, V>(keys: readonly K[], make: (key: K) => V): Record<K, V> {
    return Object.fromEntries(keys.map((key) => [key, make(key)])) as Record<K, V>;
}
