// The fish in the tank (src/tank/), as the production build serves it: the fish from the API swim, the visitor's with
// its name, the tank says how many and who, and says so when it is empty or the list cannot be had.
import type { ApiError, FishList, Me } from '../shared/api.ts';
import { NAME_MAX } from '../shared/name.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { vividChroma } from '../src/tank/colours/chroma.ts';
import { FONT_WAIT } from '../src/tank/screen/font.ts';
import { CAST_SIZE } from '../src/tank/world/school/school.ts';
import { PHONE } from '../src/tank/world/screen-kind.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import {
    QUIET,
    bootPaused,
    castSize,
    countFrames,
    nextFrames,
    openMaker,
    reachedMiddle,
    simWait,
    transform
} from './tank.ts';

/** The seed that boots thirty fish with their far ones in sight, uncovered, at the pause below. */
const FAR_IN_SIGHT = 5;

test("the fish swim without the page's font when it never comes", async ({ page }) => {
    await page.route('**/*.woff2', () => new Promise(() => {}));
    await answer(page, { fish: ordinary(3) });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('.tank .fish')).toHaveCount(3, { timeout: FONT_WAIT + 5_000 });
    await expect(page.locator('.plane-floor .seabed')).toHaveCount(1);
});

test('the seabed is drawn again once its font comes late, though another file never comes', async ({ page }) => {
    const late = Promise.withResolvers<void>();
    await page.route('**/*.woff2', () => new Promise(() => {}));
    await page.route('**/ibm-plex-mono-*.woff2', async (route) => {
        await late.promise;
        await route.continue();
    });
    await answer(page, { fish: ordinary(3) });
    // A phone's words are as wide as it, whatever their font: they never lay the tank out again by themselves
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'commit' });
    // Drawn in the fallback's columns, more than once as the page settles: marked once it stays
    const seabed = page.locator('.plane-floor .seabed');
    const marked = page.locator('.plane-floor .seabed[data-first]');
    await expect(seabed).toHaveCount(1, { timeout: FONT_WAIT + 5_000 });
    await expect(async () => {
        await seabed.evaluate((layer) => layer.setAttribute('data-first', ''));
        await page.waitForTimeout(QUIET);
        await expect(marked).toHaveCount(1, { timeout: 1 });
    }).toPass();
    late.resolve();
    await expect(marked).toHaveCount(0);
    await expect(seabed).toHaveCount(1);
});

