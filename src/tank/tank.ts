// The tank on the page (docs/adr/0018-tank-engine.md): measures it, runs the world from requestAnimationFrame, and
// draws it: the fish, the bubbles, the light, the planes' parallax, the card of the fish the visitor looks at, the list
// of fish, the maker and the pane for the visitor's own links. A link to a fish (`?fish=`) brings it in first, held
// for the visitor, its card open (docs/adr/0039-a-link-to-a-fish.md). A first visit finds a hint under the words
// (docs/adr/0040-a-hint-for-a-first-visit.md). The loop runs only while the tank is on screen, the page visible, and
// nothing holds it still (the pause, reduced motion); otherwise everything stays where it is.
import { fishOf } from '../../shared/api.ts';
import type { Me, OwnFish } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Lang } from '../core/lang.ts';
import { holdStill, onStillChange, prefersReducedMotion } from '../ui/motion.ts';
import { THEME_EVENT } from '../ui/themes.ts';
import { createArrivals } from './arrivals.ts';
import { barOver, bounds, boxOf, ventsIn } from './bounds.ts';
import { createCard, withName } from './card.ts';
import type { Member } from './cast.ts';
import { loadFish, loadMe, searchLink, sendReport } from './data.ts';
import { startDecor } from './decor.ts';
import { planDescent } from './descent.ts';
import { startDescent } from './descent-view.ts';
import { showHues } from './hues.ts';
import { keepLoading } from './keep-loading.ts';
import { createFeeder, feedParts } from './feed.ts';
import type { FeedParts } from './feed.ts';
import { linkedNumber } from './fish-link.ts';
import { createHint, hintParts } from './hint.ts';
import type { HintParts } from './hint.ts';
import { FONT, createLight } from './light.ts';
import { createList, listParts } from './list.ts';
import type { ListParts } from './list.ts';
import { createMaker } from './maker.ts';
import type { LetGo } from './maker.ts';
import { makerParts } from './maker-fields.ts';
import type { MakerParts } from './maker-fields.ts';
import { createMyLinks, myLinksParts } from './my-links.ts';
import type { MyLinksParts } from './my-links.ts';
import { composing, focusFree, shownPane } from './pane.ts';
import { relayoutOn, runWhileShown } from './loop.ts';
import { createParallax } from './parallax.ts';
import { followPointer } from './pointer.ts';
import { bubbleDrawer, crumbDrawer, fishDrawer } from './render.ts';
import type { NameBox } from './render.ts';
import { CAST_SIZE, startSchool } from './school.ts';
import type { School } from './school.ts';
import { startSeabed } from './seabed/seabed.ts';
import { mixOf } from './mix.ts';
import {
    advance,
    createWorld,
    full,
    hold,
    lineBox,
    pinchNews,
    release,
    resize,
    scatter,
    setVents,
    settleWorld
} from './sim.ts';
import type { Box, Launch } from './sim.ts';
import { screen } from './screen.ts';
import { planSky } from './sky.ts';
import { countText, describedText, linkedGoneText, linkedHereText, loadErrorText, madeText, ownText } from './words.ts';

/** How often the light is drawn again, in milliseconds: about 15 times a second. */
const LIGHT_EVERY = 1000 / 15;

/** The near fish's depth: their plane holds the bubbles and the crumbs. */
const NEAR = 2;
/** How wide the water beside the words must be for a pinch asked for with a key to fall there, in pixels; past
 * them, anywhere. */
const BESIDE_WORDS = 160;

/** The page's language, from <html lang>. */
function pageLang(): Lang {
    return document.documentElement.lang === 'fr' ? 'fr' : 'en';
}

/** One random seed per visit: the world takes its own path each time. Motion only, so no secret rests on it. */
function seed(): number {
    return Math.floor(Math.random() * 2 ** 32);
}

/** The tank's parts in the page (index.html): the tank, its light's canvas, its far, mid, floor and near planes, the
 * words with the count, the line that names the fish and the line about the visitor's own, the list's and the maker's
 * parts under the words, the hint's, and the bar that floats on the water, if any. */
