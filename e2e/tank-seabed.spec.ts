// The seabed (src/tank/seabed/), as the production build serves it: drawn in place of the page's own floor, from the
// visit's seed, across the window and again when its width changes, its sand running on under the footer, and still
// under reduced motion.
import type { Page } from '@playwright/test';
import { GRID } from '../src/tank/seabed/grid.ts';
import { ordinary } from '../tests/fixtures.ts';
import { answer } from './answers.ts';
import { expect, test } from './fixtures.ts';
import { QUIET, TEXT_SPACING, addRules, seedRandom, seedSequence } from './tank.ts';

/** A rock in pixels or in low poly. */
const CUT_ROCK = '.seabed > .seabed-cut';
/** A motif, on the floor or in the sand under it. */
const MOTIF = ':is(.seabed, .seabed-sediment) svg.motif';

/** Opens the page on a wide screen, its creatures still, on the floor of this seed. */
async function openFloor(page: Page, seed: number): Promise<void> {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedSequence(page, seed);
    await page.goto('/');
    await expect(page.locator('.seabed-ground')).toBeAttached();
}

/** How many floors a test looks at for what it is about: one in seven holds a rock of a given style, the rarest. */
const FLOORS = 40;

/** Opens one floor after another until one holds all of this. A floor changes with how many columns it has, so with the
 * browser's font: no seed holds the same in every browser. */
async function openWith(page: Page, ...shown: string[]): Promise<void> {
    for (let seed = 1; seed <= FLOORS; seed++) {
        await openFloor(page, seed);
        const counts = await Promise.all(shown.map((what) => page.locator(what).count()));
        if (counts.every(Boolean)) return;
    }
    throw new Error(`no floor in ${FLOORS} holds ${shown.join(' and ')}`);
}

/** The seabed's characters, as text; how many columns its rows hold, how wide they are drawn, and how wide the floor's
 * plane is. */
const floor = (page: Page) =>
    page.locator('.seabed-grid').evaluate((grid) => {
        const text = grid.textContent ?? '';
        return {
            text,
            cols: text.split('\n')[0]?.length ?? 0,
            drawn: grid.getBoundingClientRect().width,
            plane: grid.closest('.plane')?.getBoundingClientRect().width ?? 0
        };
    });

