// The tank on the page (docs/adr/0018-tank-engine.md): measures it, runs the world from requestAnimationFrame, and
// draws it: the fish, the bubbles, the light, the planes' parallax, the card of the fish the visitor looks at, and the
// list of fish. The loop runs only while the tank is on screen, the page visible, and nothing holds it still (the
// pause, reduced motion); otherwise everything stays where it is.
import type { Me } from '../../shared/api.ts';
import { holdStill, onStillChange, prefersReducedMotion } from '../ui/motion.ts';
import { THEME_EVENT } from '../ui/themes.ts';
import { createCard, withName } from './card.ts';
import type { Box, NameBox } from './card.ts';
import type { Member } from './cast.ts';
import { loadFish, loadMe, sendReport } from './data.ts';
import { startDecor } from './decor.ts';
import { FONT, createLight } from './light.ts';
import type { Lang } from '../core/lang.ts';
import { createList, listParts } from './list.ts';
import { followPointer } from './pointer.ts';
import { OVERHANG, bubbleDrawer, fishDrawer, fishSize } from './render.ts';
import { CAST_SIZE, startSchool } from './school.ts';
import type { School } from './school.ts';
import { advance, createWorld, hold, release, resize, setVents } from './sim.ts';
import type { Tank } from './sim.ts';
import { screen } from './screen.ts';
import { countText, describedText, loadErrorText, ownText } from './words.ts';

/** How often the light is drawn again, in milliseconds: about 15 times a second. */
const LIGHT_EVERY = 1000 / 15;
/** When the list of fish cannot be had: how many times it is asked again, and how long after, in milliseconds. */
const RETRIES = 2;
const RETRY_WAIT = 10_000;
/** How far each plane drifts against the pointer, back to front: the near ones move most. */
const DRIFT: Readonly<Record<string, number>> = {
    'plane-far': 0.25,
    'plane-mid': 0.5,
    'plane-floor': 0.7,
    'plane-near': 0.9,
    'plane-front': 1.6
};
/** The planes the fish swim in, by depth: far, middle, near. */
const FISH_PLANES = ['plane-far', 'plane-mid', 'plane-near'] as const;
/** How far a plane of drift 1 moves with the mouse at the window's edge, in pixels, each way. */
const PARALLAX = { x: 14, y: 8 } as const;

/** Where the fish swim and where bubbles pop, in a tank this big: below the surface and the bar, above the floor. A
 * short tank (a phone on its side) keeps them in less room, so they still have some to swim in. */
