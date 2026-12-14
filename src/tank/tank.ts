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
import { createCard, withName } from './card.ts';
import type { Box } from './card.ts';
import { OWN_DEPTH } from './cast.ts';
import type { Member } from './cast.ts';
import { loadFish, loadMe, searchLink, sendReport } from './data.ts';
import { SURFACE, startDecor } from './decor.ts';
import { planDescent, planEntries, planEntry } from './descent.ts';
import type { Entry, First } from './descent.ts';
import { startDescent } from './descent-view.ts';
import { planExit } from './exits.ts';
import { showHues } from './hues.ts';
import { keepLoading } from './keep-loading.ts';
import { createFeeder, feedParts } from './feed.ts';
import type { FeedParts } from './feed.ts';
import { linkedNumber } from './fish-link.ts';
import { createHint, hintParts } from './hint.ts';
import type { HintParts } from './hint.ts';
import { endSpeed, planLaunch, swimFrames } from './launch.ts';
import type { Flight } from './launch.ts';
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
import { createParallax } from './parallax.ts';
import { followPointer } from './pointer.ts';
import { personalityOf } from './personality.ts';
import { OVERHANG, bubbleDrawer, crumbDrawer, fishDrawer, fishSize, lineWidth, nameOverhang } from './render.ts';
import type { NameBox } from './render.ts';
import { CAST_SIZE, startSchool } from './school.ts';
import type { Coming, Entrance, School, Ways } from './school.ts';
import { startSeabed } from './seabed/seabed.ts';
import { mixOf } from './mix.ts';
import {
    advance,
    clamp,
    createWorld,
    cruiseOf,
    full,
    hold,
    lineBox,
    pinchNews,
    release,
    resize,
    scatter,
    setVents,
    settleWorld,
    sideTime
} from './sim.ts';
import type { Launch, Tank } from './sim.ts';
import { screen } from './screen.ts';
import { planSky } from './sky.ts';
import { countText, describedText, linkedGoneText, linkedHereText, loadErrorText, madeText, ownText } from './words.ts';

/** How often the light is drawn again, in milliseconds: about 15 times a second. */
const LIGHT_EVERY = 1000 / 15;

/** How far the fish keep from the tank's sides, in pixels. */
const SIDE_MARGIN = 16;
/** How far past a wall a fish swims before nothing of it shows: the margin, and its glow (render.ts). */
const OUT_BEYOND = SIDE_MARGIN + OVERHANG;
/** How far the fish keep above the tank's floor: 190 pixels, or a share of its height in a short tank. */
const FLOOR_BAND = { most: 190, share: 0.3 } as const;
/** How far the fish keep below the tank's top: 130 pixels, or a share of its height in a short tank; further down
 * under a taller bar. */
const SURFACE_BAND = { most: 130, share: 0.25 } as const;
/** Where an anemone lets its bubbles out, from its box's top left corner, in pixels: just above its core. */
const VENT = { x: 4, y: -20 } as const;
/** How far round the bar's controls a bubble pops under them, in pixels: about a bubble's width. */
const BAR_MARGIN = 8;
/** How long the tank waits once it stops changing before it is laid out again, in milliseconds. */
const RELAYOUT_WAIT = 120;
/** The near fish's depth: their plane holds the bubbles and the crumbs. */
const NEAR = 2;
/** How wide the water beside the words must be for a pinch asked for with a key to fall there, in pixels; past
 * them, anywhere. */
const BESIDE_WORDS = 160;

/** Where the fish swim and where bubbles pop, in a tank this big: below the surface and the bar, above the floor. A
 * short tank (a phone on its side) keeps them in less room, so they still have some to swim in; a bar that larger
 * text makes taller, or puts on two rows, pushes them down. */
function bounds(width: number, height: number, bar?: Tank['bar']): Tank {
    const bottom = height - Math.min(FLOOR_BAND.most, height * FLOOR_BAND.share);
    return {
        left: SIDE_MARGIN,
        right: width - SIDE_MARGIN,
        // Never below the floor's line: a short tank under a tall bar leaves the fish one lane
        top: Math.min(Math.max(Math.min(SURFACE_BAND.most, height * SURFACE_BAND.share), bar?.bottom ?? 0), bottom),
        bottom,
        surface: SURFACE,
        bar
    };
}

/** The stretch of water the bar's controls float on, in the tank's pixels, a bubble's width round them; undefined
 * without them. The bar and the tank both start at the page's top, so they scroll together. */
