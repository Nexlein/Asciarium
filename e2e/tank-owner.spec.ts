// The owner's fish, #0 (docs/adr/0068-the-owner-s-fish.md), as the production build serves it: it comes seconds after
// the others, crowned, its name and its tag under it, then leaves; its card in gold, its tag in the list.
import type { Page } from '@playwright/test';
import { OWNER_TAG } from '../shared/owner.ts';
import { en } from '../src/i18n/en.ts';
import { VISITS } from '../src/tank/world/school/school.ts';
import { OWNERS, ordinary } from '../tests/fixtures.ts';
import { answer, answerFound, answerSearch } from './answers.ts';
import { expect, test } from './fixtures.ts';
import {
    KING,
    TEXT_SPACING,
    addRules,
    bootPaused,
    cardCoversList,
    castSize,
    playUntil,
    seedRandom,
    seedSequence
} from './tank.ts';

/** The owner's fish and `count` others, the highest number first. */
const withOwners = (count: number) => [...ordinary(count), OWNERS];

/** The page a link to the owner's fish opens, held still, three others in the tank: its card open, in this style. */
async function openOnOwners(page: Page, style: keyof typeof KING = 'characters', draw: number = KING[style].draw) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedRandom(page, draw);
    await answer(page, { fish: withOwners(3) });
    await answerFound(page, withOwners(3));
    await page.goto('/fish/0');
}

