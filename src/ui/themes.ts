// The themes the bar offers. Each one is a block in src/styles/tokens.css keyed on [data-theme='<id>'], a button in
// the bar (src/ui/bar.html) and a selector in base.css (tests/themes.test.ts checks all three). The head script takes any
// lowercase id, so a new theme never changes its hash. No DOM here: the head plugin (vite-plugins/head.ts) reads the
// colours in Node. The portfolio's own (src/components/Nav/themes.ts there).

export const THEMES = ['midnight', 'daylight'] as const;

export type Theme = (typeof THEMES)[number];

/** The browser bar's colour in each theme: the theme's --bg (tests/themes.test.ts checks it). */
export const THEME_COLORS: Readonly<Record<Theme, string>> = { midnight: '#0a0e14', daylight: '#fafaf9' };

/** Fired on window when the theme changes: a button, or the system's setting while no theme is chosen. What draws its
 * own colours (the tank's light, on a canvas) reads them again. */
export const THEME_EVENT = 'themechange';

export function isTheme(value: unknown): value is Theme {
    return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}
