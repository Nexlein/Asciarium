// The visitor's fish, let go from the maker (docs/design.md, "Making a fish"): the preview gathers itself in the pane,
// then the fish swims from there to its place in the tank, in a few calm strokes, shrinking to its size. Its way is
// an offset from where the world has it, fading to nothing: it lands on the fish as it swims, wherever it went
// meanwhile. No DOM here: render.ts draws it, maker.ts gathers the preview.

/** The launch's times, in seconds: the preview gathers itself; then the fish swims to its place; then its name
 * fades in. */
export const LAUNCH = { gather: 0.65, swim: 2.6, name: 0.8 } as const;

/** Where a fish on its way is drawn, from its own place: moved, in pixels, and scaled. */
export interface Offset {
    x: number;
    y: number;
    scale: number;
}

/** Its strokes on the way, and how far each sways it across the way: in pixels at most, and as a share of the way. */
const WAVE = { strokes: 2, most: 22, share: 0.12 } as const;

/** From rest, and settling in: slow at both ends. */
function calm(progress: number): number {
    return progress * progress * (3 - 2 * progress);
}

/** Where the fish is drawn at `progress` (0 to 1) of its swim, setting off `from` the preview: the offset closes as
 * it goes, and a stroke sways it across the way, none at either end. */
export function launchPath(from: Offset, progress: number): Offset {
    const at = Math.min(1, Math.max(0, progress));
    const left = 1 - calm(at);
    const way = Math.hypot(from.x, from.y);
    const sway =
        way === 0
            ? 0
            : Math.min(WAVE.most, way * WAVE.share) *
              Math.sin(2 * Math.PI * WAVE.strokes * at) *
              Math.sin(Math.PI * at);
    // Across the way: the way turned a quarter
    const across = way === 0 ? { x: 0, y: 0 } : { x: -from.y / way, y: from.x / way };
    return {
        x: from.x * left + across.x * sway,
        y: from.y * left + across.y * sway,
        scale: 1 + (from.scale - 1) * left
    };
}
