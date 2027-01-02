// Making a fish (src/tank/maker/maker.ts), as the production build serves it: by keyboard and by mouse, the name
// checked before it goes, each refusal said, the new fish in the tank and the list at once, one pane under the words at
// a time.
import type { Locator, Page } from '@playwright/test';
import { TOKEN_MIN_AGE_MS } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { NAME_MAX } from '../shared/name.ts';
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { LAUNCH } from '../src/tank/world/ways/launch.ts';
import { ordinary } from '../tests/fixtures.ts';
import type { Refusal } from './answers.ts';
import { answer, answerMaking, named } from './answers.ts';
import { expect, statusOf, test } from './fixtures.ts';
import {
    QUIET,
    TEXT_SPACING,
    WAY,
    addRules,
    composedEscape,
    nextFrames,
    openMaker,
    seedRandom,
    settled,
    simWait
} from './tank.ts';

/** The fish the API makes in these tests: number 5, after named()'s four. */
const BULLE: Fish = {
    ...ordinary(5)[0]!,
    name: 'Bulle',
    tail: '}<',
    body: '(',
    eye: '°',
    size: 2,
    colours: { tail: 'ink', body: 0, eye: 0 }
};

/** Keeps what the name's error said each time the field takes the focus, and gives it: empty when the error is
 * written after, so a screen reader hears it once, from its live region, not again in the field's description. */
async function errorAtFocus(page: Page): Promise<() => Promise<string[]>> {
    await page.evaluate(() => {
        const w = window as typeof window & { errorAtFocus: string[] };
        w.errorAtFocus = [];
        document.querySelector('#maker-name')?.addEventListener('focus', () => {
            w.errorAtFocus.push(document.querySelector('#maker-error')?.textContent ?? '');
        });
    });
    return () => page.evaluate<string[]>('errorAtFocus');
}

/** How long to wait for the pane to close after a fish goes its way drawn at random: the slowest way's time, swum off
 * from the preview and coasting out (src/tank/world/ways/launch.ts). */
const GONE = simWait(LAUNCH.swim.took[1] + LAUNCH.coast);

/** A fish's characters at rest, out of their wave and tilt, in the tank's pixels, which the page's scrolling leaves
 * alone: their ends, their middle's height and their width. */
interface Spot {
    left: number;
    right: number;
    y: number;
    width: number;
}

/** What shows as the visitor's new fish comes into the water, as it is put there: the preview and the fish at rest,
 * the fish's tilt in degrees, and its name's ends in the tank's pixels and opacity. The words over the pane may have
 * changed then, which the pane makes up for before the frame is drawn (src/tank/maker/maker.ts): the preview is given
 * where the pane holds it, as high as it was when asked; and how far the pane has moved by then (`paneMoved`), read
 * once that frame is laid out, after the pane's own resize observer. Either undefined if the pane has closed by then: a
 * browser slow to draw may tell the swim's end only once the preview has coasted out. Ask before the fish is sent. */
function arrival(page: Page): Promise<{
    preview: Spot | undefined;
    fish: Spot;
    tilt: number;
    name: Spot & { opacity: number };
    paneMoved: number | undefined;
}> {
    return page.evaluate(() => {
        const water = document.querySelector('.tank')!;
        const pane = document.querySelector('.fish-maker')!;
        const paneTop = pane.getBoundingClientRect().top - water.getBoundingClientRect().top;
        return new Promise((resolve) => {
            new MutationObserver((_, watch) => {
                const fish = document.querySelector<HTMLElement>('.fish:has(.fish-own)');
                if (!fish) return;
                watch.disconnect();
                const tank = water.getBoundingClientRect();
                const inTank = (box: DOMRect, down = 0): Spot => ({
                    left: box.left - tank.x,
                    right: box.right - tank.x,
                    y: box.y + box.height / 2 - tank.y - down,
                    width: box.width
                });
                const spot = (line: HTMLElement, down = 0) => {
                    const wave = line.style.getPropertyValue('--beat');
                    line.style.removeProperty('--beat');
                    const boxes = [...line.querySelectorAll('.fish-part')].map((part) => part.getBoundingClientRect());
                    if (wave) line.style.setProperty('--beat', wave);
                    const left = Math.min(...boxes.map((box) => box.left));
                    const top = Math.min(...boxes.map((box) => box.top));
                    const right = Math.max(...boxes.map((box) => box.right));
                    const bottom = Math.max(...boxes.map((box) => box.bottom));
                    return inTank(new DOMRect(left, top, right - left, bottom - top), down);
                };
                const tilted = fish.style.transform;
                fish.style.transform = tilted.replace(/ rotate\([^)]*\)/, '');
                const name = fish.querySelector('.fish-own')!;
                const at = {
                    preview: (pane as HTMLElement).hidden
                        ? undefined
                        : spot(
                              document.querySelector('.maker-fish')!,
                              pane.getBoundingClientRect().top - tank.top - paneTop
                          ),
                    fish: spot(fish.querySelector('.fish-line')!),
                    tilt: Number(/rotate\(([-\d.]+)deg\)/.exec(tilted)?.[1] ?? 0),
                    name: { ...inTank(name.getBoundingClientRect()), opacity: Number(getComputedStyle(name).opacity) }
                };
                fish.style.transform = tilted;
                const laidOut = new ResizeObserver(() => {
                    laidOut.disconnect();
                    const paneNow = pane.getBoundingClientRect().top - water.getBoundingClientRect().top;
                    resolve({ ...at, paneMoved: (pane as HTMLElement).hidden ? undefined : paneNow - paneTop });
                });
                laidOut.observe(pane.parentElement!);
            }).observe(document.querySelector('.plane-mid')!, { childList: true });
        });
    });
}

/** How far the maker's pane has moved, and how much taller it is, at the first frame laid out after the count or the
 * line under it changes, as a fish let go from the side is said and counted (src/tank/own.ts), and whether the pane
 * was still open then: read in a resize observer that runs after the pane's own, which holds it where it was
 * (src/tank/maker/maker.ts). Those words change in the task that lets the fish go, and the pane's fade only starts at
 * the next frame: the pane is open then, however slowly the engine draws, and whenever the fish comes in. Ask before
 * the fish is sent. */
