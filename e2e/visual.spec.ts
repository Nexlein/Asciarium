// Visual tests: a full-page screenshot of each page, of the list at work, of the owner's fish chosen in it, of a search
// by link, of the maker open and of the visitor's own links open, per theme, wide and on a phone, compared with the
// baselines in visual.spec.ts-snapshots/. Pixels differ between machines, so they run only in Playwright's Docker
// image, through npm run test:visual (scripts/visual.ts); npm run test:e2e leaves them out. The tank is held still
// (picture.ts) and the clock fixed, so nothing moves or ages between runs. README.md and docs/design.md show some of
// the shots: a renamed one needs its link moved (tests/docs.test.ts fails on a dead one). The portfolio's own
// (e2e/visual.spec.ts there).
import type { Page, Route } from '@playwright/test';
import type { Lang } from '../src/core/lang.ts';
import { localizedPath } from '../src/core/lang.ts';
import { DICTIONARIES } from '../src/i18n/dictionaries.ts';
import { CAST_SIZE } from '../src/tank/world/school/school.ts';
import { THEMES } from '../src/ui/themes.ts';
import { OWNERS } from '../tests/fixtures.ts';
import { answer, answerMaking, answerSearch } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import { settle, untilDrawn, varied } from './picture.ts';
import { KING, openMaker } from './tank.ts';

/** Every request to this origin is answered from dist/ (serve, below) or as the API would: no server and no network
 * in the container. localhost keeps the page a secure context, as on the real site. */
const ORIGIN = 'http://localhost';

/** The day of every shot: the list and the card count each fish's days from it. Its own, not useFixedDay's
 * (e2e/tank.ts): the baselines were taken on it. */
const TODAY = new Date('2026-12-07T12:00:00Z');

/** The fish, the owner's the last (#0), the newest (chosen in the list) and the visitor's (FISH[5]) with links: they
 * show in the list, on the card and in the pane of the visitor's own links. */
const FISH = [...varied(24).slice(0, -1), OWNERS];
Object.assign(FISH[0] ?? {}, { links: { linkedin: 'fish-23', github: 'fish23', site: 'https://fish23.example/tank' } });
Object.assign(FISH[5] ?? {}, { links: { github: 'fish18', site: 'https://fish18.example' } });

const VIEWPORTS = {
    wide: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
} as const;

/** Answers like vite preview, without vercel.json's headers: a folder serves its index.html, a missing file the 404
 * page. Playwright reads the file, from the repository's root, before it answers: a missing one leaves the request
 * unanswered, for the 404. */
async function serve(route: Route): Promise<void> {
    const { pathname } = new URL(route.request().url());
    const file = `dist${decodeURIComponent(pathname)}${pathname.endsWith('/') ? 'index.html' : ''}`;
    await route.fulfill({ path: file }).catch((error: unknown) => {
        if (!/ENOENT|EISDIR/.test(String(error))) throw error;
        return route.fulfill({ status: 404, path: 'dist/404.html' });
    });
}

/** Holds the list back until the visitor's own fish is in. The page waits EXTRA_WAIT for that answer
 * (src/tank/client/client.ts), then casts the fish without it: on a machine that slow, another picture. */
async function listAfterOwn(page: Page): Promise<void> {
    const own = page.waitForResponse('**/api/me').then((response) => response.finished());
    await page.route('**/api/fish', async (route) => {
        await own;
        await route.fallback();
    });
}

/** The list open, the second fish chosen, and the question asked to report it: the visitor's own fish comes first,
 * and is not one to report. The chosen fish's card shows where the list leaves it room: not on a phone. */