test("the seabed takes the page's own floor's place, and its sand runs on under the footer", async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.plane-floor .seabed-grid')).toBeAttached();
    // The page's own floor, for a visit without JavaScript, is gone
    await expect(page.locator('.plane-floor .dunes, .plane-floor .rock, .plane-floor .kelp')).toHaveCount(0);
    expect((await floor(page)).text).toMatch(/[_.'-]/);
    await expect(page.locator('.seabed-ground')).toBeAttached();
    await expect(page.locator('.plane-far .seabed-dunes')).toBeAttached();
    await expect(page.locator('.foot .seabed-sediment')).toBeAttached();
    // The footer's links still read as links, and are still reached
    await expect(page.locator('.foot a').first()).toBeVisible();
});

test('the sand comes up to the rocks: no strip of water under them', async ({ page }) => {
    // In characters, in low poly and in pixels, whichever floor each comes on
    const left = new Set(['.seabed-rock', `${CUT_ROCK}.seabed-facets`, `${CUT_ROCK}.relief`]);
    for (let seed = 1; left.size && seed <= FLOORS; seed++) {
        await openFloor(page, seed);
        for (const rocks of left) {
            const gaps = await page.evaluate(gapsUnder, rocks);
            for (const gap of gaps) expect(gap, rocks).toBeLessThanOrEqual(0.5);
            if (gaps.length) left.delete(rocks);
        }
    }
    expect([...left]).toEqual([]);
});

/** How far below each rock the sand under it starts, in pixels. */
function gapsUnder(rocks: string): number[] {
    const sand = document.querySelector('.seabed-ground')!;
    const box = sand.getBoundingClientRect();
    // The outline it is cut to: "polygon(0px 120px, 3.6px 84px, ...)"
    const outline = [...getComputedStyle(sand).clipPath.matchAll(/([\d.]+)px ([\d.]+)px/g)].map(([, x, y]) => ({
        x: box.x + Number(x),
        y: box.y + Number(y)
    }));
    return [...document.querySelectorAll(rocks)].map((rock) => {
        const { left, right, bottom } = rock.getBoundingClientRect();
        const under = outline.filter(({ x }) => x > left && x < right).map(({ y }) => y);
        // Level under a rock, but for its last column on either side; no outline read is no answer
        return under.length ? Math.max(...under) - bottom : Number.NaN;
    });
}

test('one seed draws one floor; another seed, another', async ({ page }) => {
    await seedRandom(page, 0.5);
    await page.goto('/');
    const first = await floor(page);
    await page.reload();
    expect(await floor(page)).toEqual(first);

    const other = await page.context().newPage();
    await seedRandom(other, 0.25);
    await other.goto('/');
    expect((await floor(other)).text).not.toBe(first.text);
    await other.close();
});

/** The page's window, with what its observers count: the floors drawn, the bubbles before the seabed. */
type Counting = typeof window & { drawn: number; early: number };

test('the floor is drawn once as the page loads, in the mono font’s columns', async ({ page }) => {
    // Drawn before the font came in, it would be drawn again in other columns: another floor
    await page.addInitScript(() => {
        const w = window as Counting;
        w.drawn = 0;
        new MutationObserver((changes) => {
            for (const change of changes)
                for (const node of change.addedNodes)
                    if (node instanceof Element && node.classList.contains('seabed')) w.drawn++;
        }).observe(document, { childList: true, subtree: true });
    });
    // The font late, as on a slow network
    await page.route(/\.woff2$/, async (route) => {
        await new Promise((done) => setTimeout(done, 800));
        await route.continue();
    });
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached();
    // The font in, then a while for a second floor it would bring
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(QUIET);
    expect(await page.evaluate<number>('drawn')).toBe(1);
});

test('no bubble rises before the seabed is drawn: the page’s own anemones, hidden, let none out', async ({ page }) => {
    await page.addInitScript(() => {
        const w = window as Counting;
        w.early = 0;
        new MutationObserver((changes) => {
            for (const change of changes)
                for (const node of change.addedNodes)
                    if (node instanceof Element && node.matches('.bubble') && !document.querySelector('.seabed'))
                        w.early++;
        }).observe(document, { childList: true, subtree: true });
    });
    // The font late: the seabed waits for it
    await page.route(/\.woff2$/, async (route) => {
        await new Promise((done) => setTimeout(done, 3000));
        await route.continue();
    });
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached({ timeout: 10_000 });
    expect(await page.evaluate<number>('early')).toBe(0);
});

test('the floor spans the window, and is drawn again across a new width', async ({ page }) => {
    // Its rows reach across the floor's plane, and no further than one more character
    const spans = ({ cols, drawn, plane }: Awaited<ReturnType<typeof floor>>) =>
        drawn >= plane && drawn < plane + drawn / cols;
    await answer(page, { fish: ordinary(24) });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const wide = await floor(page);
    expect(spans(wide)).toBe(true);
    await page.setViewportSize({ width: 390, height: 800 });
    await expect.poll(async () => (await floor(page)).cols).toBeLessThan(wide.cols);
    expect(spans(await floor(page))).toBe(true);
    // The far dunes drawn again stay under the far fish: some of the 24 swim there
    await expect(page.locator('.plane-far .fish').first()).toBeAttached();
    expect(
        await page.evaluate(() => {
            const far = [...document.querySelectorAll('.plane-far > *')];
            return (
                far.indexOf(document.querySelector('.seabed-back')!) < far.findIndex((part) => part.matches('.fish'))
            );
        })
    ).toBe(true);
});

test('a floor not shown as the page loads is laid out without an error, and drawn on its next layout', async ({
    page
}) => {
    // Its columns cannot be measured meanwhile; a new width lays it out again
    await page.addInitScript(addRules, '.plane-floor { display: none !important }');
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached();
    await page.evaluate(() => {
        document.adoptedStyleSheets = [];
    });
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect.poll(async () => (await floor(page)).drawn).toBeGreaterThan(900);
});

test('the seabed rests while the tank is out of sight, and moves again once back', async ({ page }) => {
    // A floor where things move
    await seedRandom(page, 0.5);
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached();
    const states = () =>
        page.evaluate(() => [
            ...new Set(
                document
                    .getAnimations()
                    .filter((animation) => {
                        const target = (animation.effect as KeyframeEffect | null)?.target;
                        return target?.closest('.seabed, .seabed-back');
                    })
                    .map((animation) => animation.playState)
            )
        ]);
    await expect.poll(states).toContain('running');
    // Moved off the screen, without a new size: nothing to lay out again
    await page.evaluate(() => (document.querySelector<HTMLElement>('.tank')!.style.translate = '0 -300vh'));
    await expect.poll(states).toEqual(['paused']);
    await page.evaluate(() => (document.querySelector<HTMLElement>('.tank')!.style.translate = ''));
    await expect.poll(states).toContain('running');
});

test('the seabed is hidden from assistive tech, and a footer link’s ring is in its own ink', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached();
    const hidden = await page.evaluate(() =>
        [...document.querySelectorAll('.seabed, .seabed-back, .seabed-sediment, .seabed svg')].every((part) =>
            part.closest('[aria-hidden="true"]')
        )
    );
    expect(hidden).toBe(true);
    const link = page.locator('.foot a').first();
    await link.focus();
    const ring = await link.evaluate((element) => {
        const style = getComputedStyle(element);
        return { shown: element.matches(':focus-visible'), style: style.outlineStyle, outline: style.outlineColor };
    });
    const ink = await link.evaluate((element) => getComputedStyle(element).color);
    // The site's ring, in the link's colour rather than the signal's
    expect(ring).toEqual({ shown: true, style: 'solid', outline: ink });
});