function barOver(bar: HTMLElement | null, tank: HTMLElement): Tank['bar'] {
    const boxes = [...(bar?.querySelector('.bar-controls')?.children ?? [])].map((control) =>
        control.getBoundingClientRect()
    );
    if (boxes.length === 0) return undefined;
    const origin = tank.getBoundingClientRect();
    return {
        left: Math.min(...boxes.map((box) => box.left)) - origin.left - BAR_MARGIN,
        right: Math.max(...boxes.map((box) => box.right)) - origin.left + BAR_MARGIN,
        bottom: Math.max(...boxes.map((box) => box.bottom)) - origin.top + BAR_MARGIN
    };
}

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

/** Runs `frame` from requestAnimationFrame, with the seconds since the last frame and the frame's time, only while
 * the tank is on screen, the page visible, and nothing holds it still (the pause, reduced motion). Returns `wake`,
 * which starts it again once it may run: called when what held it may have let go. */
function runWhileShown(tank: HTMLElement, frame: (seconds: number, now: number) => void): () => void {
    let seen = true;
    let running = false;
    let last = 0;
    const tick = (now: number) => {
        if (!seen || document.hidden || holdStill()) {
            running = false;
            return;
        }
        const seconds = last ? (now - last) / 1000 : 0;
        last = now;
        frame(seconds, now);
        requestAnimationFrame(tick);
    };
    const wake = () => {
        if (running || !seen || document.hidden || holdStill()) return;
        running = true;
        last = 0;
        requestAnimationFrame(tick);
    };
    // One call may bring several changes, the oldest first: the last one says where the tank is now
    new IntersectionObserver((entries) => {
        seen = entries.at(-1)?.isIntersecting ?? seen;
        wake();
    }).observe(tank);
    document.addEventListener('visibilitychange', wake);
    return wake;
}

/** Lays the tank out again once it stops changing, not on every event: resizing the light's canvas clears it. The
 * tank changes with the window, and with the words it grows to hold (larger text, wider spacing); a font come in
 * changes the words, the name under the visitor's fish (render.ts measures it) and the card: laid out again too. */
