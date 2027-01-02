// The tank on the page (docs/adr/0018-tank-engine.md): finds its parts, starts each piece and wires them together.
// The page arrives from above the water (descent-view.ts, docs/adr/0036-the-page-arrives-from-above-the-water.md);
// the world (sim.ts) runs from the frames (loop.ts) and is drawn: the fish, the bubbles, the crumbs, the light, the
// planes' parallax, the seabed and the decor. The card of the fish the visitor looks at, and the fish a link names,
// held for them (attention.ts, docs/adr/0039-a-link-to-a-fish.md); the list of fish and its search by link (list.ts,
// search.ts); the maker and the visitor's own fish (own.ts), the pane for their links, the button that shows
// their fish to someone (share-button.ts); food for the fish (feed-button.ts); the hint a first visit finds (hint.ts).
// Fish come and go their ways (arrivals.ts), those made meanwhile too (news.ts), and other creatures pass by
// (passers/), in the room the tank leaves them (bounds.ts), as the page measures it (measure.ts).
import { fishOf } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { langOf } from '../core/lang.ts';
import { holdStill, onStillChange, prefersReducedMotion } from '../ui/motion.ts';
import { partsIn } from '../ui/parts.ts';
import { THEME_EVENT } from '../ui/themes.ts';
import { createArrivals } from './arrivals.ts';
import { arrivedToday, rememberArrival } from './arrived-today.ts';
import { createAttention } from './attention.ts';
import { bounds } from './screen/bounds.ts';
import { barOver, boxOf, ventsIn } from './screen/measure.ts';
import { createCard } from './card/card.ts';
import { createNews } from './client/news.ts';
import type { Member } from './world/cast.ts';
import { loadFish, loadMe, loadNews, searchLink } from './client/client.ts';
import { startDecor } from './draw/water/decor.ts';
import type { SurfaceView } from './draw/water/surface-view.ts';
import { planDescent } from './world/descent.ts';
import { startDescent } from './draw/arrival/descent-view.ts';
import { showHues } from './colours/hues.ts';
import { FONT_WAIT, fontIn, styledBy, wait } from './screen/font.ts';
import { keepLoading } from './client/keep-loading.ts';
import { createFeeder, feedParts } from './panes/feed-button.ts';
import { createShare, shareParts } from './share/share-button.ts';
import { linkedNumber } from './share/fish-link.ts';
import { createHint, hintParts } from './panes/hint.ts';
import { FONT, createLight } from './draw/water/light.ts';
import { createList, listParts } from './list/list.ts';
import { relayoutOn, runWhileShown } from './loop.ts';
import { createMaker } from './maker/maker.ts';
import { makerParts } from './maker/maker-fields.ts';
import { createMyLinks, myLinksParts } from './panes/my-links.ts';
import { createPanes } from './panes/pane.ts';
import { createOwn } from './own.ts';
import type { WaterLife } from './water-life.ts';
import type { Passers } from './passers/passers.ts';
import { NEAR, createParallax } from './draw/parallax.ts';
import { followPointer } from './pointer.ts';
import { bubbleDrawer, crumbDrawer } from './draw/water/bubbles-and-crumbs.ts';
import { fishDrawer } from './draw/fish/render.ts';
import { CAST_SIZE, startSchool } from './world/school.ts';
import type { School } from './world/school.ts';
import { startSeabed } from './seabed/seabed.ts';
import { mixOf } from './world/mix.ts';
import { advance, createWorld, full, pinchNews, resize, scatter, setVents, settleWorld } from './world/sim.ts';
import type { Box } from './world/sim.ts';
import { device, screen } from './screen/screen.ts';
import { isSouthern } from './world/sky/season.ts';
import { planSky } from './world/sky/sky.ts';
import type { Fall } from './world/sky/sky.ts';
import { countText, describedText, linkedGoneText, loadErrorText } from './words.ts';

/** How often the light is drawn again, in milliseconds: about 15 times a second. */
const LIGHT_EVERY = 1000 / 15;

