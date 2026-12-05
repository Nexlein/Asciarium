// The API as the page will call it, served by `vite preview` through the local API plugin (vite-plugins/api.ts): each
// engine keeps the `fish` cookie on http://localhost, sends it back, and never shows it to page scripts.
import { expect, test } from '@playwright/test';

test('a visitor makes a fish and finds it again, with the cookie this engine keeps', async ({ page }, testInfo) => {
    // The same engine as desktop: one fish less against the limit of 10 an hour per address
    test.skip(testInfo.project.name === 'mobile', 'same engine as desktop');
    await page.goto('/');
    const result = await page.evaluate(async () => {
        const health = (await (await fetch('/api/health')).json()) as unknown;
        const { token } = (await (await fetch('/api/form-token')).json()) as { token: string };
        // A form token is valid from 3 seconds on
        await new Promise((resolve) => {
            setTimeout(resolve, 3100);
        });
        const made = await fetch('/api/fish', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                name: 'Nemo',
                tail: '><',
                body: '(',
                eye: 'o',
                size: 3,
                colours: { tail: 30, body: 200, eye: 'ink' },
                token,
                website: ''
            })
        });
        const created = (await made.json()) as unknown;
        const me = (await (await fetch('/api/me')).json()) as unknown;
        return { health, status: made.status, created, me, cookies: document.cookie };
    });
    expect(result.health).toEqual({ status: 'ok' });
    expect(result.status, JSON.stringify(result.created)).toBe(201);
    const { fish } = result.created as { fish: unknown };
    expect(result.me).toEqual({ status: 'swimming', fish });
    expect(result.cookies).toBe('');
});
