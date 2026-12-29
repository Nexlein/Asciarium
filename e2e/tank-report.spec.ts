// Reporting a fish, and the page saying where the visitor's own fish stands, as the production build serves it: the
// question in the list's foot, the report taken or refused, the visitor's fish hidden or removed.
import type { Locator, Page } from '@playwright/test';
import type { ApiError, FishList, Me, Report } from '../shared/api.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { ordinary } from '../tests/fixtures.ts';
import type { Refusal } from './answers.ts';
import { answer, meOf, named } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';

/** Takes every report (204), or refuses it so, and keeps the ids reported. */
async function answerReports(page: Page, refusal?: Refusal): Promise<string[]> {
    const ids: string[] = [];
    await page.route('**/api/report', (route) => {
        ids.push((route.request().postDataJSON() as Report).id);
        return route.fulfill(refusal ?? { status: 204 });
    });
    return ids;
}

/** The visitor's fish, Bubbles, as /api/me answers: no answer (503), none or removed, or swimming or hidden. */
function ownAnswer(status: Me['status'] | 'unknown'): Refusal | { json: Me } {
    if (status === 'unknown') return { status: 503, json: { error: 'unavailable' } satisfies ApiError };
    return { json: meOf(status, named()[2]!) };
}

/** The visitor's fish stands as `first` (it swims), then as `later` once asked again. */
async function standsLater(page: Page, later: Me['status'] | 'unknown', first: Me['status'] | 'unknown' = 'swimming') {
    const asked = { times: 0 };
    await page.route('**/api/fish', (route) => route.fulfill({ json: { fish: named() } satisfies FishList }));
    await page.route('**/api/me', (route) => {
        asked.times += 1;
        return route.fulfill(ownAnswer(asked.times === 1 ? first : later));
    });
    return asked;
}