interface TankParts {
    tank: HTMLElement;
    canvas: HTMLCanvasElement;
    far: HTMLElement;
    mid: HTMLElement;
    floor: HTMLElement;
    near: HTMLElement;
    words: HTMLElement;
    count: HTMLElement;
    described: HTMLElement;
    ownLine: HTMLElement;
    linkedLine: HTMLElement;
    listing: ListParts;
    making: MakerParts;
    linking: MyLinksParts;
    feeding: FeedParts;
    hinting: HintParts;
    bar: HTMLElement | null;
}

/** The tank's parts in the page, or undefined when one is missing (the bar may be). */
function tankParts(): TankParts | undefined {
    const tank = document.querySelector<HTMLElement>('.tank');
    const canvas = tank?.querySelector<HTMLCanvasElement>('.tank-light');
    const far = tank?.querySelector<HTMLElement>('.plane-far');
    const mid = tank?.querySelector<HTMLElement>('.plane-mid');
    const floor = tank?.querySelector<HTMLElement>('.plane-floor');
    const near = tank?.querySelector<HTMLElement>('.plane-near');
    const words = tank?.querySelector<HTMLElement>('.intro');
    const count = words?.querySelector<HTMLElement>('.intro-count');
    const described = words?.querySelector<HTMLElement>('.intro-described');
    const ownLine = words?.querySelector<HTMLElement>('.intro-own');
    const linkedLine = words?.querySelector<HTMLElement>('.intro-linked');
    const listing = words && listParts(words);
    const making = words && makerParts(words);
    const linking = words && myLinksParts(words);
    const feeding = tank && words && feedParts(tank, words);
    const hinting = words && hintParts(words);
    if (
        !tank ||
        !canvas ||
        !far ||
        !mid ||
        !floor ||
        !near ||
        !words ||
        !count ||
        !described ||
        !ownLine ||
        !linkedLine ||
        !listing ||
        !making ||
        !linking ||
        !feeding ||
        !hinting
    )
        return undefined;
    const bar = document.querySelector<HTMLElement>('.bar');
    return {
        tank,
        canvas,
        far,
        mid,
        floor,
        near,
        words,
        count,
        described,
        ownLine,
        linkedLine,
        listing,
        making,
        linking,
        feeding,
        hinting,
        bar
    };
}

