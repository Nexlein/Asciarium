// The tank's API, answered in a browser test: made-up fish, the two questions the page asks as it loads, and a new
// fish with its form token. The preview's store is shared by every test, so the tests that draw fish answer for it
// (tank-*.spec.ts, a11y.spec.ts).
import type { Page } from '@playwright/test';
import type { ApiError, Created, FishList, FormToken, Me } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { latest } from '../tests/fixtures.ts';

/** `count` fish as the API lists them, the highest number first: fish n is named "Fish n" (tests/fixtures.ts). */
export { latest };

/** Four fish, the highest number first: Nemo #3, Ada #2, Bubbles #1, Dory #0. */
export const named = (): Fish[] =>
    latest(4).map((fish, at) => Object.assign(fish, { name: ['Nemo', 'Ada', 'Bubbles', 'Dory'][at] ?? '' }));

/** A request refused as the API answers it (shared/api.ts): a renamed error code fails typecheck. */
export interface Refusal {
    status: number;
    json: ApiError;
}

/** Answers the tank's two questions: the list, and the visitor's own fish, swimming unless `status` says otherwise.
 * Each answer satisfies the API's contract (shared/api.ts), so a renamed field fails typecheck. */
export async function answer(
    page: Page,
    list: { status?: number; fish?: Fish[] },
    own?: Fish,
    status?: 'hidden' | 'removed'
): Promise<void> {
    await page.route('**/api/fish', (route) =>
        route.fulfill({
            status: list.status ?? 200,
            json: list.fish ? ({ fish: list.fish } satisfies FishList) : ({ error: 'unavailable' } satisfies ApiError)
        })
    );
    await page.route('**/api/me', (route) =>
        route.fulfill({
            json: (status === 'removed'
                ? { status }
                : own
                  ? { status: status ?? 'swimming', fish: own }
                  : { status: 'none' }) satisfies Me
        })
    );
}

/** An answer to a new fish, held back until `after` settles: the fish is on its way meanwhile. */
type Making = (Created | Refusal) & { after?: Promise<void> };

/** Answers a new fish, `POST /api/fish`, with these answers in turn, the last one again, and a new form token each
 * time one is asked ("token-1", "token-2"). A list asked meanwhile is `answer`'s: register this after it. The bodies
 * sent, in order: one is there as soon as its fish goes. */
export async function answerMaking(page: Page, ...made: Making[]): Promise<unknown[]> {
    const sent: unknown[] = [];
    let tokens = 0;
    await page.route('**/api/form-token', (route) =>
        route.fulfill({ json: { token: `token-${++tokens}` } satisfies FormToken })
    );
    await page.route('**/api/fish', async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        sent.push(route.request().postDataJSON());
        const next = made[Math.min(sent.length, made.length) - 1];
        if (!next) return route.abort();
        const { after, ...reply } = next;
        await after;
        return route.fulfill('status' in reply ? reply : { status: 201, json: reply });
    });
    return sent;
}
