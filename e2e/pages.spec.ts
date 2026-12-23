// The page shell in both languages, as the production build serves it: its words, links and fonts, the language switch
// and the French redirect, the themes, the pause, the bar on a narrow phone, every page with the text twice as large,
// and the line shown without JavaScript.
import { SITE } from '../shared/site.ts';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import { DICTIONARIES } from '../src/i18n/dictionaries.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { THEME_COLORS } from '../src/ui/themes.ts';
import { PAGES } from '../vite-plugins/pages.ts';
import { expect, test } from './fixtures.ts';

/** The site the footer links to. */
const PORTFOLIO = 'https://nexlein.dev';

/** The home in each language (src/core/lang.ts), and where its links lead. */
const HOMES = LANGS.map((lang) => {
    const path = localizedPath('/', lang);
    return {
        path,
        lang,
        words: DICTIONARIES[lang],
        canonical: `${SITE}${path}`,
        portfolio: `${PORTFOLIO}${path}`,
        legal: localizedPath('/legal.html', lang)
    };
});

for (const { path, lang, words, canonical, portfolio, legal } of HOMES) {
    test(`${path} loads with the production headers, its words and fonts`, async ({ page }) => {
        const response = await page.goto(path);
        expect(response?.status()).toBe(200);
        expect(response?.headers()['content-security-policy']).toContain("script-src 'self' 'sha256-");
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page).toHaveTitle(words.page.title);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
        await expect(page.locator('link[rel="alternate"]')).toHaveCount(3);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Asciarium');
        await expect(page.getByText(words.page.intro)).toBeVisible();
        await expect(page.getByRole('link', { name: words.page.footer })).toHaveAttribute('href', portfolio);
        await expect(page.getByRole('link', { name: words.page.legal })).toHaveAttribute('href', legal);
        // The head script ran (html.js), so the no-JS line is gone
        await expect(page.locator('html')).toHaveClass(/\bjs\b/);
        await expect(page.getByText(words.page.noScript)).toBeHidden();
        const fonts = await page.evaluate(async () => {
            await document.fonts.ready;
            return [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family);
        });
        expect(fonts.join()).toContain('IBM Plex Mono');
        expect(fonts.join()).toContain('Schibsted Grotesk');
    });
}

test('no request leaves our own origin', async ({ page, baseURL }) => {
    const external: string[] = [];
    page.on('request', (request) => {
        if (!request.url().startsWith(baseURL!) && !request.url().startsWith('data:')) external.push(request.url());
    });
    for (const { path } of HOMES) await page.goto(path, { waitUntil: 'load' });
    expect(external).toEqual([]);
});

/** Every text under a group of words, however deep. */
const textsOf = (node: object): string[] =>
    Object.values(node).flatMap((value) => (typeof value === 'string' ? [value] : textsOf(value as object)));

// The pages' words go into the pages at build time; the script carries the tank's alone (WORDS, ADR 0059). A whole
// dictionary read in the tank's code, or a bundler that keeps an unused one, would bring them back
test("the tank's script carries no missing page or legal words", async ({ page, request }) => {
    await page.goto('/');
    const src = await page.locator('script[type="module"][src]').getAttribute('src');
    const script = await (await request.get(src ?? '')).text();
    // A text of the tank's own is there, so a text missing is missing indeed
    expect(script).toContain(en.links.newTab);
    for (const lang of LANGS) {
        const words = DICTIONARIES[lang];
        // The legal page's longer texts: no word of the tank's says as much
        const texts = [...textsOf(words.notFound), ...textsOf(words.legal).filter((text) => text.length > 30)];
        expect(texts.length).toBeGreaterThan(20);
        for (const text of texts) expect(script, text).not.toContain(text);
    }
});

test('the skip link is the first stop of the keyboard, and leads to the tank', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: en.page.skip });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#tank$/);
});

test.describe('the language switch', () => {
    test('goes to the other language and remembers the choice', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('link', { name: en.controls.otherLanguage }).click();
        await expect(page).toHaveURL(/\/fr\/$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
        expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('fr');
        await page.getByRole('link', { name: fr.controls.otherLanguage }).click();
        await expect(page).toHaveURL(/:\d+\/$/);
        expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('en');
    });
});

test('French picked with the switch is kept: the English address opens in French the next time', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: en.controls.otherLanguage }).click();
    await expect(page).toHaveURL(/\/fr\/$/);
    await page.goto('/?from=link');
    await expect(page).toHaveURL(/\/fr\/\?from=link$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});

