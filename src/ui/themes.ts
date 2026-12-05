// The themes the bar offers. Each one is a block in src/styles/tokens.css keyed on [data-theme='<id>'], and a button in
// the bar of every template (themes.test.ts checks both). The head script takes any lowercase id, so a new theme never
// changes its hash. The portfolio's own (src/components/Nav/themes.ts there).

export const THEMES = ['midnight', 'daylight'] as const;

export type Theme = (typeof THEMES)[number];

/** The browser bar's colour in each theme: the theme's --bg (themes.test.ts checks it). */
export const THEME_COLORS: Readonly<Record<Theme, string>> = { midnight: '#0a0e14', daylight: '#fafaf9' };

export function isTheme(value: unknown): value is Theme {
    return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

/** Colours the browser bar for a chosen theme, in every theme-color meta; a name that is no theme changes nothing. */
export function paintBar(theme: unknown, doc: Document = document): void {
    if (!isTheme(theme)) return;
    for (const meta of doc.querySelectorAll('meta[name="theme-color"]'))
        meta.setAttribute('content', THEME_COLORS[theme]);
}
