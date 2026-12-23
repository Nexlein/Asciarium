// A fish's links (src/tank/maker/link-fields.ts, docs/adr/0033-links-on-a-fish.md), as the production build serves it:
// on its card for a mouse, under the list's rows for the keyboard and screen readers, typed in the maker, and changed
// in the pane of the visitor's own links while their fish swims. Each opens in a new tab, and says so.
import type { Page, Route } from '@playwright/test';
import type { ApiError, Me } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { ordinary } from '../tests/fixtures.ts';
import type { Refusal } from './answers.ts';
import { answer, answerMaking, named } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import { openMaker, reachedMiddle, seedRandom } from './tank.ts';

/** named()'s four, Nemo with every kind of link and Ada with one: Bubbles, the visitor's, with none. */
function linked(): Fish[] {
    const [nemo, ada, ...rest] = named();
    if (!nemo || !ada) throw new Error('named() gives four fish');
    return [
        { ...nemo, links: { linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev/projects' } },
        { ...ada, links: { github: 'ada-l' } },
        ...rest
    ];
}

/** The rel every link to a visitor's address carries. */
const REL = 'nofollow ugc noopener noreferrer';

/** Answers `PATCH /api/me` with these answers in turn, the last one again; the bodies sent, in order. Other methods
 * fall back to `answer`'s: register this after it. */
async function answerLinks(page: Page, ...answers: (Me | Refusal)[]): Promise<unknown[]> {
    const sent: unknown[] = [];
    await page.route('**/api/me', async (route: Route) => {
        if (route.request().method() !== 'PATCH') return route.fallback();
        sent.push(route.request().postDataJSON());
        const next = answers[Math.min(sent.length, answers.length) - 1];
        if (!next) return route.abort();
        return route.fulfill('status' in next && typeof next.status === 'number' ? next : { json: next });
    });
    return sent;
}

test.describe("a fish's links", () => {
    // Chrome translates a page whose language the visitor does not read: a fish called Bubbles must stay Bubbles
    test('a browser’s translation leaves the fish, their names and their addresses as they are', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = linked();
        await answer(page, { fish }, fish[2]);
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(fish.length);
        await page.getByRole('button', { name: en.tank.list }).click();
        await page.keyboard.press('ArrowDown');
        await expect(page.locator('.card-name')).toHaveText('Nemo');
        const kept = ['.intro-title', '.links-top', '.tank .fish', '.fish-own', '.fish-row-name', '.card-name'];
        for (const place of [...kept, '.fish-link-text']) {
            const translated = await page
                .locator(place)
                .evaluateAll((all) => all.map((element) => (element as HTMLElement).translate));
            expect(translated.length, place).toBeGreaterThan(0);
            expect(translated, place).not.toContain(true);
        }
        // The rest is for the browser to translate
        const list = page.getByRole('button', { name: en.tank.list });
        expect(await list.evaluate((button) => (button as HTMLElement).translate)).toBe(true);
    });

    test('the list gives the chosen fish its links, each one Tab stop that opens a new tab; the card shows them too', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = linked();
        await answer(page, { fish }, fish[2]);
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const listbox = page.getByRole('listbox', { name: en.tank.list });
        // Bubbles, the visitor's, first: no links, so no place for them
        const place = page.locator('.fish-list-links');
        await expect(place).toBeHidden();
        await page.keyboard.press('ArrowDown');
        const links = page.getByRole('list', { name: "Nemo's links" }).getByRole('link');
        await expect(links).toHaveCount(3);
        const names = [
            'LinkedIn nielsen-cb (opens in a new tab)',
            'GitHub Nexlein (opens in a new tab)',
            'Website nexlein.dev/projects (opens in a new tab)'
        ];
        const addresses = [
            'https://www.linkedin.com/in/nielsen-cb',
            'https://github.com/Nexlein',
            'https://nexlein.dev/projects'
        ];
        for (const [at, name] of names.entries()) {
            await expect(links.nth(at)).toHaveAccessibleName(name);
            await expect(links.nth(at)).toHaveAttribute('href', addresses[at] ?? '');
            await expect(links.nth(at)).toHaveAttribute('target', '_blank');
            await expect(links.nth(at)).toHaveAttribute('rel', REL);
        }
        // The card shows the same links, out of the Tab order and hidden from screen readers
        const cardLinks = page.locator('.card .fish-link');
        await expect(cardLinks).toHaveCount(3);
        for (const [at, address] of addresses.entries())
            await expect(cardLinks.nth(at)).toHaveAttribute('href', address);
        await expect(cardLinks.first()).toHaveAttribute('tabindex', '-1');
        // Tab leaves the rows for the links, then the links for the foot
        await page.keyboard.press('Tab');
        await expect(links.first()).toBeFocused();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(links.last()).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(listbox.getByRole('option', { selected: true })).toBeFocused();
        // Another fish: its links in their place; one with none, and the place goes
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('list', { name: "Ada's links" }).getByRole('link')).toHaveAccessibleName(
            'GitHub ada-l (opens in a new tab)'
        );
        await expect(page.locator('.card .fish-link')).toHaveCount(1);
        await page.keyboard.press('ArrowDown');
        await expect(place).toBeHidden();
        await expect(page.locator('.card .fish-link')).toHaveCount(0);
    });

    test('a link on the card opens a new tab from a mouse or a finger, and the card stays', async ({
        page,
        isMobile
    }) => {
        // One fish, with its links, still where it starts (reduced motion), out in the water (seedRandom). A phone as
        // tall as an iPhone 17's screen: in Safari's shorter view of it, the words hide most of the water, and a fish
        // reached past them leaves its card no clear place: it stays out of sight while held (cardSpot, card.ts), so
        // whether it showed would depend on when the finger came
        await page.emulateMedia({ reducedMotion: 'reduce' });
        if (isMobile) await page.setViewportSize({ ...page.viewportSize()!, height: 874 });
        await seedRandom(page);
        const [nemo] = linked();
        await answer(page, { fish: [nemo!] });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const link = page.locator('.card .fish-link').nth(1);
        let middle: { x: number; y: number } | undefined;
        await expect.poll(async () => (middle = await fish.evaluate(reachedMiddle))).toBeDefined();
        const { x, y } = middle ?? { x: 0, y: 0 };
        await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
        await expect(link).toBeVisible();
        // The address itself is not fetched: the new tab is enough
        await page.context().route('https://github.com/**', (route) => route.fulfill({ body: 'GitHub' }));
        const [opened] = await Promise.all([page.context().waitForEvent('page'), isMobile ? link.tap() : link.click()]);
        expect(opened.url()).toBe('https://github.com/Nexlein');
        await opened.close();
        await expect(page.locator('.card .card-name')).toHaveText('Nemo');
    });

    test('in French, the kinds, the place and the new tab in its words', async ({ page }) => {
        const fish = linked();
        await answer(page, { fish }, fish[2]);
        await page.goto('/fr/');
        await page.getByRole('button', { name: fr.tank.list }).click();
        await page.getByRole('option').nth(1).click();
        await expect(
            page.getByRole('list', { name: 'Liens de Nemo' }).getByRole('link', { name: /^GitHub/ })
        ).toHaveAccessibleName("GitHub Nexlein (s'ouvre dans un nouvel onglet)");
    });
});