function relayoutOn(tank: HTMLElement, layout: () => void): void {
    let resizing = 0;
    const relayout = () => {
        clearTimeout(resizing);
        resizing = window.setTimeout(layout, RELAYOUT_WAIT);
    };
    new ResizeObserver(relayout).observe(tank);
    document.fonts.addEventListener('loadingdone', relayout);
    // The window moved to a screen of another pixel ratio, maybe at the same size: the light's canvas takes that
    // screen's pixels (light.ts). The query names the ratio of its time, so a new one waits for the next change
    const followRatio = (): void =>
        window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
            'change',
            () => {
                relayout();
                followRatio();
            },
            { once: true }
        );
    followRatio();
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
    const descent = startDescent(tank, planDescent(Math.random, screen()), sky, screen(), () => {
        settleWorld(world);
        school?.settle();
    });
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
        card.show(member, Date.now());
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
        // The seabed's anemones in sight let bubbles out from just above their core, a chest from the middle of its top
        // (offsets in their plane, which overhangs the tank); the page's own anemones, hidden until the seabed is
        // drawn, let none
        setVents(
            world,
            [...tank.querySelectorAll<HTMLElement>('.seabed .anemone, .seabed .seabed-chest')]
                .filter((vent) => vent.offsetParent)
                .map((vent) => {
                    const { x, y } = vent.classList.contains('anemone') ? VENT : { x: vent.offsetWidth / 2, y: 0 };
                    return { x: vent.offsetLeft - OVERHANG + x, y: vent.offsetTop - OVERHANG + y };
                })
                .filter(({ x }) => x >= 0 && x <= width)
        );
        wordsBox = {
            left: words.offsetLeft,
            top: words.offsetTop,
            width: words.offsetWidth,
            height: words.offsetHeight
        };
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
        if (holdStill()) {
            settleWorld(world);
            school.settle();
        }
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
            if (held) {
                card.show(held, Date.now());
                placeCard();
            }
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
            if (held === own) {
                card.show(own, Date.now());
                placeCard();
            }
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
        if (school?.cast.length) list.enable(me?.status === 'swimming');
        myLinks.enable(me?.status === 'swimming');
        if (me?.status === 'none') maker.enable();
    };
    // An answer said the visitor's own fish swims no more, hidden or removed meanwhile: ask again, show it and say
    // where it stands. Whether it was either: no answer, or one that says it swims, leaves nothing sure to say
    const ownGone = async () => {
        const me = await loadMe();
        if (me?.status !== 'hidden' && me?.status !== 'removed') return false;
        if (school?.ownStands(me.status)) sayCast(school);
        showOwn(me);
        return true;
    };
    // The open water under the calm pool behind the words (.intro::before), which veils what swims under it, for a fish
    // at this depth: the highest and the lowest middle of its line there, its bob kept out of the pool and in the tank
    // (sim.ts), and one `height` in between, 0 to 1; the lowest of all where the words leave none. From the layout, so
    // the words' way down as the page arrives (descent.css) moves none of it
    const water = (fish: Fish, depth: Member['depth']) => {
        const { top, bottom } = world.tank;
        const tall = fishSize(depth);
        const bob = personalityOf(fish.id).swim.path.reach;
        const pool =
            words.offsetTop + words.offsetHeight - Number.parseFloat(getComputedStyle(words, '::before').bottom);
        const low = bottom - bob + tall / 2;
        const high = Math.min(Math.max(pool, top) + bob + tall / 2, low);
        return { high, low, at: (height: number) => high + height * (low - high) };
    };
    // The visitor's fish let go from the maker goes into the water its way, drawn (launch.ts), in the open water under
    // the words: the visitor's own fish must be seen.
    // Past a wall, it comes in at once, as the pane fades; diving, once it has faded; swimming off, where the preview
    // swam to once there, as fast, its plane's drift aside. Reads the page as the fish is let go
    const launch = (fish: Fish, letGo: LetGo): Promise<Launch> => {
        const plan = planLaunch(Math.random);
        const { left, right } = world.tank;
        const tall = fishSize(OWN_DEPTH);
        const personality = personalityOf(fish.id);
        const { high, low, at } = water(fish, OWN_DEPTH);
        if (plan.way === 'in') {
            void letGo.fade();
            const facing = plan.side === 'left' ? 'right' : 'left';
            return Promise.resolve({
                way: 'in',
                middle: at(plan.height),
                facing,
                beyond: SIDE_MARGIN + OVERHANG + nameOverhang(fish, OWN_DEPTH),
                after: plan.after
            });
        }
        if (plan.way === 'dive') {
            const { way, facing, across, took, nose, bubbles } = plan;
            return letGo.fade().then(() => ({ way, middle: at(plan.height), facing, across, took, nose, bubbles }));
        }
        // From the preview's nose as far as the fish's cruise takes it from rest in the swim's time, the wall allowing;
        // down by its drift, in the water still; to the fish's size. The walls and the water are the world's, the
        // preview where it shows, the fish's plane drifted with the pointer
        const { box, facing } = letGo;
        const way = facing === 'right' ? 1 : -1;
        const drifted = parallax.shift(OWN_DEPTH);
        const nose = facing === 'right' ? box.right : box.left;
        const middle = box.y + box.height / 2;
        const inWorld = { nose: nose - drifted.x, middle: middle - drifted.y };
        const room = Math.max(facing === 'right' ? right - inWorld.nose : inWorld.nose - left, 0);
        const flight: Flight = {
            along: Math.min((cruiseOf(personality, OWN_DEPTH) * plan.took) / 2, room),
            drop: clamp(inWorld.middle + plan.drift * tall, high, low) - inWorld.middle,
            scale: lineWidth(fish, OWN_DEPTH) / letGo.width,
            took: plan.took,
            tilt: personality.swim.tilt
        };
        // Where the preview is by then, coasting on as fast as it ended
        return letGo.swimOff(swimFrames(flight, facing), plan.took, plan.took * plan.wait).then((coasted) => {
            const moved = parallax.shift(OWN_DEPTH);
            return {
                way: 'at',
                middle: middle + flight.drop - moved.y,
                facing,
                nose: nose + way * (flight.along + endSpeed(flight) * coasted) - moved.x,
                speed: endSpeed(flight)
            };
        });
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
        void launch(me.fish, letGo).then((from) => comeIn(swimming, me, said, from));
    };
    const comeIn = (into: School, me: OwnFish, said: string, from?: Launch) => {
        if (linked?.fish.id === me.fish.id) unlink();
        // A link to a number not made yet: the visitor's own fish just took it, no longer missing
        else if (me.fish.number === asked) sayLinked('');
        if (held?.fish.id === me.fish.id) pick(undefined);
        into.arrive(me, from);
        if (holdStill()) {
            settleWorld(world);
            into.settle();
        }
        sayCast(into);
        // The first fish of an empty tank: now the hint has one to show
        offerHint();
        list.enable(me.status === 'swimming');
        myLinks.enable(me.status === 'swimming');
        list.refresh();
        if (!from) return sayOwn(said);
        // Said already: the words are laid out again all the same, the count and the list's button changed since; the
        // name under a fish swum off from the preview shows once the preview has
        layout();
        into.draw();
        if (from.way === 'at' && !holdStill()) drawer.showName(me.fish.id);
    };

    let lightDue = 0;
    const wake = runWhileShown(tank, (seconds, now) => {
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
    });
    // The seabed rests while the tank is off screen or the page hidden, as the fish do
    let inSight = true;
    const followSight = () => seabed.sync(inSight && !document.hidden);
    new IntersectionObserver((entries) => {
        inSight = entries.at(-1)?.isIntersecting ?? inSight;
        followSight();
    }).observe(tank);
    document.addEventListener('visibilitychange', followSight);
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
            settleWorld(world);
            school?.settle();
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
    // How a fish of the first cast comes in, its entry drawn (descent.ts), as the world has it: its time from now, as
    // long after the camera breaks the surface; a fall from as high in the sky as it shows. Measured as the school
    // starts: a resize in the seconds before it comes in moves its lane, as for any fish
    const entryFor = (member: Member, entry: Entry, plunge: number): Coming => {
        const at = world.t + plunge + entry.after;
        if (entry.way === 'appear') return { at };
        const { fish, depth } = member;
        const middle = water(fish, depth).at(entry.height);
        if (entry.way === 'side') {
            // Its name under it too, if it is the visitor's
            const beyond = SIDE_MARGIN + OVERHANG + (member.own ? nameOverhang(fish, depth) : 0);
            const facing = entry.side === 'left' ? 'right' : 'left';
            return { at: world.t, from: { way: 'in', middle, facing, beyond, after: plunge + entry.after } };
        }
        const { facing, across, took, nose } = entry;
        if (entry.way === 'rise') return { at, from: { way: 'rise', middle, facing, across, took, nose } };
        const { bubbles, fell } = entry;
        // The camera at rest under the water by the time it would start falling, the sky out of sight: a dive from
        // the surface, splashing in on time
        const falling = plunge + entry.after - fell;
        const skyLeft = descent?.sky(falling) ?? 0;
        if (skyLeft === 0) return { at, from: { way: 'dive', middle, facing, across, took, nose, bubbles } };
        const height = entry.above * skyLeft;
        return {
            at: world.t + Math.max(falling, 0),
            from: { way: 'fall', middle, facing, across, took, nose, bubbles, height, fell }
        };
    };
    // The first cast comes in as the page arrives, the visitor's own fish first, and so after it too, for a list late to
    // come; landed by the visitor, or not arriving at all, it is there at once
    const entrance = (me: Me | undefined, bringing: Fish | undefined, castSize: number): Entrance | undefined => {
        const plunge = descent?.plungeIn();
        if (plunge === undefined) return undefined;
        const mine = fishOf(me);
        // The linked fish first, the visitor's own after it, each alone (firstCast's order); one fish if they are one
        const first: First[] = [
            ...(bringing ? ['linked' as const] : []),
            ...(mine && mine.id !== bringing?.id ? ['own' as const] : [])
        ];
        const entries = planEntries(Math.random, castSize, first);
        return (member, index) => {
            const entry = entries[index];
            return entry && entryFor(member, entry, plunge);
        };
    };
    // Once the first cast is in, a fish swapped in comes one of its ways, the camera long at rest under the water: a
    // fall from the sky is a dive from the surface. One swapped out goes out its way (exits.ts), past a wall as far out
    // as one coming in starts
    const ways: Ways = {
        coming: (member, first) => entryFor(member, planEntry(Math.random, first), 0),
        leaving: (swimmer) => planExit(Math.random, sideTime(world.tank, swimmer, OUT_BEYOND), OUT_BEYOND)
    };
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
                entrance: entrance(me, bringing, castSize),
                linked: bringing,
                ways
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