test('/fr leads to the French home, its query kept, as on Vercel', async ({ page }) => {
    await page.goto('/fr?from=link');
    await expect(page).toHaveURL(/\/fr\/\?from=link$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});

test.describe('a French browser', () => {
    test.use({ locale: 'fr-FR' });

    test('goes to the French page on its first visit, address kept', async ({ page }) => {
        await page.goto('/?from=link#tank');
        await expect(page).toHaveURL(/\/fr\/\?from=link#tank$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    });

    test('stays in English once it picked English with the switch', async ({ page }) => {
        await page.goto('/fr/');
        await page.getByRole('link', { name: fr.controls.otherLanguage }).click();
        await expect(page).toHaveURL(/:\d+\/$/);
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    });
});

test.describe('the themes', () => {
    test('a theme button applies the theme, says it is on, and holds across pages and visits', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto('/');
        const midnight = page.getByRole('button', { name: en.themes.midnight });
        const daylight = page.getByRole('button', { name: en.themes.daylight });
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'midnight');
        await expect(midnight).toHaveAttribute('aria-pressed', 'true');
        await expect(daylight).toHaveAttribute('aria-pressed', 'false');

        await daylight.click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
        await expect(daylight).toHaveAttribute('aria-pressed', 'true');
        await expect(midnight).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(250, 250, 249)');
        await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
        for (const meta of await page.locator('meta[name="theme-color"]').all())
            await expect(meta).toHaveAttribute('content', THEME_COLORS.daylight);

        await page.goto('/fr/');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
        await expect(page.getByRole('button', { name: fr.themes.daylight })).toHaveAttribute('aria-pressed', 'true');
    });

    test('with no choice, follows the system, also when it changes, until the visitor picks one', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
        await expect(page.getByRole('button', { name: en.themes.daylight })).toHaveAttribute('aria-pressed', 'true');
        await page.emulateMedia({ colorScheme: 'dark' });
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'midnight');
        await expect(page.getByRole('button', { name: en.themes.midnight })).toHaveAttribute('aria-pressed', 'true');

        await page.getByRole('button', { name: en.themes.daylight }).click();
        await page.emulateMedia({ colorScheme: 'light' });
        await page.emulateMedia({ colorScheme: 'dark' });
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight');
    });
});

test('the pause says whether it is on, and holds across pages and visits', async ({ page }) => {
    await page.goto('/');
    const pause = page.getByRole('button', { name: en.controls.pause });
    await expect(pause).toHaveAttribute('aria-pressed', 'false');
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveClass(/\bstill\b/);

    await page.goto('/fr/');
    await expect(page.locator('html')).toHaveClass(/\bstill\b/);
    const pauseFr = page.getByRole('button', { name: fr.controls.pause });
    await expect(pauseFr).toHaveAttribute('aria-pressed', 'true');
    await pauseFr.click();
    await expect(pauseFr).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).not.toHaveClass(/\bstill\b/);
});

test('the bar keeps to one row down to 320 px wide, its controls as tall as a finger, in each language', async ({
    page
}) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const { path } of HOMES) {
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        const controls = await page.locator('.bar-controls > *').evaluateAll((elements) =>
            elements.map((element) => {
                const { top, height } = element.getBoundingClientRect();
                return { top: Math.round(top), height: Math.round(height) };
            })
        );
        const row = { top: controls[0]?.top, height: 44 };
        expect(controls, path).toEqual([row, row, row]);
    }
});

test('with the text twice as large, no page is wider than a phone, in each language', async ({ page, desktopOnly }) => {
    desktopOnly('a size of its own');
    await page.setViewportSize({ width: 360, height: 640 });
    for (const path of PAGES.flatMap((one) => LANGS.map((lang) => localizedPath(one.path, lang)))) {
        await page.goto(path);
        await page.evaluate(() => {
            document.documentElement.style.fontSize = '200%';
            for (const row of document.querySelectorAll('details')) row.open = true;
        });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(360);
    }
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the page says the fish need it, and shows only the controls that work, in each language', async ({
        page
    }) => {
        for (const { path, words } of HOMES) {
            await page.goto(path);
            await expect(page.getByText(words.page.noScript)).toBeVisible();
            await expect(page.getByRole('heading', { level: 1 })).toHaveText('Asciarium');
            await expect(page.getByRole('link', { name: words.controls.otherLanguage })).toBeVisible();
            await expect(page.getByRole('group', { name: words.controls.theme })).toBeHidden();
            await expect(page.getByRole('button', { name: words.controls.pause })).toBeHidden();
            await expect(page.getByRole('button', { name: words.maker.make })).toBeHidden();
        }
    });
});
