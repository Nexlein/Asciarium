// The bar at the top of every page: the language switch, the theme buttons and the pause, real HTML in the templates
// before any script runs. This adds what they do, as the portfolio's nav does (src/components/Nav/Nav.ts there).
import { motionPaused, onStillChange, pauseMotion, storedPause } from './motion.ts';
import type { Theme } from './themes.ts';
import { isTheme, paintBar } from './themes.ts';

/** Remembers a choice; with storage blocked it holds on this page only. */
function store(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Blocked: nothing to remember it in
    }
}

function stored(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function initBar(doc: Document = document): void {
    const bar = doc.querySelector('.bar');
    if (!bar) return;
    const root = doc.documentElement;

    // A language picked by hand turns the head script's first-visit redirect off
    for (const link of bar.querySelectorAll<HTMLAnchorElement>('[data-lang]')) {
        link.addEventListener('click', () => {
            store('lang', link.dataset.lang ?? '');
        });
    }

    const themes = [...bar.querySelectorAll<HTMLButtonElement>('[data-theme-id]')];
    const showTheme = () => {
        for (const button of themes)
            button.setAttribute('aria-pressed', String(button.dataset.themeId === root.dataset.theme));
    };
    const applyTheme = (theme: Theme) => {
        root.dataset.theme = theme;
        paintBar(theme, doc);
        showTheme();
        window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
    };
    // Until the visitor picks a theme, the page follows the system's light or dark setting, also when it changes
    let chosen = isTheme(stored('theme'));
    for (const button of themes) {
        button.addEventListener('click', () => {
            const theme = button.dataset.themeId;
            if (!isTheme(theme)) return;
            chosen = true;
            store('theme', theme);
            applyTheme(theme);
        });
    }
    // A fresh query: a kept MediaQueryList read stale in WebKit when the setting changed (the portfolio, src/ui/motion.ts)
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
        if (!chosen) applyTheme(window.matchMedia('(prefers-color-scheme: light)').matches ? 'daylight' : 'midnight');
    });
    showTheme();
    paintBar(stored('theme'), doc);

    // The pause keeps its name; aria-pressed says whether it is on (WCAG 2.2.2)
    const pause = bar.querySelector<HTMLButtonElement>('.bar-pause');
    const showPause = () => pause?.setAttribute('aria-pressed', String(motionPaused()));
    pause?.addEventListener('click', () => {
        pauseMotion(!motionPaused());
    });
    onStillChange(showPause);
    showPause();

    // The back button can restore this page as it was left, missing a choice made on another page since
    window.addEventListener('pageshow', (event) => {
        if (!event.persisted) return;
        const paused = storedPause();
        if (paused !== undefined && paused !== motionPaused()) pauseMotion(paused);
        const theme = stored('theme');
        if (!isTheme(theme)) return;
        chosen = true;
        if (theme !== root.dataset.theme) applyTheme(theme);
    });
}
