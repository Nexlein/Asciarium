// The owner's fish (docs/adr/0068-the-owner-s-fish.md): the first one made, #0. A number is given once and never again
// (docs/adr/0012-fish-numbers.md), so no other fish can ever be taken for it.

export const OWNER_NUMBER = 0;

/** Whether this fish is the owner's; one being made has no number yet. */
export function isOwners({ number }: { number?: number }): boolean {
    return number === OWNER_NUMBER;
}