test.describe('links in the maker', () => {
    test.beforeEach(({ page }) => seedRandom(page));

    test('go with the fish as typed, the empty ones left out; one the rules refuse is said, and the fish waits', async ({
        page
    }) => {
        await answer(page, { fish: named() });
        const made: Fish = { ...ordinary(5)[0]!, name: 'Bulle', links: { github: 'bulle' } };
        const sent = await answerMaking(page, { fish: made });
        await page.goto('/');
        const { pane, name } = await openMaker(page);
        await name.fill('Bulle');
        await pane.getByRole('tab', { name: en.links.tab }).click();
        const group = pane.getByRole('group', { name: en.links.legend });
        await expect(group).toHaveAccessibleDescription(en.links.hint);
        const site = group.getByRole('textbox', { name: en.links.kinds.site });
        const github = group.getByRole('textbox', { name: en.links.kinds.github });
        await site.fill('http://bulle.example');
        await github.fill('@bulle');
        await pane.getByRole('button', { name: en.maker.send }).click();
        // Refused before it goes: said under the field, which takes the focus
        await expect(site).toBeFocused();
        await expect(site).toHaveAttribute('aria-invalid', 'true');
        await expect(site).toHaveAccessibleDescription(en.links.notHttps);
        expect(sent).toEqual([]);
        // The error follows the typing
        await site.fill('');
        await expect(site).not.toHaveAttribute('aria-invalid');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect(page.locator('.intro-own')).toHaveText(en.maker.made.replace('{name}', 'Bulle'));
        expect(sent).toEqual([expect.objectContaining({ name: 'Bulle', links: { github: '@bulle' } })]);
    });

    test('one the server refuses is said under its field, which takes the focus; the token is kept', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(400));
        await answer(page, { fish: named() });
        const refused: Refusal = { status: 400, json: { error: 'bad-link', kind: 'site', reason: 'refused' } };
        const sent = await answerMaking(page, refused, { fish: { ...ordinary(5)[0]!, name: 'Bulle' } });
        await page.goto('/');
        const { pane, name } = await openMaker(page);
        await name.fill('Bulle');
        await pane.getByRole('tab', { name: en.links.tab }).click();
        const site = pane.getByRole('textbox', { name: en.links.kinds.site });
        await site.fill('bulle.example');
        // Sent from the tail's tab: the refused link's tab shows, and its field takes the focus
        await pane.getByRole('tab', { name: en.maker.tail }).click();
        const send = pane.getByRole('button', { name: en.maker.send });
        await send.click();
        await expect(pane.getByRole('tab', { name: /^Links/ })).toHaveAttribute('aria-selected', 'true');
        await expect(site).toBeFocused();
        await expect(site).toHaveAccessibleDescription(en.links.refused);
        // Left as it is, it stays refused; no name to send either, it still does
        await name.fill('');
        await send.click();
        await expect(name).toBeFocused();
        await expect(site).toHaveAttribute('aria-invalid', 'true');
        await name.fill('Bulle');
        // Sent again without it, with the same token: the server spends none on a refused link
        await site.fill('');
        await send.click();
        await expect(page.locator('.intro-own')).toHaveText(en.maker.made.replace('{name}', 'Bulle'));
        expect(sent.map((body) => (body as { token: string }).token)).toEqual(['token-1', 'token-1']);
    });

    test('one emptied while it was on its way: its refusal told, then gone once the field is left', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(400));
        await answer(page, { fish: named() });
        const held = Promise.withResolvers<void>();
        const sent = await answerMaking(page, {
            status: 400,
            json: { error: 'bad-link', kind: 'site', reason: 'refused' },
            after: held.promise
        });
        await page.goto('/');
        const { pane, name } = await openMaker(page);
        await name.fill('Bulle');
        await pane.getByRole('tab', { name: en.links.tab }).click();
        const site = pane.getByRole('textbox', { name: en.links.kinds.site });
        await site.fill('bulle.example');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect.poll(() => sent.length).toBe(1);
        await site.fill('');
        held.resolve();
        await expect(site).toHaveAttribute('aria-invalid', 'true');
        await site.blur();
        await expect(site).not.toHaveAttribute('aria-invalid');
    });
});

