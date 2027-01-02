// The page arriving from above the water (src/tank/draw/arrival/descent-view.ts, src/styles/descent.css), as the
// production build serves it: the camera sinks from a sky of the visitor's hour, the first fish come in one by one,
// anything the visitor does lands it at once, and nothing of it plays with motion reduced or the pause on. Every other
// spec lands it as the page loads (e2e/fixtures.ts). The draws: src/tank/world/sky/sky.test.ts,
// src/tank/world/ways/descent.test.ts.
import type { Locator, Page } from '@playwright/test';
import { en } from '../src/i18n/en.ts';
import { ARRIVED_KEY } from '../src/tank/arrived-today.ts';
import { HINT_KEY } from '../src/tank/panes/hint.ts';
import { BUBBLE_LINE } from '../src/tank/pixel-art/motifs.ts';
import { DESCENT, ENTRY } from '../src/tank/world/ways/descent.ts';
import { LOOKS } from '../src/tank/world/sky/sky.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { addRules, bootPaused, castSize, pauseFirst, seedRandom, seedSequence, simWait } from './tank.ts';

/** Holds the camera above the water, however slow the machine: held from the first paint, before the page's script. */
const holdCamera = (page: Page) => page.addInitScript(addRules, '* { animation-play-state: paused !important }');

/** Opens the page on its way down for as long as the test likes: the camera held, and the clock that ends the descent
 * and brings the fish in stopped, on a visit where some fish are in already. On a slow machine the camera could else be
 * down before the test does anything. */
async function openOnTheWayDown(page: Page): Promise<void> {
    await holdCamera(page);
    await bootPaused(page, 3);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.descent-sky > *').first()).toBeAttached();
}

/** A tap where `target` sits once the page has arrived, its fish in: read on a first load, landed at once. Leaves the
 * page loaded again, held above the water, its fish in too, so their count has pushed `target` to its place. */
