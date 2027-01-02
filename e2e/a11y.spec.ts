// What axe-core finds against WCAG 2.2 AA on each home and every other page, in each theme, on a computer and a phone:
// as it loads, then on the home with the list of fish open on a fish, its card and its links, asked to report it, and
// with a fish found by its link, as a first visit finds it, the hint under the words,
// then with the maker open and a name and a link it refuses, then once a fish is made, then with the visitor's own
// links open and one refused; every other page also with its rows open.
// axe is put in the page, so the CSP is set aside here (smoke.spec.ts checks it); motion is reduced, so it reads each
// piece where it rests, not halfway in. Then how far the words reach in the calm water that keeps them readable, what
// forced colours keep of the glass, the fish and the maker's swatches, and on a phone either way up, the size of every
// word in the tank. Keyboard and screen reader flows: tank-*.spec.ts.
import type { Page } from '@playwright/test';
import axe from 'axe-core';
import type { Fish } from '../shared/fish.ts';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import { DICTIONARIES } from '../src/i18n/dictionaries.ts';
import { en } from '../src/i18n/en.ts';
import type { Theme } from '../src/ui/themes.ts';
import { THEMES } from '../src/ui/themes.ts';
import { numbered, OWNERS, ordinary } from '../tests/fixtures.ts';
import { PAGES } from '../vite-plugins/pages.ts';
import { answer, answerMaking, answerSearch, named } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { openMaker, reachedMiddle, sendBulle } from './tank.ts';

/** The page's window, axe put in it. */
type AxeWindow = typeof window & { axe: typeof axe };

/** axe's tags for the WCAG 2.2 AA success criteria: those of 2.0, 2.1 and 2.2, levels A and AA. */
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Each WCAG 2.2 AA rule the page breaks as it is now, with the elements that break it. The dunes and the seabed left
 * out: dots, commas and lines drawn with characters, hidden from screen readers, pure decoration, which WCAG 1.4.3
 * does not ask to contrast. axe reads the dunes as text once the tank clips its overflow (overflow: clip, which it
 * does not take as clipping), and the seabed's pieces under a pane's glass, where the floor drawn at random may put
 * them. */
function violations(page: Page) {
    return page.evaluate(async (tags) => {
        const found = await (window as AxeWindow).axe.run(
            { include: [document], exclude: [['.dunes'], ['.seabed']] },
            { runOnly: { type: 'tag', values: tags } }
        );
        return found.violations.map(({ id, nodes }) => ({
            id,
            nodes: nodes.map(({ target }) => target.join(' '))
        }));
    }, WCAG_22_AA);
}

/** Every word or number drawn in the tank under 14 px, as "<text>: <size>". Two letters in a row make a word, so the
 * glyphs of the decor and of the fish are left out, as are the words for screen readers only, and the owner's tag after
 * his name, which his card repeats at 14 px (ADR 0069). */
function smallWords(page: Page) {
    return page.evaluate(() =>
        [...document.querySelectorAll('.tank *')].flatMap((element) => {
            const own = [...element.childNodes]
                .filter((node) => node.nodeType === Node.TEXT_NODE)
                .map((node) => node.textContent)
                .join('')
                .trim();
            // The seabed is a drawing of characters, hidden from assistive tech: a creature's eyes (ºº) are no word
            if (
                !/\p{L}{2}|\p{N}/u.test(own) ||
                !element.checkVisibility() ||
                element.closest('.visually-hidden, .seabed, .fish-owner > span')
            )
                return [];
            const size = Number.parseFloat(getComputedStyle(element).fontSize);
            return size < 14 ? [`${own}: ${size}`] : [];
        })
    );
}

test.use({ bypassCSP: true, reducedMotion: 'reduce' });

/** An init script: the theme as the bar stores a visitor's choice, so every theme is reached, not only the system's
 * two. */
function chooseTheme(theme: Theme): void {
    localStorage.setItem('theme', theme);
}