test.describe("the maker's tabs", () => {
    test.beforeEach(({ page }) => seedRandom(page));

    test("one Tab stop, the arrows moving along the fish's parts to the links and showing each; the links counted; a refused field shows its tab, opened again too", async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        // A short window, so the bench scrolls under the fish
        await page.setViewportSize({ width: 1280, height: 560 });
        await answer(page, { fish: named() });
        const sent = await answerMaking(page);
        await page.goto('/');
        const { button, pane, name } = await openMaker(page);
        const tabs = pane.getByRole('tablist', { name: en.maker.parts });
        const tailTab = tabs.getByRole('tab', { name: en.maker.tail });
        const eyeTab = tabs.getByRole('tab', { name: en.maker.eye });
        // The links' tab is the fish's last, though it sits apart, by the name
        const linksTab = pane.getByRole('tab', { name: /^Links/ });
        await expect(tabs).toHaveAttribute('aria-owns', (await linksTab.getAttribute('id')) ?? '');
        await expect(pane.getByRole('tab')).toHaveCount(4);
        await expect(tailTab).toHaveAttribute('aria-selected', 'true');
        await expect(pane.getByRole('tabpanel', { name: en.maker.tail })).toContainText(en.maker.colour);
        // Scrolled down the tail's panel: another tab starts at the top
        const scroll = pane.locator('.maker-fields');
        await scroll.evaluate((element) => (element.scrollTop = element.scrollHeight));
        await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
        // Shift+Tab from the name reaches the tab shown, and only it: the one before is out of the pane
        await name.focus();
        await page.keyboard.press('Shift+Tab');
        await expect(tailTab).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(pane.locator('[role="tab"]:focus')).toHaveCount(0);
        await tailTab.focus();
        await page.keyboard.press('ArrowLeft');
        await expect(linksTab).toBeFocused();
        expect(await scroll.evaluate((element) => element.scrollTop)).toBe(0);
        await expect(linksTab).toHaveAttribute('aria-selected', 'true');
        // The name stays in sight, over every tab
        await expect(name).toBeVisible();
        await expect(pane.getByRole('tabpanel', { name: /^Links/ })).toContainText(en.links.legend);
        const github = pane.getByRole('textbox', { name: en.links.kinds.github });
        await github.fill('bulle');
        await expect(linksTab).toHaveAccessibleName('Links (1)');
        await github.fill('not a name');
        // Back along the fish; sent with no name: the name refused takes the focus, the links' tab still shown
        await linksTab.focus();
        await page.keyboard.press('ArrowLeft');
        await expect(eyeTab).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('Home');
        await expect(tailTab).toHaveAttribute('aria-selected', 'true');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect(name).toBeFocused();
        await expect(name).toHaveAttribute('aria-invalid', 'true');
        // Named, the refused link shows its tab, and its field takes the focus
        await name.fill('Bulle');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect(linksTab).toHaveAttribute('aria-selected', 'true');
        await expect(github).toBeFocused();
        await expect(github).toHaveAccessibleDescription(en.links.notA.github);
        expect(sent).toEqual([]);
        // Closed and opened again: back in the link refused; once it reads, the tail first, what was typed kept
        await page.keyboard.press('Escape');
        await button.click();
        await expect(linksTab).toHaveAttribute('aria-selected', 'true');
        await expect(github).toBeFocused();
        await github.fill('bulle');
        await page.keyboard.press('Escape');
        await button.click();
        await expect(tailTab).toHaveAttribute('aria-selected', 'true');
        await expect(name).toBeFocused();
        await expect(name).toHaveValue('Bulle');
        await expect(linksTab).toHaveAccessibleName('Links (1)');
    });

    test('a link the server refuses while the focus is out of the pane: its tab stays, and the foot says to check the links', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(400));
        await answer(page, { fish: named() });
        const held = Promise.withResolvers<void>();
        const sent = await answerMaking(page, {
            status: 400,
            json: { error: 'bad-link', kind: 'site', reason: 'refused' },
            after: held.promise
        });
        await page.goto('/');
        const { pane, name } = await openMaker(page);
        await name.fill('Bulle');
        await pane.getByRole('tab', { name: en.links.tab }).click();
        await pane.getByRole('textbox', { name: en.links.kinds.site }).fill('bulle.example');
        await pane.getByRole('tab', { name: en.maker.tail }).click();
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect.poll(() => sent.length).toBe(1);
        const elsewhere = page.getByRole('button', { name: en.tank.list });
        await elsewhere.focus();
        held.resolve();
        await expect(pane.getByRole('status')).toHaveText(en.links.notAdded);
        await expect(pane.getByRole('tab', { name: en.maker.tail })).toHaveAttribute('aria-selected', 'true');
        await expect(elsewhere).toBeFocused();
    });

    test('a link refused once the pane is closed: opened again, the pane shows the links, the focus in that one', async ({
        page,
        allowedErrors,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        allowedErrors.push(statusOf(400));
        await answer(page, { fish: named() });
        const held = Promise.withResolvers<void>();
        const sent = await answerMaking(page, {
            status: 400,
            json: { error: 'bad-link', kind: 'site', reason: 'refused' },
            after: held.promise
        });
        await page.goto('/');
        const { button, pane, name } = await openMaker(page);
        await name.fill('Bulle');
        const linksTab = pane.getByRole('tab', { name: /^Links/ });
        await linksTab.click();
        const site = pane.getByRole('textbox', { name: en.links.kinds.site });
        await site.fill('bulle.example');
        await site.press('Enter');
        await expect.poll(() => sent.length).toBe(1);
        await page.keyboard.press('Escape');
        await expect(pane).toBeHidden();
        await expect(button).toBeFocused();
        held.resolve();
        await expect(page.locator('.intro-own')).toHaveText(en.links.notAdded);
        await page.keyboard.press('Enter');
        await expect(linksTab).toHaveAttribute('aria-selected', 'true');
        await expect(site).toBeFocused();
        await expect(site).toHaveAccessibleDescription(en.links.refused);
        // Emptied, the tab counts none
        await site.fill('');
        await expect(linksTab).toHaveAccessibleName(en.links.tab);
    });
});

