// The fish the visitor looks at (docs/design.md, "The card"; docs/adr/0039-a-link-to-a-fish.md): the one held, which
// brakes, floats and shows its card; and the fish the page's link names, awaited until it swims in sight, then held
// for the visitor (linked) until they turn to another fish, tap or click the water or press Escape on its card
// (turnTo), it leaves the tank (place), or it is the visitor's own, made again (own.ts). No swap takes it out
// meanwhile (School.keep). A fish found by its link comes in the same way (bring). Escape puts away a card the mouse
// brought.
import type { Lang } from '../core/lang.ts';
import type { Fish } from '../../shared/fish.ts';
import { withName } from './card/card.ts';
import type { Card, Water } from './card/card.ts';
import type { Member } from './world/cast.ts';
import type { Hint } from './panes/hint.ts';
import { composing } from './panes/pane.ts';
import type { Parallax } from './draw/parallax.ts';
import type { NameBox, ShownFish } from './draw/render.ts';
import type { School } from './world/school.ts';
import { doing, hold, lineBox, release } from './world/sim.ts';
import type { Box, World } from './world/sim.ts';
import { doingText, linkedHereText } from './words.ts';

/** What the visitor's attention moves: the world and its school, once in, the card and the fish drawn, the planes'
 * drift, the tank as last laid out; what the card keeps clear of, the fish chosen in the list while it is open, the
 * hint, whether the page has arrived, and the words under the count. */
interface AttentionFrom {
    world: World;
    school: () => School | undefined;
    card: Card;
    drawer: Pick<ShownFish, 'highlight' | 'nameBox'>;
    parallax: Pick<Parallax, 'shift'>;
    size: Water;
    clear: () => Box | undefined;
    /** The words alone, which the card never covers: where the hint under them leaves it no room, it goes over the
     * hint. None while a pane is open: the card stays away then. */
    words: () => Box | undefined;
    chosen: () => Member | undefined;
    hint: Pick<Hint, 'did' | 'offer'>;
    arrived: () => boolean;
    /** Says this under the count for the linked fish ('' for nothing). */
    sayLinked: (text: string) => void;
    /** Says how many fish swim, and their names. */
    sayCast: (school: School) => void;
    /** Every fade and swap ends at once, if the tank is held still: no frame would end them. */
    settleIfStill: () => void;
    lang: Lang;
}

export interface Attention {
    /** The fish held, if any. */
    held(): Member | undefined;
    /** The fish the page's link names, while it is held for the visitor. */
    linked(): Member | undefined;
    /** The fish the page's link names, in the cast: awaited until it swims in sight. */
    awaitLinked(member: Member | undefined): void;
    /** This fish is held, its card shown; none: the one held swims on, and the card goes. */
    pick(member: Member | undefined): void;
    /** The card follows its fish as its plane drifts: once a frame, once the fish may have gone, and as a pane it keeps
     * clear of opens, closes or changes size. */
    place(): void;
    /** When the tank is laid out: the name under the held fish measured again, as a font come in changes it, then the
     * card placed. */
    measure(): void;
    /** What this fish is up to, in words; empty before it is in the water. */
    doing(member: Member): string;
    /** The held fish's card shows again: its fish changed, or its days counted anew. */
    reshow(): void;
    /** The visitor looks at a fish, or away (undefined): a mouse passing over fish. */
    lookAt(looked: Member | undefined): void;
    /** The visitor turns to a fish, or away from all (undefined): a tap, a press, a row of the list, Escape. */
    turnTo(turned: Member | undefined): void;
    /** A tap on this fish holds it, the same fish again or none lets it go. A mouse only looks at others meanwhile: the
     * browser sends its own mouse moves as the page scrolls or changes under it, on a touch screen too. */
    tap(member: Member | undefined): void;
    /** A mouse over this fish, or none: a card put away by Escape stays away until the mouse leaves its fish. */
    hover(member: Member | undefined): void;
    /** Lets the linked fish go, and its line with it. */
    unlink(): void;
    /** No swap takes the linked fish out while it is awaited or held; once neither, the hint may show. */
    keepLinked(): void;
    /** The hint for a first visit, once the page has arrived and fish swim, no linked fish awaited or held. */
    offerHint(): void;
    /** The linked fish, once it swims in sight: held for the visitor, its card open; or the fish chosen in the list, if
     * it was not in the water yet. Once a frame. */
    meet(): void;
    /** A fish found by its link and chosen: it comes in, then is held as a linked fish is. */
    bring(fish: Fish): void;
}

