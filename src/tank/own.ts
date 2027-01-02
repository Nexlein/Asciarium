// The visitor's own fish (docs/design/visitor.md, "Making a fish"; docs/adr/0022-make-a-fish-in-the-page.md): where it
// stands as the API says, and what the page shows for it: the line under the count, with a button to share a fish just
// made, the list's reports, the links' button and the maker. One made here, or found once another tab made it, comes in
// as theirs; one let go from the maker's open pane goes into the water its way (arrivals.ts). The reports it sends and
// the links it saves come back here.
import type { Me, OwnFish } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { isOwners } from '../../shared/owner.ts';
import type { Lang } from '../core/lang.ts';
import { holdStill } from '../ui/motion.ts';
import type { Arrivals } from './arrivals.ts';
import type { Attention } from './attention.ts';
import type { Member } from './world/school/cast.ts';
import { loadMe, sendReport } from './client/client.ts';
import type { ReportResult } from './client/client.ts';
import type { ListPane } from './list/list.ts';
import type { LetGo } from './maker/let-go.ts';
import type { FishMaker } from './maker/maker.ts';
import type { MyLinks } from './panes/my-links.ts';
import { focusFree } from './panes/pane.ts';
import type { ShownFish } from './draw/fish/render.ts';
import type { School } from './world/school/school.ts';
import type { Launch } from './world/sim.ts';
import { madeText, ownText } from './words.ts';

/** What the visitor's own fish moves: the school, once in, the fish held and linked, its way into the water, the
 * list, the maker and the links' pane, the fish drawn; the number the page's link asks for; the maker's and the links'
 * panes and buttons, the list's button and the line under the count, for the focus; the words under the count, the
 * layout. */
interface OwnFrom {
    school: () => School | undefined;
    attention: Pick<Attention, 'held' | 'linked' | 'unlink' | 'pick' | 'place' | 'reshow' | 'offerHint'>;
    arrivals: Pick<Arrivals, 'launch'>;
    list: Pick<ListPane, 'enable' | 'refresh'>;
    maker: Pick<FishMaker, 'end' | 'enable'>;
    myLinks: Pick<MyLinks, 'enable'>;
    drawer: Pick<ShownFish, 'showName'>;
    asked: number | undefined;
    focus: {
        maker: { pane: HTMLElement; button: HTMLElement };
        myLinks: { pane: HTMLElement; button: HTMLElement };
        listButton: HTMLElement;
        ownLine: HTMLElement;
    };
    /** Says this on the line under the count for the visitor's own fish ('' for nothing); `made`, the fish it says was
     * just made, a button beside it to show it to someone. */
    sayOwn: (text: string, made?: Fish) => void;
    /** Says this under the count for the linked fish. */
    sayLinked: (text: string) => void;
    /** Says how many fish swim, and their names. */
    sayCast: (school: School) => void;
    /** Every fade and swap ends at once, if the tank is held still: no frame would end them. */
    settleIfStill: () => void;
    /** Lays the tank out again. */
    layout: () => void;
    lang: Lang;
}

export interface Own {
    /** This browser has a fish now, made here (let go from the maker's preview, `letGo`) or in another tab, or
     * removed. */
    found(me: Exclude<Me, { status: 'none' }>, letGo?: LetGo): void;
    /** Shows where the visitor's own fish stands; undefined: not known yet. */
    show(me: Me | undefined): void;
    /** An answer said the visitor's own fish swims no more: whether it was hidden or removed meanwhile, shown so. */
    gone(): Promise<boolean>;
    /** The visitor's own fish, known during the visit: it comes in as theirs if it swims or is hidden. */
    join(me: Me): void;
    /** The visitor's own fish in the cast, while it swims. */
    member(): Member | undefined;
    /** Its links saved: the fish as the API now keeps it. */
    saved(fish: Fish): void;
    /** The links' pane heard it swims no more: as `gone`, the focus on the line under the count if it was the
     * pane's. */
    linksGone(): Promise<boolean>;
    /** Reports this fish, which takes a fish of one's own that swims: what came of it, shown in the tank. */
    report(reported: Member): Promise<ReportResult>;
}