/** How wide the water beside the words must be for a pinch asked for with a key to fall there, in pixels; past
 * them, anywhere. */
const BESIDE_WORDS = 160;

/** One random seed per visit: the world takes its own path each time. Motion only, so no secret rests on it. */
function seed(): number {
    return Math.floor(Math.random() * 2 ** 32);
}

/** The tank's parts in the page (index.html), or undefined when one is missing: the tank, its light's canvas, its far,
 * mid, floor and near planes, the weather at its surface, the words with the count, the line that names the fish and
 * the line about the visitor's own, the list's and the maker's parts under the words, the share button's, the hint's,
 * and the bar that floats on the water, if any. */
function tankParts() {
    const tank = document.querySelector('.tank');
    if (!(tank instanceof HTMLElement)) return undefined;
    const found = partsIn(tank, {
        canvas: ['.tank-light', HTMLCanvasElement],
        far: ['.plane-far', HTMLElement],
        mid: ['.plane-mid', HTMLElement],
        floor: ['.plane-floor', HTMLElement],
        near: ['.plane-near', HTMLElement],
        weather: ['.tank-weather', HTMLElement],
        words: ['.intro', HTMLElement],
        buttons: ['.intro-fish', HTMLElement],
        count: ['.intro-count', HTMLElement],
        described: ['.intro-described', HTMLElement],
        ownLine: ['.intro-own', HTMLElement],
        linkedLine: ['.intro-linked', HTMLElement]
    });
    if (!found) return undefined;
    const { words } = found;
    const listUi = listParts(words);
    const makerUi = makerParts(words);
    const myLinksUi = myLinksParts(words);
    const feedUi = feedParts(tank, words);
    const shareUi = shareParts(words);
    const hintUi = hintParts(words);
    if (!listUi || !makerUi || !myLinksUi || !feedUi || !shareUi || !hintUi) return undefined;
    const bar = document.querySelector('.bar');
    return {
        ...found,
        tank,
        listUi,
        makerUi,
        myLinksUi,
        feedUi,
        shareUi,
        hintUi,
        bar: bar instanceof HTMLElement ? bar : null
    };
}

/** A letter and a box-drawing character: the seabed draws with both files of the font. */
const SEABED_CHARACTERS = 'x\u2502';