test.describe('reporting a fish', () => {
    test('an answer that comes once the focus has left the list leaves the focus where it went', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        // The answer waits until the focus has gone elsewhere
        const { promise: answered, resolve: answerNow } = Promise.withResolvers<void>();
        await page.route('**/api/report', async (route) => {
            await answered;
            await route.fulfill({ status: 204 });
        });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await button.click();
        await page.keyboard.press('ArrowDown');
        await page.getByRole('button', { name: en.tank.report }).click();
        await page.getByRole('button', { name: en.tank.reportYes, exact: true }).click();
        await button.focus();
        answerNow();
        await expect(page.getByRole('status').filter({ hasText: 'Thank you. Nemo has been reported.' })).toBeVisible();
        await expect(button).toBeFocused();
    });

    test('an answer that comes once another fish is asked about leaves that question, and the focus on it', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        const { promise: answered, resolve: answerNow } = Promise.withResolvers<void>();
        await page.route('**/api/report', async (route) => {
            await answered;
            await route.fulfill({ status: 204 });
        });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const options = page.getByRole('option');
        await options.nth(0).press('ArrowDown');
        const report = page.getByRole('button', { name: en.tank.report });
        await report.press('Enter');
        const yes = page.getByRole('button', { name: en.tank.reportYes, exact: true });
        await yes.press('Enter');
        await options.nth(1).press('ArrowDown');
        await report.press('Enter');
        await expect(yes).toBeFocused();
        answerNow();
        await expect(options.nth(1)).toContainText(en.tank.reported);
        await expect(page.getByRole('group', { name: 'Report Ada?' })).toBeVisible();
        await expect(yes).toBeFocused();
    });

    test('Enter held on Report asks, and reports nothing', async ({ page, desktopOnly }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        const reported = await answerReports(page);
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await page.keyboard.press('ArrowDown');
        await page.getByRole('button', { name: en.tank.report }).focus();
        // Down again with no up: the key repeats
        await page.keyboard.down('Enter');
        await expect(page.getByRole('button', { name: en.tank.reportYes, exact: true })).toBeFocused();
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        await expect(page.locator('.report-question')).toBeVisible();
        expect(reported).toEqual([]);
        await page.keyboard.press('Enter');
        await expect.poll(() => reported).toHaveLength(1);
    });

    for (const safari of [true, false]) {
        test(
            safari
                ? 'an answer after clicks that focus no button (Safari, Firefox on a Mac) gives the focus back to the list'
                : 'an answer that comes once the focus fell to the page leaves it there',
            async ({ page }) => {
                const fish = named();
                await answer(page, { fish }, fish[2]);
                const { promise: answered, resolve: answerNow } = Promise.withResolvers<void>();
                await page.route('**/api/report', async (route) => {
                    await answered;
                    await route.fulfill({ status: 204 });
                });
                await page.goto('/');
                if (safari) {
                    // A button a click presses takes no focus, and the focus it had falls to the page
                    await page.evaluate(() =>
                        document.addEventListener(
                            'mousedown',
                            (event) => {
                                if (!(event.target instanceof Element) || !event.target.closest('button')) return;
                                event.preventDefault();
                                (document.activeElement as HTMLElement | null)?.blur();
                            },
                            true
                        )
                    );
                }
                await page.getByRole('button', { name: en.tank.list }).click();
                const options = page.getByRole('option');
                await options.nth(1).click();
                await page.getByRole('button', { name: en.tank.report }).click();
                await page.getByRole('button', { name: en.tank.reportYes, exact: true }).click();
                // Otherwise, a click on the page meanwhile, on nothing that takes the focus
                if (!safari) await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
                answerNow();
                await expect(
                    page.getByRole('status').filter({ hasText: 'Thank you. Nemo has been reported.' })
                ).toBeVisible();
                if (safari) await expect(options.nth(1)).toBeFocused();
                else expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
            }
        );
    }

    test("the keyboard reports the fish chosen, once asked again; never the visitor's own; Escape drops the question", async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        const ids = await answerReports(page);
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const options = page.getByRole('option');
        const report = page.getByRole('button', { name: en.tank.report });
        const ask = page.getByRole('group', { name: 'Report Nemo? Enough reports hide a fish until it is checked.' });
        // Bubbles, the visitor's own, comes first: it cannot be reported
        await expect(options.nth(0)).toBeFocused();
        await expect(report).toBeDisabled();
        // Off, it keeps its place in the Tab order, after Download and Copy link, and Enter asks nothing
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: en.tank.download, exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: en.tank.copyLink, exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(report).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(ask).toBeHidden();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(options.nth(0)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(report).toBeEnabled();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(report).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(ask).toBeVisible();
        await expect(report).toBeHidden();
        await expect(ask.getByRole('button', { name: en.tank.reportYes })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(ask).toBeHidden();
        await expect(report).toBeFocused();
        expect(ids).toEqual([]);
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status').filter({ hasText: 'Thank you. Nemo has been reported.' })).toBeVisible();
        expect(ids).toEqual([fish[0]?.id]);
        await expect(options.nth(1)).toBeFocused();
        await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(options.nth(1)).toHaveAccessibleName(/^Nemo, #4, .*, Newest, Reported, [^,]+$/);
        await expect(options.nth(1).locator('.mark-quiet')).toHaveText(en.tank.reported);
        await expect(page.locator('.card .mark-quiet')).toHaveText(en.tank.reported);
        await expect(report).toBeDisabled();
        // Kept for the visit: the list opened again still says so
        await page.keyboard.press('Escape');
        await page.keyboard.press('Enter');
        await expect(options.nth(1).locator('.mark-quiet')).toHaveText(en.tank.reported);
    });

    test.describe('when the report is not taken', () => {
        // The browser logs each refused request itself
        test.use({ allowedErrors: [statusOf(429, 404, 500)] });

        test('the list says why, in French, and the fish may be reported again', async ({ page }) => {
            const fish = named();
            await answer(page, { fish }, fish[2]);
            let refusal: Refusal = { status: 429, json: { error: 'too-many' } };
            await page.route('**/api/report', (route) => route.fulfill(refusal));
            await page.goto('/fr/');
            await page.getByRole('button', { name: fr.tank.list }).click();
            await page.getByRole('option').nth(2).click();
            const report = page.getByRole('button', { name: fr.tank.report });
            const said = page.locator('.report-said');
            for (const [answered, text] of [
                [{ status: 429, json: { error: 'too-many' } }, fr.tank.reportTooMany],
                [{ status: 500, json: { error: 'server-error' } }, fr.tank.reportFailed]
            ] as const) {
                refusal = answered;
                await report.click();
                // What became of the last report goes as the question comes
                await expect(said).toBeEmpty();
                await page.getByRole('button', { name: fr.tank.reportYes, exact: true }).click();
                await expect(said).toHaveText(text);
                await expect(report).toBeEnabled();
            }
            // Gone meanwhile: said so, and it leaves the tank and the list
            await expect(page.getByRole('option').nth(2).locator('.fish-row-name')).toHaveText('Ada');
            refusal = { status: 404, json: { error: 'not-found' } };
            await report.click();
            await page.getByRole('button', { name: fr.tank.reportYes, exact: true }).click();
            await expect(said).toHaveText(fr.tank.reportGone);
            await expect(page.getByRole('option')).toHaveCount(3);
            await expect(page.locator('.fish-row-name')).not.toContainText(['Ada']);
            await expect(page.locator('.tank .fish')).toHaveCount(3);
            await expect(page.locator('.intro-count')).toHaveText('3 poissons');
        });

        test('the fish reported gone, its choice taken by another: the focus goes to it, not left on Copy link', async ({
            page
        }) => {
            const fish = named();
            await answer(page, { fish }, fish[2]);
            const { promise: answered, resolve: answerNow } = Promise.withResolvers<void>();
            await page.route('**/api/report', async (route) => {
                await answered;
                await route.fulfill({ status: 404, json: { error: 'not-found' } });
            });
            await page.goto('/');
            await page.getByRole('button', { name: en.tank.list }).click();
            const rows = page.getByRole('option');
            await rows.nth(2).click();
            await page.getByRole('button', { name: en.tank.report }).click();
            await page.getByRole('button', { name: en.tank.reportYes, exact: true }).click();
            await page.getByRole('button', { name: en.tank.copyLink }).focus();
            answerNow();
            await expect(rows).toHaveCount(3);
            await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
            await expect(rows.first()).toBeFocused();
        });
    });

    test("there is no report without a fish of one's own that swims", async ({ page }) => {
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('option')).toHaveCount(4);
        await expect(page.locator('.fish-list .report')).toBeHidden();
        await expect(page.locator('.intro-own')).toBeHidden();
    });

    test.describe("when the visitor's fish cannot be known as the page loads", () => {
        // The browser logs the failed request itself
        test.use({ allowedErrors: [statusOf(503)] });

        for (const later of ['swimming', 'none'] as const)
            test(`the page offers no report and no new fish, asks again, and follows the answer: ${later}`, async ({
                page
            }) => {
                const asked = await standsLater(page, later, 'unknown');
                await page.goto('/');
                const list = page.getByRole('button', { name: en.tank.list });
                const make = page.getByRole('button', { name: en.maker.make });
                // Not known: Bubbles swims as anyone's
                await expect(page.locator('.tank .fish')).toHaveCount(4);
                await expect(page.locator('.tank .fish-own')).toHaveCount(0);
                await expect(make).toBeHidden();
                await list.click();
                await expect(page.getByRole('option')).toHaveCount(4);
                await expect(page.locator('.fish-list .report')).toBeHidden();
                // Asked again: the network comes back sooner than the next try
                await page.evaluate(() => window.dispatchEvent(new Event('online')));
                await expect.poll(() => asked.times).toBe(2);
                if (later === 'none') {
                    await expect(make).toBeVisible();
                    await expect(page.locator('.fish-list .report')).toBeHidden();
                } else {
                    await expect(page.locator('.tank .fish-own')).toHaveText('Bubbles');
                    await expect(page.getByRole('option').nth(0)).toHaveAccessibleName(/^Bubbles, .*, Your fish$/);
                    await expect(page.locator('.fish-list .report')).toBeVisible();
                    await expect(make).toBeHidden();
                }
            });
    });

    test("the visitor's fish hidden by reports still swims for them, said hidden, and they report no more", async ({
        page
    }) => {
        const fish = named();
        await answer(page, { fish }, fish[2], 'hidden');
        await page.goto('/');
        await expect(page.getByRole('status').filter({ hasText: en.tank.ownHidden })).toBeVisible();
        await expect(page.locator('.tank .fish-own')).toHaveText('Bubbles');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('option').nth(0)).toHaveAccessibleName(/^Bubbles, .*, Your fish, Hidden, [^,]+$/);
        await expect(page.locator('.card .mark-quiet')).toHaveText(en.tank.hidden);
        await expect(page.locator('.fish-list .report')).toBeHidden();
    });

    test("the visitor's fish removed is said so, in French, and swims no more", async ({ page }) => {
        await answer(page, { fish: ordinary(3) }, undefined, 'removed');
        await page.goto('/fr/');
        await expect(page.locator('.intro-own')).toHaveText(fr.tank.ownRemoved);
        await expect(page.locator('.tank .fish')).toHaveCount(3);
        await expect(page.locator('.tank .fish-own')).toHaveCount(0);
        await page.getByRole('button', { name: fr.tank.list }).click();
        await expect(page.locator('.fish-list .report')).toBeHidden();
    });

    test.describe("when the visitor's fish is hidden or removed during the visit", () => {
        test.use({ allowedErrors: [statusOf(403, 503)] });
        const noFish = { status: 403, json: { error: 'no-fish' } } satisfies Refusal;

        test('a report says where it stands, marks it hidden, and the list reports no more', async ({ page }) => {
            const asked = await standsLater(page, 'hidden');
            await answerReports(page, noFish);
            await page.goto('/');
            await page.getByRole('button', { name: en.tank.list }).click();
            const options = page.getByRole('option');
            await options.nth(1).click();
            await page.getByRole('button', { name: en.tank.report }).click();
            await page.getByRole('button', { name: en.tank.reportYes, exact: true }).click();
            await expect(page.getByRole('status').filter({ hasText: en.tank.ownHidden })).toBeVisible();
            await expect(page.locator('.fish-list .report')).toBeHidden();
            await expect(page.locator('.report-ask')).toBeHidden();
            await expect(options.nth(0)).toHaveAccessibleName(/^Bubbles, .*, Your fish, Hidden$/);
            await expect(options.nth(1)).toBeFocused();
            await expect(page.locator('.tank .fish-own')).toHaveText('Bubbles');
            expect(asked.times).toBe(2);
        });

        test('a report says it was removed, and it leaves the tank and the list, in French', async ({ page }) => {
            await standsLater(page, 'removed');
            await answerReports(page, noFish);
            await page.goto('/fr/');
            await page.getByRole('button', { name: fr.tank.list }).click();
            const options = page.getByRole('option');
            await expect(options).toHaveCount(4);
            await options.nth(1).click();
            await page.getByRole('button', { name: fr.tank.report }).click();
            await page.getByRole('button', { name: fr.tank.reportYes, exact: true }).click();
            await expect(page.locator('.intro-own')).toHaveText(fr.tank.ownRemoved);
            await expect(options).toHaveCount(3);
            await expect(options.nth(0)).toBeFocused();
            await expect(options.nth(0)).toHaveAccessibleName(/^Nemo, /);
            await expect(page.locator('.tank .fish')).toHaveCount(3);
            await expect(page.locator('.tank .fish-own')).toHaveCount(0);
            await expect(page.locator('.intro-count')).toHaveText('3 poissons');
        });

        for (const later of ['none', 'unknown'] as const)
            test(`a report refused when the API no longer knows it, or does not say, failed: ${later}`, async ({
                page
            }) => {
                const asked = await standsLater(page, later);
                await answerReports(page, noFish);
                await page.goto('/');
                await page.getByRole('button', { name: en.tank.list }).click();
                await page.getByRole('option').nth(1).click();
                const report = page.getByRole('button', { name: en.tank.report });
                await report.click();
                await page.getByRole('button', { name: en.tank.reportYes, exact: true }).click();
                await expect(page.locator('.report-said')).toHaveText(en.tank.reportFailed);
                await expect(report).toBeEnabled();
                await expect(page.locator('.intro-own')).toBeHidden();
                expect(asked.times).toBe(2);
            });

        test('a list closed while the report is out reports no more once opened again', async ({
            page,
            desktopOnly
        }) => {
            desktopOnly('a keyboard');
            await standsLater(page, 'hidden');
            const held = Promise.withResolvers<void>();
            await page.route('**/api/report', async (route) => {
                await held.promise;
                await route.fulfill(noFish);
            });
            await page.goto('/');
            const button = page.getByRole('button', { name: en.tank.list });
            await button.click();
            await page.keyboard.press('ArrowDown');
            // Past Download and Copy link, to Report
            await page.keyboard.press('Tab');
            await page.keyboard.press('Tab');
            await page.keyboard.press('Tab');
            await page.keyboard.press('Enter');
            const yes = page.getByRole('button', { name: en.tank.reportYes, exact: true });
            await page.keyboard.press('Enter');
            // Waiting for its answer, said so, and pressed again in vain
            await expect(yes).toHaveAttribute('aria-disabled', 'true');
            await expect(yes).toBeFocused();
            await page.keyboard.press('Escape');
            await page.keyboard.press('Escape');
            await expect(page.locator('.fish-list')).toBeHidden();
            held.resolve();
            await expect(page.locator('.intro-own')).toHaveText(en.tank.ownHidden);
            await button.click();
            await expect(page.getByRole('option')).toHaveCount(4);
            await expect(page.locator('.fish-list .report')).toBeHidden();
        });
    });

    for (const [width, height] of [
        [320, 568],
        [844, 390],
        [568, 320],
        [640, 360]
    ] as const)
        test(`on a short screen, ${width}×${height}, the question and its answers stay in the tank`, async ({
            page
        }) => {
            await page.setViewportSize({ width, height });
            const fish = ordinary(24);
            await answer(page, { fish }, fish[5]);
            await page.goto('/');
            await page.getByRole('button', { name: en.tank.list }).click();
            await page.getByRole('option').nth(1).click();
            await page.getByRole('button', { name: en.tank.report }).click();
            const answers = page.locator('.report-answers');
            await expect(answers).toBeVisible();
            const tank = await page.locator('.tank').boundingBox();
            const box = await answers.boundingBox();
            expect((box?.y ?? Infinity) + (box?.height ?? 0)).toBeLessThanOrEqual((tank?.y ?? 0) + (tank?.height ?? 0));
        });

    for (const size of [undefined, { width: 1280, height: 640 }, { width: 360, height: 640 }])
        test(`in French, ${size ? `${size.width}×${size.height}` : 'at the default size'}, a fish with three links: Report and its answers can be seen and pressed`, async ({
            page,
            browserName,
            isMobile
        }) => {
            if (size) await page.setViewportSize(size);
            const fish = named();
            const nemo = fish[0];
            if (nemo) nemo.links = { linkedin: 'nielsen-cb', github: 'Nexlein', site: 'https://nexlein.dev/projects' };
            await answer(page, { fish }, fish[2]);
            await page.goto('/fr/');
            await page.getByRole('button', { name: fr.tank.list }).click();
            await page.getByRole('option').nth(1).click();
            const links = page.locator('.fish-list-links .fish-link');
            await expect(links).toHaveCount(3);
            // A wheel over the rows goes on, past their end, to the links under them. Not on WebKit on a phone, which
            // has no wheel, nor in Chromium on a wide window, where a wheel sent to the rows stops at their end however
            // they are set (it goes on in a page made of the same boxes alone): the box's scrollbar is the way there
            await page.locator('.fish-list-body').scrollIntoViewIfNeeded();
            const wide = (page.viewportSize()?.width ?? 0) > 640;
            if (!(browserName === 'webkit' && isMobile) && !(browserName === 'chromium' && wide))
                await expect(async () => {
                    await wheelOver(page, page.locator('.fish-list-rows'));
                    await expect(links.last()).toBeInViewport({ ratio: 1, timeout: 500 });
                }).toPass();
            // The box they scroll in is no Tab stop (Firefox would make it one): from the links back to the row
            if (!isMobile) {
                await links.first().focus();
                await page.keyboard.press('Shift+Tab');
                await expect(page.getByRole('option').nth(1)).toBeFocused();
            }
            const report = page.getByRole('button', { name: fr.tank.report });
            await pressable(report);
            await report.click();
            for (const name of [fr.tank.reportYes, fr.tank.reportNo])
                await pressable(page.getByRole('button', { name, exact: true }));
            // The pane ends in the tank; what passes its room scrolls inside it, to where the focus goes
            const tank = await page.locator('.tank').boundingBox();
            const pane = await page.locator('.fish-list').boundingBox();
            expect((pane?.y ?? Infinity) + (pane?.height ?? 0)).toBeLessThanOrEqual(
                (tank?.y ?? 0) + (tank?.height ?? 0)
            );
            await links.last().focus();
            // Whole but for a fraction of a pixel: a box scrolls by whole pixels, and its edge may fall between two
            await expect(links.last()).toBeInViewport({ ratio: 0.98 });
        });
});

/** A mouse's wheel turned once, down, over this part. */
async function wheelOver(page: Page, part: Locator): Promise<void> {
    const box = await part.boundingBox();
    await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
    await page.mouse.wheel(0, 200);
}

/** In sight and not under anything else, the tank's clip or the page's footer: a click at its centre lands on it. */
async function pressable(button: Locator): Promise<void> {
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ ratio: 1 });
    const hit = await button.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        return !!top && element.contains(top);
    });
    expect(hit).toBe(true);
}