/** named()'s four, Nemo, the second in the list, with every kind of link, and the owner's, the last. */
function linked(): Fish[] {
    const fish = [...named(), OWNERS];
    const nemo = fish[0];
    if (nemo) nemo.links = { linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev/projects' };
    return fish;
}

/** The home, the one page with a tank; every other page (vite-plugins/pages.ts) gets the check as it loads. */
const HOME = '/';

for (const lang of LANGS) {
    const path = localizedPath(HOME, lang);
    const words = DICTIONARIES[lang];
    for (const theme of THEMES) {
        test(`${path} in ${theme}: nothing against WCAG 2.2 AA, as it loads, with the list open, asked to report and a fish found`, async ({
            page
        }) => {
            const fish = linked();
            await answer(page, { fish }, fish[2]);
            await answerSearch(page, fish);
            await page.addInitScript(chooseTheme, theme);
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
            const button = page.getByRole('button', { name: words.tank.list });
            await button.focus();
            await page.keyboard.press('Enter');
            await expect(
                page.getByRole('listbox', { name: words.tank.list }).getByRole('option').first()
            ).toBeFocused();
            expect(await violations(page)).toEqual([]);
            // The next fish, not the visitor's own, with its links: its report asked again
            await page.keyboard.press('ArrowDown');
            await expect(page.locator('.fish-list-links .fish-link')).toHaveCount(3);
            expect(await violations(page)).toEqual([]);
            await page.getByRole('button', { name: words.tank.report }).click();
            await expect(page.getByRole('button', { name: words.tank.reportYes, exact: true })).toBeVisible();
            expect(await violations(page)).toEqual([]);
            // The question dropped, a search by Nemo's link: the fish found show in the list's place
            await page.getByRole('button', { name: words.tank.reportNo, exact: true }).click();
            const field = page.getByRole('searchbox', { name: words.tank.searchLabel });
            await field.fill('https://github.com/Nexlein');
            await field.press('Enter');
            await expect(page.locator('.fish-found')).toHaveCount(1);
            await expect(page.locator('.fish-list-rows')).toBeHidden();
            expect(await violations(page)).toEqual([]);
        });

        test(`${path} in ${theme}: nothing against WCAG 2.2 AA with the maker open, and a name it refuses`, async ({
            page
        }) => {
            await answer(page, { fish: named() });
            await answerMaking(page);
            await page.addInitScript(chooseTheme, theme);
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            const { pane, name } = await openMaker(page, words);
            await page.evaluate(axe.source);
            // Each part's panel, then the links'
            for (const part of [words.maker.tail, words.maker.body, words.maker.eye]) {
                await pane.getByRole('tab', { name: part }).click();
                expect(await violations(page)).toEqual([]);
            }
            await pane.getByRole('tab', { name: words.links.tab }).click();
            await pane.getByRole('textbox', { name: words.links.kinds.site }).fill('http://bulle.example');
            expect(await violations(page)).toEqual([]);
            await pane.getByRole('button', { name: words.maker.send }).click();
            // The name refused first, the focus in it; then the link refused, its tab still shown
            await expect(name).toHaveAttribute('aria-invalid', 'true');
            expect(await violations(page)).toEqual([]);
            await expect(pane.getByRole('textbox', { name: words.links.kinds.site })).toHaveAttribute(
                'aria-invalid',
                'true'
            );
            expect(await violations(page)).toEqual([]);
        });

        test(`${path} in ${theme}: nothing against WCAG 2.2 AA once a fish is made, with its buttons to show it to someone and the menu of one open`, async ({
            page
        }) => {
            await answer(page, { fish: named() });
            await answerMaking(page, { asSent: numbered(9) });
            await page.addInitScript(chooseTheme, theme);
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            const pane = await sendBulle(page, words);
            await expect(page.locator('.intro-share')).toBeVisible();
            await expect(pane).toBeHidden();
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
            await page.locator('.intro-download').click();
            await expect(page.locator('.menu:popover-open')).toBeVisible();
            expect(await violations(page)).toEqual([]);
        });

        test(`${path} in ${theme}: nothing against WCAG 2.2 AA with the visitor's own links open, and one refused`, async ({
            page
        }) => {
            const fish = linked();
            await answer(page, { fish }, fish[0]);
            await page.addInitScript(chooseTheme, theme);
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await page.getByRole('button', { name: words.links.edit }).click();
            const pane = page.getByRole('form', { name: words.links.edit });
            const github = pane.getByRole('textbox', { name: words.links.kinds.github });
            await expect(github).toHaveValue('Nexlein');
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
            await github.fill('not a name');
            await pane.getByRole('button', { name: words.links.save }).click();
            await expect(github).toHaveAttribute('aria-invalid', 'true');
            expect(await violations(page)).toEqual([]);
        });
    }
}

// A first visit finds the hint under the words (src/tank/panes/hint.ts), which every other test starts with put away
test.describe('a first visit', () => {
    test.use({ hint: true });
    for (const lang of LANGS)
        for (const theme of THEMES)
            test(`${localizedPath(HOME, lang)} in ${theme}: the hint, nothing against WCAG 2.2 AA, on a phone no word under 14 px`, async ({
                page,
                isMobile
            }) => {
                await answer(page, { fish: named() });
                await page.addInitScript(chooseTheme, theme);
                await page.goto(localizedPath(HOME, lang));
                await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
                await expect(page.getByRole('region', { name: DICTIONARIES[lang].hint.label })).toBeVisible();
                await page.evaluate(axe.source);
                expect(await violations(page)).toEqual([]);
                if (isMobile) expect(await smallWords(page)).toEqual([]);
            });
});

// ADR 0010: on a phone, text reads at 14 px at least, either way up: on its side, an iPhone's 844×390, wide to the
// layout (PHONE) but still held (HANDHELD in src/tank/world/screen-kind.ts)
for (const side of [false, true])
    test(`on a phone${side ? ' on its side' : ''}, every word in the tank is 14 px at least: with the list open, a card, your links, then the maker`, async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a phone');
        if (side) await page.setViewportSize({ width: 844, height: 390 });
        const fish = linked();
        await answer(page, { fish }, fish[2]);
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
        const list = page.getByRole('button', { name: en.tank.list });
        await list.click();
        await page.getByRole('option').nth(1).click();
        expect(await smallWords(page)).toEqual([]);
        // No card beside the list on a phone: closed, a tap on a fish a finger reaches shows its card, held still
        // (reduced motion). A tap on the words or the water would put the card away. A fish beside the words may leave
        // its card no clear place: a second tap lets it go, and the next fish is tried
        await list.click();
        const card = page.locator('.card');
        let shown = false;
        for (const one of await page.locator('.tank .fish').all()) {
            const middle = await one.evaluate(reachedMiddle);
            if (!middle) continue;
            await page.touchscreen.tap(middle.x, middle.y);
            shown = await expect(card)
                .toBeVisible({ timeout: 1000 })
                .then(
                    () => true,
                    () => false
                );
            if (shown) break;
            await page.touchscreen.tap(middle.x, middle.y);
        }
        expect(shown, 'a fish a finger reaches, its card shown').toBe(true);
        expect(await smallWords(page)).toEqual([]);
        await page.getByRole('button', { name: en.links.edit }).click();
        await expect(page.getByRole('form', { name: en.links.edit })).toBeVisible();
        expect(await smallWords(page)).toEqual([]);
        await answer(page, { fish });
        await answerMaking(page);
        await page.goto('/');
        await (await openMaker(page)).name.fill('Bulle');
        await expect(page.locator('.maker-tag').first()).toBeVisible();
        expect(await smallWords(page)).toEqual([]);
    });

