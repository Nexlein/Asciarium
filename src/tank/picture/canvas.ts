// What a fish taken away and its picture's decor are painted with on a canvas (the other files here): a canvas, a
// gradient, a turn, a mirror, and flat shapes with their tones.

/** A canvas this large, in pixels, and what draws on it: none if the browser gives none. */
export function canvasOf(width: number, height: number): CanvasRenderingContext2D | undefined {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(height);
    return canvas.getContext('2d') ?? undefined;
}

/** A gradient from one point to another, each colour at its share of the way. */
export function gradientOf(
    context: CanvasRenderingContext2D,
    [x0, y0, x1, y1]: readonly [number, number, number, number],
    stops: readonly { at: number; colour: string }[]
): CanvasGradient {
    const gradient = context.createLinearGradient(x0, y0, x1, y1);
    for (const { at, colour } of stops) gradient.addColorStop(at, colour);
    return gradient;
}

/** Turns what is drawn next about this point. */
export function turnAbout(context: CanvasRenderingContext2D, degrees: number, x: number, y: number): void {
    context.translate(x, y);
    context.rotate((degrees * Math.PI) / 180);
    context.translate(-x, -y);
}

/** Mirrors what is drawn next about this column. */
export function mirrorAbout(context: CanvasRenderingContext2D, x: number): void {
    context.translate(2 * x, 0);
    context.scale(-1, 1);
}

/** The tones of a drawn skeleton, or bubble: how much of the colour each takes, and what it is mixed with, as on the
 * tank (.motif-light, .motif-dark and .motif-glow in src/styles/tank/creatures.css). */
export const TONED = {
    light: { share: 50, mixed: '#fff' },
    dark: { share: 60, mixed: '#000' },
    glow: { share: 28, mixed: 'transparent' }
} as const;

/** A flat shape, an SVG path, in its colour as the page shows it. `isThin`, a light its colour lets through;
 * `seam`, with the hair of a line, so wide, that closes it on its neighbours. */
export interface Shape {
    d: string;
    colour: string;
    isThin?: boolean;
    seam?: number | undefined;
}

/** These shapes in one, without what is thin: what their glow is thrown by. */
export function silhouette(shapes: readonly Shape[]): Shape[] {
    const solid = shapes.filter(({ isThin }) => !isThin);
    return solid[0] ? [{ d: solid.map(({ d }) => d).join(''), colour: solid[0].colour }] : [];
}

/** Paints these shapes, one of their units this many pixels wide, their top left corner at this point. */
export function paintShapes(
    context: CanvasRenderingContext2D,
    shapes: readonly Shape[],
    { x, y, unit }: { x: number; y: number; unit: number }
): void {
    context.save();
    context.translate(x, y);
    context.scale(unit, unit);
    context.lineJoin = 'round';
    for (const { d, colour, seam } of shapes) {
        const path = new Path2D(d);
        context.fillStyle = colour;
        context.strokeStyle = colour;
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- a canvas, not an array
        context.fill(path);
        if (!seam) continue;
        context.lineWidth = seam;
        context.stroke(path);
    }
    context.restore();
}
