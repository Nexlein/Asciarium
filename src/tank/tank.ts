// The tank on the page (docs/adr/0018-tank-engine.md): starts each piece and wires them together. The page arrives from
// above the water (descent-view.ts, docs/adr/0036-the-page-arrives-from-above-the-water.md); the world (sim.ts) runs
// from the frames (loop.ts) and is drawn: the fish, the bubbles, the crumbs, the light, the planes' parallax, the
// seabed and the decor. The card of the fish the visitor looks at, and the fish a link names, held for them
// (attention.ts, docs/adr/0039-a-link-to-a-fish.md); the list of fish and its search by link (list.ts, search.ts); the
// maker and the visitor's own fish (own.ts), the pane for their links; food for the fish (feed-button.ts); the hint a
// first visit finds (hint.ts); the lines under the words (status-lines.ts). The fish come as the page loads
// (first-load.ts), then come and go their ways (arrivals.ts), those made meanwhile too (news.ts), in the room the tank
// leaves them (bounds.ts), as the page measures it (measure.ts). What comes after the page is in late-scripts.ts.
import { langOf } from '../core/lang.ts';
import { holdStill, onStillChange, prefersReducedMotion } from '../ui/motion.ts';
import { THEME_EVENT } from '../ui/themes.ts';
import { createArrivals } from './arrivals.ts';
import { arrivedToday, rememberArrival } from './arrived-today.ts';
import { createAttention } from './attention.ts';
import { createCard } from './card/card.ts';
import { loadNews, searchLink } from './client/client.ts';
import { createNews } from './client/news.ts';
import { showHues } from './colours/hues.ts';
import { startDescent } from './draw/arrival/descent-view.ts';
import { fishDrawer } from './draw/fish/render.ts';
import { NEAR, createParallax } from './draw/parallax.ts';
import { bubbleDrawer, crumbDrawer } from './draw/water/bubbles-and-crumbs.ts';
import { startDecor } from './draw/water/decor.ts';
import { FONT, createLight } from './draw/water/light.ts';
import { loadTheFish } from './first-load.ts';
import { createLateScripts } from './late-scripts.ts';
import { createList } from './list/list.ts';
import { relayoutOn, runWhileShown } from './loop.ts';
import { createMaker } from './maker/maker.ts';
import { createOwn } from './own.ts';
import { createFeeder } from './panes/feed-button.ts';
import { createHint } from './panes/hint.ts';
import { createMyLinks } from './panes/my-links.ts';
import { createPanes } from './panes/pane.ts';
import { followPointer } from './pointer.ts';
import { bounds } from './screen/bounds.ts';
import { FONT_WAIT, fontIn, styledBy, wait } from './screen/font.ts';
import { barOver, boxOf, ventsIn } from './screen/measure.ts';
import { device, screen } from './screen/screen.ts';
import { startSeabed } from './seabed/seabed.ts';
import { linkedNumber } from './share/fish-link.ts';
import { createStatusLines } from './status-lines.ts';
import { tankParts } from './tank-parts.ts';
import type { Member } from './world/school/cast.ts';
import { planDescent } from './world/ways/descent.ts';
import { mixOf } from './world/mix.ts';
import type { Mix } from './world/mix.ts';
import { CAST_SIZE, startSchool } from './world/school/school.ts';
import type { School } from './world/school/school.ts';
import { advance, createWorld, full, pinchNews, resize, scatter, setVents, settleWorld } from './world/sim.ts';
import type { Box, World } from './world/sim.ts';
import { isSouthern } from './world/sky/season.ts';
import { planSky } from './world/sky/sky.ts';

/** How often the light is drawn again, in milliseconds: about 15 times a second. */
const LIGHT_EVERY = 1000 / 15;

/** How wide the water beside the words must be for a pinch asked for with a key to fall there, in pixels; past
 * them, anywhere. */
const BESIDE_WORDS = 160;

/** One random seed per visit: the world takes its own path each time. Motion only, so no secret rests on it. */
function seed(): number {
    return Math.floor(Math.random() * 2 ** 32);
}

/** The page arrives from above the water, under a sky of the visitor's hour; what falls from it, if anything, goes on
 * at the surface for the visit, and its weather in the light coming down. In full once a day, short after that; one
 * that ends as the visitor leaves, or in a tab behind, was not seen. `landed` is called as it is cut short. */
function arriveFromAbove(tank: HTMLElement, mix: Mix, landed: () => void) {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const sky = planSky(new Date(), Math.random, {
        screen: screen(),
        wide: tank.clientWidth,
        southern: isSouthern(timeZone),
        mix
    });
    tank.dataset['weather'] = sky.weather;
    tank.style.setProperty('--gloom', sky.gloom.toFixed(2));
    const length = arrivedToday() ? 'short' : 'full';
    const descent = startDescent(tank, planDescent(Math.random, screen(), mix, length), sky, mix, screen(), landed);
    if (length === 'full')
        void descent?.arrived.then(() => {
            if (!document.hidden) rememberArrival();
        });
    return { fall: sky.fall, descent };
}