test.describe("the owner's fish", () => {
    test('comes seconds after the others in gold bubbles, crowned, its name and tag under it, and leaves for a fish that waits', async ({
        page
    }) => {
        // More than a minute of the tank's time, played frame by frame: a visit where it stays little
        test.slow();
        await answer(page, { fish: withOwners(40) });
        await bootPaused(page, 8);
        await page.goto('/');
        const cast = await castSize(page);
        const fish = page.locator('.tank .fish');
        // By its name: a half-turn that scrambles its characters has it lose its crown a moment
        const owners = page.locator('.tank .fish', { has: page.locator('.fish-owner') });
        await expect(fish).toHaveCount(cast);
        await expect(owners).toHaveCount(0);
        const gold = page.locator('.tank .bubble-gold');
        await expect(gold).toHaveCount(0);
        // Past VISITS.first (src/tank/world/school/school.ts) and the page's arrival
        await playUntil(page, () => owners.count(), 1, 40, 2);
        await expect(owners.locator('.fish-owner')).toHaveText(`${OWNERS.name}${OWNER_TAG}`);
        // Its trail rises once it shows in the water (FANFARE, src/tank/world/sim/bubbles.ts)
        await playUntil(page, async () => (await gold.count()) >= 3, true, 20);
        // Over the others of its plane, which would swim across its name
        await expect(owners).toHaveCSS('z-index', '1');
        await playUntil(page, () => owners.locator('.crown').count(), 1, 5);
        await expect(owners.locator('[data-bone]').first()).toBeAttached();
        // Light glints on its crown, unless the tank is paused
        const glint = owners.locator('.crown-glint').first();
        await expect(glint).toHaveCSS('animation-name', 'crown-glint');
        await page.getByRole('button', { name: en.controls.pause }).click();
        await expect(glint).toHaveCSS('animation-name', 'none');
        await page.getByRole('button', { name: en.controls.pause }).click();
        // Past VISITS.stay
        await playUntil(page, () => owners.count(), 0, VISITS.stay[1] + 30, 5);
    });

    test("held still, starts clear of the words, which would hide it, as the visitor's own does", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const fish = withOwners(30);
        await answer(page, { fish }, fish[4]);
        for (const seed of [1, 2, 3, 4]) {
            await seedSequence(page, seed);
            await page.goto('/');
            await castSize(page);
            // The buttons, the words' last line on a phone, whose fish swim under them
            const words = await page.locator('.intro-fish').boundingBox();
            for (const name of ['.fish-owner', '.fish-own']) {
                const swims = page.locator('.tank .fish', { has: page.locator(name) }).locator('.fish-line');
                const line = await swims.boundingBox();
                expect(line!.y + line!.height / 2, `seed ${seed}, ${name}`).toBeGreaterThan(words!.y + words!.height);
            }
        }
    });

    test('has its card in gold, its tag there and in the list, said with its name', async ({ page }) => {
        await openOnOwners(page);
        const card = page.locator('.card');
        await expect(card.locator('.card-name')).toHaveText(OWNERS.name);
        await expect(card).toHaveClass(/card-owner/);
        await expect(card.locator('.mark-owner')).toHaveText(OWNER_TAG);
        await expect(card.locator('.crown')).toHaveCount(1);
        await expect(card.locator('.crown-glint').first()).toHaveCSS('animation-name', 'none');
        await page.getByRole('button', { name: en.tank.list }).click();
        const rows = page.getByRole('option');
        await expect(rows).toHaveCount(4);
        // Open, the list has the card step aside, though held still no frame moves it: out of sight on a phone, whose
        // list takes the place of any card, else off its rows
        expect(await cardCoversList(page)).toBe(false);
        await expect(rows.last().locator('.mark-owner')).toHaveText(OWNER_TAG);
        await expect(
            page.getByRole('option', { name: new RegExp(`${OWNERS.name}, #0, .*${OWNER_TAG}`) })
        ).toBeVisible();
        // The gold is its own: another fish's card is back to plain glass
        await rows.first().click();
        await expect(card).not.toHaveClass(/card-owner/);
        await expect(rows.first().locator('.mark-owner')).toHaveCount(0);
    });

    for (const style of ['characters', 'pixels', 'facets'] as const)
        test(`keeps its crown on its skull under a visitor's own text spacing, in ${style}`, async ({ page }) => {
            await openOnOwners(page, style);
            await expect(page.locator(`.card ${KING[style].shows}`).first()).toBeVisible();
            const skull = page.locator('.card [data-bone]', { has: page.locator('.crown') });
            // The skull's width, and where its crown stands from its left and its top
            const measure = () =>
                skull.evaluate((element) => {
                    const { x, y, width } = element.getBoundingClientRect();
                    const crown = element.querySelector('.crown')!.getBoundingClientRect();
                    return [width, crown.x - x, crown.y - y].map((each) => each.toFixed(1));
                });
            const before = await measure();
            await page.evaluate(addRules, TEXT_SPACING);
            await expect(page.locator('.card .card-name')).not.toHaveCSS('letter-spacing', 'normal');
            expect(await measure()).toEqual(before);
        });

    // How its jaw opens in each style that is drawn, a pixel down, or turned; and a draw that has it come so, and eat
    // soon
    for (const [style, draw, opened] of [
        ['pixels', KING.pixels.draw, '0px 1px none'],
        ['facets', 0.62, 'none 11deg']
    ] as const)
        test(`opens its jaw on a crumb, its skull whole, in ${style}`, async ({ page, desktopOnly }) => {
            desktopOnly('a mouse');
            // Minutes of the tank's time, played as fast as the engine draws them
            test.slow();
            await answer(page, { fish: [OWNERS] });
            await bootPaused(page, 3);
            await seedRandom(page, draw);
            await page.goto('/');
            const king = page.locator('.tank .fish');
            await playUntil(page, () => king.count(), 1, 40, 2);
            await expect(king.locator('.bone-drawing')).toHaveCount(9);
            // As it swims, its tail, its spine and its ribs bend with its wave, its skull in one piece
            const straight = await king.locator('.bone-drawing').evaluateAll((parts) => {
                const flat = parts.map((part) => new DOMMatrix(getComputedStyle(part).transform).isIdentity);
                return parts[0]!.parentElement!.dataset.facing === 'right' ? flat : flat.toReversed();
            });
            expect(straight).toEqual([false, false, false, false, false, false, true, true, true]);
            // A gulp lasts less than a look from here: the page notes it, its jaw then and how many parts are drawn
            const gulp = await page.evaluateHandle(() => {
                const seen: { jaw?: string; parts?: number } = {};
                const tank = document.querySelector('.tank')!;
                new MutationObserver(() => {
                    const jaw = tank.querySelector('.fish-gulping .bone-jaw');
                    if (!jaw) return;
                    const { translate, rotate } = getComputedStyle(jaw);
                    seen.jaw = `${translate} ${rotate}`;
                    seen.parts = tank.querySelectorAll('.bone-drawing').length;
                }).observe(tank, { subtree: true, attributeFilter: ['class'] });
                return seen;
            });
            const seen = () => gulp.evaluate((each) => ({ ...each }));
            await page.getByRole('button', { name: en.tank.feed }).click();
            // Crumbs all along its way, until it is hungry and takes one
            for (let waited = 0; waited < 160 && !(await seen()).jaw; waited += 4) {
                const box = await page.locator('.tank').boundingBox();
                if (box) await page.mouse.click(box.x + box.width * (0.1 + ((waited / 4) % 5) * 0.2), box.y + 200);
                await page.clock.runFor(4000);
            }
            expect(await seen()).toEqual({ jaw: opened, parts: 9 });
        });

    test('in pixels, is one drawing with no gap, over characters that keep their room unseen', async ({ page }) => {
        await openOnOwners(page, 'pixels');
        const parts = page.locator('.card .bone-drawing');
        await expect(parts).toHaveCount(9);
        const boxes = await parts.evaluateAll((all) =>
            all.map((part) => {
                const { left, right, top, bottom } = part.getBoundingClientRect();
                return { left, right, middle: (top + bottom) / 2 };
            })
        );
        for (const [at, { left, middle }] of boxes.entries()) {
            if (at) expect(Math.abs(left - boxes[at - 1]!.right)).toBeLessThan(0.1);
            expect(Math.abs(middle - boxes[0]!.middle)).toBeLessThan(0.1);
        }
        const glyph = page.locator('.card [data-bone="drawing"]').first();
        await expect(glyph).toHaveCSS('-webkit-text-fill-color', 'rgba(0, 0, 0, 0)');
        // Each part in the fish's own colour, its tail and its eye a hue, its bones the ink, with tones of it
        const hues = (at: number) =>
            parts.nth(at).evaluate((part) => {
                const paths = [...part.querySelectorAll('path')];
                return [...new Set(paths.map((path) => path.dataset.hue ?? 'ink'))].toSorted();
            });
        expect(await hues(0)).toEqual([String(OWNERS.colours.tail)]);
        expect(await hues(3)).toEqual(['ink']);
        expect(await hues(7)).toEqual([String(OWNERS.colours.eye), 'ink']);
        const fills = await parts
            .nth(3)
            .evaluate((part) => [...part.querySelectorAll('path')].map((path) => getComputedStyle(path).fill));
        // A rib's bone, its lit tip and its dark one
        expect(fills).toHaveLength(3);
        expect(new Set(fills).size).toBe(3);
    });

    test("in low poly, takes its light's tones in the theme's colours, each face closed on the next", async ({
        page
    }) => {
        await openOnOwners(page, 'facets');
        await expect(page.locator('.card .bone-drawing')).toHaveCount(9);
        for (const [theme, own] of [
            ['midnight', '--night'],
            ['daylight', '--day']
        ] as const) {
            const looks = await page.evaluate(
                ([id, name]) => {
                    document.documentElement.dataset.theme = id;
                    const probe = document.body.appendChild(document.createElement('span'));
                    const seen = [...document.querySelectorAll<SVGPathElement>('.card .facet')].map((path) => {
                        probe.style.color = path.style.getPropertyValue(name);
                        const { fill, stroke } = getComputedStyle(path);
                        return { fill, stroke, told: getComputedStyle(probe).color };
                    });
                    probe.remove();
                    return seen;
                },
                [theme, own] as const
            );
            for (const { fill, stroke, told } of looks) expect([fill, stroke]).toEqual([told, told]);
            expect(new Set(looks.map(({ fill }) => fill)).size).toBeGreaterThan(8);
        }
    });

    test('in low poly, is lit from the same side whichever way it swims', async ({ page }) => {
        // A draw that has it swim to the left, its card's facing right
        await openOnOwners(page, 'facets', 0.182);
        await expect(page.locator('.tank .fish [data-bone][data-facing="left"]')).toHaveCount(9);
        /** The tone of each of its faces there, by its shape: the styles mirror a drawing that faces left. */
        const tonesOf = (place: string) =>
            page
                .locator(`${place} .bone-facets > .facet`)
                .evaluateAll((all) =>
                    Object.fromEntries(
                        all.flatMap((path) =>
                            (path.getAttribute('d')!.match(/[^z]+/g) ?? []).map((shape) => [
                                shape,
                                (path as SVGElement).style.getPropertyValue('--night')
                            ])
                        )
                    )
                );
        const [right, left] = [await tonesOf('.card'), await tonesOf('.tank .fish')];
        expect(Object.keys(left).toSorted()).toEqual(Object.keys(right).toSorted());
        // Shown mirrored, the faces that lean to the light are others
        const moved = Object.keys(right).filter((shape) => right[shape] !== left[shape]);
        expect(moved.length).toBeGreaterThan(20);
    });

    test('in pixels, out of sight on a phone as its card is, whose place the list takes', async ({
        page,
        mobileOnly
    }) => {
        mobileOnly('a list in the place of the card');
        await openOnOwners(page, 'pixels');
        const part = page.locator('.card .bone-drawing').first();
        await expect(part).toBeVisible();
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(page.getByRole('option')).toHaveCount(4);
        expect(await cardCoversList(page)).toBe(false);
        await expect(part).toHaveCSS('visibility', 'hidden');
    });

    test("in forced colours, its skeleton in pixels takes the text's one, its eye alone in its socket", async ({
        page
    }) => {
        await page.emulateMedia({ forcedColors: 'active' });
        await openOnOwners(page, 'pixels');
        const paths = page.locator('.card .bone-drawing > path');
        await expect(paths.first()).toBeAttached();
        const looks = await paths.evaluateAll((all) =>
            all.map((path) => {
                const { color, fill } = getComputedStyle(path);
                return { color, fill, glows: path.classList.contains('motif-glow') };
            })
        );
        expect(new Set(looks.map(({ color }) => color)).size).toBe(1);
        const glows = looks.filter((look) => look.glows);
        expect(glows.length).toBeGreaterThan(0);
        for (const { fill } of glows) expect(fill).toBe('none');
        // No plate behind a character: it would cover the bones of the one before. WebKit lays none, and knows no such
        // property
        const plate = await page
            .locator('.card [data-bone="drawing"]')
            .first()
            .evaluate((glyph) => getComputedStyle(glyph).getPropertyValue('forced-color-adjust') || 'none');
        expect(plate).toBe('none');
    });

    test("in forced colours, its skeleton in low poly takes shades of the text's one, its socket the window's", async ({
        page
    }) => {
        await page.emulateMedia({ forcedColors: 'active' });
        await openOnOwners(page, 'facets');
        await expect(page.locator('.card .bone-drawing')).toHaveCount(9);
        const looksIn = (place: string) =>
            page.evaluate((within) => {
                const probe = document.body.appendChild(document.createElement('span'));
                // Mixed as the styles mix it, for the same notation, and not forced
                probe.style.setProperty('forced-color-adjust', 'none');
                probe.style.color = 'color-mix(in oklab, CanvasText 0%, Canvas)';
                const paths = [...document.querySelectorAll<SVGPathElement>(`${within} .bone-facets > .facet`)];
                return {
                    looks: paths.map((path) => ({
                        share: path.style.getPropertyValue('--text-share'),
                        fill: getComputedStyle(path).fill
                    })),
                    canvas: getComputedStyle(probe).color
                };
            }, place);
        for (const place of ['.card', '.tank']) {
            const { looks, canvas } = await looksIn(place);
            const [sockets, others] = [true, false].map(
                (isSocket) =>
                    new Set(looks.filter(({ share }) => (share === '0%') === isSocket).map(({ fill }) => fill))
            );
            expect([...sockets!], place).toEqual([canvas]);
            expect(others!.size, place).toBeGreaterThan(3);
            expect([...others!], place).not.toContain(canvas);
        }
    });

    test('found by its link, comes in the bones and the crown it wears in the search', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await answer(page, { fish: ordinary(60) });
        await answerSearch(page, [{ ...OWNERS, links: { github: 'Nexlein' } }]);
        await page.goto('/');
        await castSize(page);
        await page.getByRole('button', { name: en.tank.list }).click();
        await page.getByRole('searchbox', { name: en.tank.searchLabel }).fill('Nexlein');
        await page.getByRole('button', { name: en.tank.search, exact: true }).click();
        /** What it wears there, facing right: its crown's lean, gold and place, and each of its bones, the rib's length
         * or the drawing, its shapes in any order: in low poly, its light falls otherwise on it facing left. */
        const dressOf = async (place: string) => {
            // The crown first, which is waited for
            const crown = await page
                .locator(`${place} .crown`)
                .evaluate(({ style }) =>
                    ['--back', '--gold-hue', '--along'].map((name) => style.getPropertyValue(name))
                );
            const bones = await page.locator(`${place} [data-bone]`).evaluateAll((all) => {
                const drawn = all.map((each) => {
                    const { bone, facing } = (each as HTMLElement).dataset;
                    const shapes = [...each.querySelectorAll('.bone-drawing > path')]
                        .flatMap((path) => path.getAttribute('d')!.match(/[^z]+/g) ?? [])
                        .toSorted();
                    return { facing, look: [bone, (each as HTMLElement).style.getPropertyValue('--rib'), ...shapes] };
                });
                return (drawn[0]?.facing === 'right' ? drawn : drawn.toReversed()).map(({ look }) => look);
            });
            return { crown, bones };
        };
        const worn = await dressOf('.fish-found');
        expect(worn.bones.length).toBeGreaterThan(4);
        await page.locator('.fish-found').click();
        // Off the tank: at rest over another fish once the list closes, the mouse would show that one's card
        await page.mouse.move(0, 0);
        await expect(page.locator('.card .card-name')).toHaveText(OWNERS.name);
        expect(await dressOf('.card')).toEqual(worn);
        expect(await dressOf('.tank .fish')).toEqual(worn);
    });
});