async function askReport(page: Page, lang: Lang): Promise<void> {
    const words = DICTIONARIES[lang].tank;
    await page.getByRole('button', { name: words.list }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.getByRole('button', { name: words.report }).click();
    await expect(page.locator('.report-ask')).toBeVisible();
}

/** The list open, its last fish chosen: the owner's, its card in gold where the list leaves it room. */
async function chooseOwners(page: Page, lang: Lang): Promise<void> {
    await page.getByRole('button', { name: DICTIONARIES[lang].tank.list }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await expect(page.locator('.fish-row').last()).toHaveAttribute('aria-selected', 'true');
    // Drawn, in the style this scene asks for (KING)
    await expect(page.locator('.fish-row').last().locator('.bone-drawing')).toHaveCount(9);
}

/** The list open, and the menu of the formats its fish is taken away in. */
async function openFormats(page: Page, lang: Lang): Promise<void> {
    const words = DICTIONARIES[lang].tank;
    await page.getByRole('button', { name: words.list }).click();
    await page.getByRole('button', { name: words.download, exact: true }).click();
    await expect(page.locator('.menu:popover-open')).toBeVisible();
}

/** The list open, a search by a GitHub name made: the visitor's own fish found, in the room of the list. */
async function searchLink(page: Page, lang: Lang): Promise<void> {
    const words = DICTIONARIES[lang].tank;
    await answerSearch(page, FISH);
    await page.getByRole('button', { name: words.list }).click();
    const field = page.getByRole('searchbox', { name: words.searchLabel });
    await field.fill('@fish18');
    await field.press('Enter');
    await expect(page.locator('.fish-found')).toHaveCount(1);
}

/** The maker open, from the fish its fixed random draws (picture.ts), named: the field keeps the focus. */
async function nameFish(page: Page, lang: Lang): Promise<void> {
    await answerMaking(page);
    await (await openMaker(page, DICTIONARIES[lang])).name.fill('Bulle');
}

/** The maker named, on its links' tab, one typed: the field keeps the focus. */
async function typeLink(page: Page, lang: Lang): Promise<void> {
    const words = DICTIONARIES[lang];
    await nameFish(page, lang);
    await page.getByRole('tab', { name: words.links.tab }).click();
    await page.getByRole('textbox', { name: words.links.kinds.github }).fill('bulle');
}

/** The pane of the visitor's own links open, from its button: the first field keeps the focus. */
async function openLinks(page: Page, lang: Lang): Promise<void> {
    const words = DICTIONARIES[lang].links;
    await page.getByRole('button', { name: words.edit }).click();
    await expect(page.getByRole('textbox', { name: words.kinds.linkedin })).toBeFocused();
}

/** What each shot shows, past the tank drawn: the home as a first visit finds it, the hint under the words (held
 * still, it says only how to look at a fish), the list at work for a visitor whose fish swims, the owner's fish chosen
 * there, the formats a fish is taken away in, a search finding the visitor's, a first visit making its fish, then on
 * the maker's links, or a visitor whose fish swims changing its links. French for each but the owner's fish and the
 * formats (the list's layout), the maker's links (the maker's layout) and the other pages (English's layout). The
 * owner's fish is in pixel art, then in low poly, where it is chosen, in characters elsewhere. */
const SCENES = [
    { name: 'home', langs: ['en', 'fr'], own: undefined, act: undefined },
    { name: 'list', langs: ['en', 'fr'], own: FISH[5], act: askReport },
    { name: 'owner', langs: ['en'], own: undefined, act: chooseOwners },
    { name: 'owner-low-poly', langs: ['en'], own: undefined, act: chooseOwners },
    { name: 'formats', langs: ['en', 'fr'], own: FISH[5], act: openFormats },
    { name: 'search', langs: ['en', 'fr'], own: FISH[5], act: searchLink },
    { name: 'maker', langs: ['en', 'fr'], own: undefined, act: nameFish },
    { name: 'maker-links', langs: ['en'], own: undefined, act: typeLink },
    { name: 'links', langs: ['en', 'fr'], own: FISH[5], act: openLinks }
] as const;

/** The style of the owner's fish where a scene shows it chosen. */
const STYLES: Partial<Record<string, keyof typeof KING>> = { owner: 'pixels', 'owner-low-poly': 'facets' };

const SHOT = {
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    // Shots come out byte for byte the same run after run. The margin is for another CPU's anti-aliasing: a few
    // pixels, a shade apart. A changed word or a moved block is hundreds
    threshold: 0.1,
    maxDiffPixels: 50
} as const;

// A first visit's: the hint shows where no pane covers it (fixtures.ts puts it away for every other test)
test.use({ baseURL: ORIGIN, reducedMotion: 'reduce', locale: 'en-US', hint: true });

test.beforeEach(async ({ page }) => {
    await page.route(`${ORIGIN}/**`, serve);
    await page.clock.setFixedTime(TODAY);
});

for (const size of ['wide', 'phone'] as const) {
    test.describe(size, () => {
        test.use(VIEWPORTS[size]);

        for (const theme of THEMES)
            for (const { name, langs, own, act } of SCENES)
                for (const lang of langs)
                    test(`${name} ${lang} ${theme}`, async ({ page }) => {
                        const { draw } = KING[STYLES[name] ?? 'characters'];
                        await page.addInitScript(settle, { theme, draw });
                        await answer(page, { fish: FISH }, own);
                        await listAfterOwn(page);
                        await page.goto(localizedPath('/', lang));
                        await untilDrawn(page, CAST_SIZE[size]);
                        await act?.(page, lang);
                        await expect(page).toHaveScreenshot(`${name}-${lang}-${theme}-${size}.png`, SHOT);
                    });

        // The legal page as it loads: every row closed, the fine print too
        for (const theme of THEMES)
            for (const lang of ['en', 'fr'] as const)
                test(`legal ${lang} ${theme}`, async ({ page }) => {
                    await page.addInitScript(settle, { theme });
                    await page.goto(localizedPath('/legal.html', lang));
                    await expect(page).toHaveScreenshot(`legal-${lang}-${theme}-${size}.png`, SHOT);
                });

        test.describe('an unknown address', () => {
            // The browser's own note that the address answered 404, as in not-found.spec.ts
            test.use({ allowedErrors: [statusOf(404)] });

            for (const theme of THEMES)
                test(`404 en ${theme}`, async ({ page }) => {
                    await page.addInitScript(settle, { theme });
                    await page.goto('/no-such-page');
                    await expect(page).toHaveScreenshot(`404-en-${theme}-${size}.png`, SHOT);
                });
        });

        // No script: no stored theme either, so the system's setting picks it (tokens.css), and the tank shows its
        // decor alone
        test.describe('without JavaScript', () => {
            test.use({ javaScriptEnabled: false });

            for (const colorScheme of ['dark', 'light'] as const)
                test(`home en ${colorScheme}`, async ({ page }) => {
                    await page.emulateMedia({ colorScheme });
                    await page.goto('/');
                    await expect(page).toHaveScreenshot(`no-js-en-${colorScheme}-${size}.png`, SHOT);
                });
        });
    });
}
