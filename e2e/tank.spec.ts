// The tank (src/tank/), as the production build serves it: the decor moves, the light glints and follows the theme,
// the anemones let bubbles out; the fish from the API swim, the visitor's with its name; a fish looked at stops and
// shows its card; the list of fish reads each one aloud, looks at the one chosen and reports it; the page says where
// the visitor's own fish stands; the pause and reduced motion stop every frame; without JavaScript the decor still
// shows. The API is answered in each test (answers.ts): the preview's store is shared by every test. Every test also
// fails on a console error or a CSP violation (fixtures.ts).
import type { Locator, Page } from '@playwright/test';
import type { ApiError, FishList, Me, Report } from '../shared/api.ts';
import { NAME_MAX } from '../shared/name.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { DRIFT } from '../src/tank/parallax.ts';
import { NAME, OVERHANG } from '../src/tank/render.ts';
import { PHONE } from '../src/tank/screen.ts';
import type { Refusal } from './answers.ts';
import { answer, latest, named } from './answers.ts';
import { expect, test } from './fixtures.ts';

/** Takes every report (204), or refuses it so, and keeps the ids reported. */
async function answerReports(page: Page, refusal?: Refusal): Promise<string[]> {
    const ids: string[] = [];
    await page.route('**/api/report', (route) => {
        ids.push((route.request().postDataJSON() as Report).id);
        return route.fulfill(refusal ?? { status: 204 });
    });
    return ids;
}

/** The visitor's fish swims at first, then stands as `later` once asked again. */
async function standsLater(page: Page, later: 'hidden' | 'removed' | 'none') {
    const fish = named();
    const asked = { times: 0 };
    await page.route('**/api/fish', (route) => route.fulfill({ json: { fish } satisfies FishList }));
    await page.route('**/api/me', (route) => {
        asked.times += 1;
        const status = asked.times === 1 ? 'swimming' : later;
        return route.fulfill({
            json: (status === 'removed' || status === 'none' ? { status } : { status, fish: fish[2]! }) satisfies Me
        });
    });
    return asked;
}

/** How many fish a screen this wide shows (CAST_SIZE in src/tank/school.ts). */
const castSize = (page: Page) => ((page.viewportSize()?.width ?? 1280) <= 640 ? 10 : 24);

/** Where an element is drawn now: its transform. */
const transform = (locator: Locator) => locator.evaluate((element) => (element as HTMLElement).style.transform);

/** The middle of a fish, once the pointer can reach it there: a fish swimming behind the words cannot be looked at. A
 * slow fish on the far plane takes some seconds to swim out from behind them; a still one (reduced motion, the pause)
 * may never: reach it through its row in the list. */
async function reach(fish: Locator): Promise<{ x: number; y: number }> {
    let point: { x: number; y: number } | undefined;
    await expect
        .poll(
            async () => {
                point = await fish.evaluate((element) => {
                    const box = element.getBoundingClientRect();
                    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
                    return document.elementFromPoint(middle.x, middle.y)?.closest('.fish') === element
                        ? middle
                        : undefined;
                });
                return point !== undefined;
            },
            { timeout: 15_000 }
        )
        .toBe(true);
    return point ?? { x: 0, y: 0 };
}

/** The name under the visitor's fish at this size, as render.ts measures it: family (its quotes left out), weight, size
 * and letter spacing, as the page computes them. */
const nameFont = (size: number) => [
    NAME.family.replaceAll('"', ''),
    String(NAME.weight),
    `${size}px`,
    `${size * NAME.spacing}px`
];

/** Whether the card, while it shows, covers the words or the list of fish under them. */
const cardCoversList = (page: Page) =>
    page.evaluate(() => {
        const card = document.querySelector('.card');
        if (!card?.checkVisibility({ visibilityProperty: true })) return false;
        const { left, right, top, bottom } = card.getBoundingClientRect();
        return [...document.querySelectorAll('.intro-fish, .fish-list, .intro-title, .intro-text')].some((part) => {
            const box = part.getBoundingClientRect();
            return box.width > 0 && left < box.right && box.left < right && top < box.bottom && box.top < bottom;
        });
    });

/** The middle of the water on the way from `from` to `to`: the stretch with neither a fish nor the card under it. */
async function waterBetween(
    page: Page,
    from: { x: number; y: number },
    to: { x: number; y: number }
): Promise<{ x: number; y: number }> {
    const point = await page.evaluate(
        ([a, b]) => {
            const water = Array.from({ length: 99 }, (_, i) => (i + 1) / 100).filter((at) => {
                const under = document.elementFromPoint(a.x + (b.x - a.x) * at, a.y + (b.y - a.y) * at);
                return !under?.closest('.fish, .card');
            });
            const first = water.at(0);
            const last = water.at(-1);
            if (first === undefined || last === undefined) return undefined;
            const at = (first + last) / 2;
            return { x: a.x + (b.x - a.x) * at, y: a.y + (b.y - a.y) * at };
        },
        [from, to] as const
    );
    if (!point) throw new Error('no water between the fish and its card');
    return point;
}

