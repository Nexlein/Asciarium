// The tank's API, answered in a browser test: made-up fish, the two questions the page asks as it loads, a fish asked
// for by its number (a link's) or by a link (a search's), and a new fish with its form token. The preview's store is
// shared by every test, so the tests that draw fish answer for it (tank-*.spec.ts, a11y.spec.ts).
import type { Page } from '@playwright/test';
import type { ApiError, Created, FishList, FormToken, FoundFish, Me, NewFish } from '../shared/api.ts';
import type { Fish } from '../shared/fish.ts';
import { finds, readSearchPath } from '../shared/search.ts';
import { ordinary } from '../tests/fixtures.ts';

/** Four fish, the highest number first: Nemo #4, Ada #3, Bubbles #2, Dory #1. */
export const named = (): Fish[] =>
    ordinary(4).map((fish, at) => Object.assign(fish, { name: ['Nemo', 'Ada', 'Bubbles', 'Dory'][at] ?? '' }));

/** A request refused as the API answers it (shared/api.ts): a renamed error code fails typecheck. */
export interface Refusal {
    status: number;
    json: ApiError;
}

/** The visitor's fish as `/api/me` answers when it stands so: `own` while it swims or hides, nothing but its status
 * otherwise. */
export function meOf(status: Me['status'], own: Fish): Me {
    return status === 'none' || status === 'removed' ? { status } : { status, fish: own };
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
            json: own
                ? meOf(status ?? 'swimming', own)
                : ({ status: status === 'removed' ? status : 'none' } satisfies Me)
        })
    );
}

/** An answer to a new fish, held back until `after` settles: the fish is on its way meanwhile. `asSent`: the fish
 * made is the one sent, its name and parts as chosen, the rest as `asSent`'s, so it swims as the preview showed it. */
type Making = (Created | Refusal | { asSent: Fish }) & { after?: Promise<void> };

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
        if ('status' in reply) return route.fulfill(reply);
        if (!('asSent' in reply)) return route.fulfill({ status: 201, json: reply });
        const { name, tail, body, eye, size, colours } = route.request().postDataJSON() as NewFish;
        return route.fulfill({
            status: 201,
            json: { fish: { ...reply.asSent, name, tail, body, eye, size, colours } } satisfies Created
        });
    });
    return sent;
}

/** Answers `GET /api/fish/{number}` from these fish: the one with that number, else 404. The numbers asked, in
 * order. */
export async function answerFound(page: Page, fish: Fish[]): Promise<number[]> {
    const asked: number[] = [];
    await page.route(/\/api\/fish\/\d+$/, (route) => {
        const number = Number(new URL(route.request().url()).pathname.split('/').at(-1));
        asked.push(number);
        const found = fish.find((one) => one.number === number);
        return found
            ? route.fulfill({ json: { fish: found } satisfies FoundFish })
            : route.fulfill({ status: 404, json: { error: 'not-found' } satisfies ApiError });
    });
    return asked;
}

/** Answers `GET /api/search/{kind}/{name}` from these fish, as the store finds them (shared/search.ts), or with this
 * refusal. The addresses asked, in order. */
export async function answerSearch(page: Page, fish: Fish[], refusal?: Refusal): Promise<string[]> {
    const asked: string[] = [];
    await page.route('**/api/search/**', (route) => {
        const { pathname } = new URL(route.request().url());
        asked.push(pathname);
        if (refusal) return route.fulfill({ status: refusal.status, json: refusal.json });
        const search = readSearchPath(pathname);
        if (!search) return route.fulfill({ status: 404, json: { error: 'not-found' } satisfies ApiError });
        const found = fish.filter((one) => finds(search, one.links)).toSorted((a, b) => b.number - a.number);
        return route.fulfill({ json: { fish: found } satisfies FishList });
    });
    return asked;
}
