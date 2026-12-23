// A page's parts, found by their selectors and checked by their kind (an element, a button, a form...): a part missing
// or of another kind leaves the whole set undefined, and says which in the console, so no `querySelector<T>` cast can
// lie about what was found.

/** Where the parts are looked for: the document or an element. */
interface Root {
    querySelector(selectors: string): unknown;
}

/** A part: its selector, and the kind it must be. */
type Part<T> = readonly [selector: string, kind: abstract new () => T];

/** The parts found, each of its own kind. */
type Found<S> = { -readonly [K in keyof S]: S[K] extends Part<infer T> ? T : never };

/** The parts `spec` names, each the first match of its selector under `root`, or undefined when one is missing or of
 * another kind: a console error names it. */
export function partsIn<const S extends Record<string, Part<unknown>>>(root: Root, spec: S): Found<S> | undefined {
    const found: Record<string, unknown> = {};
    for (const [name, [selector, kind]] of Object.entries(spec)) {
        const part = root.querySelector(selector);
        if (!(part instanceof kind)) {
            // Said, so a renamed class or a changed tag names itself: the page has no part to spare
            const why = part === null ? 'missing' : 'of another kind';
            console.error(`Part "${name}" (${selector}): ${why}, expected ${kind.name}`);
            return undefined;
        }
        found[name] = part;
    }
    // Each part was checked against its kind just above
    return found as Found<S>;
}