for (const lang of LANGS)
    test(`${localizedPath(HOME, lang)}: the muted words stay in the pool of calm water as far as their contrast is counted`, async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('sizes of its own');
        // The buttons' row at its widest: a full list, and Feed, which a page held still leaves out
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await answer(page, { fish: ordinary(60) });
        await page.goto(localizedPath(HOME, lang));
        const { maker, tank } = DICTIONARIES[lang];
        for (const name of [maker.make, tank.feed, tank.list])
            await expect(page.getByRole('button', { name })).toBeVisible();
        for (const [width, height] of [
            [375, 667],
            [1366, 633],
            [1920, 1080]
        ] as const) {
            await page.setViewportSize({ width, height });
            // The furthest corner of a word, as a share of the pool's radius: tests/tokens.test.ts counts to 0.8
            const furthest = await page.evaluate(() => {
                const words = document.querySelector('.intro') as Element;
                const box = words.getBoundingClientRect();
                const pool = getComputedStyle(words, '::before');
                const range = document.createRange();
                const corners = [...words.querySelectorAll('.intro-text, .intro-count, .intro-fish button')].flatMap(
                    (word) => {
                        range.selectNodeContents(word);
                        return [...range.getClientRects()].flatMap(({ left, right, top, bottom }) =>
                            [left, right].flatMap((x) => [top, bottom].map((y) => ({ x, y })))
                        );
                    }
                );
                return Math.max(
                    ...corners.map(({ x, y }) =>
                        Math.hypot(
                            (x - box.x - box.width / 2) / (Number.parseFloat(pool.width) / 2),
                            (y - box.y - box.height / 2) / (Number.parseFloat(pool.height) / 2)
                        )
                    )
                );
            });
            expect(furthest, `${width}×${height}`).toBeGreaterThan(0.5);
            expect(furthest, `${width}×${height}`).toBeLessThanOrEqual(0.8);
        }
    });

