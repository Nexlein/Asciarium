// The bar at the top of every page: src/ui/bar.html, put in each template by vite-plugins/pages.ts, so the language
// link, the theme buttons (one per theme, src/ui/themes.ts) and the pause are real HTML before any script runs. This
// adds what they do, as the portfolio's nav does (src/components/Nav/Nav.ts there).
import { fishOnPage, fishPage } from '../core/fish-page.ts';
import { langOf } from '../core/lang.ts';
import { motionPaused, pauseMotion, storedPause } from './motion.ts';
import { withStorage } from './storage.ts';
import type { Theme } from './themes.ts';
import { isTheme, THEME_COLORS, THEME_EVENT } from './themes.ts';

/** Where the chosen theme is kept; the head script reads it before the first paint. */
export const THEME_KEY = 'theme';
/** Where a language picked by hand is kept; the head script goes by it before the browser's. */
export const LANG_KEY = 'lang';
const LIGHT = '(prefers-color-scheme: light)';

/** The theme picked by hand on any page, when there is one and the storage can be read. */
const storedTheme = () => withStorage((storage) => storage.getItem(THEME_KEY));

/** Colours the browser bar for a theme, in every theme-color meta. */
function paintThemeColor(theme: Theme): void {
    for (const meta of document.querySelectorAll('meta[name="theme-color"]'))
        meta.setAttribute('content', THEME_COLORS[theme]);
}

export function initBar(): void {
    const bar = document.querySelector('.bar');
    if (!bar) return;
    const root = document.documentElement;

    const langLink = bar.querySelector<HTMLAnchorElement>('.bar-lang');
    // The build wrote the other language's page alone: the address's query goes with it, and a fish's page leads to
    // that fish's in the other language (docs/adr/0078-a-page-of-its-own-for-each-fish.md), as the head script's
    // redirect keeps both
    if (langLink && location.search) langLink.search = location.search;
    const fish = fishOnPage(location.pathname);
    if (langLink && fish !== undefined) langLink.pathname = fishPage(fish, langOf(langLink.hreflang));
    langLink?.addEventListener('click', () => {
        withStorage((storage) => storage.setItem(LANG_KEY, langLink.hreflang));
    });

    const themes = [...bar.querySelectorAll('[data-theme-id]')].filter((button) => button instanceof HTMLButtonElement);
    const applyTheme = (theme: Theme) => {
        root.dataset.theme = theme;
        paintThemeColor(theme);
        for (const button of themes) button.setAttribute('aria-pressed', String(button.dataset.themeId === theme));
        // What draws its own colours (the tank's light on a canvas) reads them again
        window.dispatchEvent(new Event(THEME_EVENT));
    };
    // Until the visitor picks a theme, the page follows the system's light or dark setting, also when it changes
    let chosen = isTheme(storedTheme());
    for (const button of themes) {
        button.addEventListener('click', () => {
            const theme = button.dataset.themeId;
            if (!isTheme(theme)) return;
            chosen = true;
            withStorage((storage) => storage.setItem(THEME_KEY, theme));
            applyTheme(theme);
        });
    }
    // A fresh query on each change: a kept MediaQueryList read stale in WebKit (the portfolio's src/ui/motion.ts)
    window.matchMedia(LIGHT).addEventListener('change', () => {
        if (!chosen) applyTheme(window.matchMedia(LIGHT).matches ? 'daylight' : 'midnight');
    });
    // The head script set data-theme before the first paint: the buttons and the browser bar follow it
    if (isTheme(root.dataset.theme)) applyTheme(root.dataset.theme);

    // The pause keeps its name; aria-pressed says whether it is on (WCAG 2.2.2)
    const pause = bar.querySelector<HTMLButtonElement>('.bar-pause');
    const setPause = (paused: boolean) => {
        pauseMotion(paused);
        pause?.setAttribute('aria-pressed', String(paused));
    };
    pause?.addEventListener('click', () => {
        setPause(!motionPaused());
    });
    pause?.setAttribute('aria-pressed', String(motionPaused()));

    // The back button can restore this page as it was left, missing a choice made on another page since
    window.addEventListener('pageshow', (event) => {
        if (!event.persisted) return;
        const paused = storedPause();
        if (paused !== undefined && paused !== motionPaused()) setPause(paused);
        const theme = storedTheme();
        if (!isTheme(theme)) return;
        chosen = true;
        if (theme !== root.dataset.theme) applyTheme(theme);
    });
}