function paneAsWordsChange(page: Page): Promise<{ open: boolean; moved: number; grown: number }> {
    return page.evaluate(() => {
        const water = document.querySelector('.tank')!;
        const pane = document.querySelector<HTMLElement>('.fish-maker')!;
        const top = () => pane.getBoundingClientRect().top - water.getBoundingClientRect().top;
        const before = top();
        const height = pane.offsetHeight;
        return new Promise((resolve) => {
            const said = new MutationObserver(() => {
                said.disconnect();
                const laidOut = new ResizeObserver(() => {
                    laidOut.disconnect();
                    resolve({ open: !pane.hidden, moved: top() - before, grown: pane.offsetHeight - height });
                });
                laidOut.observe(pane.parentElement!);
            });
            for (const line of document.querySelectorAll('.intro-count, .intro-own'))
                said.observe(line, { subtree: true, childList: true, characterData: true });
        });
    });
}

/** The fish at the maker's top, as its characters read: its parts' words left out. */
const fishText = (pane: Locator) =>
    pane
        .locator('.maker-fish .fish-part')
        .allTextContents()
        .then((parts) => parts.join(''));

/** Opens the maker on the tank's fish, for a visitor with no fish, the API answering the fish sent with `made`. */
async function openWith(page: Page, ...made: Parameters<typeof answerMaking>[1][]) {
    await answer(page, { fish: named() });
    const sent = await answerMaking(page, ...made);
    await page.goto('/');
    return { ...(await openMaker(page)), sent };
}

/** Opens the maker for a fish that goes into the water `way`, as every draw at random then gives, named, the API
 * making it as sent; once the pane has slid in. */
async function makeToGo(page: Page, way: keyof typeof WAY) {
    await seedRandom(page, WAY[way]);
    const opened = await openWith(page, { asSent: BULLE });
    await opened.name.fill('Bulle');
    await settled(opened.pane);
    return opened;
}

/** The visitor's own fish in the tank, and what of it still moves on its own. */
function ownFish(page: Page) {
    const mine = page.locator('.fish', { has: page.locator('.fish-own') });
    const going = () =>
        mine.evaluate(
            (fish) => fish.getAnimations({ subtree: true }).filter((each) => each.playState !== 'finished').length
        );
    return { mine, line: mine.locator('.fish-line'), going };
}

/** The maker's link to the legal page: to that language's page, in a new tab, which screen readers hear */
async function checkLegalLink(pane: Locator, words: typeof en, href: string): Promise<void> {
    const link = pane.locator('.maker-legal');
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener');
    await expect(link).toHaveText(`${words.maker.legal} ${words.links.newTab}`);
    await expect(link.locator('.visually-hidden')).toHaveText(words.links.newTab);
}

