// What the low poly tests measure of a drawn shape: its span along a line through it.
import type { Point } from '../src/tank/low-poly/solids.ts';

/** How far a shape reaches along the line where one of its coordinates (0 across, 1 up and down) is `at`: the least and
 * the most of the other coordinate there, if the line crosses it. */
export function spanAt(points: readonly Point[], line: 0 | 1, at: number): [least: number, most: number] | undefined {
    const turned = points.map(([x, y]) => (line === 0 ? { along: x, across: y } : { along: y, across: x }));
    const met = turned.flatMap((to, i) => {
        const from = turned.at(i - 1);
        if (
            !from ||
            from.along === to.along ||
            at < Math.min(from.along, to.along) ||
            at > Math.max(from.along, to.along)
        )
            return [];
        return [from.across + ((to.across - from.across) * (at - from.along)) / (to.along - from.along)];
    });
    return met.length ? [Math.min(...met), Math.max(...met)] : undefined;
}

/** How far these shapes reach together along that line. */
export function spanOf(
    shapes: readonly { points: readonly Point[] }[],
    line: 0 | 1,
    at: number
): [least: number, most: number] | undefined {
    const met = shapes.flatMap(({ points }) => spanAt(points, line, at) ?? []);
    return met.length ? [Math.min(...met), Math.max(...met)] : undefined;
}