test('in forced colours, the sand and the footer lie on the page’s own ground', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached();
    // The rocks only on a floor with a reef; few floors draw a cave, so one is added
    const grounds = await page.evaluate(() => {
        const cave = document.createElement('span');
        cave.className = 'sb-cave';
        document.querySelector('.seabed-grid')!.append(cave);
        return [...document.querySelectorAll('.seabed-ground, .seabed-rock, .sb-cave, .seabed-dunes, .foot')].map(
            (part) => {
                const style = getComputedStyle(part);
                return `${style.backgroundImage} ${style.backgroundColor}`;
            }
        );
    });
    expect(grounds.length).toBeGreaterThanOrEqual(4);
    expect(new Set(grounds).size).toBe(1);
    expect(grounds[0]).toMatch(/^none rgb\(/);
});

test('a motif draws its tones lighter and darker, and in forced colours all in its character’s one colour', async ({
    page
}) => {
    // In pixels and in low poly (docs/adr/0032-ascii-and-pixel-art-mixed.md, docs/adr/0076-low-poly-on-the-seabed.md),
    // each in more than one tone
    await openWith(page, `${MOTIF}:not(.motif-facets):has(path + path)`, `${MOTIF}.motif-facets:has(path + path)`);
    const fills = () =>
        page.locator(MOTIF).evaluateAll((drawn) =>
            drawn.map((motif) => ({
                isFacets: motif.classList.contains('motif-facets'),
                colour: getComputedStyle(motif).color,
                fills: [...new Set([...motif.querySelectorAll('path')].map((path) => getComputedStyle(path).fill))]
            }))
        );
    for (const style of [false, true])
        expect((await fills()).some(({ isFacets, fills: tones }) => isFacets === style && tones.length > 1)).toBe(true);
    await page.emulateMedia({ forcedColors: 'active' });
    await expect
        .poll(async () => (await fills()).filter(({ colour, fills: tones }) => tones.join() !== colour))
        .toEqual([]);
});

test('pixel art is drawn as square pixels, a path per letter, sized from its rows (src/tank/pixel-art/svg.ts)', async ({
    page
}) => {
    await openWith(page, `${MOTIF}:not(.motif-facets)`, '.seabed svg.seabed-pixels');
    const drawings = await page.evaluate(() =>
        [...document.querySelectorAll<SVGSVGElement>('svg.motif:not(.motif-facets), svg.seabed-pixels')].map((svg) => {
            const [, , across, down] = svg.getAttribute('viewBox')!.split(' ').map(Number);
            const paths = [...svg.querySelectorAll('path')];
            return {
                motif: svg.classList.contains('motif'),
                // Two CSS pixels a pixel, its rows the viewBox
                scale: [Number(svg.getAttribute('width')) / across!, Number(svg.getAttribute('height')) / down!],
                hidden: svg.getAttribute('aria-hidden'),
                // Each path a run of unit squares, its letter told by its class and its fill
                squares: paths.every((path) => /^(M\d+ \d+h1v1h-1z)+$/.test(path.getAttribute('d')!)),
                letters: paths.map((path) => `${path.getAttribute('class') ?? ''}|${path.getAttribute('fill')}`)
            };
        })
    );
    for (const { motif, scale, hidden, squares, letters } of drawings) {
        expect(scale).toEqual([2, 2]);
        expect(hidden).toBe('true');
        expect(squares).toBe(true);
        // A motif's tones by class, one path each, in its character's colour; a figure's letters by their palette's
        if (!motif) continue;
        expect(new Set(letters).size).toBe(letters.length);
        for (const letter of letters) expect(letter).toMatch(/^(motif-(light|dark|tip))?\|currentColor$/);
    }
});

/** Checks that these shapes come in shades of one colour, several of them: in each of its shares of the text's, one
 * alone, whatever the thing. */