/** Counts the animation frames the page asks for, from its first script on (the portfolio's pause test). */
async function countFrames(page: Page): Promise<() => Promise<number>> {
    await page.addInitScript(() => {
        const w = window as unknown as { frameCount: number };
        w.frameCount = 0;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) => (w.frameCount++, raf(callback));
    });
    return () => page.evaluate(() => (window as unknown as { frameCount: number }).frameCount);
}

/** The decor's Web Animations, by state. */
const animations = (page: Page) =>
    page.evaluate(() => {
        const all = document.getAnimations();
        return {
            all: all.length,
            running: all.filter((animation) => animation.playState === 'running').length,
            paused: all.filter((animation) => animation.playState === 'paused').length
        };
    });

/** The light's canvas: how many pixels it lit, and the colour of the most opaque one. */
const light = (page: Page) =>
    page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.tank-light')!;
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        let lit = 0;
        let top = 3;
        for (let i = 3; i < data.length; i += 4) {
            const alpha = data[i] ?? 0;
            if (alpha === 0) continue;
            lit++;
            if (alpha > (data[top] ?? 0)) top = i;
        }
        return { lit, colour: [...data.subarray(top - 3, top)] };
    });

test('the decor moves, the light glints and the anemones let bubbles out', async ({ page }) => {
    await page.goto('/');
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
    await expect(page.locator('.tank .snow').first()).toBeAttached();
});

test('the light takes the colour of the theme picked', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
    const midnight = (await light(page)).colour;
    await page.getByRole('button', { name: en.themes.daylight }).click();
    await expect
        .poll(async () => {
            const daylight = (await light(page)).colour;
            return daylight.reduce((sum, channel, i) => sum + Math.abs(channel - (midnight[i] ?? 0)), 0);
        })
        .toBeGreaterThan(60);
});

test('the planes drift against a mouse, the near ones most', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a mouse');
    await page.goto('/');
    const tank = await page.locator('.tank').boundingBox();
    if (!tank) throw new Error('no tank');
    // The mouse at the tank's right edge, low in the water: the planes ease left and up, 14 px by 8 at most for a
    // drift of 1 (docs/design.md, "The tank's look": far a quarter, middle half, floor 0.7, near 0.9, front 1.6)
    const toward = { x: ((tank.width - 2) / tank.width) * 2 - 1, y: 0.8 };
    await page.mouse.move(tank.x + tank.width - 2, tank.y + tank.height * 0.9);
    const moved = () =>
        page.evaluate(() =>
            ['far', 'mid', 'floor', 'near', 'front'].map((plane) => {
                const element = document.querySelector(`.plane-${plane}`);
                const { m41, m42 } = new DOMMatrix(element ? getComputedStyle(element).transform : 'none');
                return [m41, m42];
            })
        );
    // They ease there, ever closer: each within half a pixel, however slow the frames
    const settled = [0.25, 0.5, 0.7, 0.9, 1.6].map((drift) => [
        expect.closeTo(-14 * drift * toward.x, 0),
        expect.closeTo(-8 * drift * toward.y, 0)
    ]);
    await expect.poll(moved, { timeout: 10_000 }).toEqual(settled);
});