async function tapWhereItWillBe(page: Page, target: Locator): Promise<() => Promise<void>> {
    const fishIn = () => expect(page.locator('.intro-count')).toHaveText('3 fish');
    await page.goto('/');
    await fishIn();
    await page.keyboard.press('Shift');
    await expect(target).toBeVisible();
    const { x, y, width, height } = (await target.boundingBox())!;
    await holdCamera(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.descent-sky > *').first()).toBeAttached();
    await fishIn();
    return () => page.touchscreen.tap(x + width / 2, y + height / 2);
}

/** How long the camera takes to sink, in seconds, as the script drew it. */
const sinkTime = (page: Page) => page.evaluate(() => Number.parseFloat(document.body.style.getPropertyValue('--sink')));

/** What the arrival drew: how high the camera starts, how long it sinks, the sea's sway, the flash, and when, how fast
 * and from where the words, their buttons and the bar come in. */
const drawnLook = (page: Page) =>
    page.evaluate(() => {
        const look: Record<string, string> = {
            high: getComputedStyle(document.querySelector('.descent-sky')!).height,
            sink: document.body.style.getPropertyValue('--sink'),
            across: getComputedStyle(document.querySelector('.descent-splash')!).backgroundImage
        };
        const flash = document.querySelector('.descent-splash')!.getAnimations()[0]!.effect as KeyframeEffect;
        look['flash'] = String(flash.getTiming().duration);
        look['bright'] = String(flash.getKeyframes()[1]!['opacity']);
        const row = document.querySelector('.sea-row')!.getAnimations()[0]!.effect as KeyframeEffect;
        look['swell'] = String(row.getKeyframes()[1]!['translate']);
        // The bar never comes from aside
        for (const part of ['.intro-text', '.intro-fish'])
            look[`${part} aside`] = getComputedStyle(document.querySelector(part)!).getPropertyValue('--in-aside');
        for (const part of ['.intro-text', '.intro-fish', '.bar']) {
            const style = getComputedStyle(document.querySelector(part)!);
            look[`${part} delay`] = style.animationDelay;
            look[`${part} time`] = style.animationDuration;
            look[`${part} down`] = style.getPropertyValue('--in-down');
        }
        return look;
    });

/** The words' translate, as the camera's animation sets it: "none" once arrived. */
const wordsTranslate = (page: Page) => page.locator('.intro').evaluate((words) => getComputedStyle(words).translate);

test.describe('as the page arrives', () => {
    test.use({ descent: true });

    test('the camera starts above the water and sinks into the tank, then the sky is gone', async ({ page }) => {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        expect(await wordsTranslate(page)).not.toBe('none');
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/, { timeout: 12_000 });
        expect(await wordsTranslate(page)).toBe('none');
        await expect(page.locator('.descent-sky > *, .descent-sea > *, .descent-rush > *')).toHaveCount(0);
        // Seen to its end: short from now on, today
        expect(await page.evaluate((key) => localStorage.getItem(key), ARRIVED_KEY)).not.toBeNull();
    });

    test('bubbles rush past in characters, in pixels and in low poly, each as large as it was drawn', async ({
        page
    }) => {
        await seedSequence(page, 1);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const rush = page.locator('.rush-bubble');
        await expect(rush.first()).toBeAttached({ timeout: 12_000 });
        const drawn = await rush.evaluateAll((all) =>
            all.map((bubble) => {
                const svg = bubble.querySelector('svg');
                return {
                    style: svg ? (svg.matches('.motif-facets') ? 'facets' : 'pixels') : 'characters',
                    size: Number.parseFloat(getComputedStyle(bubble).fontSize),
                    scale: svg ? Number(getComputedStyle(svg).scale) : undefined,
                    text: bubble.textContent
                };
            })
        );
        expect(new Set(drawn.map(({ style }) => style))).toEqual(new Set(['characters', 'pixels', 'facets']));
        for (const { style, size, scale, text } of drawn) {
            expect(text).toHaveLength(style === 'characters' ? 1 : 0);
            if (scale !== undefined) expect(scale).toBeCloseTo(size / BUBBLE_LINE, 2);
        }
    });

    test('the bar comes in under the water, not over the sky', async ({ page }) => {
        const bar = page.locator('.bar');
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        // Its way in, there until the page has arrived: a slow machine may look once the bar already shows
        await expect(bar).toHaveCSS('animation-name', 'descent-rise');
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/, { timeout: 12_000 });
        await expect(bar).toHaveCSS('animation-name', 'none');
        await expect(bar).toHaveCSS('opacity', '1');
    });

    test('on a phone, the count is beside the name from the start, not over the buttons', async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a phone');
        await answer(page, { fish: ordinary(3) });
        await holdCamera(page);
        await page.goto('/fr/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.intro-count')).toHaveText('3\u00a0poissons');
        await expect(page.locator('.tank')).not.toHaveClass(/\barrived\b/);
        const name = (await page.locator('.intro-title').boundingBox())!;
        const count = (await page.locator('.intro-count').boundingBox())!;
        expect(count.y).toBeGreaterThanOrEqual(name.y);
        expect(count.y + count.height).toBeLessThanOrEqual(name.y + name.height);
    });

    test('a press where the bar has yet to come in only lands the page; the next one presses it', async ({
        page,
        isMobile
    }) => {
        await holdCamera(page);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        const pause = page.getByRole('button', { name: en.controls.pause });
        const { x, y, width, height } = (await pause.boundingBox())!;
        const press = () =>
            isMobile
                ? page.touchscreen.tap(x + width / 2, y + height / 2)
                : page.mouse.click(x + width / 2, y + height / 2);
        await press();
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        await expect(pause).toHaveAttribute('aria-pressed', 'false');
        await press();
        await expect(pause).toHaveAttribute('aria-pressed', 'true');
    });

    test('a tap where the words have yet to come in only lands the page: it does not turn feeding on', async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a tap clicks what the page moved under it; a mouse, what it was over from the start');
        await answer(page, { fish: ordinary(3) });
        const feed = page.getByRole('button', { name: en.tank.feed });
        const tap = await tapWhereItWillBe(page, feed);
        await tap();
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        await expect(feed).not.toHaveAttribute('aria-pressed');
        await tap();
        await expect(feed).toHaveAttribute('aria-pressed', 'true');
    });

    test.describe('on a first visit', () => {
        test.use({ hint: true });

        test('a tap where the hint will show only lands the page: the hint stays to be read', async ({
            page,
            mobileOnly
        }) => {
            mobileOnly('a tap clicks what the page moved under it; a mouse, what it was over from the start');
            await answer(page, { fish: ordinary(3) });
            const close = page.getByRole('button', { name: en.hint.close });
            const tap = await tapWhereItWillBe(page, close);
            await tap();
            await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
            await expect(close).toBeVisible();
            // The click comes after the tap, if at all: a frame later, the hint is still there, and not put away
            await page.evaluate(() => new Promise(requestAnimationFrame));
            expect(await page.evaluate((key) => localStorage.getItem(key), HINT_KEY)).toBeNull();
            await tap();
            await expect(close).toBeHidden();
        });
    });

    test('shows the sun by day and the moon and stars at night, by the visitor’s own hour', async ({ page }) => {
        await page.clock.setFixedTime(new Date(2026, 11, 13, 12, 30));
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.tank')).toHaveAttribute('data-phase', 'day');
        await expect(page.locator('.descent-sky .sky-sun')).toBeAttached();
        await expect(page.locator('.descent-sky .sky-moon')).toHaveCount(0);

        await page.clock.setFixedTime(new Date(2026, 11, 13, 23, 30));
        // The first visit whose sky is not grey, so the stars are out
        for (let visit = 1, weather = ''; !weather.startsWith('cl'); visit++) {
            expect(visit).toBeLessThan(12);
            await seedSequence(page, visit);
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.tank')).toHaveAttribute('data-phase', 'night');
            weather = (await page.locator('.tank').getAttribute('data-weather'))!;
        }
        // Its disc as clear as drawn, over a dark side that lets no star through
        const [moon, disc] = await page
            .locator('.descent-sky .sky-moon')
            .evaluate((element) =>
                [element, element.firstElementChild as HTMLElement].map((each) => (each as HTMLElement).style.opacity)
            );
        expect(moon).toBe('');
        expect(Number(disc)).toBeGreaterThanOrEqual(LOOKS.moon.clear[0]);
        // Of many sizes and lights, each in one of the three styles
        const stars = await page.locator('.descent-sky > .sky-star').evaluateAll((all) =>
            all.map((star) => ({
                style: star.querySelector('.motif')?.getAttribute('class') ?? 'text',
                size: (star as HTMLElement).style.fontSize,
                clear: (star as HTMLElement).style.opacity
            }))
        );
        expect(stars.length).toBeGreaterThanOrEqual(8);
        for (const part of ['style', 'size', 'clear'] as const)
            expect(new Set(stars.map((star) => star[part])).size, part).toBeGreaterThan(part === 'style' ? 1 : 5);
    });

    test('joins some stars of a clear night into constellations, all of each in the sky', async ({ page }) => {
        // Stopped: the script that joins them is never too late for the camera, however slow the machine
        const night = new Date(2026, 6, 13, 23, 30);
        await page.clock.install({ time: night.getTime() - 1000 });
        await page.clock.pauseAt(night);
        await seedRandom(page, 0.2);
        await holdCamera(page);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.tank')).toHaveAttribute('data-weather', 'clear');
        const figure = page.locator('.sky-figure').first();
        await expect(figure.locator('.sky-star').first()).toBeAttached();
        // Read together: the sky moves with the camera
        const { sky, box, lines, stars } = await figure.evaluate((element) => ({
            sky: element.closest('.descent-sky')!.getBoundingClientRect(),
            box: element.getBoundingClientRect(),
            lines: element.querySelector('.sky-lines')!.getBoundingClientRect(),
            // Their middles: a character's own box is larger than what shows of it
            stars: [...element.querySelectorAll('.sky-star')].map((star) => {
                const { left, right, top, bottom } = star.getBoundingClientRect();
                const [across, down] = [(left + right) / 2, (top + bottom) / 2];
                return { left: across, right: across, top: down, bottom: down };
            })
        }));
        expect(stars.length).toBeGreaterThanOrEqual(2);
        for (const { left, right, top, bottom } of [box, lines, ...stars]) {
            expect(left).toBeGreaterThanOrEqual(sky.left - 1);
            expect(right).toBeLessThanOrEqual(sky.right + 1);
            expect(top).toBeGreaterThanOrEqual(sky.top - 1);
            expect(bottom).toBeLessThanOrEqual(sky.bottom + 1);
        }
        // Behind the moon, as the loose stars are
        const order = await page
            .locator('.descent-sky > *')
            .evaluateAll((all) => all.map(({ className }) => className));
        const moon = order.findIndex((name) => name.includes('sky-moon'));
        expect(order.findLastIndex((name) => /sky-(?:star|figure)/.test(name))).toBeLessThan(moon);
        // The lines over the box the stars are placed in: as wide and as high
        expect(Math.abs(lines.right - box.right)).toBeLessThan(1.5);
        expect(Math.abs(lines.bottom - box.bottom)).toBeLessThan(1.5);
    });

    test('sets each dot of a line in characters between two of its constellation’s stars', async ({ page }) => {
        await page.clock.setFixedTime(new Date(2026, 6, 13, 23, 30));
        await holdCamera(page);
        const written = page.locator('.sky-figure:has(.sky-lines text)');
        for (let visit = 1; visit <= 40 && (await written.count()) === 0; visit++) {
            await seedSequence(page, visit);
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            // A clear night has one at the least
            if ((await page.locator('.tank').getAttribute('data-weather')) !== 'clear') continue;
            await expect(page.locator('.sky-lines').first()).toBeAttached();
        }
        const furthest = await written.first().evaluate((figure) => {
            const stars = [...figure.querySelectorAll<HTMLElement>('.sky-star')].map(({ style }) => ({
                x: Number.parseFloat(style.left),
                y: Number.parseFloat(style.top)
            }));
            const text = figure.querySelector('text')!;
            const size = Number(text.getAttribute('font-size'));
            const dots = Array.from({ length: text.getNumberOfChars() }, (_, at) => {
                const { x, width } = text.getExtentOfChar(at);
                return { x: x + width / 2, y: text.getStartPositionOfChar(at).y - 0.3 * size };
            });
            // How far the way by a dot is from the straight one, for the two stars it is best between
            const strays = dots.map((dot) =>
                Math.min(
                    ...stars.flatMap((from, at) =>
                        stars
                            .slice(at + 1)
                            .map(
                                (to) =>
                                    Math.hypot(dot.x - from.x, dot.y - from.y) +
                                    Math.hypot(dot.x - to.x, dot.y - to.y) -
                                    Math.hypot(to.x - from.x, to.y - from.y)
                            )
                    )
                )
            );
            return Math.max(...strays);
        });
        expect(furthest).toBeLessThan(1);
    });

    test.describe('the constellations’ script not to be had', () => {
        test.use({ allowedErrors: [/constellations-view-|Failed to load resource|ERR_FAILED/] });

        test('shows the loose stars alone', async ({ page }) => {
            await page.clock.setFixedTime(new Date(2026, 6, 13, 23, 30));
            await seedRandom(page, 0.2);
            await holdCamera(page);
            const asked = page.waitForRequest(/constellations-view/);
            await page.route(/constellations-view/, (route) => route.abort());
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            await asked;
            await expect(page.locator('.descent-sky > .sky-star').first()).toBeAttached();
            await expect(page.locator('.sky-figure')).toHaveCount(0);
            await page.keyboard.press('Shift');
            await expect(page.locator('.descent-sky > *')).toHaveCount(0);
        });
    });

    test('leaves the sky as it is once the camera is on its way: a script that comes later joins nothing', async ({
        page
    }) => {
        await page.clock.setFixedTime(new Date(2026, 6, 13, 23, 30));
        await seedRandom(page, 0.2);
        const late = Promise.withResolvers<void>();
        await page.route(/constellations-view/, async (route) => {
            await late.promise;
            await route.continue();
        });
        const came = page.waitForResponse(/constellations-view/);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.descent-sky > .sky-star').first()).toBeAttached();
        // The page's own time, as the camera's: past the latest it starts at
        await page.waitForFunction((start) => performance.now() > start * 1000, DESCENT.full.start[1] + 0.5);
        late.resolve();
        await came;
        await page.evaluate(() => new Promise((done) => setTimeout(done, 200)));
        await expect(page.locator('.sky-figure')).toHaveCount(0);
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/, { timeout: 12_000 });
        await expect(page.locator('.sky-figure')).toHaveCount(0);
    });

    test('draws the sky in characters, in pixels and in low poly: each kind of thing in each, from visit to visit', async ({
        page
    }) => {
        const seen = new Map<string, Set<string>>();
        const kinds = ['sky-sun', 'sky-cloud', 'sky-bird', 'sea-row'];
        await page.setViewportSize({ width: 2560, height: 1000 });
        await page.clock.setFixedTime(new Date(2026, 6, 13, 12, 30));
        await holdCamera(page);
        const complete = () => kinds.every((kind) => seen.get(kind)?.size === 3);
        for (let visit = 1; visit <= 14 && !complete(); visit++) {
            await seedSequence(page, visit);
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.descent-sea > *').first()).toBeAttached();
            const drawn = await page.evaluate(
                (names) =>
                    names.flatMap((kind) =>
                        [...document.querySelectorAll(`.${kind}`)].map((piece) => {
                            // Pixels are squares, their sides level; flats, slanted
                            const path = piece.querySelector('path')?.getAttribute('d');
                            return [kind, path ? (/h/.test(path) ? 'pixel' : 'facets') : 'ascii'] as const;
                        })
                    ),
                kinds
            );
            for (const [kind, style] of drawn) seen.set(kind, (seen.get(kind) ?? new Set()).add(style));
            // Whatever it is drawn in, the sea reaches past both sides of a large screen, as far as it sways
            const rows = await page
                .locator('.sea-row')
                .evaluateAll((all) => all.map((row) => row.getBoundingClientRect().toJSON() as DOMRect));
            expect(Math.max(...rows.map(({ left }) => left))).toBeLessThan(-40);
            expect(Math.min(...rows.map(({ right }) => right))).toBeGreaterThan(2560 + 40);
        }
        for (const kind of kinds)
            expect([...(seen.get(kind) ?? [])].toSorted(), kind).toEqual(['ascii', 'facets', 'pixel']);
    });

    test('shows each row of waves whole, on a phone on its side too', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await holdCamera(page);
        for (let visit = 1; visit <= 4; visit++) {
            await seedSequence(page, visit);
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.sea-row').first()).toBeAttached();
            const past = await page.locator('.descent-sea').evaluate((sea) => {
                const foot = sea.getBoundingClientRect().bottom;
                return Math.max(...[...sea.children].map((row) => row.getBoundingClientRect().bottom - foot));
            });
            // A row drawn stands a little low in its line, its waves in its middle
            expect(past, `visit ${visit}`).toBeLessThan(4);
        }
    });

    for (const [sight, hour, name] of [
        ['a rainbow', 12, 'rainbow'],
        ['a shooting star', 23, 'meteor']
    ] as const)
        test(`shows ${sight} now and then, in one style or another, over the horizon`, async ({ page }) => {
            await page.clock.setFixedTime(new Date(2026, 6, 13, hour, 30));
            await holdCamera(page);
            const styles = new Set<string>();
            // Two styles are enough: a third may take dozens of visits, however often a rare sight comes. With draws
            // this low, two come in a dozen visits or so, each a whole load: a slow machine has the time
            for (let visit = 1; visit <= 20 && styles.size < 2; visit++) {
                await seedSequence(page, visit, 0.55);
                await page.goto('/', { waitUntil: 'domcontentloaded' });
                await expect(page.locator('.descent-sky .sky-body')).toBeAttached();
                const drawn = await page.evaluate((kind) => {
                    const piece = document.querySelector<HTMLElement>(`.sky-${kind}`);
                    if (!piece) return null;
                    const path = piece.querySelector('path')?.getAttribute('d');
                    const sky = document.querySelector('.descent-sky')!.getBoundingClientRect();
                    const { left, right, top, width, height } = piece.getBoundingClientRect();
                    return {
                        style: path ? (path.includes('h') ? 'pixel' : 'facets') : 'ascii',
                        inSky: left < sky.right && right > sky.left && top > sky.top && top < sky.bottom,
                        isLarge: Math.min(width, height) > 2,
                        clear: Number(piece.style.opacity)
                    };
                }, name);
                if (!drawn) continue;
                styles.add(drawn.style);
                expect(drawn, `visit ${visit}`).toMatchObject({ inSky: true, isLarge: true });
                expect(drawn.clear).toBeGreaterThan(0.15);
            }
            expect(styles.size).toBe(2);
        });

    test('leans each drop of rain drawn in low poly the way the wind blows it', async ({ page }) => {
        // A summer's day, the draws high: rain, in low poly
        await page.clock.setFixedTime(new Date(2026, 6, 13, 12, 30));
        await seedRandom(page, 0.9);
        await holdCamera(page);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.sky-drop > svg').first()).toBeAttached();
        const drops = await page.locator('.sky-drop > svg').evaluateAll((all) =>
            (all as SVGSVGElement[]).map((drop) => {
                const [fall] = drop.parentElement!.getAnimations();
                const last = (fall!.effect as KeyframeEffect).getKeyframes().at(-1)!;
                const [across = 0, down = 0] = String(last['translate']).split(' ').map(Number.parseFloat);
                return { lean: Number.parseFloat(drop.style.rotate), falls: Math.atan2(-across, down) };
            })
        );
        for (const { lean, falls } of drops) {
            expect(Math.abs(falls)).toBeGreaterThan(0.01);
            expect(lean).toBeCloseTo(falls, 2);
        }
    });

    for (const length of ['full', 'short'] as const)
        test(`joins them as the camera starts down at the latest, on a ${length} arrival`, async ({ page }) => {
            await page.clock.setFixedTime(new Date(2026, 6, 13, 23, 30));
            await seedRandom(page, 0.2);
            await holdCamera(page);
            if (length === 'short') {
                await page.goto('/', { waitUntil: 'domcontentloaded' });
                await page.keyboard.press('Shift');
            }
            // A machine too slow for it, busy with other tests, may come too late: again, then
            const lines = page.locator('.sky-lines').first();
            await expect(async () => {
                await page.goto('/', { waitUntil: 'domcontentloaded' });
                await expect(lines).toBeAttached({ timeout: 1500 });
            }).toPass();
            expect(await sinkTime(page)).toBeLessThanOrEqual(DESCENT[length].sink[1]);
            const { joined, starts } = await lines.evaluate((element) => ({
                joined: Number(element.getAnimations()[0]!.effect!.getComputedTiming().endTime) / 1000,
                starts: Number.parseFloat(document.body.style.getPropertyValue('--sink-from'))
            }));
            expect(starts).toBeLessThanOrEqual(DESCENT[length].start[1]);
            // Short, or late, it leaves them a fifth of a second
            expect(joined).toBeLessThanOrEqual(Math.max(starts, 0.2));
        });

    test('snows in the visitor’s winter, under a grey sky with no bird in it', async ({ page }) => {
        await page.clock.setFixedTime(new Date(2026, 11, 28, 12, 30));
        await seedRandom(page, 0.9);
        await holdCamera(page);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.tank')).toHaveAttribute('data-weather', 'snow');
        expect(await page.locator('.descent-sky .sky-flake').count()).toBeGreaterThan(10);
        await expect(page.locator('.descent-sky :is(.sky-bird, .sky-drop)')).toHaveCount(0);
    });

    test.describe('from the southern half of the world', () => {
        test.use({ timezoneId: 'Australia/Sydney' });

        test('the moon crosses the other way and is lit on its other side, and December is summer', async ({
            page
        }) => {
            // Two hours into the night, a moon a quarter through its month: up on the left and lit on the right in the
            // north
            await page.clock.setFixedTime(new Date('2026-12-17T22:30:00+11:00'));
            await seedRandom(page, 0.9);
            await holdCamera(page);
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.tank')).toHaveAttribute('data-weather', 'rain');
            const moon = page.locator('.descent-sky .sky-moon');
            // What is lit of it, its flats at these draws: from its left edge to about its middle
            const { left, lit, disc } = await moon.evaluate((element) => {
                const flats = [...element.querySelectorAll('path')].map((flat) => flat.getBoundingClientRect());
                const { left: from, right: to } = element.getBoundingClientRect();
                return {
                    left: Number.parseFloat((element as HTMLElement).style.left),
                    lit: [Math.min(...flats.map((flat) => flat.left)), Math.max(...flats.map((flat) => flat.right))],
                    disc: [from, to]
                };
            });
            expect(left).toBeGreaterThan(50);
            const [from, to] = disc as [number, number];
            expect(lit[0]).toBeLessThan(from + 0.1 * (to - from));
            expect(lit[1]).toBeGreaterThan(from + 0.3 * (to - from));
            expect(lit[1]).toBeLessThan(from + 0.7 * (to - from));
        });
    });

    test('lets the first fish in one by one, each its own way, until all of them swim', async ({ page }) => {
        await answer(page, { fish: ordinary(30) });
        // Draws from a few values only, none low enough for a fish past a wall or in a school, which joins the tank at
        // once, out of sight: the fish come in at their times, each in sight as it does
        await page.addInitScript(() => {
            const draws = [0.6, 0.4, 0.95, 0.45];
            let next = 0;
            Math.random = () => draws[next++ % draws.length]!;
        });
        // How many fish the page shows each time some come in: the first cast's first fish, then more and more
        await page.addInitScript(() => {
            const seen: number[] = [];
            Object.assign(window, { seen });
            new MutationObserver(() => {
                const fish = document.querySelectorAll('.tank .fish').length;
                if (fish > 0 && fish !== seen.at(-1)) seen.push(fish);
            }).observe(document, { childList: true, subtree: true });
        });
        await page.goto('/');
        const size = await castSize(page);
        // The latest plunge, then the latest a fish shows after it (no school here): the world's seconds
        const { start, sink, pace } = DESCENT.full;
        const last = start[1] + sink[1] * DESCENT.plunge + ENTRY.after[1] * pace[1];
        await expect(page.locator('.tank .fish')).toHaveCount(size, simWait(last));
        const seen = await page.evaluate<number[]>('seen');
        expect(seen[0]).toBeLessThan(size);
        expect(seen.at(-1)).toBe(size);
    });

    test('arrives in full once a day, seen or cut short, then short, in either language', async ({ page }) => {
        const arrive = async (path: string) => {
            await page.goto(path, { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        };
        // Held, so the script takes the camera over before it starts, however slow the machine
        await holdCamera(page);
        await page.clock.setFixedTime(new Date(2026, 11, 30, 12));
        await arrive('/');
        // Left before it had arrived: not seen yet
        await arrive('/');
        expect(await sinkTime(page)).toBeGreaterThanOrEqual(DESCENT.full.sink[0]);
        await page.keyboard.press('Shift');
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        for (const path of ['/', '/fr/']) {
            await arrive(path);
            expect(await sinkTime(page), path).toBeLessThanOrEqual(DESCENT.short.sink[1]);
        }
        await page.clock.setFixedTime(new Date(2026, 11, 31, 0, 1));
        await arrive('/');
        expect(await sinkTime(page)).toBeGreaterThanOrEqual(DESCENT.full.sink[0]);
    });

    test('looks another way on each visit: the camera, the flash, and how each part of the page comes in', async ({
        page
    }) => {
        await holdCamera(page);
        const looks: Record<string, string>[] = [];
        // Two visits' draws, the same two on every run: never alike by chance
        for (const [visit, ms] of [100, 180].entries()) {
            await seedSequence(page, visit);
            await page.clock.setFixedTime(new Date(2026, 11, 30, 12, 0, 0, ms));
            await page.goto('/', { waitUntil: 'domcontentloaded' });
            await expect(page.locator('.descent-sky > *').first()).toBeAttached();
            looks.push(await drawnLook(page));
        }
        const [one, other] = looks;
        for (const [name, value] of Object.entries(one!)) expect(other![name], name).not.toBe(value);
    });

    test('plays on a reload too: the page is not scrolled back by a part of it on its way in', async ({ page }) => {
        await page.addInitScript(() => {
            const scrolls: number[] = [];
            Object.assign(window, { scrolls });
            addEventListener('scroll', () => scrolls.push(scrollY), true);
        });
        await page.goto('/');
        await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        await page.keyboard.press('Shift');
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        for (let again = 0; again < 2; again++) {
            await page.reload();
            await expect(page.locator('.tank')).toHaveClass(/\barrived\b/, { timeout: 12_000 });
            // Played, its sky painted, to its end
            await expect(page.locator('.tank')).toHaveAttribute('data-phase');
            expect(await page.evaluate('scrolls')).toEqual([]);
        }
    });

    test('goes on by its own numbers when the script comes late, never jumping to others', async ({ page }) => {
        const underWay = Promise.withResolvers<void>();
        await page.route('**/assets/*.js', async (route) => {
            await underWay.promise;
            await route.continue();
        });
        await page.goto('/', { waitUntil: 'commit' });
        await page.waitForFunction((start) => {
            const camera = document.querySelector('.descent-sky')?.getAnimations()[0];
            return Number(camera?.currentTime) > start * 1000;
        }, DESCENT.unset.start);
        underWay.resolve();
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/, { timeout: 12_000 });
        const drawn = await page.evaluate(() =>
            [document.body, document.querySelector<HTMLElement>('.intro')!].map(({ style }) => style.cssText)
        );
        expect(drawn).toEqual(['', '']);
    });

    test('lands at once on a key: every fish in, under the water', async ({ page }) => {
        await answer(page, { fish: ordinary(30) });
        await openOnTheWayDown(page);
        const size = await castSize(page);
        await expect(page.locator('.tank .fish')).not.toHaveCount(0);
        expect(await page.locator('.tank .fish').count()).toBeLessThan(size);
        await expect(page.locator('.tank')).not.toHaveClass(/\barrived\b/);
        await page.keyboard.press('Shift');
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        // At once: no time runs, so none came in on its own
        await expect(page.locator('.tank .fish')).toHaveCount(size);
        expect(await wordsTranslate(page)).toBe('none');
        await expect(page.locator('.descent-sky > *')).toHaveCount(0);
    });

    test('lands at once on the wheel', async ({ page, desktopOnly }) => {
        desktopOnly('a mouse wheel');
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        await page.mouse.wheel(0, 40);
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        await expect(page.locator('.descent-sky > *')).toHaveCount(0);
    });

    test('lands at once when the tab is put away, which stops the fish but not the camera', async ({ page }) => {
        await openOnTheWayDown(page);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        await expect(page.locator('.descent-sky > *')).toHaveCount(0);
        // Not seen: in full again on the next visit
        expect(await page.evaluate((key) => localStorage.getItem(key), ARRIVED_KEY)).toBeNull();
    });

    test('lands at once when motion is reduced on the way down', async ({ page }) => {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.descent-sky > *').first()).toBeAttached();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        expect(await wordsTranslate(page)).toBe('none');
        await expect(page.locator('.descent-sky > *')).toHaveCount(0);
    });

    test('plays none of it for a link to a part of the page, not even for a moment', async ({ page }) => {
        await page.goto('/#tank', { waitUntil: 'commit' });
        // The camera's rules never match the tank linked to, from the first paint on (descent.css)
        await expect(page.locator('.intro')).toBeAttached();
        expect(await wordsTranslate(page)).toBe('none');
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        await expect(page.locator('.descent-sky > *')).toHaveCount(0);
    });
});