async function checkShades(page: Page, shapes: string): Promise<void> {
    const shades = async () => {
        const inks = await page.locator(shapes).evaluateAll((paths) =>
            paths.map((path) => {
                const style = getComputedStyle(path);
                return { share: style.getPropertyValue('--text-share'), fill: style.fill };
            })
        );
        const same = [...Map.groupBy(inks, ({ share }) => share).values()];
        return same.map((each) => new Set(each.map(({ fill }) => fill)).size);
    };
    // A media change reaches the page a moment later
    await expect.poll(async () => new Set(await shades())).toEqual(new Set([1]));
    expect((await shades()).length).toBeGreaterThan(3);
}

test('what takes the light in pixels is drawn as square pixels, a path per tone, in its tones by theme and in shades of grey in forced colours (src/tank/low-poly/svg.ts)', async ({
    page
}) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    // A rock, and what grows round it
    await openWith(page, `${CUT_ROCK}.relief`, '.seabed .relief:not(.seabed-cut)');
    const drawings = () =>
        page.evaluate(() =>
            [...document.querySelectorAll<SVGSVGElement>('.seabed .relief')].map((svg) => {
                const [, , across, down] = svg.getAttribute('viewBox')!.split(' ').map(Number);
                const paths = [...svg.querySelectorAll('path')];
                const styles = paths.map((path) => getComputedStyle(path));
                return {
                    // Two CSS pixels a pixel
                    scale: [Number(svg.getAttribute('width')) / across!, Number(svg.getAttribute('height')) / down!],
                    hidden: svg.getAttribute('aria-hidden'),
                    rendering: getComputedStyle(svg).shapeRendering.toLowerCase(),
                    squares: paths.every((path) => /^(M\d+ \d+h(\d+)v1h-\d+z)+$/.test(path.getAttribute('d')!)),
                    strokes: [...new Set(styles.map(({ stroke }) => stroke))],
                    fills: styles.map(({ fill }) => fill)
                };
            })
        );
    const night = await drawings();
    for (const { fills, ...drawn } of night) {
        expect(drawn).toEqual({
            scale: [2, 2],
            hidden: 'true',
            rendering: 'crispedges',
            squares: true,
            strokes: ['none']
        });
        expect(new Set(fills).size).toBeGreaterThan(1);
    }
    // A media change reaches the page a moment later: each reading waits for its own
    await page.emulateMedia({ colorScheme: 'light' });
    await expect
        .poll(async () => (await drawings()).filter(({ fills }, at) => fills.join() === night[at]?.fills.join()))
        .toEqual([]);
    await page.emulateMedia({ forcedColors: 'active' });
    await checkShades(page, '.seabed .relief > path');
});

test('low poly is drawn as flat faces, a pixel a unit, closed by lines of their own colour, in its tones by theme and in shades of grey in forced colours (src/tank/low-poly/svg.ts)', async ({
    page
}) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    // A rock, and what stands round it
    await openWith(page, `${CUT_ROCK}.seabed-facets`, '.seabed .seabed-facets:not(.seabed-cut)');
    const drawings = () =>
        page.evaluate(
            ({ rock, narrowest }) => {
                // A column as the page draws it: a character's advance
                const probe = document.createElement('pre');
                probe.className = 'seabed-measure';
                probe.textContent = 'x'.repeat(100);
                document.querySelector('.seabed')!.append(probe);
                const cell = probe.getBoundingClientRect().width / 100;
                probe.remove();
                return [...document.querySelectorAll<SVGSVGElement>('.seabed svg:has(> .facet)')].map((svg) => {
                    const [, , across, down] = svg.getAttribute('viewBox')!.split(' ').map(Number);
                    const paths = [...svg.querySelectorAll<SVGPathElement>('.facet')];
                    const styles = paths.map((path) => getComputedStyle(path));
                    const isRock = svg.matches(rock);
                    return {
                        isRock,
                        // A rock is as wide as its columns, drawn over the narrowest; the rest of it is as drawn
                        scale: [
                            isRock
                                ? Number(((Number(svg.getAttribute('width')) * narrowest) / across! / cell).toFixed(2))
                                : Number(svg.getAttribute('width')) / across!,
                            Number(svg.getAttribute('height')) / down!
                        ],
                        hidden: svg.getAttribute('aria-hidden'),
                        rendering: getComputedStyle(svg).shapeRendering,
                        shapes: paths.every((path) => /^(M[\d. -]+(L[\d. -]+){2,}z)+$/.test(path.getAttribute('d')!)),
                        closed: styles.every(({ fill, stroke }) => fill === stroke),
                        fills: styles.map(({ fill }) => fill)
                    };
                });
            },
            { rock: CUT_ROCK, narrowest: GRID.narrowest }
        );
    const night = await drawings();
    for (const { scale, hidden, rendering, shapes, closed, fills } of night) {
        expect(scale).toEqual([1, 1]);
        expect(hidden).toBe('true');
        expect(rendering).toBe('auto');
        expect(shapes).toBe(true);
        expect(closed).toBe(true);
        expect(new Set(fills).size).toBeGreaterThan(1);
    }
    // A media change reaches the page a moment later: each reading waits for its own
    await page.emulateMedia({ colorScheme: 'light' });
    await expect
        .poll(async () => (await drawings()).filter(({ fills }, at) => fills.join() === night[at]?.fills.join()))
        .toEqual([]);
    const day = await drawings();
    expect(day.map(({ fills }) => fills.length)).toEqual(night.map(({ fills }) => fills.length));
    await page.emulateMedia({ forcedColors: 'active' });
    await checkShades(page, '.seabed .facet');
});