test('the styles hold what the code draws with: the planes and their overhang, a phone, the name under your fish', async ({
    page
}) => {
    const fish = latest(3);
    await answer(page, { fish }, fish[1]);
    await page.setViewportSize({ width: 641, height: 800 });
    await page.goto('/');
    await expect(page.locator('.fish-own')).toBeAttached();
    const styled = () =>
        page.evaluate((phone) => {
            const planes = [...document.querySelectorAll('.plane')];
            const name = document.querySelector('.fish-own');
            const font = name ? getComputedStyle(name) : undefined;
            return {
                phone: matchMedia(phone).matches,
                planes: planes.map((plane) => [...plane.classList].find((part) => part !== 'plane')),
                insets: planes.map((plane) => {
                    const { top, right, bottom, left } = getComputedStyle(plane);
                    return [top, right, bottom, left];
                }),
                name: [font?.fontFamily.replaceAll(/["']/g, ''), font?.fontWeight, font?.fontSize, font?.letterSpacing]
            };
        }, PHONE);
    const planes = Object.keys(DRIFT);
    expect(await styled()).toEqual({
        phone: false,
        planes,
        insets: planes.map(() => Array(4).fill(`-${OVERHANG}px`)),
        name: nameFont(NAME.size.wide)
    });
    // One pixel narrower: a phone for the code and for the styles alike
    await page.setViewportSize({ width: 640, height: 800 });
    expect(await styled()).toMatchObject({ phone: true, name: nameFont(NAME.size.phone) });
});

test('the pause holds every frame and the decor where they are, and lets them go again', async ({ page }) => {
    const frames = await countFrames(page);
    await page.goto('/');
    await expect.poll(frames).toBeGreaterThan(10);
    const pause = page.getByRole('button', { name: en.controls.pause });

    await pause.click();
    await expect.poll(async () => (await animations(page)).running).toBe(0);
    expect((await animations(page)).paused).toBeGreaterThan(0);
    // The frame already asked for may still run, then nothing more
    await page.waitForTimeout(200);
    const held = await frames();
    await page.waitForTimeout(500);
    expect(await frames()).toBe(held);

    await pause.click();
    await expect.poll(frames).toBeGreaterThan(held + 10);
    expect((await animations(page)).paused).toBe(0);
});

test.describe('the fish', () => {
    test("swim from the API's list, the visitor's with its name, and the tank says how many and who", async ({
        page
    }) => {
        const fish = latest(30);
        await answer(page, { fish }, fish[20]);
        await page.goto('/');
        const size = castSize(page);
        await expect(page.locator('.tank .fish')).toHaveCount(size);
        await expect(page.locator('.fish-own')).toHaveText('Fish 9');
        await expect(page.locator('.intro-count')).toHaveText(`${size} fish`);
        await expect(page.locator('.intro-described')).toHaveText(
            new RegExp(`^${size} fish swim in the tank, among them Fish 9, Fish 29 and Fish \\d+\\.$`)
        );
    });

    test("the visitor's longest name stays in the tank on a narrow phone, moved along by a side", async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        const fish = latest(5);
        await answer(page, { fish }, { ...fish[2]!, name: 'W'.repeat(NAME_MAX) });
        await page.goto('/');
        await expect(page.locator('.fish-own')).toHaveText('W'.repeat(NAME_MAX));
        // Frame by frame until the fish has swum by a side, so the name had to move: never out of the tank
        const seen = await page.evaluate(async () => {
            const tank = document.querySelector('.tank')!.getBoundingClientRect();
            const name = document.querySelector<HTMLElement>('.fish-own')!;
            const end = performance.now() + 15_000;
            let out = 0;
            let moved = false;
            while (performance.now() < end && !moved) {
                await new Promise(requestAnimationFrame);
                const box = name.getBoundingClientRect();
                out = Math.max(out, tank.left - box.left, box.right - tank.right);
                moved = !['', '0px'].includes(name.style.getPropertyValue('--name-shift'));
            }
            return { out, moved };
        });
        expect(seen.moved).toBe(true);
        expect(seen.out).toBeLessThanOrEqual(0);
    });

    test('in French, the words are French', async ({ page }) => {
        await answer(page, { fish: latest(2) });
        await page.goto('/fr/');
        await expect(page.locator('.intro-count')).toHaveText('2 poissons');
        await expect(page.locator('.intro-described')).toHaveText(
            "2 poissons nagent dans l'aquarium\u00a0: Fish 1 et Fish 0."
        );
    });

    test('move while the tank runs, and stand still under the pause', async ({ page }) => {
        await answer(page, { fish: latest(5) });
        await page.goto('/');
        const first = page.locator('.tank .fish').first();
        const before = await transform(first);
        await expect.poll(() => transform(first)).not.toBe(before);
        await page.getByRole('button', { name: en.controls.pause }).click();
        await page.waitForTimeout(200);
        const held = await transform(first);
        await page.waitForTimeout(500);
        expect(await transform(first)).toBe(held);
    });

    test('swim in the window when the styles come after the script, as WebKit may have them', async ({ page }) => {
        // Unstyled, the tank is pages tall: laid out then, it would keep the fish far below the window
        await page.route('**/assets/*.css', async (route) => {
            await new Promise((done) => setTimeout(done, 600));
            await route.continue();
        });
        await answer(page, { fish: latest(5) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(5);
        const height = page.viewportSize()?.height ?? 0;
        const tops = await page
            .locator('.tank .fish')
            .evaluateAll((fish) => fish.map((one) => one.getBoundingClientRect().top));
        expect(tops.filter((top) => top < 0 || top > height)).toEqual([]);
    });

    test('an empty tank says so', async ({ page }) => {
        await answer(page, { fish: [] });
        await page.goto('/');
        await expect(page.locator('.intro-count')).toHaveText(en.tank.empty);
        await expect(page.locator('.intro-described')).toHaveText(en.tank.empty);
        await expect(page.locator('.tank .fish')).toHaveCount(0);
        await expect(page.locator('.intro-list')).toBeHidden();
    });

    test.describe('when the list cannot be had', () => {
        // The browser logs the failed request itself
        test.use({ allowedErrors: [/503/] });

        test('the tank says so, in each language', async ({ page }) => {
            await answer(page, { status: 503 });
            await page.goto('/');
            await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
            // A status line: screen readers hear it
            await expect(page.locator('.intro-count')).toHaveRole('status');
            await page.goto('/fr/');
            await expect(page.locator('.intro-count')).toHaveText(fr.tank.error);
            await expect(page.locator('.tank .fish')).toHaveCount(0);
            await expect(page.locator('.intro-list')).toBeHidden();
        });

        test('the tank asks again a little later, and when the network comes back', async ({ page }) => {
            await page.clock.install();
            let asked = 0;
            let up = false;
            await page.route('**/api/fish', (route) => {
                asked += 1;
                return up
                    ? route.fulfill({ json: { fish: latest(3) } })
                    : route.fulfill({ status: 503, json: { error: 'unavailable' } });
            });
            await page.route('**/api/me', (route) => route.fulfill({ json: { status: 'none' } }));
            await page.goto('/');
            await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
            expect(asked).toBe(1);
            await page.clock.runFor(10_000);
            await expect.poll(() => asked).toBe(2);
            await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
            up = true;
            await page.evaluate(() => window.dispatchEvent(new Event('online')));
            await expect(page.locator('.tank .fish')).toHaveCount(3);
            await expect(page.locator('.intro-count')).toHaveText('3 fish');
        });

        test('the network back while the list is asked: asked again at once if that request fails', async ({
            page
        }) => {
            // Asked again at once: the next try is 10 s away, longer than this test waits
            let asked = 0;
            let fail: (() => void) | undefined;
            const late = new Promise<void>((done) => (fail = done));
            await page.route('**/api/fish', async (route) => {
                asked += 1;
                if (asked > 1) return route.fulfill({ json: { fish: latest(3) } satisfies FishList });
                await late;
                return route.fulfill({ status: 503, json: { error: 'unavailable' } satisfies ApiError });
            });
            await page.route('**/api/me', (route) => route.fulfill({ json: { status: 'none' } satisfies Me }));
            await page.goto('/');
            await expect.poll(() => asked).toBe(1);
            await page.evaluate(() => window.dispatchEvent(new Event('online')));
            fail?.();
            await expect(page.locator('.tank .fish')).toHaveCount(3);
            expect(asked).toBe(2);
        });
    });
});

test.describe("a fish's card", () => {
    // The day the card counts to, in one time zone: its date and days in the tank are the visitor's own. Only Date is
    // fixed: the frames go on
    test.use({ timezoneId: 'Europe/Paris' });
    test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-09T12:00:00+01:00')));

    test('a mouse over a fish holds it and shows its card; off it, the fish swims on and the card goes', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a mouse');
        const only = latest(1);
        await answer(page, { fish: only }, only[0]);
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        await expect(card).toHaveAttribute('aria-hidden', 'true');
        await expect(card.locator('.card-name')).toHaveText('Fish 0');
        await expect(card.locator('.card-number')).toHaveText('#0');
        await expect(card.locator('.card-meta > span')).toHaveText(['2026-12-06', '3 d']);
        await expect(card.locator('.mark')).toHaveText([en.tank.yours, en.tank.newest]);
        // Clear of the words, the list closed
        expect(await cardCoversList(page)).toBe(false);
        await expect(fish).toHaveClass(/fish-held/);
        const held = await transform(fish);
        await page.waitForTimeout(500);
        expect(await transform(fish)).toBe(held);
        await page.mouse.move(x < 640 ? x + 400 : x - 400, y);
        await expect(card).toBeHidden();
        await expect(fish).not.toHaveClass(/fish-held/);
        await expect.poll(() => transform(fish)).not.toBe(held);
    });

    test('the card waits for a mouse crossing to it and stays under it; Escape puts it away, the mouse left there', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a mouse');
        await answer(page, { fish: latest(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        // Across the water to the card, then resting on it (WCAG 1.4.13: hoverable). The page's clock stops first, so
        // nothing drifts, and only the time run here counts, however slowly a busy machine moves the mouse
        await page.clock.pauseAt(new Date('2026-12-09T12:00:01+01:00'));
        const box = await card.boundingBox();
        if (!box) throw new Error('no card');
        const onCard = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        const water = await waterBetween(page, { x, y }, onCard);
        await page.mouse.move(water.x, water.y);
        await page.clock.runFor(200);
        await page.mouse.move(onCard.x, onCard.y);
        await page.clock.runFor(600);
        await expect(card).toBeVisible();
        await expect(fish).toHaveClass(/fish-held/);
        await page.clock.resume();
        // Dismissible: Escape, the mouse where it was
        await page.keyboard.press('Escape');
        await expect(card).toBeHidden();
        await expect(fish).not.toHaveClass(/fish-held/);
        await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2);
        await page.waitForTimeout(400);
        await expect(card).toBeHidden();
        // Once the mouse has left it, the fish shows its card again
        const again = await reach(fish);
        await page.mouse.move(again.x, again.y);
        await expect(card).toBeVisible();
    });

    test('off its fish, the card goes a moment later however much the mouse moves on', async ({ page, isMobile }) => {
        test.skip(isMobile, 'a mouse');
        await answer(page, { fish: latest(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.mouse.move(x, y);
        await expect(card).toBeVisible();
        // Back and forth over the words, a new part under the mouse every 0.1 s: the 0.3 s count from leaving the fish
        const parts = [
            await page.locator('.intro-title').boundingBox(),
            await page.locator('.intro-text').boundingBox()
        ];
        const visible: boolean[] = [];
        for (let i = 0; i < 10; i++) {
            const part = parts[i % 2];
            if (!part) throw new Error('no words');
            await page.mouse.move(part.x + 8, part.y + part.height / 2);
            await page.waitForTimeout(100);
            visible.push(await card.isVisible());
        }
        expect(visible.slice(-4)).toEqual([false, false, false, false]);
        await expect(fish).not.toHaveClass(/fish-held/);
    });

    test("only the newest and the visitor's own fish are marked; in French, the card is French", async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a mouse');
        const two = latest(2);
        await answer(page, { fish: two }, two[1]);
        await page.goto('/fr/');
        const card = page.locator('.card');
        // Each fish through its row in the list, which a mouse always reaches: a fish may swim behind the words
        await page.getByRole('button', { name: fr.tank.list }).click();
        const marks: Record<string, string[]> = {};
        for (const row of await page.getByRole('option').all()) {
            await row.hover();
            const name = (await row.locator('.fish-row-name').textContent()) ?? '';
            await expect(card.locator('.card-name')).toHaveText(name);
            await expect(card).toBeVisible();
            await expect(card.locator('.card-number')).toHaveText(name.replace('Fish ', 'n°\u00a0'));
            await expect(card.locator('.card-meta > span')).toHaveText(['2026-12-06', '3 j']);
            marks[name] = await card.locator('.mark').allTextContents();
        }
        expect(marks).toEqual({ 'Fish 1': [fr.tank.newest], 'Fish 0': [fr.tank.yours] });
    });

    test('a finger holds a fish with a tap, and lets go with another, on it or on the water', async ({
        page,
        isMobile
    }) => {
        test.skip(!isMobile, 'a touch screen');
        await answer(page, { fish: latest(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        const card = page.locator('.card');
        await expect(fish).toHaveCount(1);
        const { x, y } = await reach(fish);
        await page.touchscreen.tap(x, y);
        await expect(card).toBeVisible();
        await expect(card.locator('.mark')).toHaveText([en.tank.newest]);
        const held = await reach(fish);
        await page.touchscreen.tap(held.x, held.y);
        await expect(card).toBeHidden();
        // A fish is a thin line to a finger: a tap just under it takes it too
        const below = await fish
            .locator('span')
            .first()
            .evaluate((line) => line.getBoundingClientRect().bottom);
        await page.touchscreen.tap(held.x, below + 16);
        await expect(card).toBeVisible();
        // A tap on the card keeps it: it takes its own presses
        const pane = await card.boundingBox();
        if (!pane) throw new Error('no card');
        await page.touchscreen.tap(pane.x + pane.width / 2, pane.y + pane.height / 2);
        await page.waitForTimeout(300);
        await expect(card).toBeVisible();
        await expect(fish).toHaveClass(/fish-held/);
        // The water, well away from the fish: the other half of the tank
        await page.touchscreen.tap(held.x, held.y < 450 ? held.y + 250 : held.y - 250);
        await expect(card).toBeHidden();
        await expect(fish).not.toHaveClass(/fish-held/);
    });

    test('a finger that swipes from a fish holds none: the page scrolls, or it lifts away', async ({
        page,
        isMobile
    }) => {
        test.skip(!isMobile, 'a touch screen');
        await answer(page, { fish: latest(1) });
        await page.goto('/');
        const fish = page.locator('.tank .fish');
        await expect(fish).toHaveCount(1);
        const at = await reach(fish);
        // As a browser sends them: a swipe the page scrolls with ends in pointercancel; one it does not, in a lift far
        // from where the finger went down
        const swipe = async (end: 'pointercancel' | 'pointerup', moved: number) => {
            await fish.evaluate(
                (element, { x, y, last, by }) => {
                    const send = (type: string, dx: number) =>
                        element.dispatchEvent(
                            new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x + dx, clientY: y })
                        );
                    send('pointerdown', 0);
                    send(last, by);
                },
                { ...at, last: end, by: moved }
            );
            await page.waitForTimeout(300);
            await expect(page.locator('.card'), end).toBeHidden();
            await expect(fish, end).not.toHaveClass(/fish-held/);
        };
        await swipe('pointercancel', 0);
        await swipe('pointerup', 120);
    });
});

test.describe('the list of fish', () => {
    // Its days are counted in one time zone, to a fixed day; only Date is fixed: the frames go on
    test.use({ timezoneId: 'Europe/Paris' });
    test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-09T12:00:00+01:00')));

    test('the keyboard opens it and moves through it, each fish read aloud, held and shown; Escape closes it', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await button.focus();
        await page.keyboard.press('Enter');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        const options = page.getByRole('listbox', { name: en.tank.list }).getByRole('option');
        // The visitor's fish first, then the newest first
        const spoken = [
            'Bubbles, #1, 6 December 2026, 3 days in the tank, Your fish',
            'Nemo, #3, 6 December 2026, 3 days in the tank, Newest',
            'Ada, #2, 6 December 2026, 3 days in the tank',
            'Dory, #0, 6 December 2026, 3 days in the tank'
        ];
        await expect(options).toHaveCount(4);
        for (const [at, name] of spoken.entries()) await expect(options.nth(at)).toHaveAccessibleName(name);
        // Each row shows the words it is read with
        await expect(options.nth(0).locator('.fish-row-name, .fish-row-number, .fish-row-meta > span')).toHaveText([
            'Bubbles',
            '#1',
            '6 December 2026',
            '3 days in the tank',
            'Your fish'
        ]);
        const card = page.locator('.card');
        const chosen = async (at: number, name: string) => {
            await expect(options.nth(at)).toBeFocused();
            await expect(options.nth(at)).toHaveAttribute('aria-selected', 'true');
            await expect(page.locator('[aria-selected="true"]')).toHaveCount(1);
            await expect(page.locator('.tank .fish-held')).toHaveCount(1);
            await expect(card.locator('.card-name')).toHaveText(name);
            await expect(card).toBeVisible();
            expect(await cardCoversList(page)).toBe(false);
        };
        await chosen(0, 'Bubbles');
        await expect(page.locator('.fish-held .fish-own')).toHaveText('Bubbles');
        await page.keyboard.press('ArrowDown');
        await chosen(1, 'Nemo');
        await page.keyboard.press('End');
        await chosen(3, 'Dory');
        await page.keyboard.press('ArrowDown');
        await chosen(3, 'Dory');
        await page.keyboard.press('Home');
        await chosen(0, 'Bubbles');
        // One stop for Tab: out of the list from any row, and back into the row chosen
        await page.keyboard.press('Tab');
        await expect(page.locator('.fish-row:focus')).toHaveCount(0);
        await page.keyboard.press('Shift+Tab');
        await chosen(0, 'Bubbles');
        // A name's first letters
        await page.keyboard.press('a');
        await chosen(2, 'Ada');
        // Letters typed less than 0.7 s apart make one search (src/tank/list.ts): a new one, then two together
        await page.waitForTimeout(800);
        await page.keyboard.type('ne');
        await chosen(1, 'Nemo');
        await page.keyboard.press('Escape');
        await expect(button).toBeFocused();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(options).toHaveCount(0);
        await expect(card).toBeHidden();
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        // From its button too
        await page.keyboard.press('Enter');
        await expect(options).toHaveCount(4);
        await page.keyboard.press('Shift+Tab');
        await expect(button).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
    });

    test('a mouse over a row looks at its fish, and back at the one chosen off the list; a click chooses', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a mouse');
        const fish = named();
        await answer(page, { fish });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.tank.list });
        await button.click();
        const options = page.getByRole('option');
        const name = page.locator('.card .card-name');
        await expect(name).toHaveText('Nemo');
        await options.nth(2).hover();
        await expect(name).toHaveText('Bubbles');
        await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
        await page.mouse.move(1, (page.viewportSize()?.height ?? 720) - 1);
        await expect(name).toHaveText('Nemo');
        await options.nth(3).click();
        await expect(options.nth(3)).toHaveAttribute('aria-selected', 'true');
        await expect(name).toHaveText('Dory');
        await button.click();
        await expect(page.locator('.card')).toBeHidden();
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        // Escape closes it with the focus anywhere: here the water clicked, the focus left on the page
        await button.click();
        await expect(name).toHaveText('Nemo');
        await page.mouse.click(1, (page.viewportSize()?.height ?? 720) - 1);
        await expect(options.first()).not.toBeFocused();
        // A card the mouse brought goes first, back to the fish chosen; the list on the next Escape
        await options.nth(2).hover();
        await expect(name).toHaveText('Bubbles');
        await page.keyboard.press('Escape');
        await expect(name).toHaveText('Nemo');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('.card')).toBeHidden();
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
        // The same with the focus in the list: the card first, then the list, the focus back on its button. Another
        // row: Bubbles keeps away from the mouse until it has left it a moment
        await button.click();
        await expect(options.first()).toBeFocused();
        await options.nth(3).hover();
        await expect(name).toHaveText('Dory');
        await page.keyboard.press('Escape');
        await expect(name).toHaveText('Nemo');
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(button).toBeFocused();
    });

    test('a finger opens it and chooses with a tap; in French, it reads French; its fish is held, no card on it', async ({
        page,
        isMobile
    }) => {
        test.skip(!isMobile, 'a touch screen');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        await page.goto('/fr/');
        const button = page.getByRole('button', { name: fr.tank.list });
        await button.tap();
        const options = page.getByRole('listbox', { name: fr.tank.list }).getByRole('option');
        await expect(options.nth(0)).toHaveAccessibleName(
            "Bubbles, n°\u00a01, 6 décembre 2026, 3 jours dans l'aquarium, Votre poisson"
        );
        await expect(options.nth(0).locator('.fish-row-name, .fish-row-number, .fish-row-meta > span')).toHaveText([
            'Bubbles',
            'n°\u00a01',
            '6 décembre 2026',
            "3 jours dans l'aquarium",
            'Votre poisson'
        ]);
        await options.nth(1).tap();
        await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('.tank .fish-held')).toHaveCount(1);
        expect(await cardCoversList(page)).toBe(false);
        await button.tap();
        await expect(options).toHaveCount(0);
        await expect(page.locator('.tank .fish-held')).toHaveCount(0);
    });
});

test.describe('reporting a fish', () => {
    test('an answer that comes once the focus has left the list leaves the focus where it went', async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a keyboard');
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
        await expect(page.getByRole('status').filter({ hasText: 'Nemo is reported. Thank you.' })).toBeVisible();
        await expect(button).toBeFocused();
    });

    test("the keyboard reports the fish chosen, once asked again; never the visitor's own; Escape drops the question", async ({
        page,
        isMobile
    }) => {
        test.skip(isMobile, 'a keyboard');
        const fish = named();
        await answer(page, { fish }, fish[2]);
        const ids = await answerReports(page);
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        const options = page.getByRole('option');
        const report = page.getByRole('button', { name: en.tank.report });
        const ask = page.getByRole('group', { name: 'Report Nemo? It will be checked.' });
        // Bubbles, the visitor's own, comes first: it cannot be reported
        await expect(options.nth(0)).toBeFocused();
        await expect(report).toBeDisabled();
        // Off, it keeps its place in the Tab order, and Enter asks nothing
        await page.keyboard.press('Tab');
        await expect(report).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(ask).toBeHidden();
        await page.keyboard.press('Shift+Tab');
        await expect(options.nth(0)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(report).toBeEnabled();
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
        await expect(page.getByRole('status').filter({ hasText: 'Nemo is reported. Thank you.' })).toBeVisible();
        expect(ids).toEqual([fish[0]?.id]);
        await expect(options.nth(1)).toBeFocused();
        await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(options.nth(1)).toHaveAccessibleName(/^Nemo, #3, .*, Newest, Reported$/);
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
        test.use({ allowedErrors: [/429|404|500/] });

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
    });

    test("there is no report without a fish of one's own that swims", async ({ page }) => {
        await answer(page, { fish: named() });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('option')).toHaveCount(4);
        await expect(page.locator('.fish-list-foot')).toBeHidden();
        await expect(page.locator('.intro-own')).toBeHidden();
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
        await expect(page.getByRole('option').nth(0)).toHaveAccessibleName(/^Bubbles, .*, Your fish, Hidden$/);
        await expect(page.locator('.card .mark-quiet')).toHaveText(en.tank.hidden);
        await expect(page.locator('.fish-list-foot')).toBeHidden();
    });

    test("the visitor's fish removed is said so, in French, and swims no more", async ({ page }) => {
        await answer(page, { fish: latest(3) }, undefined, 'removed');
        await page.goto('/fr/');
        await expect(page.locator('.intro-own')).toHaveText(fr.tank.ownRemoved);
        await expect(page.locator('.tank .fish')).toHaveCount(3);
        await expect(page.locator('.tank .fish-own')).toHaveCount(0);
        await page.getByRole('button', { name: fr.tank.list }).click();
        await expect(page.locator('.fish-list-foot')).toBeHidden();
    });

    test.describe("when the visitor's fish is hidden or removed during the visit", () => {
        test.use({ allowedErrors: [/403/] });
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
            await expect(page.locator('.fish-list-foot')).toBeHidden();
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

        test('a report refused when the API no longer knows it says it failed, and the list may try again', async ({
            page
        }) => {
            const asked = await standsLater(page, 'none');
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

        test('a list closed while the report is out reports no more once opened again', async ({ page, isMobile }) => {
            test.skip(isMobile, 'a keyboard');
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
            await expect(page.locator('.fish-list-foot')).toBeHidden();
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
            const fish = latest(24);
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
});

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('nothing moves: no frame, no animation, no bubble; the light and the fish are drawn once, still', async ({
        page
    }) => {
        const frames = await countFrames(page);
        await answer(page, { fish: latest(5) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(5);
        await expect(page.locator('.tank .fish').first()).toHaveCSS('transform', /matrix/);
        await expect.poll(async () => (await light(page)).lit).toBeGreaterThan(0);
        await page.waitForTimeout(500);
        expect(await frames()).toBe(0);
        expect((await animations(page)).all).toBe(0);
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    });

    test('a fish still shows its card, at once and without turning', async ({ page, isMobile }) => {
        test.skip(isMobile, 'a mouse');
        await answer(page, { fish: latest(2) });
        await page.goto('/');
        // Through its row in the list, which a mouse always reaches: drawn once where a random seed puts it, a still
        // fish behind the words would stay out of reach. The list shows the newest's card; the mouse turns to the other
        await page.getByRole('button', { name: en.tank.list }).click();
        const row = page.getByRole('option').nth(1);
        await row.hover();
        // A step inside the row, clear of its rounded corners: a move that would turn the card if motion were allowed
        await row.hover({ position: { x: 40, y: 30 } });
        await expect(page.locator('.card .card-name')).toHaveText('Fish 0');
        const pane = page.locator('.card-pane');
        await expect(pane).toBeVisible();
        await expect(pane).toHaveCSS('transition-duration', '0s');
        await expect(pane).toHaveCSS('transform', 'none');
    });

    test('the list of fish opens at once', async ({ page }) => {
        await answer(page, { fish: latest(3) });
        await page.goto('/');
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.locator('.fish-list')).toBeVisible();
        await expect(page.locator('.fish-list')).toHaveCSS('transition-duration', '0s');
    });
});

test('reduced motion turned on mid-visit stops the decor and takes the bubbles away', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
    expect((await animations(page)).all).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await animations(page)).running).toBeGreaterThan(0);
    await expect(page.locator('.tank .bubble').first()).toBeAttached({ timeout: 10_000 });
});

test('a card the mouse turned stands straight once reduced motion comes on', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a mouse');
    await answer(page, { fish: latest(2) });
    await page.goto('/');
    // Through its row in the list, as in the test with reduced motion from the start; the mouse inside it turns the card
    await page.getByRole('button', { name: en.tank.list }).click();
    const row = page.getByRole('option').nth(1);
    await row.hover();
    await row.hover({ position: { x: 40, y: 30 } });
    const pane = page.locator('.card-pane');
    await expect(pane).toHaveCSS('transform', /^matrix3d/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(pane).toHaveCSS('transform', 'none');
});

test('the words keep under the bar, however tall larger text makes it', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    // A visitor's larger text: twice the root size, then a resize, which lays the tank out again
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'));
    await page.setViewportSize({ width: 376, height: 812 });
    const bar = page.locator('.bar');
    await expect
        .poll(async () => {
            const under = await bar.boundingBox();
            const title = await page.locator('.intro-title').boundingBox();
            return (title?.y ?? 0) - ((under?.y ?? 0) + (under?.height ?? Infinity));
        })
        .toBeGreaterThanOrEqual(0);
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the decor shows, still', async ({ page }) => {
        await page.goto('/');
        for (const part of ['.tank-wave', '.dunes', '.rock-left', '.anemone-1', '.kelp-1', '.ray'])
            await expect(page.locator(part).first(), part).toBeVisible();
        await expect(page.locator('.tank .bubble, .tank .snow')).toHaveCount(0);
        await expect(page.locator('.intro-list')).toBeHidden();
    });
});
