// When a creature passes by, who, and with whom (docs/adr/0077-passers-by.md): drawn all along the visit, so one may
// come after fifteen seconds and the next after ten minutes, or none in all that time. Pure: no page.
import { drawWeighted, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { HABITS } from './habits.ts';
import type { Kind } from './habits.ts';

/** Seconds of the tank's time before a creature comes, and again once it is gone: these at least, then more, any moment
 * as likely as the next. How many more on average is drawn once a visit: some see many of them, some none. */
const WAITS = { least: 15, more: [80, 480] } as const;
/** How readily each creature comes this visit, beside the others. */
const READY = [0.4, 1.6] as const;
/** The seconds each of a company comes after the one before. */
const AFTER = [0.8, 6] as const;
/** The plane each swims in, from the far one to the near one: how often, and how many times as large there. */
const DEPTHS = [
    { weight: 0.2, depth: 0, size: 0.62 },
    { weight: 0.45, depth: 1, size: 0.86 },
    { weight: 0.35, depth: 2, size: 1.1 }
] as const;
/** Few are little ones, fewer still giants: how often, and how many times as large. */
const GROWN = [
    { weight: 0.87, size: [0.9, 1.1] },
    { weight: 0.09, size: [0.5, 0.65] },
    { weight: 0.04, size: [1.45, 1.8] }
] as const;
/** On a phone, how many times as large; and the least, wherever it is: any smaller, it would be a smudge. */
const [PHONE, LEAST] = [0.72, 0.42] as const;

/** One that comes: who, how large, in which plane, how many seconds after the first of its company, and a seed for all
 * the rest of it. */
export interface Visitor {
    kind: Kind;
    size: number;
    depth: 0 | 1 | 2;
    after: number;
    seed: number;
}

export interface Visits {
    /** Seconds until the next ones come, from now. */
    wait(): number;
    /** Who comes, on a phone or a wider screen: alone, or two or three alike. */
    next(isPhone: boolean): Visitor[];
}

export function startVisits(random: Random): Visits {
    const [least, most] = WAITS.more;
    const mean = least * (most / least) ** random();
    const kinds = (Object.keys(HABITS) as Kind[]).map((kind) => ({ kind, weight: within(random, READY) }));
    return {
        wait: () => WAITS.least - mean * Math.log(1 - random()),
        next(isPhone) {
            const { kind } = drawWeighted(random, kinds);
            const { size, company } = HABITS[kind];
            const { count } = drawWeighted(
                random,
                company.map((weight, at) => ({ weight, count: at + 1 }))
            );
            let after = 0;
            return Array.from({ length: isPhone ? Math.min(count, 2) : count }, (_, at) => {
                if (at > 0) after += within(random, AFTER);
                const { depth, size: far } = drawWeighted(random, DEPTHS);
                const grown = within(random, drawWeighted(random, GROWN).size);
                return {
                    kind,
                    size: Math.max(LEAST, within(random, size) * far * grown * (isPhone ? PHONE : 1)),
                    depth,
                    after,
                    seed: Math.floor(random() * 2 ** 32)
                };
            });
        }
    };
}
