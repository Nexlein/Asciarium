// What became of a press on a button that copies or saves a fish: a tick a moment in place of its icon, or a cross, and
// said too. A fish's link (fish-link.ts), a fish as text or in a file (take-away.ts).
import { showIcon } from '../panes/pill.ts';
import { COPIED, NOT_COPIED } from '../pixel-art/icons.ts';
import type { Rows } from '../pixel-art/rows.ts';

/** How long what became of a press shows, in milliseconds. */
const SHOWN = 2000;

/** Shows each thing given a moment, then nothing (undefined), or what is given meanwhile for as long: one for each
 * place, whoever shows something there. */
export function briefly<T>(show: (thing?: T) => void): (thing: T) => void {
    let back: number | undefined;
    return (thing) => {
        window.clearTimeout(back);
        show(thing);
        back = window.setTimeout(() => show(), SHOWN);
    };
}

/** Shows whether a press did what it was for in `icon`, whose own drawing is `rest`, and says so. */
export function outcome(icon: HTMLElement, rest: Rows, say: (text: string) => void) {
    showIcon(icon, rest);
    const mark = briefly<Rows>((rows = rest) => showIcon(icon, rows));
    return (isDone: boolean, text: string): void => {
        mark(isDone ? COPIED : NOT_COPIED);
        say(text);
    };
}

/** Copies this text: whether the browser let it. Never rejects. Written in the press itself: Safari copies only within
 * the visitor's gesture. */
export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}
