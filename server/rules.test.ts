import { describe, expect, it } from 'vitest';
import {
    BODY_MAX,
    COOKIE_MAX_AGE_S,
    INSTANCE_LIMITS,
    LIMITS,
    LIST_SIZE,
    OWNERS_KEPT_MS,
    OWNERS_RETRY_MS,
    REPORTER_MIN_AGE_MS,
    REPORTS,
    SEARCH_LIMITS,
    SEARCH_MOST,
    WRITES_REFUSED_SHOWN_MS
} from './rules.ts';

// One pin for each rule number of the server, against the text that decides it, as a literal, as shared/api.test.ts
// does for the API's: a retune breaks the pin and the text, and every other test reads the constant.
describe("the server's rules", () => {
    it('takes a body of 2 KB, and what one network sends in a day (ADR 0007, 0015, 0020, 0021, 0033)', () => {
        expect(BODY_MAX).toBe(2048);
        expect(LIMITS).toEqual({
            fishPerAddress: { hour: 10, day: 30 },
            fishPerBlock: { hour: 30, day: 100 },
            tankPerDay: 500,
            reportsPerAddress: 10,
            reportsPerBlock: 30,
            linksPerFish: 10,
            linksPerAddress: 20,
            linksPerBlock: 60
        });
    });

    it('counts the requests of a network in one instance, its searches apart (ADR 0020, 0023, 0043)', () => {
        expect(INSTANCE_LIMITS).toEqual({ perAddressDay: 300, perBlockDay: 1500, networksKept: 100_000 });
        expect(SEARCH_LIMITS).toEqual({ perAddressDay: 60, perBlockDay: 300, networksKept: 100_000 });
        expect(SEARCH_MOST).toBe(10);
    });

    it("hides a fish on the third report of a day, five a day at most, never the owner's (ADR 0004, 0068)", () => {
        expect(REPORTS).toEqual({ toHide: 3, windowMs: 86_400_000, autoHidePerDay: 5, spared: 0 });
        expect(REPORTER_MIN_AGE_MS).toBe(86_400_000);
    });

    it('lists 60 fish, remembers a browser 400 days, and keeps what the store said (ADR 0002, 0003, 0053, 0068)', () => {
        expect(LIST_SIZE).toBe(60);
        expect(COOKIE_MAX_AGE_S).toBe(34_560_000);
        expect([OWNERS_KEPT_MS, OWNERS_RETRY_MS, WRITES_REFUSED_SHOWN_MS]).toEqual([300_000, 60_000, 86_400_000]);
    });
});
