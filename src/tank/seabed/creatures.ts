// The seabed's living things drawn in characters that change them (docs/adr/0028-the-seabed-is-drawn-at-random.md):
// each in its poses, which src/tank/seabed/life.ts shows in turn. The small creatures are pixel art (pixels.ts).
// Pure: no page.

/** A worm's plume, out in one of its shapes, and pulled into its tube. */
export const PLUME = { out: ['Y', '*', '¥'], in: '·' } as const;

/** Eyes in a cave, open in one of their shapes, and as they blink. */
export const EYES = { open: ['°°', 'ºº', '••'], shut: '--' } as const;
