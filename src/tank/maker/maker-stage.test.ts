// The maker's stage (src/tank/maker/maker-stage.ts), on made-up elements without a DOM library: its fish swims on the
// spot from requestAnimationFrame while the pane is open, and asks for no frame while the page is held still (the
// pause), until it is let go. The browser tests (e2e/tank-maker.spec.ts) run it in the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStage } from './maker-stage.ts';

/** What the stage touches of an element. */
class Part {
    className = '';
    textContent: string | null = '';
    type = '';
    lastElementChild = null;
    readonly styles = new Map<string, string>();
    readonly style = {
        getPropertyValue: (name: string) => this.styles.get(name) ?? '',
        setProperty: (name: string, value: string) => this.styles.set(name, value),
        removeProperty: (name: string) => this.styles.delete(name)
    };
    setAttribute() {}
    append() {}
    replaceChildren() {}
    animate() {}
}

/** Whether the visitor paused the page (html.still). */
let paused = false;
/** The frames asked for, not run yet. */
let frames: ((now: number) => void)[] = [];
/** The window, where the pause is told. */
let view: EventTarget & { matchMedia(): { matches: boolean; addEventListener(): void } };

beforeEach(() => {
    paused = false;
    frames = [];
    view = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false, addEventListener() {} }) });
    vi.stubGlobal('window', view);
    vi.stubGlobal('document', {
        documentElement: { classList: { contains: () => paused } },
        createElement: () => new Part(),
        createElementNS: () => new Part()
    });
    vi.stubGlobal('requestAnimationFrame', (next: (now: number) => void) => frames.push(next));
    vi.stubGlobal('cancelAnimationFrame', () => {
        frames = [];
    });
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** Runs the frames asked for so far, at this time; the frames they ask for wait for the next call. */
function runFrames(now: number) {
    const due = frames;
    frames = [];
    for (const next of due) next(now);
}

/** The pause switched, as the bar does. */
function pause(on: boolean) {
    paused = on;
    view.dispatchEvent(new Event('motionpause'));
}

/** A stage on a made-up line, and the line. */
function start() {
    const line = new Part();
    const stage = createStage(line as unknown as HTMLElement, new Part() as unknown as Element, 'Parts', {
        tail: 'Tail',
        body: 'Body',
        eye: 'Eye'
    });
    return { line, stage };
}

describe("the maker's fish swimming on the spot", () => {
    it('beats from frame to frame while the pane is open, and stops with it', () => {
        const { line, stage } = start();
        stage.swim(true);
        runFrames(1000);
        runFrames(1100);
        expect([line.styles.has('--beat'), frames.length]).toEqual([true, 1]);
        stage.swim(false);
        expect([line.styles.has('--beat'), frames.length]).toEqual([false, 0]);
    });

    it('asks for no frame while held still, straight, and swims on once let go', () => {
        const { line, stage } = start();
        stage.swim(true);
        runFrames(1000);
        pause(true);
        runFrames(1100);
        expect([line.styles.has('--beat'), frames.length]).toEqual([false, 0]);
        pause(false);
        runFrames(1200);
        runFrames(1300);
        expect([line.styles.has('--beat'), frames.length]).toEqual([true, 1]);
    });

    it('opened while held still, waits for the pause to go; closed meanwhile, stays still', () => {
        const { stage } = start();
        paused = true;
        stage.swim(true);
        runFrames(1000);
        expect(frames).toHaveLength(0);
        stage.swim(false);
        pause(false);
        expect(frames).toHaveLength(0);
    });
});
