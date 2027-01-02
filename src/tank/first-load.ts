// The fish come into the tank as the page loads (docs/adr/0051-the-tank-when-the-store-is-slow-or-fails.md): the list,
// the visitor's own and the one the page's link names, each asked again as long as it does not come (keep-loading.ts).
import { fishOf } from '../../shared/api.ts';
import type { Me } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Lang } from '../core/lang.ts';
import type { Attention } from './attention.ts';
import { loadFish, loadMe } from './client/client.ts';
import { keepLoading } from './client/keep-loading.ts';
import type { Own } from './own.ts';
import type { createStatusLines } from './status-lines.ts';
import { linkedGoneText } from './words.ts';
import type { School } from './world/school/school.ts';

/** What the load moves: the number the page's link asks for, what it waits for (`ready`, the tank laid out), the school
 * it starts from the list, the visitor's own fish if known and the linked one (`bringing`), the fish held and linked,
 * the visitor's own, the lines under the words, the layout. */
interface Loading {
    asked: number | undefined;
    ready: Promise<unknown>;
    start: (pool: readonly Fish[], me: Me | undefined, bringing: Fish | undefined) => School;
    attention: Pick<Attention, 'awaitLinked' | 'keepLinked' | 'meet'>;
    own: Pick<Own, 'join' | 'show'>;
    lines: Pick<ReturnType<typeof createStatusLines>, 'sayCast' | 'sayLinked' | 'sayLoadError'>;
    layout: () => void;
    lang: Lang;
}

/** The fish join once the tank is laid out; still, they are drawn once where they start. A list that cannot be had is
 * said, and asked again, slowly for as long as the page stays open. The visitor's own fish not known yet swims as
 * anyone's; late, it joins once its answer comes. The fish the page's link names comes first, awaited until it swims in
 * sight; its own answer lost or late, the list's copy comes. None swims with its number, and that is said; an answer
 * lost says nothing. The visitor's own fish while reports hide it is theirs to see, by a link too. */
export function loadTheFish({ asked, ready, start, attention, own, lines, layout, lang }: Loading): void {
    // The visitor's own fish, not known as the tank loads: asked again quietly, then slowly for as long as the page
    // stays open; it joins as theirs once known, and a visitor with none is offered the maker
    const askOwn = () =>
        keepLoading(
            () => loadMe().then((me) => me ?? Promise.reject(new Error('/api/me: no answer'))),
            (me) => own.join(me),
            { failedOnce: true, slowly: true }
        );
    keepLoading(
        () => loadFish(asked, ready),
        ({ pool, me, meLater, linked: answered }) => {
            // The visitor's own fish as /api/me sees it, when the link names it: theirs to see while reports hide it,
            // and sure even when the edge still keeps a 404 from before it was made
            const ownFish = fishOf(me);
            const linked = answered ?? pool.find((fish) => fish.number === asked);
            const bringing = ownFish?.number === asked ? ownFish : linked === 'missing' ? undefined : linked;
            const school = start(pool, me, bringing);
            attention.awaitLinked(bringing && school.cast.find((member) => member.fish.id === bringing.id));
            lines.sayCast(school);
            own.show(me);
            // The words' buttons are in, on one row or two: the fish, drawn now, and the card keep under them, and the
            // hint, if offered, is measured under them. Under the pause, no frame would let in the fish still to come:
            // they are settled here too
            layout();
            attention.keepLinked();
            if (answered === 'missing' && !bringing && asked !== undefined)
                lines.sayLinked(linkedGoneText(asked, lang));
            attention.meet();
            if (me) return;
            if (meLater) void meLater.then((late) => (late ? own.join(late) : askOwn()));
            else askOwn();
        },
        { failed: () => lines.sayLoadError(), slowly: true }
    );
}