test.describe("the visitor's own links", () => {
    test('the button shows only while their fish swims', async ({ page }) => {
        const fish = named();
        await answer(page, { fish }, fish[2], 'hidden');
        await page.goto('/');
        await expect(page.getByRole('button', { name: en.tank.list })).toBeVisible();
        await expect(page.getByRole('button', { name: en.links.edit })).toBeHidden();
    });

    test('the pane starts from the fish links, saves them all, an empty field taking its link off, and the tank shows them', async ({
        page
    }) => {
        const fish = linked();
        const own = { ...fish[2]!, links: { github: 'bubbles', site: 'https://bubbles.example' } };
        fish[2] = own;
        await answer(page, { fish }, own);
        const kept = { ...own, links: { linkedin: 'bubbles-b', github: 'bubbles' } };
        const sent = await answerLinks(page, { status: 'swimming', fish: kept });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.links.edit });
        await button.click();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        const pane = page.getByRole('form', { name: en.links.edit });
        const linkedin = pane.getByRole('textbox', { name: en.links.kinds.linkedin });
        const github = pane.getByRole('textbox', { name: en.links.kinds.github });
        const site = pane.getByRole('textbox', { name: en.links.kinds.site });
        await expect(linkedin).toBeFocused();
        await expect(linkedin).toHaveValue('');
        await expect(github).toHaveValue('bubbles');
        await expect(site).toHaveValue('bubbles.example');
        await linkedin.fill('https://www.linkedin.com/in/bubbles-b/');
        await site.fill('');
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect(pane.getByRole('status')).toHaveText(en.links.saved);
        expect(sent).toEqual([{ links: { linkedin: 'https://www.linkedin.com/in/bubbles-b/', github: 'bubbles' } }]);
        // The fields hold the links as the fish now shows them
        await expect(linkedin).toHaveValue('bubbles-b');
        await expect(site).toHaveValue('');
        // Closed, and the list shows the fish's new links
        await pane.getByRole('button', { name: en.links.close }).click();
        await expect(button).toBeFocused();
        await expect(pane).toBeHidden();
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('list', { name: "Bubbles's links" }).getByRole('link')).toHaveText([
            /^LinkedIn bubbles-b/,
            /^GitHub bubbles/
        ]);
    });

    test('a link the server refuses is said under its field; too many changes, or links the owner took off, in the foot; Escape closes it', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(400, 429, 403));
        const fish = named();
        await answer(page, { fish }, fish[2]);
        const tooMany: Refusal = { status: 429, json: { error: 'too-many' } satisfies ApiError };
        const sent = await answerLinks(
            page,
            { status: 400, json: { error: 'bad-link', kind: 'github', reason: 'refused' } },
            tooMany,
            { status: 403, json: { error: 'links-locked' } satisfies ApiError }
        );
        await page.goto('/');
        await page.getByRole('button', { name: en.links.edit }).click();
        const pane = page.getByRole('form', { name: en.links.edit });
        const github = pane.getByRole('textbox', { name: en.links.kinds.github });
        await github.fill('spammy');
        await github.press('Enter');
        await expect(github).toHaveAccessibleDescription(en.links.refused);
        await expect(github).toBeFocused();
        await github.fill('bubbles');
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect(pane.getByRole('status')).toHaveText(en.links.tooMany);
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect(pane.getByRole('status')).toHaveText(en.links.locked);
        // Taken off for good: gone from the fields too
        await expect(github).toHaveValue('');
        expect(sent).toHaveLength(3);
        await page.keyboard.press('Escape');
        await expect(pane).toBeHidden();
        await expect(page.getByRole('button', { name: en.links.edit })).toBeFocused();
    });

    test('a fish hidden meanwhile: the button goes, and the line under the count says where it stands', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(403));
        const fish = named();
        const own = fish[2]!;
        await answer(page, { fish }, own);
        await answerLinks(page, { status: 403, json: { error: 'no-fish' } });
        await page.goto('/');
        await page.getByRole('button', { name: en.links.edit }).click();
        // Asked again, /api/me now says the fish is hidden
        await page.route('**/api/me', (route) =>
            route.request().method() === 'GET'
                ? route.fulfill({ json: { status: 'hidden', fish: own } satisfies Me })
                : route.fallback()
        );
        const pane = page.getByRole('form', { name: en.links.edit });
        await pane.getByRole('textbox', { name: en.links.kinds.github }).fill('bubbles');
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect(page.locator('.intro-own')).toHaveText(en.tank.ownHidden);
        await expect(page.locator('.intro-own')).toBeFocused();
        await expect(pane).toBeHidden();
        await expect(page.getByRole('button', { name: en.links.edit })).toBeHidden();
    });

    test('"no fish" while /api/me still says it swims: nothing sure to say, so the links failed, and the pane stays', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(403));
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await answerLinks(page, { status: 403, json: { error: 'no-fish' } });
        await page.goto('/');
        await page.getByRole('button', { name: en.links.edit }).click();
        const pane = page.getByRole('form', { name: en.links.edit });
        await pane.getByRole('textbox', { name: en.links.kinds.github }).fill('bubbles');
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect(pane.getByRole('status')).toHaveText(en.links.failed);
        await expect(pane).toBeVisible();
        await expect(page.getByRole('button', { name: en.links.edit })).toBeVisible();
    });

    test('closed while the links go: what stopped them is said under the count; what was typed meanwhile stays', async ({
        page,
        allowedErrors
    }) => {
        allowedErrors.push(statusOf(429));
        const fish = named();
        const own = fish[2]!;
        await answer(page, { fish }, own);
        // Each answer waits for its turn
        const turns: (() => void)[] = [];
        const answers: { status: number; json: unknown }[] = [
            { status: 429, json: { error: 'too-many' } satisfies ApiError },
            { status: 200, json: { status: 'swimming', fish: { ...own, links: { github: 'bubbles' } } } satisfies Me }
        ];
        await page.route('**/api/me', async (route) => {
            if (route.request().method() !== 'PATCH') return route.fallback();
            const next = answers.shift();
            await new Promise<void>((go) => turns.push(go));
            return next ? route.fulfill(next) : route.abort();
        });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.links.edit });
        await button.click();
        const pane = page.getByRole('form', { name: en.links.edit });
        const github = pane.getByRole('textbox', { name: en.links.kinds.github });
        const linkedin = pane.getByRole('textbox', { name: en.links.kinds.linkedin });
        await github.fill('bubbles');
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect.poll(() => turns.length).toBe(1);
        await page.keyboard.press('Escape');
        await expect(pane).toBeHidden();
        turns.shift()?.();
        await expect(page.locator('.intro-own')).toHaveText(en.links.tooMany);
        // Opened again: saved, while the visitor types in another field
        await button.click();
        await pane.getByRole('button', { name: en.links.save }).click();
        await expect.poll(() => turns.length).toBe(1);
        await linkedin.fill('bubbles-b');
        turns.shift()?.();
        await expect(pane.getByRole('status')).toHaveText(en.links.saved);
        await expect(linkedin).toHaveValue('bubbles-b');
        await expect(github).toHaveValue('bubbles');
    });
});