// Forced colours (a contrast theme on Windows) drop shadows and gradients, and keep a colour's see-through: the glass
// keeps an edge and hides the water behind its words, and the fish stay apart from the floor
test('in forced colours, the list of fish has an edge and the fish stand out from the floor', async ({ page }) => {
    const fish = named();
    await answer(page, { fish }, fish[2]);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
    await page.getByRole('button', { name: en.tank.list }).click();
    await expect(page.getByRole('listbox', { name: en.tank.list })).toBeVisible();
    const look = await page.evaluate(() => {
        const pane = getComputedStyle(document.querySelector('.fish-list') as Element);
        return {
            edge: pane.borderTopStyle,
            glass: pane.backgroundColor,
            // Its characters too: a near fish has each in a span of its own, for its wave
            fish: [...document.querySelectorAll('.fish-part, .fish-part *')].map(
                (part) => getComputedStyle(part).color
            ),
            letters: document.querySelectorAll('.plane .fish-part *').length,
            floor: getComputedStyle(document.querySelector('.sb-sand') as Element).color,
            // What the floor and its kelp lay behind their text: a plate would hide the fish that swim behind them.
            // WebKit lays none, and knows no such property
            plates: [...document.querySelectorAll('.seabed-grid, .seabed-grid *, .seabed > .sb-kelp')].map(
                (part) => getComputedStyle(part).getPropertyValue('forced-color-adjust') || 'none'
            )
        };
    });
    expect(look.edge).toBe('solid');
    expect(look.glass).toMatch(/^rgb\(/);
    expect(look.letters).toBeGreaterThan(0);
    expect(look.fish).not.toContain(look.floor);
    expect(new Set(look.plates)).toEqual(new Set(['none']));
});

// Forced colours would paint every swatch the system's one colour: they keep their own, and the one chosen is
// ringed in the system's highlight. A drawn hue may be no swatch's: one is chosen first
test('in forced colours, the maker has an edge, its swatches keep their colours and the part shown a ring, no glow', async ({
    page
}) => {
    await answer(page, { fish: named() });
    await answerMaking(page);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    const { pane } = await openMaker(page);
    await pane.locator('#maker-panel-tail .maker-swatch').first().click();
    const look = await page.evaluate(() => {
        const swatches = [...document.querySelectorAll('#maker-panel-tail .maker-swatch')];
        const chosen = document.querySelector('#maker-panel-tail input:checked + .maker-swatch');
        return {
            edge: getComputedStyle(document.querySelector('.fish-maker') as Element).borderTopStyle,
            colours: new Set(swatches.map((swatch) => getComputedStyle(swatch).backgroundColor)).size,
            swatches: swatches.length,
            ring: chosen ? getComputedStyle(chosen).outlineStyle : 'none',
            part: getComputedStyle(document.querySelector(".maker-part[aria-selected='true']") as Element).outlineStyle,
            // The system drops a text's shadow, not a filter's
            glow: getComputedStyle(document.querySelector(".maker-part[aria-selected='true'] .fish-part") as Element)
                .filter
        };
    });
    expect(look.edge).toBe('solid');
    expect(look.colours).toBe(look.swatches);
    expect(look.ring).toBe('solid');
    expect(look.part).toBe('solid');
    expect(look.glow).toBe('none');
});

/** Every other page in each language (vite-plugins/pages.ts): the legal page and the 404. */
const OTHERS = PAGES.filter((one) => one.path !== HOME).flatMap((one) =>
    LANGS.map((lang) => localizedPath(one.path, lang))
);

for (const path of OTHERS) {
    for (const theme of THEMES) {
        test(`${path} in ${theme}: nothing against WCAG 2.2 AA, as it loads and with every row open`, async ({
            page
        }) => {
            await page.addInitScript(chooseTheme, theme);
            await page.goto(path);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await page.evaluate(axe.source);
            expect(await violations(page)).toEqual([]);
            // A closed row (the legal page's <details>) hides its body from axe: each opened, it is read too
            await page.evaluate(() => {
                for (const row of document.querySelectorAll('details')) row.open = true;
            });
            await expect(page.locator('details:not([open])')).toHaveCount(0);
            expect(await violations(page)).toEqual([]);
        });
    }
}