export function createOwn(from: OwnFrom): Own {
    const { school, attention, list, maker, myLinks, focus, sayOwn, lang } = from;
    // This browser has a fish now, made here or in another tab, or removed: the maker goes for good, and the line under
    // the count, which always changes then, says where the fish stands, so the words are laid out again. The focus
    // goes to the list's button, or to that line when the list is not there, unless the visitor put it elsewhere while
    // the fish went. One made here swims off from the maker's preview, `letGo`
    const found = (me: Exclude<Me, { status: 'none' }>, letGo?: LetGo) => {
        const ours = focusFree(focus.maker.pane, focus.maker.button);
        maker.end();
        join(me, true, letGo);
        if (ours) (focus.listButton.hidden ? focus.ownLine : focus.listButton).focus();
    };
    // The line under the count: a fish just made or found (`made`) swims, and can be shown to someone; any other,
    // where it stands
    const sayStands = (me: Me, made: boolean) => {
        if (made && me.status === 'swimming') sayOwn(madeText(me.fish.name, lang), me.fish);
        else sayOwn(ownText(me.status, lang));
    };
    // What the page shows for the visitor's own fish, from where it stands as the API says; undefined: not known yet,
    // so it swims as anyone's and nothing is said. The line under the count, the list's reports and the links' button,
    // which take a fish of one's own that swims, and the maker, for a browser without one, in an empty tank too
    const show = (me: Me | undefined, made = false) => {
        if (me) sayStands(me, made);
        enableOwn(me?.status === 'swimming');
        if (me?.status === 'none') maker.enable();
    };
    // The list's reports, with fish to report, and the links' button, for a fish of one's own that swims
    const enableOwn = (swims: boolean) => {
        if (school()?.cast.length) list.enable(swims);
        myLinks.enable(swims);
    };
    // An answer said the visitor's own fish swims no more, hidden or removed meanwhile: ask again, show it and say
    // where it stands. Whether it was either: no answer, or one that says it swims, leaves nothing sure to say.
    // Removed, it leaves the tank at once, and its card with it, held still too, when no frame would find it gone;
    // hidden, its card held shows it so
    const gone = async () => {
        const me = await loadMe();
        if (me?.status !== 'hidden' && me?.status !== 'removed') return false;
        const swimming = school();
        if (swimming?.ownStands(me.status)) {
            from.sayCast(swimming);
            attention.place();
        }
        attention.reshow();
        show(me);
        return true;
    };
    // The visitor's own fish, known during the visit: made here, or found once another tab made it. One that swims or
    // is hidden comes in as theirs: its card goes, if it was held as anyone's; held still, no frame would fade it in,
    // so it shows at once; the list takes it before the words are laid out again, its rows too if open. One let go from
    // the maker's open pane goes into the water its way, the line under the count said first, so the words are as they
    // will be. Any other, or one known before the fish are in: shown where it stands
    const join = (me: Me, made = false, letGo?: LetGo) => {
        const swimming = school();
        if ((me.status !== 'swimming' && me.status !== 'hidden') || !swimming) return show(me, made);
        if (!letGo) return comeIn(swimming, me, made);
        sayStands(me, made);
        void from.arrivals.launch(me.fish, letGo).then((launched) => comeIn(swimming, me, made, launched));
    };
    const comeIn = (into: School, me: OwnFish, made: boolean, launched?: Launch) => {
        if (attention.linked()?.fish.id === me.fish.id) attention.unlink();
        // A link to a number not made yet: the visitor's own fish just took it, no longer missing
        else if (me.fish.number === from.asked) from.sayLinked('');
        if (attention.held()?.fish.id === me.fish.id) attention.pick(undefined);
        into.arrive(me, launched);
        // The fish theirs before, another (a new cookie), left at once: its card with it, held still too
        attention.place();
        from.settleIfStill();
        from.sayCast(into);
        // The first fish of an empty tank: now the hint has one to show
        attention.offerHint();
        enableOwn(me.status === 'swimming');
        list.refresh();
        if (!launched) return sayStands(me, made);
        // Said already: the words are laid out again all the same, the count and the list's button changed since; the
        // name under a fish swum off from the preview shows once the preview has
        from.layout();
        into.draw();
        if (launched.way === 'at' && !holdStill()) from.drawer.showName(me.fish.id);
    };
    const member = () => school()?.cast.find((swimming) => swimming.own);
    // The fish as the API now keeps it takes the place of the one swimming, in its card and the list
    const saved = (fish: Fish) => {
        const mine = member();
        if (!mine) return;
        // Another fish than the one swimming here (another tab made one since), or its number swapped with the owner's,
        // which draws it another way: it comes in as theirs
        if (mine.fish.id !== fish.id || isOwners(mine.fish) !== isOwners(fish))
            return join({ status: 'swimming', fish });
        mine.fish = { ...fish, dress: mine.fish.dress };
        list.refresh();
        if (attention.held() === mine) attention.reshow();
    };
    const linksGone = async () => {
        const ours = focusFree(focus.myLinks.pane, focus.myLinks.button);
        const stands = await gone();
        if (stands && ours) focus.ownLine.focus();
        return stands;
    };
    const report = async (reported: Member): Promise<ReportResult> => {
        const { id } = reported.fish;
        const outcome = await sendReport(id);
        const swimming = school();
        // Reported: marked so, and once a swap takes it out it does not come back this visit
        if (outcome === 'reported') {
            reported.reported = true;
            swimming?.keepOut(id);
        } else if (outcome === 'gone') {
            // It swims no more: it leaves the tank at once, and its card with it, held still too, when no frame would
            // find it gone
            if (swimming?.leave(id)) from.sayCast(swimming);
            attention.place();
            return outcome;
        } else if (outcome === 'no-fish') {
            // Shown as it stands (gone); neither hidden nor removed, or no answer: nothing sure to say, so it failed
            return (await gone()) ? outcome : 'failed';
        } else return outcome;
        // The card shown takes the change
        attention.reshow();
        return outcome;
    };
    return { found, show, gone, join, member, saved, linksGone, report };
}
