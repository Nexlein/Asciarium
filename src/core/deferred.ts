// A promise and the way to settle it from outside: `Promise.withResolvers`, which the browser floor lacks
// (tests/browser-floor.test.ts).

export function deferred(): { promise: Promise<void>; resolve: () => void } {
    let settle: (() => void) | undefined;
    const promise = new Promise<void>((resolve) => {
        settle = resolve;
    });
    return { promise, resolve: () => settle?.() };
}
