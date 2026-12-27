/** A number as an address writes it: digits only, no sign, no leading zero, ten at most. */
const NUMBER_TEXT = /^(?:0|[1-9]\d{0,9})$/;

/** A fish's public number as an address names it (`/fish/42` for its page, `/api/fish/42`), or undefined for anything
 * else: one number has one address, which the edge keeps once. */
export function readFishNumber(text: string): number | undefined {
    return NUMBER_TEXT.test(text) ? Number(text) : undefined;
}
