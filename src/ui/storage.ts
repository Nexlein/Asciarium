// The visitor's storage, which every page of the site shares and a browser may refuse (a setting, a private window):
// the page's scripts reach it through here, so a refusal never throws. The head script (vite-plugins/head.ts) has its
// own guard, inline.

/** Runs `use` on the visitor's storage. Undefined when the browser refuses it: nothing is read, nothing kept, and a
 * choice holds on this page only. */
export function withStorage<T>(use: (storage: Storage) => T): T | undefined {
    try {
        return use(localStorage);
    } catch {
        return undefined;
    }
}