export function createAttention(from: AttentionFrom): Attention {
    const { world, school, card, drawer, parallax, hint, lang } = from;
    let held: Member | undefined;
    let awaited: Member | undefined;
    let linked: Member | undefined;
    // The fish a tap took, held until the visitor turns elsewhere
    let tapped: Member | undefined;
    // The name under the held fish, if it swims with one: the card keeps clear of it
    let heldName: NameBox | undefined;
    // The fish under the mouse, and the one it was on as Escape put a card away, while it stays on it
    let hovered: Member | undefined;
    let dismissed: Member | undefined;

    // The held fish's card follows it as its plane drifts, clear of the words, and of the pane under them while one is
    // open, or of the hint while it can; gone with the fish, if it swam out of the cast
    const place = () => {
        if (!held) return;
        const { depth, fish } = held;
        const swimmer = world.fish.find(({ id }) => id === fish.id);
        if (!swimmer) {
            const gone = held;
            pick(undefined);
            if (gone === linked) unlink();
            return;
        }
        card.say(doingOf(held));
        const moved = parallax.shift(depth);
        // Its characters, spread by a turn it stopped in
        const box = lineBox(swimmer);
        const line = { ...box, left: box.left + moved.x, top: box.top + moved.y };
        card.place(withName(line, heldName), from.size, from.clear(), from.words());
    };
    const doingOf = (member: Member) => {
        const swimmer = world.fish.find(({ id }) => id === member.fish.id);
        if (!swimmer) return '';
        const cast = school()?.cast ?? [];
        return doingText(doing(world, swimmer), (id) => cast.find(({ fish }) => fish.id === id)?.fish.name, lang);
    };
    // This fish brakes, floats and shows its card; none: the one held swims on, and the card goes
    const pick = (member: Member | undefined) => {
        if (member === held) return;
        if (held) release(world, held.fish.id);
        held = member;
        drawer.highlight(member?.fish.id);
        if (!member) return card.hide();
        hold(world, member.fish.id);
        reshow();
    };
    // The held fish's card shows again, its fish changed (a report, new links, another name, under it and in the line
    // that says it is here too) or its days counted anew
    const reshow = () => {
        if (!held) return;
        heldName = drawer.nameBox(held.fish.id);
        if (held === linked) sayHere(held);
        card.show(held, Date.now());
        place();
    };
    const sayHere = (member: Member) => from.sayLinked(linkedHereText(member.fish, lang));

    // The visitor looks at a fish: it brakes, floats and shows its card. Undefined: back to the fish tapped, unless a
    // swap took it out meanwhile, else to the one chosen in the list while it is open (choosing lets the one tapped
    // go), or to the linked fish while it is held for them; else the fish swims on, and the card goes. A mouse passing
    // over fish only looks: the one tapped or linked is there again once it leaves them. A fish looked at ticks the
    // hint's line for it, but the linked fish, whose card opened by itself
    const lookAt = (looked: Member | undefined) => {
        if (looked && looked !== linked) hint.did('look');
        const taken = tapped && school()?.cast.includes(tapped) ? tapped : undefined;
        pick(looked ?? taken ?? from.chosen() ?? linked);
    };
    // The visitor turns to a fish, in the list or with a tap, or away from all (undefined: a press on the water,
    // Escape): the linked fish is let go, unless it is the one turned to. A fish turned to before the linked one came
    // in sight takes its place; a press on the water does not, as it may only land the descent. The hint's line ticks
    // first: the linked fish let go may offer the hint, which would else show with nothing left to say
    const turnTo = (turned: Member | undefined) => {
        tapped = undefined;
        if (turned) {
            awaited = undefined;
            hint.did('look');
        }
        if (turned !== linked) unlink();
        keepLinked();
        lookAt(turned);
    };
    // Lets the linked fish go, and its line with it. A link to a fish no longer in the tank says so for the visit
    const unlink = () => {
        if (!linked) return;
        linked = undefined;
        from.sayLinked('');
        keepLinked();
    };
    // No swap takes the linked fish out while it is awaited or held (School.keep); once neither, the hint may show
    const keepLinked = () => {
        school()?.keep((linked ?? awaited)?.fish.id);
        offerHint();
    };
    // The hint for a first visit, once the page has arrived and fish swim, the linked fish neither awaited nor held for
    // the visitor: it would ask for the visitor's eyes as that fish does
    const offerHint = () => {
        if (from.arrived() && school()?.cast.length && !awaited && !linked) hint.offer();
    };
    // The linked fish, once it swims in sight: held for the visitor, its card open, and said under the count. A fish
    // under a mouse at rest keeps its card until the mouse leaves it, then the linked one's shows (lookAt). Not if it
    // left the tank meanwhile (reported gone). So too the fish chosen in the list before it was in the water, let go as
    // no fish was there to hold (place): with the list open, nothing else leaves its choice unheld
    const meet = () => {
        const member = awaited;
        const swimming = school();
        const chosen = held ? undefined : from.chosen();
        if (chosen && swimming?.inSight(chosen.fish.id)) pick(chosen);
        if (!member || !swimming) return;
        if (!swimming.cast.includes(member)) {
            awaited = undefined;
            return keepLinked();
        }
        if (!swimming.inSight(member.fish.id)) return;
        awaited = undefined;
        linked = member;
        if (held) sayHere(member);
        else pick(member);
    };
    // A fish found by its link and chosen, the list closed (docs/adr/0043-search-by-link.md): it comes into the tank if
    // it does not swim, then is held for the visitor as a linked fish is, once in sight (meet). The fish the page's
    // link named, awaited or held, is let go, and the card of any other goes. Awaited before the rest, so the hint
    // never shows over it; held still, it is there at once
    const bring = (fish: Fish) => {
        const swimming = school();
        if (!swimming) return;
        awaited = swimming.bring(fish);
        tapped = undefined;
        unlink();
        lookAt(undefined);
        from.settleIfStill();
        from.sayCast(swimming);
        keepLinked();
        meet();
    };

    // Escape puts away a card the mouse brought, the mouse left where it is (WCAG 1.4.13): that fish keeps away from
    // the mouse until it leaves it. With the list open: back to the fish chosen, the list kept open. Taken on the way
    // down, before the list's rows and foot, wherever the focus is: the list closes only on an Escape no card took
    // (pane.ts). A key that ends a composition in the maker's name is the field's
    window.addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || composing(event)) return;
            if (!held || held === from.chosen()) return;
            // Taken: the list, if open, stays open (pane.ts). A card the mouse brought goes, back to the one tapped or
            // linked, if any; that one's own lets it go
            event.preventDefault();
            dismissed = hovered;
            if (held === tapped || held === linked) turnTo(undefined);
            else lookAt(undefined);
        },
        { capture: true }
    );

    return {
        held: () => held,
        linked: () => linked,
        awaitLinked(member) {
            awaited = member;
        },
        pick,
        place,
        measure() {
            if (held) heldName = drawer.nameBox(held.fish.id);
            place();
        },
        doing: doingOf,
        reshow,
        lookAt,
        turnTo,
        tap(member) {
            const taken = member === held ? undefined : member;
            turnTo(taken);
            tapped = taken;
        },
        hover(member) {
            hovered = member;
            if (member && member === dismissed) return;
            dismissed = undefined;
            lookAt(member);
        },
        unlink,
        keepLinked,
        offerHint,
        meet,
        bring
    };
}