export function startTank(): void {
    const found = tankParts();
    if (!found) return;
    const {
        tank,
        canvas,
        far,
        mid,
        floor,
        near,
        words,
        count,
        described,
        ownLine,
        linkedLine,
        listing,
        making,
        linking,
        feeding,
        hinting,
        bar
    } = found;
    const parallax = createParallax(tank);
    // Drawn at the first layout once the mono font is in, so its columns are the font's: another font would draw
    // another floor. The visit's mix of ASCII and pixel art comes from the floor's seed, so it holds as the floor does
    const floorSeed = seed();
    const mix = mixOf(floorSeed);
    const seabed = startSeabed({ floor, far, foot: document.querySelector('.foot') }, floorSeed, mix);
    let fontIn = false;
    const decor = startDecor(tank, mix.pixel);
    const light = createLight(canvas);
    const world = createWorld(seed(), bounds(tank.clientWidth, tank.clientHeight));
    const drawBubbles = bubbleDrawer(near, mix.pixel);
    const drawCrumbs = crumbDrawer(near, mix.pixel);
    const drawer = fishDrawer([far, mid, near]);
    // The tank's size, and where the water shows under the bar, as last laid out
    const size = { width: tank.clientWidth, height: tank.clientHeight, top: 0 };
    // The fish, once the list is in, and the one the visitor looks at
    let school: School | undefined;
    let held: Member | undefined;
    // The fish the page's link names (`asked`): awaited until it swims in sight, then held for the visitor (linked)
    // until they turn to another fish, tap or click the water or press Escape on its card (turnTo), it leaves the tank
    // (placeCard), or it is the visitor's own, made again (comeIn). No swap takes it out meanwhile (School.keep)
    const asked = linkedNumber(location.search);
    let awaited: Member | undefined;
    let linked: Member | undefined;
    // The page arrives from above the water, under a sky of the visitor's hour; its weather holds under the water for
    // the visit, in the light coming down. Landed early, the fish still to come are in at once
    const sky = planSky(new Date(), Math.random, screen());
    tank.dataset['weather'] = sky.weather;
    // Every fade and swap ended at once, the world's and the school's: for a tank held still, whose frames would never
    // end them
    const settleAll = () => {
        settleWorld(world);
        school?.settle();
    };
    const descent = startDescent(tank, planDescent(Math.random, screen()), sky, screen(), settleAll);
    // How the fish come into the water and leave it: the visitor's own from the maker, the first cast as the page
    // arrives, and those swapped in and out
    const arrivals = createArrivals({ world, words, parallax, descent });
    // The name under the held fish, if it is the visitor's: the card keeps clear of it
    let heldName: NameBox | undefined;
    const lang = pageLang();
    const card = createCard(tank, lang);
    // The words, as last laid out, and with the hint under them while it shows: the card keeps clear of them, so it
    // never takes their buttons' presses
    let wordsBox: Box | undefined;
    let wordsArea: Box | undefined;
    // The held fish's card follows it as its plane drifts, clear of the words, and of the pane under them while one is
    // open, or of the hint; gone with the fish, if it swam out of the cast
    const placeCard = () => {
        if (!held) return;
        const { depth, fish } = held;
        const swimmer = world.fish.find(({ id }) => id === fish.id);
        if (!swimmer) {
            const gone = held;
            pick(undefined);
            if (gone === linked) unlink();
            return;
        }
        const moved = parallax.shift(depth);
        // Its characters, spread by a turn it stopped in
        const box = lineBox(swimmer);
        const line = { ...box, left: box.left + moved.x, top: box.top + moved.y };
        card.place(withName(line, heldName), size, shownPane()?.area() ?? wordsArea);
    };
    // This fish brakes, floats and shows its card; none: the one held swims on, and the card goes
    const pick = (member: Member | undefined) => {
        if (member === held) return;
        if (held) release(world, held.fish.id);
        held = member;
        drawer.highlight(member?.fish.id);
        if (!member) return card.hide();
        hold(world, member.fish.id);
        heldName = drawer.nameBox(member.fish.id);
        reshowCard();
    };
    // The held fish's card shows again, its fish changed (a report, new links) or its days counted anew
    const reshowCard = () => {
        if (!held) return;
        card.show(held, Date.now());
        placeCard();
    };

    // Every layout read happens here, or on the visitor's action (a fish looked at), never in the loop but as the
    // linked fish comes in sight or leaves the tank (meetLinked, placeCard): once a visit
    const layout = () => {
        // The bar floats on the water, taller with larger text or on two rows: the words and the card keep under it,
        // and the tank, which grows with the words, is measured after them
        size.top = bar?.offsetHeight ?? 0;
        tank.style.setProperty('--bar-height', `${size.top}px`);
        const width = tank.clientWidth;
        const height = tank.clientHeight;
        size.width = width;
        size.height = height;
        // A phone's fish are smaller: each takes its width again before the world fits them in
        school?.refit();
        if (fontIn) seabed.layout(width);
        // Bubbles rising under the bar's controls pop at their foot, never behind their words; crumbs rest on the sand
        // as drawn (sim.ts)
        resize(world, { ...bounds(width, height, barOver(bar, tank)), sand: seabed.sand() });
        setVents(world, ventsIn(tank, width));
        wordsBox = boxOf(words);
        wordsArea = hint.area() ?? wordsBox;
        light?.layout(width, height, wordsBox);
        light?.draw(world);
        drawer.resize(width);
        school?.draw();
        shownPane()?.measure();
        card.measure();
        placeCard();
        decor.resize(width, height);
    };

    // The line under the count: where the visitor's own fish stands, only when reports hide it or it was removed; or
    // what stopped the fish sent once the maker was closed, until it opens again. The line stays in the page, empty, so
    // screen readers hear it when it speaks. The words grow with it: laid out again, so the card and the light keep
    // clear of them
    const sayOwn = (text: string) => sayUnder(ownLine, text);
    // The line under it for the fish the page's link names: here while it is held for the visitor, or no longer in the
    // tank. Laid out again as the visitor's line
    const sayLinked = (text: string) => sayUnder(linkedLine, text);
    const sayUnder = (line: HTMLElement, text: string) => {
        if (line.textContent === text) return;
        line.textContent = text;
        layout();
    };
    // The count is a status line: written only when it changes, so a swap that keeps the number says nothing
    const say = (text: string, description = text) => {
        if (count.textContent !== text) count.textContent = text;
        described.textContent = description;
    };
    // How many fish swim, and their names in the cast's order: the linked fish, the visitor's, the newest, the others
    const sayCast = ({ cast }: School) =>
        say(
            countText(cast.length, lang),
            describedText(
                cast.map((member) => member.fish.name),
                lang
            )
        );

    // The visitor looks at a fish: it brakes, floats and shows its card. Undefined: back to the fish chosen in the list
    // while it is open, else to the linked fish while it is held for them; else the fish swims on, and the card goes. A
    // mouse passing over fish only looks: the linked fish is there again once it leaves them. A fish looked at ticks
    // the hint's line for it, but the linked fish, whose card opened by itself
    const lookAt = (looked: Member | undefined) => {
        if (looked && looked !== linked) hint.did('look');
        pick(looked ?? list.chosen() ?? linked);
    };
    // The visitor turns to a fish, in the list or with a tap, or away from all (undefined: a press on the water,
    // Escape): the linked fish is let go, unless it is the one turned to. A fish turned to before the linked one came
    // in sight takes its place; a press on the water does not, as it may only land the descent. The hint's line ticks
    // first: the linked fish let go may offer the hint, which would else show with nothing left to say
    const turnTo = (turned: Member | undefined) => {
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
        sayLinked('');
        keepLinked();
    };
    // No swap takes the linked fish out while it is awaited or held (School.keep); once neither, the hint may show
    const keepLinked = () => {
        school?.keep((linked ?? awaited)?.fish.id);
        offerHint();
    };
    // The hint for a first visit, once the page has arrived and fish swim, the linked fish neither awaited nor held for
    // the visitor: it would ask for the visitor's eyes as that fish does
    let arrived = !descent;
    const offerHint = () => {
        if (arrived && school?.cast.length && !awaited && !linked) hint.offer();
    };
    // The linked fish, once it swims in sight: held for the visitor, its card open, and said under the count. A fish
    // under a mouse at rest keeps its card until the mouse leaves it, then the linked one's shows (lookAt). Not if it
    // left the tank meanwhile (reported gone)
    const meetLinked = () => {
        const member = awaited;
        if (!member || !school) return;
        if (!school.cast.includes(member)) {
            awaited = undefined;
            return keepLinked();
        }
        if (!school.inSight(member.fish.id)) return;
        awaited = undefined;
        linked = member;
        sayLinked(linkedHereText(member.fish, lang));
        if (!held) pick(member);
    };
    // A fish found by its link and chosen, the list closed (docs/adr/0043-search-by-link.md): it comes into the tank if
    // it does not swim, then is held for the visitor as a linked fish is, once in sight (meetLinked). The fish the
    // page's link named, awaited or held, is let go, and the card of any other goes. Awaited before the rest, so the
    // hint never shows over it; held still, it is there at once
    const bring = (fish: Fish) => {
        if (!school) return;
        awaited = school.bring(fish);
        unlink();
        lookAt(undefined);
        if (holdStill()) settleAll();
        sayCast(school);
        keepLinked();
        meetLinked();
    };
    // The list of fish: it looks at a fish, reports it and finds one by its link through the helpers above
    const list = createList(listing, lang, {
        find: searchLink,
        bring,
        cast: () => school?.cast ?? [],
        // Closed, the list looks at none: the linked fish, if still held, comes back
        look: (member) => (member ? turnTo(member) : lookAt(undefined)),
        linked: () => linked,
        async report(member) {
            const { id } = member.fish;
            const outcome = await sendReport(id);
            // Reported: marked so, and once a swap takes it out it does not come back this visit
            if (outcome === 'reported') {
                member.reported = true;
                school?.keepOut(id);
            } else if (outcome === 'gone') {
                // It swims no more: it leaves the tank at once
                if (school?.leave(id)) sayCast(school);
                return outcome;
            } else if (outcome === 'no-fish') {
                // Neither hidden nor removed, or no answer: nothing sure to say, so the report failed
                if (!(await ownGone())) return 'failed';
            } else return outcome;
            // The card shown takes the change
            reshowCard();
            return outcome;
        }
    });

    // This browser has a fish now, made here or in another tab, or removed: the maker goes for good, and the line under
    // the count, which always changes then, says where the fish stands, so the words are laid out again. The focus
    // goes to the list's button, or to that line when the list is not there, unless the visitor put it elsewhere while
    // the fish went. One made here swims off from the maker's preview, `letGo`
    const ownFound = (me: Exclude<Me, { status: 'none' }>, letGo?: LetGo) => {
        const ours = focusFree(making.pane, making.button);
        maker.end();
        // A fish made or found swimming says so; any other status, where it stands (joinOwn's default)
        joinOwn(me, me.status === 'swimming' ? madeText(me.fish.name, lang) : undefined, letGo);
        if (ours) (listing.button.hidden ? ownLine : listing.button).focus();
    };
    const maker = createMaker(making, lang, {
        opens: () => sayOwn(''),
        // Held still, it is let go nowhere: it shows at once where it swims, as one found does
        made: (fish) => ownFound({ status: 'swimming', fish }, holdStill() ? undefined : maker.letGo(tank)),
        found: ownFound,
        removed: () => ownFound({ status: 'removed' }),
        stopped: sayOwn
    });

    // The visitor's own links, while their fish swims: the pane changes them, and the fish as the API now keeps it
    // takes the place of the one swimming, in its card and the list
    const ownMember = () => school?.cast.find((member) => member.own);
    const myLinks = createMyLinks(linking, lang, {
        own: () => ownMember()?.fish,
        saved(fish) {
            const own = ownMember();
            if (!own) return;
            // Another fish than the one swimming here (another tab made one since): it comes in as theirs
            if (own.fish.id !== fish.id) return joinOwn({ status: 'swimming', fish });
            own.fish = fish;
            list.refresh();
            if (held === own) reshowCard();
        },
        async gone() {
            const ours = focusFree(linking.pane, linking.button);
            const stands = await ownGone();
            if (stands && ours) ownLine.focus();
            return stands;
        },
        stopped: sayOwn
    });

    // What a first visit can do that no button shows (hint.ts): its lines tick as the visitor looks at a fish or feeds
    // them; the line for food only while its button shows. It shows and folds with the words laid out again
    const hint = createHint(hinting, { feeds: () => !feeding.button.hidden, changed: () => layout() });
    // Food for the fish (feed.ts): a key drops it by chance in the water beside the words, where the fish swim free.
    // A pane opening turns the button off
    const feeder = createFeeder(feeding, lang, {
        spot() {
            const { left, right } = world.tank;
            const beside = wordsBox ? Math.max(wordsBox.left + wordsBox.width, left) : left;
            const from = right - beside >= BESIDE_WORDS ? beside : left;
            return from + Math.random() * (right - from);
        },
        drop(x) {
            hint.did('feed');
            return scatter(world, x);
        }
    });
    for (const { button } of [listing, making, linking]) button.addEventListener('click', () => feeder.stop());

    // What the page shows for the visitor's own fish, from where it stands as the API says; undefined: not known yet,
    // so it swims as anyone's and nothing is said. The line under the count (`line`, else where the fish stands), the
    // list's reports and the links' button, which take a fish of one's own that swims, and the maker, for a browser
    // without one, in an empty tank too
    const showOwn = (me: Me | undefined, line = me && ownText(me.status, lang)) => {
        if (line !== undefined) sayOwn(line);
        enableOwn(me?.status === 'swimming');
        if (me?.status === 'none') maker.enable();
    };
    // An answer said the visitor's own fish swims no more, hidden or removed meanwhile: ask again, show it and say
    // where it stands. Whether it was either: no answer, or one that says it swims, leaves nothing sure to say
    // The list's reports, with fish to report, and the links' button, for a fish of one's own that swims
    const enableOwn = (swims: boolean) => {
        if (school?.cast.length) list.enable(swims);
        myLinks.enable(swims);
    };
    const ownGone = async () => {
        const me = await loadMe();
        if (me?.status !== 'hidden' && me?.status !== 'removed') return false;
        if (school?.ownStands(me.status)) sayCast(school);
        showOwn(me);
        return true;
    };
    // The visitor's own fish, known during the visit: made here, or found once another tab made it. One that swims or
    // is hidden comes in as theirs: its card goes, if it was held as anyone's; held still, no frame would fade it in,
    // so it shows at once; the list takes it before the words are laid out again, its rows too if open. One let go from
    // the maker's open pane goes into the water its way (launch), the line under the count said first, so the words
    // are as they will be. Any other, or one known before the fish are in: shown where it stands
    const joinOwn = (me: Me, line?: string, letGo?: LetGo) => {
        const swimming = school;
        if ((me.status !== 'swimming' && me.status !== 'hidden') || !swimming) return showOwn(me, line);
        const said = line ?? ownText(me.status, lang);
        if (!letGo) return comeIn(swimming, me, said);
        sayOwn(said);
        void arrivals.launch(me.fish, letGo).then((from) => comeIn(swimming, me, said, from));
    };
    const comeIn = (into: School, me: OwnFish, said: string, from?: Launch) => {
        if (linked?.fish.id === me.fish.id) unlink();
        // A link to a number not made yet: the visitor's own fish just took it, no longer missing
        else if (me.fish.number === asked) sayLinked('');
        if (held?.fish.id === me.fish.id) pick(undefined);
        into.arrive(me, from);
        if (holdStill()) settleAll();
        sayCast(into);
        // The first fish of an empty tank: now the hint has one to show
        offerHint();
        enableOwn(me.status === 'swimming');
        list.refresh();
        if (!from) return sayOwn(said);
        // Said already: the words are laid out again all the same, the count and the list's button changed since; the
        // name under a fish swum off from the preview shows once the preview has
        layout();
        into.draw();
        if (from.way === 'at' && !holdStill()) drawer.showName(me.fish.id);
    };

    let lightDue = 0;
    const wake = runWhileShown(
        tank,
        (seconds, now) => {
            advance(world, seconds);
            // No swap while the list is open: it shows every fish swimming
            if (school?.frame(!list.isOpen())) sayCast(school);
            meetLinked();
            drawBubbles(world.bubbles);
            drawCrumbs(world.crumbs);
            feeder.tell(pinchNews(world));
            feeder.fill(full(world));
            // The planes ease toward the pointer, the near ones furthest
            parallax.ease(seconds);
            placeCard();
            if (now >= lightDue) {
                light?.draw(world);
                lightDue = now + LIGHT_EVERY;
            }
        },
        // The seabed rests while the tank is off screen or the page hidden, as the fish do
        (shown) => seabed.sync(shown)
    );
    onStillChange(() => {
        decor.sync();
        seabed.sync();
        feeder.sync();
        hint.sync();
        // Held still: no frame would finish a swap or a turn, so they end at once, and the tank shows the fish it
        // counts; a fish let go lands
        if (holdStill()) {
            descent?.land();
            maker.land();
            settleAll();
            drawer.land();
            meetLinked();
        }
        wake();
        // Reduced motion turned on: no bubbles or crumbs, and the light shows its still picture
        if (!prefersReducedMotion()) return;
        drawBubbles([]);
        drawCrumbs([]);
        light?.draw(world);
    });
    window.addEventListener(THEME_EVENT, () => {
        light?.recolour();
        light?.draw(world);
    });
    relayoutOn(tank, layout);

    // Escape puts away a card the mouse brought, the mouse left where it is (WCAG 1.4.13): that fish keeps away from
    // the mouse until it leaves it. With the list open: back to the fish chosen, the list kept open. Taken on the way
    // down, before the list's rows and foot, wherever the focus is: the list closes only on an Escape no card took
    // (pane.ts). A key that ends a composition in the maker's name is the field's
    let dismissed: Member | undefined;
    window.addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || composing(event)) return;
            if (!held || held === list.chosen()) return;
            // Taken: the list, if open, stays open (pane.ts). A card the mouse brought goes, back to the linked fish if
            // any; the linked fish's own lets it go
            event.preventDefault();
            dismissed = held;
            if (held === linked) turnTo(undefined);
            else lookAt(undefined);
        },
        { capture: true }
    );
    // The planes and the card follow a mouse; a mouse over a fish, over its row in the list, or over its card, holds
    // it; a finger or a pen holds it with a tap. Not a fish on its way out, out of the cast already: it is let go
    const swims = (member: Member | undefined) => (member && school?.cast.includes(member) ? member : undefined);
    followPointer(tank, world, {
        find: (target) => swims(drawer.find(target)) ?? list.find(target) ?? (card.holds(target) ? held : undefined),
        nearest: (x, y, reach) => drawer.nearest(x, y, reach, (member) => swims(member) !== undefined),
        mouse(x, y) {
            parallax.aim(x, y, size.width, size.height);
            card.tilt(x, y);
        },
        hover(member) {
            if (member && member === dismissed) return;
            dismissed = undefined;
            lookAt(member);
        },
        press: (member) => turnTo(member === held ? undefined : member),
        feeding: () => feeder.feeding(),
        // Above the point on the near plane, where the crumbs are drawn, as it drifts
        feed: (x) => feeder.drop(x - parallax.shift(NEAR).x)
    });

    // The light's glyphs need the font's width: measure once it is in, or with the fallback's if it fails. The styles
    // first: WebKit may run this before the stylesheet applies, and then knows no such font yet and finds the tank,
    // still unstyled, pages tall. The hues too read the theme from the stylesheet: filled then, before any fish draws
    const styled = new Promise((done) => {
        if (document.readyState === 'complete') done(undefined);
        else window.addEventListener('load', done, { once: true });
    });
    const ready = styled
        .then(() => {
            showHues();
            return document.fonts.load(FONT);
        })
        .catch(() => [])
        .then(() => {
            fontIn = true;
            layout();
            wake();
        });
    // The bar and the words come in with the camera, measured on their way: measured again once under the water, where
    // the hint may show
    if (descent)
        void Promise.all([ready, descent.arrived]).then(() => {
            arrived = true;
            layout();
            offerHint();
        });
    // The visitor's own fish, not known as the tank loads: asked again quietly, it joins as theirs once known
    const askOwn = () =>
        keepLoading(
            () => loadMe().then((me) => me ?? Promise.reject(new Error('/api/me: no answer'))),
            (me) => joinOwn(me),
            { failedOnce: true }
        );
    // The fish join once the tank is laid out; still, they are drawn once where they start. A list that cannot be had
    // is said, and asked again (keep-loading.ts). The visitor's own fish not known yet swims as anyone's. The fish the
    // page's link names comes first, awaited until it swims in sight; none swims with its number, and that is said. The
    // visitor's own fish while reports hide it is theirs to see, by a link too
    keepLoading(
        () => Promise.all([loadFish(asked), ready]),
        ([{ pool, me, linked: answered }]) => {
            const mine = me ?? { status: 'none' };
            // The visitor's own fish as /api/me sees it, when the link names it: theirs to see while reports hide it,
            // and sure even when the edge still keeps a 404 from before it was made
            const own = fishOf(me);
            const bringing = own?.number === asked ? own : answered === 'missing' ? undefined : answered;
            const castSize = CAST_SIZE[screen()];
            school = startSchool(world, drawer, pool, mine, castSize, {
                entrance: arrivals.entrance(me, bringing, castSize),
                linked: bringing,
                ways: arrivals.ways
            });
            awaited = bringing && school.cast.find((member) => member.fish.id === bringing.id);
            sayCast(school);
            school.draw();
            showOwn(me);
            // Once the words' buttons are in: the hint, if offered, is measured under them
            keepLinked();
            if (answered === 'missing' && !bringing && asked !== undefined) sayLinked(linkedGoneText(asked, lang));
            meetLinked();
            if (!me) askOwn();
        },
        { failed: () => say(loadErrorText(lang)) }
    );
}