test.describe('the fish', () => {
    test("swim from the API's list, the visitor's with its name, and the tank says how many and who", async ({
        page
    }) => {
        const fish = ordinary(30);
        await answer(page, { fish }, fish[20]);
        await page.goto('/');
        const size = await castSize(page);
        await expect(page.locator('.tank .fish')).toHaveCount(size);
        await expect(page.locator('.fish-own')).toHaveText('Fish 10');
        await expect(page.locator('.intro-count')).toHaveText(`${size} fish`);
        await expect(page.locator('.intro-described')).toHaveText(
            new RegExp(`^${size} fish swim in the tank, including Fish 10, Fish 30 and Fish \\d+\\.$`)
        );
    });

    test("the visitor's longest name stays in the tank on a narrow phone, moved along by a side", async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        const fish = ordinary(5);
        await answer(page, { fish }, { ...fish[2]!, name: 'W'.repeat(NAME_MAX) });
        await page.goto('/');
        await expect(page.locator('.fish-own')).toHaveText('W'.repeat(NAME_MAX));
        // Frame by frame until the fish has swum by a side, so the name had to move: never out of the tank
        const seen = await page.evaluate(async (limit) => {
            const tank = document.querySelector('.tank')!.getBoundingClientRect();
            const name = document.querySelector<HTMLElement>('.fish-own')!;
            const end = performance.now() + limit;
            let out = 0;
            let moved = false;
            while (performance.now() < end && !moved) {
                await new Promise(requestAnimationFrame);
                const box = name.getBoundingClientRect();
                out = Math.max(out, tank.left - box.left, box.right - tank.right);
                moved = !['', '0px'].includes(name.style.getPropertyValue('--name-shift'));
            }
            return { out, moved };
        }, simWait(4).timeout);
        expect(seen.moved).toBe(true);
        expect(seen.out).toBeLessThanOrEqual(0);
    });

    test('keep clear of the bar, however tall larger text makes it', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 812 });
        await answer(page, { fish: ordinary(CAST_SIZE.phone) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(CAST_SIZE.phone);
        // A visitor's larger text: twice the root size, the bar on two rows, then a resize, which lays the tank out
        // again
        await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'));
        await page.setViewportSize({ width: 376, height: 812 });
        // How far the highest fish is under the bar's lowest control
        const clear = () =>
            page.evaluate(() => {
                const controls = [...document.querySelectorAll('.bar-controls > *')];
                const fish = [...document.querySelectorAll('.tank .fish')];
                return (
                    Math.min(...fish.map((one) => one.getBoundingClientRect().top)) -
                    Math.max(...controls.map((control) => control.getBoundingClientRect().bottom))
                );
            });
        await expect.poll(clear).toBeGreaterThanOrEqual(0);
        // Not for one frame only: the bobbing fish stay under it
        await page.waitForTimeout(2 * QUIET);
        expect(await clear()).toBeGreaterThanOrEqual(0);
    });

    test("a phone on its side keeps a phone's few fish and draws the light at one pixel per CSS pixel, turned round too", async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a finger, as on a phone');
        const portrait = page.viewportSize()!;
        await page.setViewportSize({ width: portrait.height, height: portrait.width });
        await answer(page, { fish: ordinary(30) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(CAST_SIZE.phone);
        // Wide to the styles, on a sharp screen: the light could have drawn at 2 pixels per CSS pixel
        const [phone, density] = await page.evaluate((query) => [matchMedia(query).matches, devicePixelRatio], PHONE);
        expect(phone).toBe(false);
        expect(density).toBeGreaterThanOrEqual(2);
        // The light's canvas laid out to the tank, one pixel per CSS pixel, either way up
        const scale = () =>
            page.evaluate(() => {
                const tank = document.querySelector('.tank')!;
                const light = document.querySelector<HTMLCanvasElement>('.tank-light')!;
                return [light.width / tank.clientWidth, light.height / tank.clientHeight];
            });
        await expect.poll(scale).toEqual([1, 1]);
        await page.setViewportSize(portrait);
        await expect.poll(scale).toEqual([1, 1]);
        await expect(page.locator('.tank .fish')).toHaveCount(CAST_SIZE.phone);
    });

    test('in French, the words are French', async ({ page }) => {
        await answer(page, { fish: ordinary(2) });
        await page.goto('/fr/');
        await expect(page.locator('.intro-count')).toHaveText('2 poissons');
        await expect(page.locator('.intro-described')).toHaveText(
            "2 poissons nagent dans l'aquarium\u00a0: Fish 2 et Fish 1."
        );
    });

    test('move while the tank runs, and stand still under the pause', async ({ page }) => {
        const frames = await countFrames(page);
        await answer(page, { fish: ordinary(5) });
        await page.goto('/');
        const first = page.locator('.tank .fish').first();
        const before = await transform(first);
        await expect.poll(() => transform(first)).not.toBe(before);
        await page.getByRole('button', { name: en.controls.pause }).click();
        // The frame already asked for may still run, then no frame is drawn
        await nextFrames(page);
        const held = await frames();
        await page.waitForTimeout(QUIET);
        expect(await frames()).toBe(held);
    });

    test('swim in the window, in their colours, when the styles come after the script, as WebKit may have them', async ({
        page
    }) => {
        // Unstyled, the tank is pages tall: laid out then, it would keep the fish far below the window
        await page.route('**/assets/*.css', async (route) => {
            await new Promise((done) => setTimeout(done, 600));
            await route.continue();
        });
        await answer(page, { fish: ordinary(5) });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(5);
        const height = page.viewportSize()?.height ?? 0;
        const tops = await page
            .locator('.tank .fish')
            .evaluateAll((fish) => fish.map((one) => one.getBoundingClientRect().top));
        expect(tops.filter((top) => top < 0 || top > height)).toEqual([]);
        // The hues read the theme from the stylesheet: none is left grey. Found and read in one go (evaluateAll takes
        // two): a fish that turns in between takes new parts, and those it had, out of the page, have no colour
        const chromas = await page.evaluate(() =>
            Array.from(document.querySelectorAll('.plane .fish-part[data-hue]'), (part) =>
                Number(getComputedStyle(part).getPropertyValue('--chroma'))
            )
        );
        expect(chromas.length).toBeGreaterThan(0);
        expect(chromas.filter((chroma) => !(chroma > 0))).toEqual([]);
    });

    test('take each hue as vivid as sRGB holds it, in the theme shown, and again once it changes', async ({ page }) => {
        const fish = ordinary(30);
        await answer(page, { fish });
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto('/');
        await expect(page.locator('.plane .fish-part[data-hue]').first()).toBeAttached();
        // The chroma a part takes, and the one this code gives its hue at the theme's lightness and most: read in one
        // go, as a fish that turns writes its parts again
        const takes = () =>
            page.evaluate(() => {
                const part = document.querySelector('.plane .fish-part[data-hue]') as Element;
                const tokens = getComputedStyle(document.documentElement);
                return {
                    chroma: Number(getComputedStyle(part).getPropertyValue('--chroma')),
                    hue: Number(part.getAttribute('data-hue')),
                    lightness: Number(tokens.getPropertyValue('--fish-l')),
                    most: Number(tokens.getPropertyValue('--fish-vivid'))
                };
            });
        // No theme chosen, the system's setting, as it changes; then each theme the bar offers. Each step waits for
        // its theme's lightness (src/styles/tokens.css): a media change reaches the page a moment later
        const changes: [string, number, () => Promise<unknown>][] = [
            ['dark system', 0.74, async () => {}],
            ['light system', 0.48, () => page.emulateMedia({ colorScheme: 'light' })],
            ['midnight', 0.74, () => page.locator("[data-theme-id='midnight']").click()],
            ['daylight', 0.48, () => page.locator("[data-theme-id='daylight']").click()]
        ];
        for (const [shown, lightness, change] of changes) {
            await change();
            await expect.poll(async () => (await takes()).lightness, shown).toBe(lightness);
            const { chroma, hue, most } = await takes();
            expect(chroma, shown).toBeGreaterThan(0);
            expect(chroma, shown).toBe(vividChroma(lightness, most, hue));
        }
    });

    test('stand at their depth: a shadow under the near and middle ones in Daylight only, the far ones out of focus but the one held', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse holds a far fish');
        // Booted the same on every run, and held still below at the same moment: the far fish where nothing covers them
        await bootPaused(page, FAR_IN_SIGHT);
        await answer(page, { fish: ordinary(30) });
        await page.goto('/');
        await expect(page.locator('.plane-far .fish')).not.toHaveCount(0);
        await page.clock.runFor(3000);
        const style = (selector: string, property: string) =>
            page
                .locator(selector)
                .first()
                .evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
        // A shadow's colour comes first in its computed value: none shows on dark water
        await page.locator("[data-theme-id='midnight']").click();
        expect(await style('.plane-near .fish-line', 'text-shadow')).toMatch(/^rgba\(0, 0, 0, 0\) 0px \d/);
        await page.locator("[data-theme-id='daylight']").click();
        for (const plane of ['near', 'mid'])
            expect(await style(`.plane-${plane} .fish-line`, 'text-shadow'), plane).toMatch(
                /^(rgba?|oklab|color)\((?!0, 0, 0, 0\))/
            );
        expect(await style('.plane-far .fish-line', 'text-shadow')).toBe('none');
        expect(await style('.plane-far .fish-line', 'filter')).toBe('blur(0.9px)');
        // Held still, the mouse holds a far fish where nothing covers it: that one is sharp
        await page.getByRole('button', { name: en.controls.pause }).click();
        await page.clock.resume();
        const far = page.locator('.plane-far .fish');
        let held = false;
        for (let at = 0; at < (await far.count()) && !held; at += 1) {
            const middle = await far.nth(at).evaluate(reachedMiddle);
            if (!middle) continue;
            await page.mouse.move(middle.x, middle.y);
            await expect(far.nth(at)).toHaveClass(/fish-held/);
            expect(
                await far
                    .nth(at)
                    .locator('.fish-line')
                    .evaluate((line) => getComputedStyle(line).filter)
            ).toBe('none');
            held = true;
        }
        expect(held, 'a far fish the mouse can reach').toBe(true);
        // Forced colours: every fish sharp, and none casts a shadow; a speck out of focus, all shadow, goes with it
        await page.mouse.move(0, 0);
        expect(await style('.plane-front .snow', 'visibility')).toBe('visible');
        await page.emulateMedia({ forcedColors: 'active' });
        expect(await style('.plane-front .snow', 'visibility')).toBe('hidden');
        expect(await style('.plane-far .fish-line', 'filter')).toBe('none');
        expect(await style('.plane-near .fish-line', 'text-shadow')).toBe('none');
    });

    test('swim with a wave through the body, far ones whole; straight under the pause and reduced motion', async ({
        page
    }) => {
        await answer(page, { fish: ordinary(30) });
        await page.goto('/');
        // A phone's few fish may leave a plane empty: the far ones are checked if any swim, the one followed is near
        // or in the middle
        await expect(page.locator('.plane-near .fish, .plane-mid .fish')).not.toHaveCount(0);
        // Each character of a near or middle fish rises and falls, from one frame to the next; a far fish's line is
        // whole, but while it turns round
        const bends = () =>
            page.evaluate(() =>
                [...document.querySelectorAll('.plane-near .fish-glyph, .plane-mid .fish-glyph')].map(
                    (glyph) => getComputedStyle(glyph).translate
                )
            );
        // What leans or tilts: a character's rotation, a fish line's rotation
        const leans = () =>
            page.evaluate(() => [
                ...[...document.querySelectorAll('.tank .fish-glyph')]
                    .map((glyph) => getComputedStyle(glyph).rotate)
                    .filter((rotate) => rotate !== 'none'),
                ...[...document.querySelectorAll<HTMLElement>('.tank .fish')]
                    .map((fish) => fish.style.transform)
                    .filter((moved) => moved.includes('rotate('))
            ]);
        await expect(page.locator('.plane-far .fish:not(.fish-turning) .fish-glyph')).toHaveCount(0);
        const all = await bends();
        expect(all.length).toBeGreaterThan(0);
        expect(all.filter((bend) => bend !== 'none').length).toBeGreaterThan(all.length / 2);
        // One fish followed, whatever the others do: its characters move
        const one = await page.locator('.plane-near .fish, .plane-mid .fish').first().elementHandle();
        const itsBends = () =>
            one.evaluate((fish) =>
                [...fish.querySelectorAll('.fish-glyph')].map((glyph) => getComputedStyle(glyph).translate).join()
            );
        const before = await itsBends();
        // Still there, its characters drawn: a fish swapped out meanwhile would read as moved
        await expect
            .poll(async () => (await one.evaluate((fish) => fish.isConnected)) && (await itsBends()) !== before)
            .toBe(true);
        // Paused, every line is straight, no character leaning and no fish tilted; going again, they swim on
        const pause = page.getByRole('button', { name: en.controls.pause });
        await pause.click();
        expect(new Set(await bends())).toEqual(new Set(['none']));
        expect(await leans()).toEqual([]);
        await pause.click();
        await expect.poll(async () => (await bends()).some((bend) => bend !== 'none')).toBe(true);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        expect(new Set(await bends())).toEqual(new Set(['none']));
        // The fish level out at the redraw the change of media brings, a moment after it
        await expect.poll(leans).toEqual([]);
    });

    test('turn round each in its own way, a character at a time; a turn ends at once under the pause', async ({
        page
    }) => {
        // A turn is short: caught as it happens, the first time a turning fish's character moves off its place
        await page.addInitScript(() => {
            const seen = new MutationObserver((changes) => {
                const moved = changes.some(({ target }) => {
                    if (!(target instanceof HTMLElement) || !target.matches('.fish-turning .fish-glyph')) return false;
                    return target.style.transform !== '' && !target.style.transform.startsWith('translate(0px, 0px)');
                });
                if (!moved) return;
                Object.assign(window, { turned: true });
                seen.disconnect();
            });
            seen.observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
        });
        await answer(page, { fish: ordinary(30) });
        await page.goto('/');
        // Thirty fish: one soon turns, at a wall or of its own accord, and its characters move each on its own
        const often = { ...simWait(5), intervals: [50] };
        await expect.poll(() => page.evaluate(() => 'turned' in window), often).toBe(true);
        // Paused while one turns, every turn ends where it would have: no fish turning, no character out of its line.
        // Looked for often: a turn lasts under a second
        const turning = page.locator('.fish-turning');
        await expect.poll(() => turning.count(), often).toBeGreaterThan(0);
        await page.getByRole('button', { name: en.controls.pause }).click();
        await expect(turning).toHaveCount(0);
        await expect(page.locator('.fish-glyph[style*="transform"]')).toHaveCount(0);
    });

    test("swim in the maker's preview too, while it is open", async ({ page }) => {
        await answer(page, { fish: ordinary(3) });
        await page.goto('/');
        await openMaker(page);
        const bends = () =>
            page
                .locator('.maker-fish .fish-glyph')
                .evaluateAll((glyphs) => glyphs.map((glyph) => getComputedStyle(glyph).translate));
        const before = await bends();
        expect(before.length).toBeGreaterThan(2);
        await expect.poll(bends).not.toEqual(before);
    });

    test('an empty tank says so', async ({ page }) => {
        await answer(page, { fish: [] });
        await page.goto('/');
        await expect(page.locator('.intro-count')).toHaveText(en.tank.empty);
        await expect(page.locator('.intro-described')).toHaveText(en.tank.empty);
        await expect(page.locator('.tank .fish')).toHaveCount(0);
        await expect(page.locator('.intro-list')).toBeHidden();
    });

    test("swims without waiting for a slow /api/me, the visitor's own fish joining once it answers", async ({
        page
    }) => {
        const fish = ordinary(3);
        let answerMe: (() => void) | undefined;
        const slow = new Promise<void>((done) => (answerMe = done));
        await answer(page, { fish });
        await page.route('**/api/me', async (route) => {
            await slow;
            return route.fulfill({ json: { status: 'swimming', fish: fish[0]! } satisfies Me });
        });
        await page.goto('/');
        await expect(page.locator('.tank .fish')).toHaveCount(3);
        await expect(page.locator('.fish-own')).toHaveCount(0);
        answerMe?.();
        await expect(page.locator('.fish-own')).toHaveText(fish[0]!.name);
        await expect(page.locator('.tank .fish')).toHaveCount(3);
    });

    test.describe('when the list cannot be had', () => {
        // The browser logs the failed request itself
        test.use({ allowedErrors: [statusOf(503)] });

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

        test('the tank asks again a little later, then slowly, and when the network comes back', async ({ page }) => {
            await page.clock.install();
            let asked = 0;
            let up = false;
            await page.route('**/api/fish', (route) => {
                asked += 1;
                return up
                    ? route.fulfill({ json: { fish: ordinary(3) } })
                    : route.fulfill({ status: 503, json: { error: 'unavailable' } });
            });
            await page.route('**/api/me', (route) => route.fulfill({ json: { status: 'none' } satisfies Me }));
            await page.goto('/');
            await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
            expect(asked).toBe(1);
            await page.clock.runFor(10_000);
            await expect.poll(() => asked).toBe(2);
            await page.clock.runFor(10_000);
            await expect.poll(() => asked).toBe(3);
            // Past the quick tries, the first slow one (SLOW_WAIT in src/tank/client/keep-loading.ts), the clock jumped
            // to it: two minutes of frames played one by one can take longer than a test may on a slow machine. In
            // steps: the page may not have read the third failure yet; the try after this one is 4 minutes later, out
            // of reach
            await expect
                .poll(async () => {
                    await page.clock.fastForward(30_000);
                    return asked;
                })
                .toBe(4);
            await expect(page.locator('.intro-count')).toHaveText(en.tank.error);
            up = true;
            await page.evaluate(() => window.dispatchEvent(new Event('online')));
            await expect(page.locator('.tank .fish')).toHaveCount(3);
            await expect(page.locator('.intro-count')).toHaveText('3 fish');
        });

        test("the visitor's own fish unknown, the tank asks again slowly, then offers the maker to one who has none", async ({
            page
        }) => {
            await page.clock.install();
            let asked = 0;
            await page.route('**/api/fish', (route) =>
                route.fulfill({ json: { fish: ordinary(3) } satisfies FishList })
            );
            // Down for its first tries: the one with the list, and the two quick ones
            await page.route('**/api/me', (route) => {
                asked += 1;
                return asked > 3
                    ? route.fulfill({ json: { status: 'none' } satisfies Me })
                    : route.fulfill({ status: 503, json: { error: 'unavailable' } satisfies ApiError });
            });
            await page.goto('/');
            await expect(page.locator('.tank .fish')).toHaveCount(3);
            const make = page.getByRole('button', { name: en.maker.make });
            await expect(make).toBeHidden();
            await expect
                .poll(async () => {
                    await page.clock.fastForward(30_000);
                    return make.isVisible();
                })
                .toBe(true);
            expect(asked).toBe(4);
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
                if (asked > 1) return route.fulfill({ json: { fish: ordinary(3) } satisfies FishList });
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
