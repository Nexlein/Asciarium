// JSON from outside the code (a request body, an API answer, a backup file, Upstash's answer), read as untrusted:
// nothing here throws, and what is not there reads as undefined.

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
