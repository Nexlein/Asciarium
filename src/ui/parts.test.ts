// A page's parts (src/ui/parts.ts), on made-up elements, without a DOM library: each found by its selector and of its
// kind, or none at all.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { partsIn } from './parts.ts';

/** A made-up element, and a made-up button, which is an element too. */
class Box {
    readonly kind: string = 'box';
}
class Button extends Box {
    override readonly kind = 'button';
}

/** A root whose selectors find these elements, and nothing else. */
const rootOf = (elements: Record<string, unknown>) => ({
    querySelector: (selector: string) => elements[selector] ?? null
});

describe('partsIn', () => {
    it('finds each part by its selector, of its kind', () => {
        const pane = new Box();
        const send = new Button();
        const parts = partsIn(rootOf({ '.pane': pane, '.send': send }), {
            pane: ['.pane', Box],
            send: ['.send', Button]
        });
        expect(parts).toEqual({ pane, send });
        expect(parts?.send).toBe(send);
    });

    it('takes a kind for what it includes: a button is an element', () => {
        const send = new Button();
        expect(partsIn(rootOf({ '.send': send }), { send: ['.send', Box] })).toEqual({ send });
    });

    it('finds nothing when a part is missing, and says which', () => {
        const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const parts = partsIn(rootOf({ '.pane': new Box() }), { pane: ['.pane', Box], send: ['.send', Button] });
        expect(parts).toBe(undefined);
        expect(said).toHaveBeenCalledExactlyOnceWith('Part "send" (.send): missing, expected Button');
    });

    it('finds nothing when a part is of another kind, and says which', () => {
        const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        expect(partsIn(rootOf({ '.send': new Box() }), { send: ['.send', Button] })).toBe(undefined);
        expect(said).toHaveBeenCalledExactlyOnceWith('Part "send" (.send): of another kind, expected Button');
    });
});

afterEach(() => {
    vi.restoreAllMocks();
});
