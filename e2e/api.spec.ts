// The API as the page will call it, served by `vite preview` through the local API plugin (vite-plugins/api.ts): each
// engine keeps the `fish` cookie on http://localhost, sends it back, and never shows it to page scripts.
import type { Created } from '../shared/api.ts';
import { TOKEN_MIN_AGE_MS } from '../shared/api.ts';
import { NEMO } from '../tests/fixtures.ts';
import { expect, test } from './fixtures.ts';

test('a visitor makes a fish and finds it again, with the cookie this engine keeps', async ({ page, desktopOnly }) => {
    // A phone runs the same engine as a desktop project: one fish less against the limit of 10 an hour per address
    desktopOnly('same engine as a desktop project');
    await page.goto('/');
    const result = await page.evaluate(
        async ([parts, wait]) => {
            const health = (await (await fetch('/api/health')).json()) as unknown;
            const { token } = (await (await fetch('/api/form-token')).json()) as { token: string };
            // A form token is valid once it is old enough
            await new Promise((resolve) => {
                setTimeout(resolve, wait);
            });
            const made = await fetch('/api/fish', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    name: 'Nemo',
                    ...parts,
                    token,
                    website: ''
                })
            });
            const created = (await made.json()) as unknown;
            const me = (await (await fetch('/api/me')).json()) as unknown;
            return { health, status: made.status, created, me, cookies: document.cookie };
        },
        [NEMO, TOKEN_MIN_AGE_MS + 100] as const
    );
    expect(result.health).toEqual({ status: 'ok' });
    expect(result.status, JSON.stringify(result.created)).toBe(201);
    const { fish } = result.created as Created;
    expect(result.me).toEqual({ status: 'swimming', fish });
    expect(result.cookies).toBe('');
    // Its own page, under its name (server/fish-page.ts)
    await page.goto(`/fish/${fish.number}`);
    await expect(page).toHaveTitle(`Nemo #${fish.number} · Asciarium`);
    await expect(page.locator('.intro-linked')).toHaveText(`Here is Nemo, #${fish.number}.`);
});
