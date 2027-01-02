// Moving what the tank draws: each thing that swims, rises or falls is an element moved by its transform alone.
import { OVERHANG } from '../screen/bounds.ts';

/** Places an element at a point of the tank, in a plane, turned `degrees` about its middle (clockwise above 0). */
export function moveTo(element: HTMLElement, x: number, y: number, degrees = 0): void {
    const turned = Math.abs(degrees) < 0.05 ? '' : ` rotate(${degrees.toFixed(1)}deg)`;
    element.style.transform = `translate(${(x + OVERHANG).toFixed(1)}px, ${(y + OVERHANG).toFixed(1)}px)${turned}`;
}