test.describe('held still', () => {
    test.use({ descent: true });

    test('with motion reduced, nothing plays: the tank is there at once', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        expect(await wordsTranslate(page)).toBe('none');
        await expect(page.locator('.descent-sky > *')).toHaveCount(0);
    });

    test("with the visitor's pause on, nothing plays either", async ({ page }) => {
        await pauseFirst(page);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.tank')).toHaveClass(/\barrived\b/);
        expect(await wordsTranslate(page)).toBe('none');
        // Nothing seen: it still arrives in full once set going again
        expect(await page.evaluate((key) => localStorage.getItem(key), ARRIVED_KEY)).toBeNull();
    });

    for (const [draw, month, weather, opacity] of [
        [0.9, 6, 'rain', '0.37'],
        [0.8, 6, 'overcast', '0.49'],
        [0.9, 11, 'snow', '0.57'],
        [0.5, 11, 'clouds', '1']
    ] as const)
        test(`under a sky of ${weather}, the light under the water is at ${opacity} for the visit`, async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.clock.setFixedTime(new Date(2026, month, 28, 12));
            await seedRandom(page, draw);
            await page.goto('/');
            await expect(page.locator('.tank')).toHaveAttribute('data-weather', weather);
            await expect(page.locator('.tank-rays')).toHaveCSS('opacity', opacity);
        });
});
