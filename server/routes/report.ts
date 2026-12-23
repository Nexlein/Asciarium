// POST /api/report: a visitor whose own fish swims reports another fish ([API](../../docs/api.md#reporting)). The same
// first checks as making a fish, then the cookie; the store judges the report
// ([ADR 0004](../../docs/adr/0004-moderation.md)).
import { isFishId } from '../../shared/fish.ts';
import { DAY_MS } from '../../shared/time.ts';
import { readCookie } from '../cookie.ts';
import { fail, noContent, readWrite } from '../http.ts';
import { limitReports } from '../limits.ts';
import { clientNetworks, hashNetwork } from '../network.ts';
import { REPORTER_MIN_AGE_MS, REPORTS } from '../rules.ts';
import type { Settings } from '../settings.ts';

export async function report(request: Request, settings: Settings, now: number): Promise<Response> {
    const body = await readWrite(request, settings.origins);
    if (body instanceof Response) return body;
    const target = body.id;
    if (!isFishId(target)) return fail({ error: 'bad-request' });
    const mine = readCookie(request.headers.get('cookie'), settings.cookie);
    if (!mine) return fail({ error: 'no-fish' });

    // A maker cannot report their own fish: taken, and not counted, without a Redis call
    if (target === mine.id) return noContent();
    const { store, ipKey } = settings;
    const reporter = await store.find(mine.id);
    if (reporter?.status !== 'swimming') return fail({ error: 'no-fish' });
    const network = clientNetworks(request);
    const limited = await limitReports(store, ipKey, network, now);
    if (limited) return limited;
    // A fish younger than a day, or whose age cannot be read: its report counts toward no hide, so fish made for a raid
    // must wait a day, but the fish reported waits for the owner (ADR 0054)
    const young = !(now - Date.parse(reporter.fish.createdAt) >= REPORTER_MIN_AGE_MS);
    const outcome = young
        ? await store.flag(target, REPORTS.spared)
        : await store.report({
              target,
              reporter: mine.id,
              block: hashNetwork(ipKey, network.block, now),
              blockYesterday: hashNetwork(ipKey, network.block, now - DAY_MS),
              now,
              ...REPORTS
          });
    return outcome === 'gone' ? fail({ error: 'not-found' }) : noContent();
}