export function startTank(): void {
    const found = tankParts();
    if (!found) return;
    const { tank, canvas, far, mid, floor, near, weather, words, buttons, count, described, bar } = found;
    const { ownLine, linkedLine, listUi, makerUi, myLinksUi, feedUi, shareUi, hintUi } = found;
    const parallax = createParallax(tank);
    // Drawn at the first layout once the mono font is in, so its columns are the font's: another font would draw
    // another floor. The visit's mix of styles comes from the floor's seed, so it holds as the floor does
    const floorSeed = seed();
    // Drawn before anything else draws, so on a test's seeded page how much the decor and the bubbles draw never moves
    // the fish
    const worldSeed = seed();
    const mix = mixOf(floorSeed);
    const seabed = startSeabed({ floor, far, foot: document.querySelector('.foot') }, floorSeed, mix);
    let drawable = false;
    const decor = startDecor(tank, mix);
    const light = createLight(canvas);
    const world = createWorld(worldSeed, bounds(tank.clientWidth, tank.clientHeight));
    const drawBubbles = bubbleDrawer(near, mix);
    const drawCrumbs = crumbDrawer(near, mix);
    const lang = langOf(document.documentElement.lang);
    const drawer = fishDrawer([far, mid, near]);
    // The tank's size, and where the water shows under the bar, as last laid out
    const size = { width: tank.clientWidth, height: tank.clientHeight, top: 0 };
    // The fish, once the list is in
    let school: School | undefined;
    // The fish the page's link names: held for the visitor once it swims in sight (attention.ts)
    const asked = linkedNumber(location);
    // The page arrives from above the water, under a sky of the visitor's hour; its weather holds under the water for
    // the visit, in the light coming down. Landed early, the fish still to come are in at once
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const sky = planSky(new Date(), Math.random, {
        screen: screen(),
        wide: tank.clientWidth,
        southern: isSouthern(timeZone),
        mix
    });
    tank.dataset['weather'] = sky.weather;
    // Rain and snow go on at the surface. Their script comes with them alone; if it cannot be had, only the light tells
    let surface: SurfaceView | undefined;
    const loadSurface = async (fall: Fall) => {
        const script = await import('./draw/water/surface-view.ts').catch(() => undefined);
        surface = script?.startSurface(floorSeed, weather, fall, mix, size.width);
    };
    if (sky.fall) void loadSurface(sky.fall);
    // Every fade and swap ended at once, the world's and the school's: for a tank held still, whose frames would never
    // end them, or an arrival cut short
    const settleAll = () => {
        settleWorld(world);
        school?.settle(holdStill());
    };
    const settleIfStill = () => {
        if (holdStill()) settleAll();
    };
    // In full once a day, short after that; one that ends as the visitor leaves, or in a tab behind, was not seen
    const length = arrivedToday() ? 'short' : 'full';
    const descent = startDescent(tank, planDescent(Math.random, screen(), mix, length), sky, mix, screen(), settleAll);
    if (length === 'full')
        void descent?.arrived.then(() => {
            if (!document.hidden) rememberArrival();
        });
    // How the fish come into the water and leave it: the visitor's own from the maker, the first cast as the page
    // arrives, and those swapped in and out
    const arrivals = createArrivals({ world, words, parallax, descent });
    const card = createCard(tank, lang);
    // The panes under the words, one open at a time: the list, the maker and the visitor's own links
    const panes = createPanes(() => attention.place());
    // The words, as last laid out, and with the hint under them while it shows: the card keeps clear of them, so it
    // never takes their buttons' presses; it goes over the hint only where nowhere else is clear
    let wordsBox: Box | undefined;
    let wordsArea: Box | undefined;
    // Every layout read happens here, or on the visitor's action (a fish looked at), never in the loop but once in a
    // while: as the linked fish comes in sight or leaves the tank, or a newer list renames the held one (attention.ts)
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
        if (drawable) seabed.layout(width);
        wordsBox = boxOf(words);
        // A phone's words take its whole width: the fish swim under their buttons, the one beside the visitor's line
        // too, whatever a line under those says
        const last = shareUi.row.hidden ? buttons : shareUi.row;
        const foot = screen() === 'phone' ? wordsBox.top + last.offsetTop + last.offsetHeight : undefined;
        // Bubbles rising under the bar's controls pop at their foot, never behind their words; crumbs rest on the sand
        // as drawn (world/sim/bubbles.ts, world/sim/meals.ts)
        resize(world, { ...bounds(width, height, barOver(bar, tank), foot), sand: seabed.sand() });
        // Held still (the pause, reduced motion), a fish that a turned phone put past a wall could not swim back in
        settleIfStill();
        setVents(world, ventsIn(tank, width));
        wordsArea = hint.area() ?? wordsBox;
        light?.layout(width, height, wordsBox);
        light?.draw(world);
        drawer.resize(width);
        school?.draw();
        panes.shown()?.measure();
        card.measure();
        attention.measure();
        decor.resize(width, height);
        surface?.frame(0, width);
    };

    const share = createShare(shareUi, lang);
    // The line under the count: where the visitor's own fish stands, only when reports hide it or it was removed; or
    // what stopped the fish sent once the maker was closed, until it opens again. The line stays in the page, empty, so
    // screen readers hear it when it speaks. The words grow with it: laid out again, so the card and the light keep
    // clear of them
    // Said of a fish just made, `made`, the buttons beside it show that fish to someone; they go with the words, and
    // the focus they held goes to the line
    const sayOwn = (text: string, made?: Fish) => {
        const held = !made && shareUi.row.contains(document.activeElement);
        share.offer(made);
        sayUnder(ownLine, text);
        if (held) ownLine.focus();
    };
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

    // What a first visit can do that no button shows (hint.ts): its lines tick as the visitor looks at a fish or feeds
    // them; the line for food only while its button shows. It shows and folds with the words laid out again
    const hint = createHint(hintUi, { feeds: () => !feedUi.button.hidden, changed: () => layout() });
    // The hint for a first visit waits for the page to arrive
    let arrived = !descent;
    // The fish the visitor looks at, and the one the page's link names
    const attention = createAttention({
        world,
        school: () => school,
        card,
        drawer,
        parallax,
        size,
        clear: () => panes.shown()?.area() ?? wordsArea,
        words: () => (panes.shown() ? undefined : wordsBox),
        chosen: () => list.chosen(),
        hint,
        arrived: () => arrived,
        sayLinked,
        sayCast,
        settleIfStill,
        lang
    });
    // The list of fish: it looks at a fish, reports it and finds one by its link
    const list = createList(listUi, lang, panes, {
        find: searchLink,
        bring: (fish) => attention.bring(fish),
        cast: () => school?.cast ?? [],
        reported: (id) => school?.reported(id) ?? false,
        // Closed, the list looks at none: the linked fish, if still held, comes back
        look: (member) => (member ? attention.turnTo(member) : attention.lookAt(undefined)),
        linked: () => attention.linked(),
        doing: (member) => attention.doing(member),
        report: (member) => own.report(member)
    });

    // The maker, for a browser without a fish: the fish made or found comes in as the visitor's own (own.ts)
    const maker = createMaker(makerUi, lang, panes, {
        opens: () => sayOwn(''),
        // Held still, it is let go nowhere: it shows at once where it swims, as one found does
        made: (fish) => own.found({ status: 'swimming', fish }, holdStill() ? undefined : maker.letGo(tank)),
        found: (me) => own.found(me),
        removed: () => own.found({ status: 'removed' }),
        stopped: sayOwn
    });

    // The visitor's own links, while their fish swims: the pane changes them, and the fish as the API now keeps it
    // takes the place of the one swimming (own.ts)
    const myLinks = createMyLinks(myLinksUi, lang, panes, {
        own: () => own.member()?.fish,
        saved: (fish) => own.saved(fish),
        gone: () => own.linksGone(),
        stopped: sayOwn
    });

    // Food for the fish (feed-button.ts): a key drops it by chance in the water beside the words, where the fish swim
    // free. A pane opening turns the button off
    const feeder = createFeeder(feedUi, lang, {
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
    for (const { button } of [listUi, makerUi, myLinksUi]) button.addEventListener('click', () => feeder.stop());

    // The visitor's own fish: where it stands, and how it comes in
    const own = createOwn({
        school: () => school,
        attention,
        arrivals,
        list,
        maker,
        myLinks,
        drawer,
        asked,
        focus: {
            maker: { pane: makerUi.pane, button: makerUi.button },
            myLinks: { pane: myLinksUi.pane, button: myLinksUi.button },
            listButton: listUi.button,
            ownLine
        },
        sayOwn,
        sayLinked,
        sayCast,
        settleIfStill,
        layout,
        lang
    });

    // The creatures that pass by now and then, drawn from the floor's seed as the mix is, so they move no other draw.
    // Their script comes with the first frame after the page has arrived: none passes for a while yet, nor ever in a
    // tank held still. If it cannot be had, none passes
    let passers: Passers | undefined;
    let areAsked = false;
    const loadPassers = async () => {
        const script = await import('./passers/passers.ts').catch(() => undefined);
        passers = script?.startPassers(floorSeed, {
            tank,
            planes: [far, mid, near],
            world,
            size,
            words: () => panes.shown()?.area() ?? wordsArea,
            parallax,
            mix,
            lang
        });
    };

    // The water's own life, its currents, its plankton and what becomes of crumbs on the sand, is a script of its own,
    // asked for with the creatures'. If it cannot be had, the water stays calm
    let waterLife: WaterLife | undefined;
    const loadWaterLife = async () => {
        const script = await import('./water-life.ts').catch(() => undefined);
        waterLife = script?.startWaterLife({
            world,
            planes: { mid, near },
            size,
            words: () => wordsArea,
            parallax,
            leaning: () => [...decor.leaning(), ...seabed.leaning()],
            falling: () => decor.falling(),
            graze: (crumbs) => seabed.graze(crumbs),
            mix
        });
    };

    const news = createNews(loadNews);
    let lightDue = 0;
    const wake = runWhileShown(
        tank,
        (seconds, now) => {
            advance(world, seconds);
            // No swap, and no newer list, while the list is open: it shows every fish swimming
            const open = list.isOpen();
            const latest = school && !open ? news.frame(now) : undefined;
            const shown = attention.held()?.fish;
            const empty = school?.cast.length === 0;
            const heard = latest && school?.hear(latest);
            if (school && (school.frame(!open) || heard)) {
                // The first fish of an empty tank: the list has one to show, and the hint
                if (empty) list.enable(false);
                sayCast(school);
                if (empty) attention.offerHint();
            }
            // Its links or its name changed: its card again, its fish drawn with them
            if (attention.held()?.fish !== shown) attention.reshow();
            attention.meet();
            drawBubbles(world.bubbles);
            drawCrumbs(world.crumbs);
            surface?.frame(seconds, size.width);
            feeder.tell(pinchNews(world));
            feeder.fill(full(world));
            // The planes ease toward the pointer, the near ones furthest
            parallax.ease(seconds);
            attention.place();
            if (arrived && !areAsked) {
                areAsked = true;
                void loadPassers();
                void loadWaterLife();
            }
            passers?.frame(seconds);
            waterLife?.frame(seconds);
            if (now >= lightDue) {
                light?.draw(world);
                lightDue = now + LIGHT_EVERY;
            }
        },
        // The seabed rests while the tank is off screen or the page hidden, as the fish do
        (shown) => {
            seabed.sync(shown);
            waterLife?.sync(shown);
        }
    );
    onStillChange(() => {
        decor.sync();
        seabed.sync();
        waterLife?.sync();
        feeder.sync();
        hint.sync();
        // Held still: no frame would finish a swap or a turn, so they end at once, and the tank shows the fish it
        // counts; a fish let go lands
        if (holdStill()) {
            descent?.land();
            maker.land();
            settleAll();
            drawer.land();
            attention.meet();
        }
        // Reduced motion turned on: no bubbles, crumbs, rain, snow, currents, plankton or creatures passing by, and the
        // light shows its still picture
        if (!prefersReducedMotion()) return;
        drawBubbles([]);
        drawCrumbs([]);
        surface?.clear();
        passers?.clear();
        waterLife?.clear();
        light?.draw(world);
    });
    window.addEventListener(THEME_EVENT, () => {
        light?.recolour();
        light?.draw(world);
    });
    const relayout = relayoutOn(tank, words, layout);

    // The planes and the card follow a mouse; a mouse over a fish, over its row in the list, or over its card, holds
    // it; a finger or a pen holds it with a tap. Not a fish on its way out, out of the cast already: it is let go
    const swims = (member: Member | undefined) => (member && school?.cast.includes(member) ? member : undefined);
    followPointer(tank, world, {
        find: (target) =>
            swims(drawer.find(target)) ?? list.find(target) ?? (card.holds(target) ? attention.held() : undefined),
        nearest: (x, y, reach) => drawer.nearest(x, y, reach, (member) => swims(member) !== undefined),
        mouse(x, y) {
            parallax.aim(x, y, size.width, size.height);
            card.tilt(x, y);
        },
        hover: (member) => attention.hover(member),
        press: (member) => {
            attention.tap(member);
            if (member) card.reveal();
        },
        touch: (target, x, y) => passers?.touch(target, x, y) ?? false,
        stir: (x, y, how) => waterLife?.stir(x, y, how),
        feeding: () => feeder.feeding(),
        // Above the point on the near plane, where the crumbs are drawn, as it drifts
        feed: (x) => feeder.drop(x - parallax.shift(NEAR).x)
    });

    // The light's glyphs need the font's width: measure once it is in, or with the fallback's if it fails. The styles
    // first: WebKit may run this before the stylesheet applies, and then knows no such font yet and finds the tank,
    // still unstyled, pages tall. The hues too read the theme from the stylesheet: filled then, before any fish draws.
    // The first layout waits for both files of the font, so no line shows in a fallback's width before a second layout;
    // past FONT_WAIT, the tank swims without
    const overdue = wait(FONT_WAIT);
    const ready = styledBy(overdue)
        .then(() => {
            showHues();
            return fontIn(FONT, SEABED_CHARACTERS, overdue);
        })
        .then(() => {
            drawable = true;
            layout();
            wake();
            // Not in yet: laid out again as soon as it is. `loadingdone` (loop.ts) waits for every file of the page's
            // fonts, and another one may hang on
            if (!document.fonts.check(FONT, SEABED_CHARACTERS))
                void document.fonts.load(FONT, SEABED_CHARACTERS).then(relayout, () => {});
        });
    // The bar and the words come in with the camera, measured on their way: measured again once under the water, where
    // the hint may show
    if (descent)
        void Promise.all([ready, descent.arrived]).then(() => {
            arrived = true;
            layout();
            attention.offerHint();
        });
    // The visitor's own fish, not known as the tank loads: asked again quietly, then slowly for as long as the page
    // stays open; it joins as theirs once known, and a visitor with none is offered the maker
    const askOwn = () =>
        keepLoading(
            () => loadMe().then((me) => me ?? Promise.reject(new Error('/api/me: no answer'))),
            (me) => own.join(me),
            { failedOnce: true, slowly: true }
        );
    // The fish join once the tank is laid out; still, they are drawn once where they start. A list that cannot be had
    // is said, and asked again (keep-loading.ts), slowly for as long as the page stays open. The visitor's own fish not
    // known yet swims as anyone's; late, it joins once its answer comes. The fish the page's link names comes first,
    // awaited until it swims in sight; its own answer lost or late, the list's copy comes. None swims with its number,
    // and that is said; an answer lost says nothing. The visitor's own fish while reports hide it is theirs to see, by
    // a link too
    keepLoading(
        () => loadFish(asked, ready),
        ({ pool, me, meLater, linked: answered }) => {
            const mine = me ?? { status: 'none' };
            // The visitor's own fish as /api/me sees it, when the link names it: theirs to see while reports hide it,
            // and sure even when the edge still keeps a 404 from before it was made
            const ownFish = fishOf(me);
            const linked = answered ?? pool.find((fish) => fish.number === asked);
            const bringing = ownFish?.number === asked ? ownFish : linked === 'missing' ? undefined : linked;
            const castSize = CAST_SIZE[device()];
            school = startSchool(world, drawer, pool, mine, castSize, {
                entrance: arrivals.entrance(me, bringing, castSize),
                linked: bringing,
                ways: arrivals.ways,
                // Its first wait starts once the page has arrived
                ownersFrom: holdStill() ? undefined : (descent?.plungeIn() ?? 0)
            });
            attention.awaitLinked(bringing && school.cast.find((member) => member.fish.id === bringing.id));
            sayCast(school);
            own.show(me);
            // The words' buttons are in, on one row or two: the fish, drawn now, and the card keep under them, and the
            // hint, if offered, is measured under them. Under the pause, no frame would let in the fish still to come:
            // they are settled here too
            layout();
            attention.keepLinked();
            if (answered === 'missing' && !bringing && asked !== undefined) sayLinked(linkedGoneText(asked, lang));
            attention.meet();
            if (me) return;
            if (meLater) void meLater.then((late) => (late ? own.join(late) : askOwn()));
            else askOwn();
        },
        { failed: () => say(loadErrorText(lang)), slowly: true }
    );
}
