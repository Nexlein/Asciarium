// How things that move come out of rest and settle into it. Pure: no page.

/** A progress from 0 to 1, held between its ends, made slow at both of them. */
export function smooth(progress: number): number {
    const at = Math.min(1, Math.max(0, progress));
    return at * at * (3 - 2 * at);
}