test('the seabed keeps its own spacing under the visitor’s text spacing, its characters on their columns', async ({
    page
}) => {
    await page.goto('/');
    await expect(page.locator('.seabed-grid')).toBeAttached();
    await page.evaluate(addRules, TEXT_SPACING);
    // A new width lays it out again, measured under the new rules
    await page.setViewportSize({ width: 1100, height: 800 });
    const fit = async () =>
        page.evaluate(() => {
            const grid = document.querySelector('.seabed-grid')!;
            const lines = grid.textContent.split('\n');
            const box = grid.getBoundingClientRect();
            const layer = document.querySelector('.seabed')!.getBoundingClientRect();
            return {
                rows: Math.round(box.height / lines.length),
                // Every floor has an anemone: a tentacle's beads 0.8 of its 15 px apart
                tentacle: getComputedStyle(document.querySelector('.seabed .tentacle')!).lineHeight,
                width: Math.abs(box.width - layer.width) < box.width / lines[0]!.length
            };
        });
    await expect.poll(fit).toEqual({ rows: 12, tentacle: '12px', width: true });
});

test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('every small creature stands on the sand: solid sand just under its foot, none over it', async ({ page }) => {
        let checked = 0;
        // Floors from a few seeds, still, so each creature is where it was laid; a seahorse swims in the kelp
        for (const value of [0.1, 0.3, 0.5, 0.7, 0.9]) {
            await seedRandom(page, value);
            await page.goto('/');
            await expect(page.locator('.seabed-grid')).toBeAttached();
            const feet = await page.evaluate((rock) => {
                // Hit-tests the floor's shapes, which the page leaves to the pointer's way otherwise
                for (const element of document.querySelectorAll<HTMLElement>('.seabed *'))
                    element.style.pointerEvents = 'auto';
                const rocks = `.seabed-rock, ${rock} > path`;
                const solids = (x: number, y: number) =>
                    document.elementsFromPoint(x, y).filter((shape) => shape.matches(`.seabed-ground, ${rocks}`));
                const width = document.documentElement.clientWidth;
                return (
                    [
                        ...document.querySelectorAll(
                            `.seabed > svg:not(.seabed-seahorse, .sb-sway, ${rock}), .seabed-shrimp > :first-child, .seabed-chest > :first-child`
                        )
                    ]
                        .map((element) => element.getBoundingClientRect())
                        .filter(({ left, right }) => left >= 0 && right <= width)
                        // Worms and corals on a rock root in it
                        .filter(
                            ({ left, right, bottom }) =>
                                !solids((left + right) / 2, bottom + 6).some((shape) => shape.matches(rocks))
                        )
                        .map(({ left, right, bottom }) => {
                            const xs = [left + 4, (left + right) / 2, right - 4];
                            return {
                                under: xs.every((x) => solids(x, bottom + 6).length),
                                over: xs.some((x) => solids(x, bottom - 2).length)
                            };
                        })
                );
            }, CUT_ROCK);
            for (const foot of feet) expect(foot).toEqual({ under: true, over: false });
            checked += feet.length;
        }
        expect(checked).toBeGreaterThan(3);
    });

    test('the seabed is drawn, still, and no crab crosses it', async ({ page }) => {
        // Floors from a few seeds, until some have a crab: it keeps away
        let crabs = 0;
        for (const value of [0.1, 0.3, 0.5, 0.7, 0.9]) {
            await seedRandom(page, value);
            await page.goto('/');
            await expect(page.locator('.seabed-grid')).toBeAttached();
            expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
            for (const crab of await page.locator('.seabed-crab').all()) {
                await expect(crab).toBeHidden();
                crabs++;
            }
        }
        expect(crabs).toBeGreaterThan(0);
    });
});