test.describe('making a fish', () => {
    test('the keyboard names it, shapes it and sends it; it swims at once, in the list too, and the button goes', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        // Room for every field: on a shorter screen they scroll, and Firefox stops the Tab on what scrolls too
        await page.setViewportSize({ width: 1280, height: 800 });
        // Every draw at random gives 0: the maker starts from the first shapes, in the theme's ink
        await seedRandom(page, 0);
        await answer(page, { fish: named() });
        const sent = await answerMaking(page, { fish: BULLE });
        await page.goto('/');
        const button = page.getByRole('button', { name: en.maker.make });
        await button.focus();
        await page.keyboard.press('Enter');
        const pane = page.getByRole('form', { name: en.maker.title });
        const name = pane.getByRole('textbox', { name: en.maker.name });
        await expect(name).toBeFocused();
        await page.keyboard.type('Bulle');
        await expect(pane.locator('.maker-count')).toHaveText(`5/${NAME_MAX}`);
        // The count is read once, in the field's description, not in its name too
        await expect(name).toHaveAccessibleName(en.maker.name);
        await expect(name).toHaveAccessibleDescription(`5/${NAME_MAX}`);
        // The fish's parts are its tabs, before the name: the arrows show each part's panel
        const parts = pane.getByRole('tablist', { name: en.maker.parts });
        await page.keyboard.press('Shift+Tab');
        await expect(parts.getByRole('tab', { name: en.maker.tail })).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(parts.getByRole('tab', { name: en.maker.body })).toHaveAttribute('aria-selected', 'true');
        await expect(pane.getByRole('tabpanel', { name: en.maker.body })).toBeVisible();
        await page.keyboard.press('ArrowLeft');
        // The tail: its shapes by their names, the arrows move the choice
        const tail = pane.getByRole('tabpanel', { name: en.maker.tail });
        await page.keyboard.press('Tab');
        await expect(name).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(pane.getByRole('button', { name: en.maker.random })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(tail.getByRole('radio', { name: 'Forked' })).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(tail.getByRole('radio', { name: 'Curly' })).toBeChecked();
        await expect.poll(() => fishText(pane)).toBe('}<((°>');
        // Its colour, read by its name; the arrows move the choice
        await page.keyboard.press('Tab');
        await expect(tail.getByRole('button', { name: en.maker.same })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(tail.getByRole('radio', { name: en.maker.ink })).toBeFocused();
        // Back from the ink, the last: WebKit's arrows do not wrap round to the first
        await page.keyboard.press('ArrowLeft');
        await expect(tail.getByRole('radio', { name: 'pink' })).toBeChecked();
        // Sent from the name, with Enter: once the token is old enough
        await name.press('Enter');
        await expect
            .poll(() => sent)
            .toEqual([
                {
                    name: 'Bulle',
                    tail: '}<',
                    body: '(',
                    eye: '°',
                    size: 2,
                    colours: { tail: 353, body: 'ink', eye: 'ink' },
                    links: {},
                    website: '',
                    token: 'token-1'
                }
            ]);
        await expect(pane).toBeHidden();
        await expect(button).toBeHidden();
        await expect(page.locator('.intro-own')).toHaveText('Your fish Bulle swims in the tank.');
        await expect(page.locator('.intro-count')).toHaveText('5 fish');
        const list = page.getByRole('button', { name: en.tank.list });
        await expect(list).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('option').first()).toHaveAccessibleName(
            /^Bulle, #5, .*, Your fish, Newest, [^,]+$/
        );
    });

    test('a mouse picks the shapes and draws another fish; the name is checked before anything goes', async ({
        page
    }) => {
        const { pane, name, sent } = await openWith(page, { fish: BULLE });
        const preview = pane.locator('.maker-fish');
        const before = await preview.innerHTML();
        await pane.getByRole('button', { name: en.maker.random }).click();
        await expect.poll(() => preview.innerHTML()).not.toBe(before);
        // The preview is a picture: the fish drawn is said, part by part
        const drawn = pane.locator('.maker-surprise-said');
        await expect(drawn).toHaveAttribute('aria-live', 'polite');
        await expect(drawn).toHaveText(
            /^Tail: [a-z]+, [a-z ]+\. Body: [a-z]+, [a-z ]+\. Eye: [a-z]+, [a-z ]+\. Size: [a-z]+\.$/
        );
        await pane.locator('.maker-choice', { hasText: '>>' }).click();
        await expect(pane.getByRole('radio', { name: 'Double' })).toBeChecked();
        await expect.poll(() => fishText(pane)).toMatch(/^>>/);
        // No colour, the last swatch: the tail in the text's colour
        await pane.locator('#maker-panel-tail .maker-swatch-ink').click();
        await expect(pane.getByRole('radio', { name: en.maker.ink })).toBeChecked();
        await expect(pane.locator('.maker-part').first().locator('.fish-part')).toHaveClass(/fish-ink/);
        await pane.getByRole('tab', { name: en.maker.body }).click();
        await pane.locator('.maker-choice', { hasText: en.maker.sizes[4] }).click();
        await expect(pane.getByRole('radio', { name: en.maker.sizes[4] })).toBeChecked();
        // Nothing goes without a name the rules take: said under the field, which takes the focus first
        const heard = await errorAtFocus(page);
        const add = pane.getByRole('button', { name: en.maker.send });
        await add.click();
        await expect(name).toBeFocused();
        expect(await heard()).toEqual(['']);
        await expect(name).toHaveAttribute('aria-invalid', 'true');
        await expect(name).toHaveAccessibleDescription(`0/${NAME_MAX} ${en.maker.empty}`);
        await name.fill('Bulle Bulle Bulle!');
        await expect(pane.locator('.maker-count')).toHaveText(`18/${NAME_MAX}`);
        await expect(name).toHaveAccessibleDescription(`18/${NAME_MAX} ${en.maker.badCharacter}`);
        await name.fill('Bulle');
        await expect(name).not.toHaveAttribute('aria-invalid');
        expect(sent).toEqual([]);
        await add.click();
        await expect(pane).toBeHidden(GONE);
        expect(sent).toHaveLength(1);
        await expect(page.locator('.intro-own')).toHaveText('Your fish Bulle swims in the tank.');
    });

    for (const end of ['contextmenu', 'dragend']) {
        test(`a field left by a press that ends in "${end}", the button never let up, says its error too`, async ({
            page,
            desktopOnly
        }) => {
            desktopOnly('a mouse');
            await answer(page, { fish: ordinary(1) });
            await page.goto('/');
            const { pane, name } = await openMaker(page);
            await name.fill('Bulle!');
            await pane.locator('.maker-colour-legend').filter({ visible: true }).hover();
            await page.mouse.down();
            await expect(name).not.toBeFocused();
            await page.waitForTimeout(QUIET);
            await expect(name).not.toHaveAttribute('aria-invalid');
            await pane.dispatchEvent(end);
            await expect(name).toHaveAttribute('aria-invalid', 'true');
        });
    }

    test('the maker links the legal page, in a new tab, in each language, before a fish is sent', async ({ page }) => {
        const { pane } = await openWith(page, { fish: BULLE });
        await checkLegalLink(pane, en, '/legal.html');
        await page.goto('/fr/');
        await checkLegalLink((await openMaker(page, fr)).pane, fr, '/fr/legal.html');
    });

    test('one colour everywhere: pressed, every part takes the colour shown, and a colour picked then goes to all', async ({
        page
    }) => {
        // Every draw at random gives 0: every part in the theme's ink
        await seedRandom(page, 0);
        const { pane, name, sent } = await openWith(page, { fish: BULLE });
        const tail = pane.getByRole('tabpanel', { name: en.maker.tail });
        const same = tail.getByRole('button', { name: en.maker.same });
        await expect(same).toHaveAttribute('aria-pressed', 'false');
        // Surprise me draws each part's colour anew: it lets go of one colour everywhere
        await same.click();
        await expect(same).toHaveAttribute('aria-pressed', 'true');
        await pane.getByRole('button', { name: en.maker.random }).click();
        await expect(same).toHaveAttribute('aria-pressed', 'false');
        await tail.locator('.maker-choice', { has: page.getByRole('radio', { name: 'blue' }) }).click();
        await same.click();
        await expect(same).toHaveAttribute('aria-pressed', 'true');
        // Pressed in every part's panel; the body took the tail's blue, and its green goes to the tail too
        await pane.getByRole('tab', { name: en.maker.body }).click();
        const body = pane.getByRole('tabpanel', { name: en.maker.body });
        await expect(body.getByRole('button', { name: en.maker.same })).toHaveAttribute('aria-pressed', 'true');
        await expect(body.getByRole('radio', { name: 'blue' })).toBeChecked();
        await body.locator('.maker-choice', { has: page.getByRole('radio', { name: 'green' }) }).click();
        // Let go, a part's colour is its own again
        await body.getByRole('button', { name: en.maker.same }).click();
        await pane.getByRole('tab', { name: en.maker.eye }).click();
        const eye = pane.getByRole('tabpanel', { name: en.maker.eye });
        await expect(eye.getByRole('radio', { name: 'green' })).toBeChecked();
        await eye.locator('.maker-choice', { has: page.getByRole('radio', { name: 'pink' }) }).click();
        await name.fill('Bulle');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect.poll(() => sent.length).toBe(1);
        expect(sent[0]).toMatchObject({ colours: { tail: 145, body: 145, eye: 353 } });
    });

    test('a mouse over a choice shows it on the fish, and the fish as chosen once it leaves', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a mouse');
        // Every draw at random gives 0: the first tail, >< in the theme's ink
        await seedRandom(page, 0);
        const { pane } = await openWith(page);
        await expect.poll(() => fishText(pane)).toMatch(/^></);
        const double = pane.locator('.maker-choice', { hasText: '>>' });
        await double.hover();
        await expect.poll(() => fishText(pane)).toMatch(/^>>/);
        await expect(pane.getByRole('radio', { name: 'Double' })).not.toBeChecked();
        await pane.getByRole('button', { name: en.maker.random }).hover();
        await expect.poll(() => fishText(pane)).toMatch(/^></);
    });

    test('Enter sends only from the name: on a shape, a colour or a size, the fish is not sent half chosen', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        // Every draw at random a half: a drawn hue may be no swatch's, this one, cyan, is
        await seedRandom(page, 0.5);
        const { pane, name } = await openWith(page, { fish: BULLE });
        const chosen = (part: string, group: string) =>
            pane
                .getByRole('tabpanel', { name: part })
                .getByRole('group', { name: group })
                .getByRole('radio', { checked: true });
        // With no name, a send would say so and take the focus to the name: each control keeps it instead
        for (const [part, group] of [
            [en.maker.tail, en.maker.shape],
            [en.maker.tail, en.maker.colour],
            [en.maker.body, en.maker.size]
        ] as const) {
            await pane.getByRole('tab', { name: part }).click();
            const control = chosen(part, group);
            await control.focus();
            await page.keyboard.press('Enter');
            await expect(control).toBeFocused();
            await expect(name).not.toHaveAttribute('aria-invalid');
        }
        await name.press('Enter');
        await expect(name).toHaveAttribute('aria-invalid', 'true');
    });

    test.describe('refused', () => {
        test.use({ allowedErrors: [statusOf(400, 429, 500)] });

        test('a name the server refuses is said under the field, which takes the focus, as long as it stays', async ({
            page
        }) => {
            const { pane, name, sent } = await openWith(page, {
                status: 400,
                json: { error: 'bad-name', reason: 'refused' }
            } satisfies Refusal);
            await name.fill('Bulle');
            const heard = await errorAtFocus(page);
            await pane.getByRole('button', { name: en.maker.send }).click();
            await expect(name).toHaveAttribute('aria-invalid', 'true');
            await expect(name).toBeFocused();
            expect(await heard()).toEqual(['']);
            await expect(name).toHaveAccessibleDescription(`5/${NAME_MAX} ${en.maker.refused}`);
            await expect(pane.locator('.maker-error')).toHaveAttribute('aria-live', 'polite');
            await expect(pane).toBeVisible();
            // Left as it is, it stays refused, though the page's rules take it, and is not sent again
            await name.blur();
            await expect(name).toHaveAccessibleDescription(`5/${NAME_MAX} ${en.maker.refused}`);
            await pane.getByRole('button', { name: en.maker.send }).click();
            await expect(name).toBeFocused();
            await expect(name).toHaveAttribute('aria-invalid', 'true');
            await name.fill('Bulles');
            await expect(name).not.toHaveAttribute('aria-invalid');
            await name.fill('Bulle');
            await expect(name).toHaveAccessibleDescription(`5/${NAME_MAX} ${en.maker.refused}`);
            expect(sent).toHaveLength(1);
        });

        test('a name changed while the refused one was on its way: told, then the new one is free of it', async ({
            page
        }) => {
            const held = Promise.withResolvers<void>();
            const { pane, name, sent } = await openWith(page, {
                status: 400,
                json: { error: 'bad-name', reason: 'refused' },
                after: held.promise
            });
            await name.fill('Bulle');
            await pane.getByRole('button', { name: en.maker.send }).click();
            await expect.poll(() => sent.length).toBe(1);
            await name.fill('Bulle bleue');
            held.resolve();
            await expect(name).toHaveAttribute('aria-invalid', 'true');
            await name.blur();
            await expect(name).not.toHaveAttribute('aria-invalid');
        });

        test('a name refused in the same instant as it is sent keeps its error', async ({ page }) => {
            // The answer before the press on the button is over for the name it left, as on a slow device
            await page.clock.install();
            const { pane, name } = await openWith(page);
            await page.clock.runFor(TOKEN_MIN_AGE_MS);
            await page.evaluate(
                (refusal) => {
                    window.fetch = () => Promise.resolve(Response.json(refusal, { status: 400 }));
                },
                { error: 'bad-name', reason: 'refused' } satisfies Refusal['json']
            );
            await name.fill('Bulle');
            await pane.getByRole('button', { name: en.maker.send }).click();
            await expect(name).toHaveAttribute('aria-invalid', 'true');
            await page.clock.runFor(1000);
            await expect(name).toHaveAttribute('aria-invalid', 'true');
        });

        test('a name refused once the visitor went elsewhere: said under the field, the focus left where they put it', async ({
            page,
            desktopOnly
        }) => {
            desktopOnly('a keyboard');
            const held = Promise.withResolvers<void>();
            const { pane, name, sent } = await openWith(page, {
                status: 400,
                json: { error: 'bad-name', reason: 'refused' },
                after: held.promise
            });
            await name.fill('Bulle');
            await name.press('Enter');
            await expect.poll(() => sent.length).toBe(1);
            const other = page.getByRole('link', { name: en.controls.otherLanguage });
            await other.focus();
            held.resolve();
            await expect(name).toHaveAccessibleDescription(`5/${NAME_MAX} ${en.maker.refused}`);
            await expect(pane).toBeVisible();
            await expect(other).toBeFocused();
        });

        for (const [refusal, said] of [
            [{ status: 429, json: { error: 'too-many' } }, en.maker.tooMany],
            [{ status: 429, json: { error: 'tank-full' } }, en.maker.tankFull],
            [{ status: 500, json: { error: 'server-error' } }, en.maker.failed]
        ] satisfies [Refusal, string][]) {
            test(`${refusal.json.error} is said in the pane, which stays open`, async ({ page }) => {
                const { pane, name, button } = await openWith(page, refusal);
                await name.fill('Bulle');
                await pane.getByRole('button', { name: en.maker.send }).click();
                await expect(pane.getByRole('status')).toHaveText(said);
                await expect(pane).toBeVisible();
                await expect(button).toBeVisible();
            });
        }

        test('a refusal brings a new token at once, so trying again waits for nothing', async ({ page }) => {
            await page.clock.install();
            let tokens = 0;
            page.on('requestfinished', (request) => {
                if (request.url().endsWith('/api/form-token')) tokens += 1;
            });
            const { pane, name, sent } = await openWith(page, {
                status: 429,
                json: { error: 'too-many' }
            } satisfies Refusal);
            await name.fill('Bulle');
            const send = pane.getByRole('button', { name: en.maker.send });
            await send.click();
            await expect(pane.getByRole('status')).toHaveText(en.maker.tooMany);
            await expect.poll(() => tokens).toBe(2);
            // The visitor reads the refusal while the new token grows old enough, on the page's clock. Then that clock
            // stops: a send that waited for a token would never go
            await page.clock.runFor(TOKEN_MIN_AGE_MS + 500);
            await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
            await send.click();
            await expect.poll(() => sent.length).toBe(2);
        });

        test('closed while the fish goes, what stopped it is said under the count, and in the pane once open', async ({
            page,
            desktopOnly
        }) => {
            desktopOnly('a keyboard');
            const held = Promise.withResolvers<void>();
            const { pane, name, button, sent } = await openWith(page, {
                status: 429,
                json: { error: 'tank-full' },
                after: held.promise
            });
            await name.fill('Bulle');
            await name.press('Enter');
            await expect.poll(() => sent.length).toBe(1);
            await page.keyboard.press('Escape');
            await expect(pane).toBeHidden();
            await expect(button).toBeFocused();
            held.resolve();
            const own = page.locator('.intro-own');
            await expect(own).toHaveText(en.maker.tankFull);
            await expect(pane).toBeHidden();
            await expect(button).toBeFocused();
            await page.keyboard.press('Enter');
            await expect(name).toBeFocused();
            await expect(own).toBeEmpty();
            await expect(pane.getByRole('status')).toHaveText(en.maker.tankFull);
        });
        test('a name refused once the pane is closed: the line under the count says the fish was not added', async ({
            page,
            desktopOnly
        }) => {
            desktopOnly('a keyboard');
            const held = Promise.withResolvers<void>();
            const { pane, name, button, sent } = await openWith(page, {
                status: 400,
                json: { error: 'bad-name', reason: 'refused' },
                after: held.promise
            });
            await name.fill('Bulle');
            await name.press('Enter');
            await expect.poll(() => sent.length).toBe(1);
            await page.keyboard.press('Escape');
            held.resolve();
            await expect(page.locator('.intro-own')).toHaveText(en.maker.notAdded);
            await expect(button).toBeFocused();
            await page.keyboard.press('Enter');
            await expect(name).toBeFocused();
            await expect(page.locator('.intro-own')).toBeEmpty();
            await expect(name).toHaveAccessibleDescription(`5/${NAME_MAX} ${en.maker.refused}`);
            await expect(pane).toBeVisible();
        });
    });

    test.describe('this browser had a fish already', () => {
        test.use({ allowedErrors: [statusOf(409)] });

        // /api/me still says none: the fish can only come from the 409
        for (const [status, said] of [
            ['swimming', 'Your fish Bulle swims in the tank.'],
            ['hidden', en.tank.ownHidden]
        ] as const) {
            test(`made in another tab, ${status}: the fish the answer names joins as the visitor's`, async ({
                page
            }) => {
                const { pane, name, button } = await openWith(page, {
                    status: 409,
                    json: { error: 'has-fish', fish: BULLE, status }
                } satisfies Refusal);
                await name.fill('Other');
                await pane.getByRole('button', { name: en.maker.send }).click();
                await expect(pane).toBeHidden();
                await expect(button).toBeHidden();
                await expect(page.locator('.intro-count')).toHaveText('5 fish');
                await expect(page.locator('.intro-own')).toHaveText(said);
                await expect(page.getByRole('button', { name: en.tank.list })).toBeFocused();
                await expect(page.locator('.fish-own')).toHaveText('Bulle');
            });
        }

        test('removed by the owner: no new fish, and the page says why', async ({ page }) => {
            const { pane, name, button } = await openWith(page, {
                status: 409,
                json: { error: 'fish-removed' }
            } satisfies Refusal);
            await name.fill('Bulle');
            await pane.getByRole('button', { name: en.maker.send }).click();
            await expect(pane).toBeHidden();
            await expect(button).toBeHidden();
            await expect(page.locator('.intro-own')).toHaveText(en.tank.ownRemoved);
        });
    });

    test('one pane under the words at a time; Escape closes the maker, which keeps what was chosen', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const { button, pane, name } = await openWith(page);
        await name.fill('Bulle');
        // A key that ends a composition in the name is the field's
        await composedEscape(page);
        await expect(pane).toBeVisible();
        await expect(name).toBeFocused();
        const list = page.getByRole('button', { name: en.tank.list });
        await list.click();
        await expect(pane).toBeHidden();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await button.click();
        await expect(list).toHaveAttribute('aria-expanded', 'false');
        await expect(name).toHaveValue('Bulle');
        await name.press('Escape');
        await expect(pane).toBeHidden();
        await expect(button).toBeFocused();
    });

    // Text spaced out (WCAG 1.4.12): the words grow, and the tank with them
    for (const [width, height, spaced] of [
        [320, 568, false],
        [844, 390, false],
        [568, 320, false],
        [640, 360, false],
        [320, 568, true],
        [844, 390, true]
    ] as const)
        test(`on a short screen, ${width}×${height}${spaced ? ', text spaced out' : ''}, the maker's buttons and the list's last row stay in the tank`, async ({
            page
        }) => {
            await page.setViewportSize({ width, height });
            if (spaced) await page.addInitScript(addRules, TEXT_SPACING);
            await openWith(page);
            // How far the element's bottom passes the tank's, both read at once: the page may scroll to the focus
            const past = (selector: string) =>
                page.evaluate((within) => {
                    const bottom = document.querySelector(within)?.getBoundingClientRect().bottom ?? Infinity;
                    return bottom - (document.querySelector('.tank')?.getBoundingClientRect().bottom ?? 0);
                }, selector);
            await expect.poll(() => past('.maker-actions')).toBeLessThanOrEqual(0);
            await page.getByRole('button', { name: en.tank.list }).click();
            await expect.poll(() => past('.fish-list')).toBeLessThanOrEqual(0);
        });

    for (const [width, height] of [
        [1366, 633],
        [1280, 720],
        [360, 667]
    ] as const)
        for (const [lang, words] of Object.entries({ en, fr }))
            test(`in a short window, ${width}×${height}, ${lang}, the tail's shapes and colours all show at once, the buttons under them`, async ({
                page
            }) => {
                await page.setViewportSize({ width, height });
                await answer(page, { fish: named() });
                await answerMaking(page);
                await page.goto(words === en ? '/' : '/fr/');
                const { pane } = await openMaker(page, words);
                const tail = pane.getByRole('tabpanel', { name: words.maker.tail });
                // A finger's swatches are taller: most of each is enough to see and press
                for (const seen of [
                    tail.locator('.maker-shapes .maker-face').last(),
                    tail.locator('.maker-swatch').first(),
                    tail.locator('.maker-swatch').last()
                ])
                    await expect(seen).toBeInViewport({ ratio: 0.8 });
                // On a phone, three rows of buttons over the pane in French: a short scroll away
                if (width > 640)
                    await expect(pane.getByRole('button', { name: words.maker.send })).toBeInViewport({ ratio: 0.9 });
            });

    test('made while the visitor went elsewhere: the focus stays where they put it', async ({ page, desktopOnly }) => {
        desktopOnly('a keyboard');
        const held = Promise.withResolvers<void>();
        const { pane, name, sent } = await openWith(page, { fish: BULLE, after: held.promise });
        await name.fill('Bulle');
        await name.press('Enter');
        await expect.poll(() => sent.length).toBe(1);
        await page.keyboard.press('Escape');
        const other = page.getByRole('link', { name: en.controls.otherLanguage });
        await other.focus();
        held.resolve();
        await expect(page.locator('.intro-own')).toHaveText('Your fish Bulle swims in the tank.');
        await expect(pane).toBeHidden();
        await expect(other).toBeFocused();
    });

    test('the list open when the new fish comes takes it at once: first, the only newest, and reporting; the choice keeps the focus', async ({
        page
    }) => {
        const held = Promise.withResolvers<void>();
        const { pane, name, sent } = await openWith(page, { fish: BULLE, after: held.promise });
        await name.fill('Bulle');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect.poll(() => sent.length).toBe(1);
        await page.getByRole('button', { name: en.tank.list }).click();
        await expect(pane).toBeHidden();
        const rows = page.getByRole('option');
        await expect(rows).toHaveCount(4);
        await expect(page.getByRole('button', { name: en.tank.report })).toBeHidden();
        // The newest till now, chosen on opening: it stays chosen, newest no more
        const chosen = (await rows.first().getAttribute('aria-label'))?.replace(', Newest,', ',');
        held.resolve();
        await expect(rows).toHaveCount(5);
        await expect(rows.first()).toHaveAccessibleName(/^Bulle, #5, .*, Your fish, Newest$/);
        await expect(page.getByRole('option', { name: /Newest$/ })).toHaveCount(1);
        await expect(rows.nth(1)).toHaveAccessibleName(chosen ?? '');
        await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
        await expect(rows.nth(1)).toBeFocused();
        await expect(page.getByRole('button', { name: en.tank.report })).toBeVisible();
    });

    for (const { where, at } of [
        {
            where: 'a search being typed',
            at: (page: Page) => page.getByRole('searchbox', { name: en.tank.searchLabel })
        },
        {
            // The list's: the line above has its own, named after the fish just made
            where: 'Copy link',
            at: (page: Page) => page.getByRole('button', { name: en.tank.copyLink, exact: true })
        }
    ])
        test(`the new fish come into the open list leaves the focus on ${where}`, async ({ page }) => {
            const held = Promise.withResolvers<void>();
            const { pane, name, sent } = await openWith(page, { fish: BULLE, after: held.promise });
            await name.fill('Bulle');
            await pane.getByRole('button', { name: en.maker.send }).click();
            await expect.poll(() => sent.length).toBe(1);
            await page.getByRole('button', { name: en.tank.list }).click();
            const rows = page.getByRole('option');
            await expect(rows).toHaveCount(4);
            await at(page).focus();
            held.resolve();
            await expect(rows).toHaveCount(5);
            await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
            await expect(at(page)).toBeFocused();
        });

    test('let go swimming, the preview swims off out of the pane cleared round it; the new fish takes its place, as big, then its name shows', async ({
        page,
        browserName
    }) => {
        const { pane } = await makeToGo(page, 'swim');
        const arriving = arrival(page);
        await pane.getByRole('button', { name: en.maker.send }).click();
        const maker = page.locator('.fish-maker');
        await expect(maker).toHaveClass(/maker-let-go/);
        // On its way: the pane open, out of reach, the parts' words gone; the new fish not in the water yet
        expect(
            await maker.evaluate((shown) => ({
                open: !(shown as HTMLElement).hidden,
                inert: (shown as HTMLElement).inert
            }))
        ).toEqual({ open: true, inert: true });
        await expect(ownFish(page).mine).toHaveCount(0);
        await expect(maker.locator('.maker-tag').first()).toHaveCSS('opacity', '0');
        // Where the preview's swim ends, as it coasts on: the tails together, at one height, as big, a character drawn
        // this small a pixel wider or narrower on some screens, WebKit setting the tank's characters a few pixels lower
        // in their line than the preview's; the pane held where it was, the words over it changed;
        // its name, unseen then, to fade in. Firefox and WebKit draw a few frames a second here under load, so may tell
        // of the swim's end once the preview has coasted out; Chromium does not
        const { preview, fish, name, paneMoved } = await arriving;
        if (browserName === 'chromium') expect(preview && paneMoved).toBeDefined();
        if (preview) {
            expect(Math.abs(fish.left - preview.left)).toBeLessThan(4);
            expect(Math.abs(fish.y - preview.y)).toBeLessThan(6);
            expect(Math.abs(fish.width / preview.width - 1)).toBeLessThan(0.06);
        }
        if (paneMoved !== undefined) expect(Math.abs(paneMoved)).toBeLessThan(1);
        expect(name.opacity).toBe(0);
        await expect(maker).toBeHidden();
        await expect(page.locator('.fish-own')).toHaveCSS('opacity', '1');
        // Clear of the words, out of the calm pool behind them that veils what swims under it
        const words = (await page.locator('.intro').boundingBox())!;
        expect((await ownFish(page).line.boundingBox())!.y).toBeGreaterThan(words.y + words.height);
    });

    test('let go from a side, the pane fades whole where it was, the preview with it; the new fish swims in from past a wall, its name with it', async ({
        page
    }) => {
        const { pane, name: field } = await makeToGo(page, 'in');
        // A name as long as it may be, much wider than the fish
        await field.fill('Bartholomew Fins');
        const held = paneAsWordsChange(page);
        const arriving = arrival(page);
        await pane.getByRole('button', { name: en.maker.send }).click();
        // The words over the pane changed, the pane held where it was, as tall as it was where they leave it less
        // room, at once: at the next frame, still open
        const { open, moved, grown } = await held;
        expect(open).toBe(true);
        expect(Math.abs(moved)).toBeLessThan(1);
        expect(grown).toBe(0);
        // Past the left wall, out of sight, its name too
        const { fish, name, paneMoved } = await arriving;
        expect(fish.right).toBeLessThan(0);
        expect(name.right).toBeLessThan(0);
        // Held there still as the fish comes in, where the pane is open yet (a slow engine may have closed it)
        if (paneMoved !== undefined) expect(Math.abs(paneMoved)).toBeLessThan(1);
        const maker = page.locator('.fish-maker');
        await expect(maker).not.toHaveClass(/maker-let-go/);
        await expect(maker).toBeHidden();
        // Coming in, facing the tank
        const { line } = ownFish(page);
        const from = (await line.boundingBox())!.x;
        await expect.poll(async () => (await line.boundingBox())!.x - from).toBeGreaterThan(5);
    });

    test('let go diving, the pane fades whole; then the new fish shows under the surface, nose down, and dives to swim clear of the words', async ({
        page
    }) => {
        const { pane } = await makeToGo(page, 'dive');
        const arriving = arrival(page);
        await pane.getByRole('button', { name: en.maker.send }).click();
        const { fish, tilt } = await arriving;
        await expect(page.locator('.fish-maker')).toBeHidden();
        // Just under the surface, some 26 pixels down, tilted steeply
        expect(fish.y).toBeLessThan(60);
        expect(Math.abs(tilt)).toBeGreaterThan(10);
        // Down at its lane, clear of the words, its nose up again, as any fish tilts
        const { mine, line } = ownFish(page);
        const words = (await page.locator('.intro').boundingBox())!;
        await expect.poll(async () => (await line.boundingBox())!.y).toBeGreaterThan(words.y + words.height);
        await expect
            .poll(() =>
                mine.evaluate((shown) => Number(/rotate\(([-\d.]+)deg\)/.exec(shown.style.transform)?.[1] ?? 0))
            )
            .toBeLessThan(Math.abs(tilt) / 2);
    });

    test('let go swimming, the pane closed by Escape: the new fish lands at once where the swim ends, the focus left where it was', async ({
        page,
        desktopOnly
    }) => {
        desktopOnly('a keyboard');
        const { name } = await makeToGo(page, 'swim');
        await name.press('Enter');
        await expect(page.locator('.fish-maker')).toHaveClass(/maker-let-go/);
        const list = page.getByRole('button', { name: en.tank.list });
        await expect(list).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.locator('.fish-maker')).toBeHidden();
        // Well before the swim would have ended; its name then
        const { mine } = ownFish(page);
        await expect(mine).toHaveCount(1, { timeout: 1000 });
        await expect(mine).toHaveCSS('opacity', '1');
        await expect(mine.locator('.fish-own')).toHaveCSS('opacity', '1');
        await expect(list).toBeFocused();
    });

    test('the tank never slides sideways, whatever a control brought into view asks: the planes overhang it', async ({
        page
    }) => {
        await openWith(page);
        const tank = page.locator('.tank');
        await tank.evaluate((element) => {
            element.scrollLeft = 80;
        });
        expect(await tank.evaluate((element) => element.scrollLeft)).toBe(0);
    });

    test('closed while the fish goes, the new fish is not let go from the pane: it fades in, as one found does', async ({
        page
    }) => {
        const held = Promise.withResolvers<void>();
        const { pane, name, sent } = await openWith(page, { fish: BULLE, after: held.promise });
        await name.fill('Bulle');
        await pane.getByRole('button', { name: en.maker.send }).click();
        await expect.poll(() => sent.length).toBe(1);
        await pane.getByRole('button', { name: en.maker.cancel }).click();
        await expect(pane).toBeHidden();
        held.resolve();
        const mine = page.locator('.fish', { has: page.locator('.fish-own') });
        await expect(mine.locator('.fish-own')).toHaveText('Bulle');
        expect(await mine.locator('.fish-line').evaluate((line) => line.getAnimations().length)).toBe(0);
        await expect(mine).toHaveCSS('opacity', '1');
    });

    for (const way of ['in', 'swim', 'dive'] as const)
        test(`paused as the new fish goes in (${way}), it lands at once, whole, in the tank, and the pane is gone`, async ({
            page
        }) => {
            const { pane } = await makeToGo(page, way);
            await pane.getByRole('button', { name: en.maker.send }).click();
            const maker = page.locator('.fish-maker');
            const { mine, line, going } = ownFish(page);
            // On its way: swimming off the preview, past a wall, or in the pane fading before it dives
            if (way === 'swim') await expect(maker).toHaveClass(/maker-let-go/);
            else if (way === 'in') await expect(mine).toHaveCount(1);
            else await expect.poll(() => maker.evaluate((shown) => shown.getAnimations().length)).toBe(1);
            await page.getByRole('button', { name: en.controls.pause }).click();
            await expect(maker).toBeHidden();
            await expect(mine.locator('.fish-own')).toHaveText('Bulle');
            await expect(mine).toHaveCSS('opacity', '1');
            expect(await going()).toBe(0);
            const tank = (await page.locator('.tank').boundingBox())!;
            const landed = (await line.boundingBox())!;
            expect(landed.x).toBeGreaterThanOrEqual(tank.x);
            expect(landed.x + landed.width).toBeLessThanOrEqual(tank.x + tank.width);
            // Not on its way later
            await page.waitForTimeout(2 * QUIET);
            expect(await going()).toBe(0);
            expect(await line.boundingBox()).toEqual(landed);
        });

    test.describe('held still', () => {
        test.use({ reducedMotion: 'reduce' });

        test('under reduced motion, the new fish shows at once, whole, where it swims', async ({ page }) => {
            const { pane, name } = await openWith(page, { fish: BULLE });
            await name.fill('Bulle');
            await pane.getByRole('button', { name: en.maker.send }).click();
            const mine = page.locator('.fish', { has: page.locator('.fish-own') });
            await expect(mine.locator('.fish-own')).toHaveText('Bulle');
            await expect(mine).toHaveCSS('opacity', '1');
            expect(await mine.locator('.fish-line').evaluate((line) => line.getAnimations().length)).toBe(0);
        });

        test('under reduced motion, the fish on top stays straight, and a part changed does not pop', async ({
            page
        }) => {
            const { pane } = await openWith(page);
            const fish = pane.locator('.maker-fish');
            await pane.locator('.maker-choice', { hasText: '>>' }).click();
            await page.waitForTimeout(QUIET);
            expect(await fish.evaluate((line) => line.style.getPropertyValue('--beat'))).toBe('');
            expect(await fish.evaluate((line) => line.getAnimations({ subtree: true }).length)).toBe(0);
        });
    });

    test('the fish on top swims while the pane is open, and stops once it closes', async ({ page }) => {
        const { pane } = await openWith(page);
        // Read from the page: a closed pane is out of the accessibility tree
        const fish = page.locator('.maker-fish');
        const beat = () => fish.evaluate((line) => line.style.getPropertyValue('--beat'));
        const first = await beat();
        await expect.poll(beat).not.toBe(first);
        await pane.getByRole('button', { name: en.maker.cancel }).click();
        await expect(pane).toBeHidden();
        // The frame already asked for may still run, then nothing more
        await nextFrames(page);
        const closed = await beat();
        await page.waitForTimeout(QUIET);
        expect(await beat()).toBe(closed);
    });

    test('the eye pressed as it blinks shows its panel', async ({ page }) => {
        const { pane } = await openWith(page);
        const tab = pane.getByRole('tab', { name: en.maker.eye });
        const eye = tab.locator('.fish-part');
        const { x, y, width, height } = (await eye.boundingBox())!;
        await page.mouse.move(x + width / 2, y + height / 2);
        // Held down until the eye shuts, or opens again: its character is another one by the time the mouse lets go
        const pressed = await eye.textContent();
        await page.mouse.down();
        // Looked at in every frame: the eye is shut for 140 ms
        await page.waitForFunction(
            (was) => document.querySelector('.maker-part[data-part="eye"] .fish-part')?.textContent !== was,
            pressed
        );
        await page.mouse.up();
        await expect(tab).toHaveAttribute('aria-selected', 'true');
    });

    test('the die pressed as it still rolls draws another fish', async ({ page }) => {
        const { pane } = await openWith(page);
        const die = pane.getByRole('button', { name: en.maker.random });
        await die.evaluate((button) =>
            button.addEventListener('click', () =>
                button.setAttribute('data-clicks', `${button.dataset.clicks ?? ''}|`)
            )
        );
        const face = await die.locator('.maker-icon > *').elementHandle();
        const { x, y, width, height } = (await die.locator('.maker-icon').boundingBox())!;
        await page.mouse.move(x + width / 2, y + height / 2);
        // Rolling from a first press by the time the mouse, down on one face, lets go on another
        await page.mouse.down();
        await die.dispatchEvent('click');
        await page.waitForFunction((shown) => !shown?.isConnected, face);
        await page.mouse.up();
        await expect(die).toHaveAttribute('data-clicks', '||');
    });

    test('paused, the new fish shows at once, whole, where it swims', async ({ page }) => {
        const { pane, name } = await openWith(page, { fish: BULLE });
        await page.getByRole('button', { name: en.controls.pause }).click();
        await name.fill('Bulle');
        await pane.getByRole('button', { name: en.maker.send }).click();
        const mine = page.locator('.fish', { has: page.locator('.fish-own') });
        await expect(mine.locator('.fish-own')).toHaveText('Bulle');
        await expect(mine).toHaveCSS('opacity', '1');
        expect(await mine.locator('.fish-line').evaluate((line) => line.getAnimations().length)).toBe(0);
    });

    test('in French, the words and the swatches read in French', async ({ page }) => {
        // Every draw at random gives 0: the maker starts from the first shapes, in the theme's ink
        await seedRandom(page, 0);
        await answer(page, { fish: named() });
        await answerMaking(page, { fish: BULLE });
        await page.goto('/fr/');
        const { pane } = await openMaker(page, fr);
        const tail = pane.getByRole('tabpanel', { name: fr.maker.tail });
        await expect(tail.getByRole('radio', { name: 'Fourchue' })).toBeChecked();
        // The tail's colours agree with "queue"
        await expect(tail.getByRole('radio', { name: fr.maker.ink })).toBeChecked();
        await expect(tail.getByRole('radio', { name: 'verte' })).not.toBeChecked();
        await pane.getByRole('textbox', { name: fr.maker.name }).fill('Bulle');
        await pane.getByRole('button', { name: fr.maker.send }).click();
        await expect(page.locator('.intro-own')).toHaveText("Votre poisson Bulle nage dans l'aquarium.");
    });
});
