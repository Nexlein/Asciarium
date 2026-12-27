// The bar's back-button resync (src/ui/bar.ts): a page the browser restores from its back/forward cache takes the
// pause and the theme chosen on another page since, and tells the tank (the events it fires on window); and its
// language link, which keeps the address's query. Playwright's Chromium runs with that cache off, so this runs the
// bar on a made-up page, without a DOM library, as vite-plugins/head.test.ts does: the bar touches only what is faked
// here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initBar } from './bar.ts';

/** The visitor's storage, which every page of the site shares; `blocked`: the browser refuses it. */
const storage = new Map<string, string>();
let blocked = false;
function guard(): void {
    if (blocked) throw new DOMException('denied', 'SecurityError');
}

/** The bar's `pageshow` listener, once a page runs it. */
let pageshow: (event: { persisted: boolean }) => void = () => undefined;
const ignore = () => undefined;

/** Opens a page in `theme`, paused or not, as the head script drew it, at this address, and runs the bar on it. */
function open(theme: string, paused: boolean, address = '/') {
    const classes = new Set(paused ? ['still'] : []);
    const root = {
        dataset: { theme } as Record<string, string | undefined>,
        classList: {
            contains: (name: string) => classes.has(name),
            toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name))
        }
    };
    const attributes = new Map<string, string>();
    const pause = {
        setAttribute: (name: string, value: string) => attributes.set(name, value),
        addEventListener: ignore
    };
    // The language link as the build wrote it: a URL is what the bar touches of an anchor
    const lang = Object.assign(new URL('https://asciarium.nexlein.dev/fr/'), {
        hreflang: 'fr',
        addEventListener: ignore
    });
    const parts: Record<string, unknown> = { '.bar-pause': pause, '.bar-lang': lang };
    const bar = {
        querySelector: (selector: string) => parts[selector] ?? null,
        querySelectorAll: () => []
    };
    vi.stubGlobal('document', {
        documentElement: root,
        querySelector: (selector: string) => (selector === '.bar' ? bar : null),
        querySelectorAll: () => []
    });
    const fired: string[] = [];
    vi.stubGlobal('location', new URL(address, 'https://asciarium.nexlein.dev'));
    vi.stubGlobal('window', {
        matchMedia: () => ({ matches: false, addEventListener: ignore }),
        addEventListener: (type: string, listener: typeof pageshow) => {
            if (type === 'pageshow') pageshow = listener;
        },
        dispatchEvent: (event: Event) => fired.push(event.type)
    });
    initBar();
    // From here on: what the bar announces once the page runs
    fired.length = 0;
    return {
        fired,
        still: () => classes.has('still'),
        pressed: () => attributes.get('aria-pressed'),
        theme: () => root.dataset.theme,
        lang: () => lang.href
    };
}

beforeEach(() => {
    storage.clear();
    blocked = false;
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => {
            guard();
            return storage.get(key) ?? null;
        },
        setItem: (key: string, value: string) => {
            guard();
            storage.set(key, value);
        },
        removeItem: (key: string) => {
            guard();
            storage.delete(key);
        }
    });
});
afterEach(() => {
    vi.unstubAllGlobals();
});

describe('the bar, when the back button restores a page', () => {
    it('pauses it, when the visitor paused on another page since', () => {
        const page = open('midnight', false);
        storage.set('motion-paused', '1');
        pageshow({ persisted: true });
        expect(page.still()).toBe(true);
        expect(page.pressed()).toBe('true');
        expect(page.fired).toEqual(['motionpause']);
    });

    it('sets it going again, when the visitor did so on another page', () => {
        storage.set('motion-paused', '1');
        const page = open('midnight', true);
        storage.delete('motion-paused');
        pageshow({ persisted: true });
        expect(page.still()).toBe(false);
        expect(page.pressed()).toBe('false');
        expect(page.fired).toEqual(['motionpause']);
    });

    it('takes the theme picked on another page', () => {
        const page = open('midnight', false);
        storage.set('theme', 'daylight');
        pageshow({ persisted: true });
        expect(page.theme()).toBe('daylight');
        expect(page.fired).toEqual(['themechange']);
    });

    it('keeps its own pause when storage is blocked: nothing is known', () => {
        const page = open('midnight', true);
        blocked = true;
        pageshow({ persisted: true });
        expect(page.still()).toBe(true);
        expect(page.fired).toEqual([]);
    });

    it('leaves a page loaded afresh alone: the head script read the storage already', () => {
        const page = open('midnight', false);
        storage.set('motion-paused', '1');
        storage.set('theme', 'daylight');
        pageshow({ persisted: false });
        expect(page.still()).toBe(false);
        expect(page.pressed()).toBe('false');
        expect(page.theme()).toBe('midnight');
        expect(page.fired).toEqual([]);
    });
});

describe('the language link', () => {
    it("keeps the address's query, and leads from a fish's page to that fish's in the other language", () => {
        expect(open('midnight', false, '/?fish=42').lang()).toBe('https://asciarium.nexlein.dev/fr/?fish=42');
        expect(open('midnight', false, '/fish/42?from=x').lang()).toBe(
            'https://asciarium.nexlein.dev/fr/fish/42?from=x'
        );
    });

    it('stays as the build wrote it on any other address', () => {
        for (const address of ['/', '/legal.html', '/fish/', '/fish/042', '/nowhere'])
            expect(open('midnight', false, address).lang(), address).toBe('https://asciarium.nexlein.dev/fr/');
    });
});
