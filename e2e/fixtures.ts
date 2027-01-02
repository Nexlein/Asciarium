// A `page` that fails the test on any console error, uncaught exception or CSP violation, so every scenario also checks
// that nothing broke silently; `allowedErrors` lets a test expect a message. The portfolio's own (e2e/fixtures.ts
// there). The page's arrival from above the water (src/tank/draw/arrival/descent-view.ts) is landed at once, as a key
// pressed as the page loads lands it, unless a test asks for `descent`; the hint a first visit finds
// (src/tank/panes/hint.ts) is put away, as a visitor who saw it finds the page, unless a test asks for `hint`: every
// other test starts with the tank as it always was.
import { test as base, expect } from '@playwright/test';
import { HINT_KEY } from '../src/tank/panes/hint.ts';

/** Firefox reports a font download cut short by a redirect (status NS_BINDING_ABORTED) as an error: it is not one. */
const abortedByNavigation = (text: string) =>
    text.includes('downloadable font: download failed') && text.includes('status=2152398850');

/** The console error of a request answered with one of these statuses, as the engines word it ("the server responded
 * with a status of 404"): for `allowedErrors`, where a bare number would also match one in an address. */
export const statusOf = (...codes: number[]): RegExp => new RegExp(`status of (${codes.join('|')})\\b`);

export const test = base.extend<{
    allowedErrors: RegExp[];
    consoleErrors: string[];
    descent: boolean;
    landed: void;
    hint: boolean;
    hinted: void;
    desktopOnly: (needs: string) => void;
    mobileOnly: (needs: string) => void;
}>({
    // What a phone project lacks: a keyboard, a mouse. `needs` says which
    desktopOnly: async ({ isMobile }, use, testInfo) => {
        await use((needs) => testInfo.skip(isMobile, needs));
    },
    // What a desktop project lacks: a finger on a phone's screen
    mobileOnly: async ({ isMobile }, use, testInfo) => {
        await use((needs) => testInfo.skip(!isMobile, needs));
    },
    allowedErrors: [[], { option: true }],
    descent: [false, { option: true }],
    landed: [
        async ({ page, descent }, use) => {
            if (!descent)
                await page.addInitScript(() => {
                    window.addEventListener('load', () =>
                        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))
                    );
                });
            await use();
        },
        { auto: true }
    ],
    hint: [false, { option: true }],
    hinted: [
        async ({ page, hint }, use) => {
            if (!hint) await page.addInitScript((key) => localStorage.setItem(key, '1'), HINT_KEY);
            await use();
        },
        { auto: true }
    ],
    consoleErrors: [
        async ({ page, allowedErrors }, use) => {
            const errors: string[] = [];
            // Some engines report a blocked resource only through this event: print it, so the check below sees it
            await page.addInitScript(() => {
                document.addEventListener('securitypolicyviolation', (event) => {
                    console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
                });
            });
            const allowed = (text: string) =>
                abortedByNavigation(text) || allowedErrors.some((pattern) => pattern.test(text));
            page.on('console', (message) => {
                if (message.type() === 'error' && !allowed(message.text())) errors.push(message.text());
            });
            page.on('pageerror', (error) => errors.push(`Uncaught: ${error.message}`));
            await use(errors);
            expect(errors, 'console errors / CSP violations').toEqual([]);
        },
        { auto: true }
    ]
});

export { expect };