/** Where a pinch asked for with a key falls across the tank, in pixels: by chance in the water beside the words, where
 * the fish swim free. */
function spotBeside(words: Box | undefined, { left, right }: World['tank']): number {
    const beside = words ? Math.max(words.left + words.width, left) : left;
    const from = right - beside >= BESIDE_WORDS ? beside : left;
    return from + Math.random() * (right - from);
}

/** A letter and a box-drawing character: the seabed draws with both files of the font. */
const SEABED_CHARACTERS = 'x\u2502';

/** Once the tank can be laid out. The light's glyphs need the font's width: measured once it is in, or with the
 * fallback's if it fails. The styles first: WebKit may run this before the stylesheet applies, and then knows no such
 * font yet and finds the tank, still unstyled, pages tall. The hues too read the theme from the stylesheet: filled
 * then, before any fish draws. Both files of the font, so no line shows in a fallback's width before a second layout;
 * past FONT_WAIT, the tank swims without. */
function readyToLayOut(): Promise<unknown> {
    const overdue = wait(FONT_WAIT);
    return styledBy(overdue).then(() => {
        showHues();
        return fontIn(FONT, SEABED_CHARACTERS, overdue);
    });
}

export function startTank(): void {
    const found = tankParts();
    if (!found) return;
    const { tank, canvas, far, mid, floor, near, words, buttons, bar } = found;
    const { ownLine, listUi, makerUi, myLinksUi, feedUi, shareUi, hintUi } = found;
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
    // Every fade and swap ended at once, the world's and the school's: for a tank held still, whose frames would never
    // end them, or an arrival cut short
    const settleAll = () => {
        settleWorld(world);
        school?.settle(holdStill());
    };
    const settleIfStill = () => {
        if (holdStill()) settleAll();
    };
    // Landed early, the fish still to come are in at once
    const { fall, descent } = arriveFromAbove(tank, mix, settleAll);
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
    // What an open pane takes of the tank, or the words
    const taken = () => panes.shown()?.area() ?? wordsArea;
    const late = createLateScripts(
        {
            parts: found,
            world,
            size,
            parallax,
            decor,
            seabed,
            mix,
            seed: floorSeed,
            words: () => wordsArea,
            taken,
            lang
        },
        fall
    );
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
        late.layout();
    };

    const lines = createStatusLines(found, lang, layout);
    const { sayCast, sayLinked, sayOwn } = lines;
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
        clear: taken,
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
        spot: () => spotBeside(wordsBox, world.tank),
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

    // No swap, and no newer list, while the list is open: it shows every fish swimming
    const news = createNews(loadNews);
    const castGoesOn = (swimming: School, now: number) => {
        const open = list.isOpen();
        const empty = swimming.cast.length === 0;
        const latest = open ? undefined : news.frame(now);
        const heard = latest && swimming.hear(latest);
        if (!swimming.frame(!open) && !heard) return;
        // The first fish of an empty tank: the list has one to show, and the hint
        if (empty) list.enable(false);
        sayCast(swimming);
        if (empty) attention.offerHint();
    };
    let lightDue = 0;
    const wake = runWhileShown(
        tank,
        (seconds, now) => {
            advance(world, seconds);
            const shown = attention.held()?.fish;
            if (school) castGoesOn(school, now);
            // Its links or its name changed: its card again, its fish drawn with them
            if (attention.held()?.fish !== shown) attention.reshow();
            attention.meet();
            drawBubbles(world.bubbles);
            drawCrumbs(world.crumbs);
            feeder.tell(pinchNews(world));
            feeder.fill(full(world));
            // The planes ease toward the pointer, the near ones furthest
            parallax.ease(seconds);
            attention.place();
            late.frame(seconds, arrived);
            if (now >= lightDue) {
                light?.draw(world);
                lightDue = now + LIGHT_EVERY;
            }
        },
        // The seabed rests while the tank is off screen or the page hidden, as the fish do
        (shown) => {
            seabed.sync(shown);
            late.sync(shown);
        }
    );
    onStillChange(() => {
        decor.sync();
        seabed.sync();
        late.sync();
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
        late.clear();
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
        touch: late.touch,
        stir: late.stir,
        feeding: () => feeder.feeding(),
        // Above the point on the near plane, where the crumbs are drawn, as it drifts
        feed: (x) => feeder.drop(x - parallax.shift(NEAR).x)
    });

    const ready = readyToLayOut().then(() => {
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
    loadTheFish({
        asked,
        ready,
        start(pool, me, bringing) {
            const castSize = CAST_SIZE[device()];
            school = startSchool(world, drawer, pool, me ?? { status: 'none' }, castSize, {
                entrance: arrivals.entrance(me, bringing, castSize),
                linked: bringing,
                ways: arrivals.ways,
                // Its first wait starts once the page has arrived
                ownersFrom: holdStill() ? undefined : (descent?.plungeIn() ?? 0)
            });
            return school;
        },
        attention,
        own,
        lines,
        layout,
        lang
    });
}