function bounds(width: number, height: number): Tank {
    return {
        left: 16,
        right: width - 16,
        top: Math.min(130, height * 0.25),
        bottom: height - Math.min(190, height * 0.3),
        surface: 30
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

export function startTank(): void {
    const tank = document.querySelector<HTMLElement>('.tank');
    const canvas = tank?.querySelector<HTMLCanvasElement>('.tank-light');
    const far = tank?.querySelector<HTMLElement>('.plane-far');
    const mid = tank?.querySelector<HTMLElement>('.plane-mid');
    const near = tank?.querySelector<HTMLElement>('.plane-near');
    const words = tank?.querySelector<HTMLElement>('.intro');
    const count = words?.querySelector<HTMLElement>('.intro-count');
    const described = words?.querySelector<HTMLElement>('.intro-described');
    const ownLine = words?.querySelector<HTMLElement>('.intro-own');
    const parts = words && listParts(words);
    if (!tank || !canvas || !far || !mid || !near || !words || !count || !described || !ownLine || !parts) return;
    const planes = [...tank.querySelectorAll<HTMLElement>('.plane')].map((plane) => ({
        plane,
        drift: DRIFT[[...plane.classList].find((name) => name in DRIFT) ?? ''] ?? 0,
        shift: ''
    }));
    const decor = startDecor(tank);
    const light = createLight(canvas);
    const world = createWorld(seed(), bounds(tank.clientWidth, tank.clientHeight));
    const drawBubbles = bubbleDrawer(near);
    const drawer = fishDrawer([far, mid, near]);
    // Where the pointer looks from, -1 to 1 each way, and where the planes have got to
    const look = { x: 0, y: 0, toX: 0, toY: 0 };
    // How far a plane of this drift has moved against the pointer, in pixels
    const shift = (drift: number) => ({ x: -look.x * PARALLAX.x * drift, y: -look.y * PARALLAX.y * drift });
    // The tank's size, as last laid out
    const size = { width: tank.clientWidth, height: tank.clientHeight };
    // The fish, once the list is in, and the one the visitor looks at
    let school: School | undefined;
    let held: Member | undefined;
    // The name under the held fish, if it is the visitor's: the card keeps clear of it
    let heldName: NameBox | undefined;
    const lang = pageLang();
    const card = createCard(tank, lang);
    const list = createList(parts, lang, {
        cast: () => school?.cast ?? [],
        look: (member) => lookAt(member),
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
                // The visitor's own fish swims no more, hidden or removed meanwhile: ask again, show it and say where
                // it stands. Neither: nothing sure to say, so the report failed
                const { status } = await loadMe();
                if (status !== 'hidden' && status !== 'removed') return 'failed';
                if (school?.ownStands(status)) sayCast(school);
                showOwn(status);
            } else return outcome;
            // The card shown takes the change
            if (held) {
                card.show(held, Date.now());
                placeCard();
            }
            return outcome;
        }
    });
    // Where the visitor's own fish stands, under the count: only when reports hide it or it was removed. The line
    // stays in the page, empty, so screen readers hear it when it speaks
    const showOwn = (status: Me['status']) => {
        ownLine.textContent = ownText(status, lang);
    };
    // The count is a status line: written only when it changes, so a swap that keeps the number says nothing
    const say = (text: string, description = text) => {
        if (count.textContent !== text) count.textContent = text;
        described.textContent = description;
    };
    // How many fish swim, and their names in the cast's order: the visitor's fish, the newest, then the others
    const sayCast = ({ cast }: School) =>
        say(
            countText(cast.length, lang),
            describedText(
                cast.map((member) => member.fish.name),
                lang
            )
        );

    // The words, as last laid out: the card keeps clear of them, so it never takes their buttons' presses
    let wordsBox: Box | undefined;
    // The held fish's card follows it as its plane drifts, clear of the words, and of the list under them while it is
    // open; gone with the fish, if it swam out of the cast
    const placeCard = () => {
        if (!held) return;
        const { depth, fish } = held;
        const swimmer = world.fish.find(({ id }) => id === fish.id);
        if (!swimmer) return pick(undefined);
        const moved = shift(DRIFT[FISH_PLANES[depth]] ?? 0);
        const line = {
            left: swimmer.x + moved.x,
            top: swimmer.y + moved.y,
            width: swimmer.width,
            height: fishSize(depth)
        };
        card.place(withName(line, heldName), size, list.area() ?? wordsBox);
    };
    // The visitor looks at a fish: it stops and shows its card. Undefined: back to the fish chosen in the list while it
    // is open; else the fish swims on, and the card goes
    const lookAt = (looked: Member | undefined) => pick(looked ?? list.chosen());
    // This fish stops and shows its card; none: the one held swims on, and the card goes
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

    // Every layout read happens here, or on the visitor's action (a fish looked at), never in the loop
    const layout = () => {
        const width = tank.clientWidth;
        const height = tank.clientHeight;
        size.width = width;
        size.height = height;
        // A phone's fish are smaller: each takes its width again before the world fits them in
        school?.refit();
        resize(world, bounds(width, height));
        // The anemones let bubbles out from just above their core (offsets in their plane, which overhangs the tank)
        setVents(
            world,
            [...tank.querySelectorAll<HTMLElement>('.anemone')]
                .filter((anemone) => anemone.offsetParent)
                .map((anemone) => ({ x: anemone.offsetLeft - OVERHANG + 4, y: anemone.offsetTop - OVERHANG - 20 }))
        );
        wordsBox = {
            left: words.offsetLeft,
            top: words.offsetTop,
            width: words.offsetWidth,
            height: words.offsetHeight
        };
        light?.layout(width, height, {
            left: wordsBox.left,
            top: wordsBox.top,
            right: wordsBox.left + wordsBox.width,
            bottom: wordsBox.top + wordsBox.height
        });
        light?.draw(world);
        drawer.resize(width);
        school?.draw();
        list.measure();
        placeCard();
        decor.resize(width, height);
    };

    let seen = true;
    let running = false;
    let last = 0;
    let lightDue = 0;
    const tick = (now: number) => {
        if (!seen || document.hidden || holdStill()) {
            running = false;
            return;
        }
        const seconds = last ? (now - last) / 1000 : 0;
        last = now;
        advance(world, seconds);
        // No swap while the list is open: it shows every fish swimming
        if (school?.frame(!list.isOpen())) sayCast(school);
        drawBubbles(world.bubbles);
        // The planes ease toward the pointer, the near ones furthest
        const ease = 1 - Math.exp(-seconds * 2.4);
        look.x += (look.toX - look.x) * ease;
        look.y += (look.toY - look.y) * ease;
        // Written only when it moves: once the planes settle, they cost nothing
        for (const layer of planes) {
            const { x, y } = shift(layer.drift);
            const moved = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
            if (moved === layer.shift) continue;
            layer.plane.style.transform = moved;
            layer.shift = moved;
        }
        placeCard();
        if (now >= lightDue) {
            light?.draw(world);
            lightDue = now + LIGHT_EVERY;
        }
        requestAnimationFrame(tick);
    };
    const wake = () => {
        if (running || !seen || document.hidden || holdStill()) return;
        running = true;
        last = 0;
        requestAnimationFrame(tick);
    };

    new IntersectionObserver(([entry]) => {
        seen = entry?.isIntersecting ?? seen;
        wake();
    }).observe(tank);
    document.addEventListener('visibilitychange', wake);
    onStillChange(() => {
        decor.sync();
        // Held still: no frame would finish a swap, so it ends at once, and the tank shows the fish it counts
        if (holdStill()) school?.settle();
        wake();
        // Reduced motion turned on: no bubbles, and the light shows its still picture
        if (!prefersReducedMotion()) return;
        drawBubbles([]);
        light?.draw(world);
    });
    window.addEventListener(THEME_EVENT, () => {
        light?.recolour();
        light?.draw(world);
    });
    // Resizing the canvas clears it: once the window stops moving, not on every event. A font come in changes the words
    // and the name under the visitor's fish (render.ts measures it): laid out again too
    let resizing = 0;
    const relayout = () => {
        clearTimeout(resizing);
        resizing = window.setTimeout(layout, 120);
    };
    window.addEventListener('resize', relayout);
    document.fonts.addEventListener('loadingdone', relayout);

    // Escape puts away a card the mouse brought, the mouse left where it is (WCAG 1.4.13): that fish keeps away from
    // the mouse until it leaves it. Back to the fish chosen while the list is open, which takes its own Escape first
    let dismissed: Member | undefined;
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || !held || held === list.chosen()) return;
        dismissed = held;
        lookAt(undefined);
    });
    // The planes and the card follow a mouse; a mouse over a fish, over its row in the list, or over its card, holds
    // it; a finger or a pen holds it with a press
    followPointer(tank, world, {
        find: (target) => drawer.find(target) ?? list.find(target) ?? (card.holds(target) ? held : undefined),
        nearest: (x, y, reach) => drawer.nearest(x, y, reach),
        mouse(x, y) {
            look.toX = (x / (size.width || 1)) * 2 - 1;
            look.toY = (y / (size.height || 1)) * 2 - 1;
            card.tilt(x, y);
        },
        hover(member) {
            if (member && member === dismissed) return;
            dismissed = undefined;
            lookAt(member);
        },
        press: (member) => lookAt(member === held ? undefined : member)
    });

    // The light's glyphs need the font's width: measure once it is in, or with the fallback's if it fails. The styles
    // first: WebKit may run this before the stylesheet applies, and then knows no such font yet and finds the tank,
    // still unstyled, pages tall
    const styled = new Promise((done) => {
        if (document.readyState === 'complete') done(undefined);
        else window.addEventListener('load', done, { once: true });
    });
    const ready = styled
        .then(() => document.fonts.load(FONT))
        .catch(() => [])
        .then(() => {
            layout();
            wake();
        });
    // The fish join once the tank is laid out; still, they are drawn once where they start. A list that cannot be had
    // is said, then asked again a little later, a few times, and whenever the network comes back
    let loading = false;
    let tries = 0;
    let retry = 0;
    // The network came back while the list was asked: asked again once that request ends, if it failed
    let backOnline = false;
    const join = () => {
        if (school || loading) return;
        loading = true;
        clearTimeout(retry);
        void Promise.all([loadFish(), ready])
            .then(([{ pool, own, status }]) => {
                school = startSchool(world, drawer, pool, own, CAST_SIZE[screen()]);
                showOwn(status);
                sayCast(school);
                school.draw();
                // Reporting takes a fish of one's own that swims
                if (school.cast.length) list.enable(status === 'swimming');
            })
            .catch(() => {
                say(loadErrorText(lang));
                tries += 1;
                if (tries <= RETRIES) retry = window.setTimeout(join, RETRY_WAIT);
            })
            .finally(() => {
                loading = false;
                if (!backOnline) return;
                backOnline = false;
                join();
            });
    };
    join();
    window.addEventListener('online', () => {
        if (loading) backOnline = true;
        else join();
    });
}
