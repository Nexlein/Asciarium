// The tank's API, answered in a browser test: made-up fish, and the two questions the page asks as it loads. The
// preview's store is shared by every test, so the tests that draw fish answer for it (tank-*.spec.ts, a11y.spec.ts).
import type { Page } from '@playwright/test';
import type { ApiError, FishList, Me } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { NEMO } from '../tests/fixtures.ts';

/** `count` fish as the API lists them, the highest number first: fish n is named "Fish n". */
export const latest = (count: number): Fish[] =>
    Array.from({ length: count }, (_, i) => {
        const n = count - 1 - i;
        return {
            ...NEMO,
            id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
            number: n,
            name: `Fish ${n}`,
            createdAt: '2026-12-06T09:30:00.000Z'
        };
    });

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
