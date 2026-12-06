// The tank on the page (docs/adr/0018-tank-engine.md): measures it, runs the world from requestAnimationFrame, and
// draws it: the fish, the bubbles, the light, the planes' parallax. The loop runs only while the tank is on screen, the page
// visible, and nothing holds it still (the pause, reduced motion); otherwise everything stays where it is.
import { holdStill, onStillChange, prefersReducedMotion } from '../ui/motion.ts';
import { THEME_EVENT } from '../ui/themes.ts';
import { loadFish } from './data.ts';
import { startDecor } from './decor.ts';
import { FONT, createLight } from './light.ts';
import type { Lang } from '../core/lang.ts';
import { OVERHANG, bubbleDrawer, fishDrawer } from './render.ts';
import { CAST_SIZE, startSchool } from './school.ts';
import type { School } from './school.ts';
import { advance, createWorld, resize, ripple, setVents, tap } from './sim.ts';
import type { Tank } from './sim.ts';
import { screen } from './screen.ts';
import { countText, describedText, loadErrorText } from './words.ts';

/** How often the light is drawn again, in milliseconds: about 15 times a second. */
const LIGHT_EVERY = 1000 / 15;
/** How far each plane drifts against the pointer, back to front: the near ones move most. */
const DRIFT: Readonly<Record<string, number>> = {
    'plane-far': 0.25,
    'plane-mid': 0.5,
    'plane-floor': 0.7,
    'plane-near': 0.9,
    'plane-front': 1.6
};
/** How far a plane of drift 1 moves with the mouse at the window's edge, in pixels, each way. */
const PARALLAX = { x: 14, y: 8 } as const;
/** The pointer leaves a ring of light every so far and so often: pixels, milliseconds. */
const RING_GAP = 60;
const RING_WAIT = 250;

/** Where the fish swim and where bubbles pop, in a tank this big: below the surface, above the floor. */
function bounds(width: number, height: number): Tank {
    return { left: 16, right: width - 16, top: 130, bottom: height - 190, surface: 30 };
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
    if (!tank || !canvas || !far || !mid || !near || !words || !count || !described) return;
    const planes = [...tank.querySelectorAll<HTMLElement>('.plane')].map((plane) => ({
        plane,
        drift: DRIFT[[...plane.classList].find((name) => name in DRIFT) ?? ''] ?? 0,
        shift: ''
    }));
    const decor = startDecor(tank);
    const light = createLight(canvas);
    const world = createWorld(seed(), bounds(tank.clientWidth, tank.clientHeight));
    const drawBubbles = bubbleDrawer(near);
    // Where the pointer looks from, -1 to 1 each way, and where the planes have got to
    const look = { x: 0, y: 0, toX: 0, toY: 0 };
    // The fish, once the list is in
    let school: School | undefined;
    const lang = pageLang();
    const say = (text: string, description = text) => {
        count.textContent = text;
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

    // Every layout read happens here, never in the loop
    const layout = () => {
        const width = tank.clientWidth;
        const height = tank.clientHeight;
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
        light?.layout(width, height, {
            left: words.offsetLeft,
            top: words.offsetTop,
            right: words.offsetLeft + words.offsetWidth,
            bottom: words.offsetTop + words.offsetHeight
        });
        light?.draw(world);
        school?.draw();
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
        if (school?.frame()) sayCast(school);
        drawBubbles(world.bubbles);
        // The planes ease toward the pointer, the near ones furthest
        const ease = 1 - Math.exp(-seconds * 2.4);
        look.x += (look.toX - look.x) * ease;
        look.y += (look.toY - look.y) * ease;
        // Written only when it moves: once the planes settle, they cost nothing
        for (const layer of planes) {
            const shift = `translate(${(-look.x * PARALLAX.x * layer.drift).toFixed(2)}px, ${(-look.y * PARALLAX.y * layer.drift).toFixed(2)}px)`;
            if (shift === layer.shift) continue;
            layer.plane.style.transform = shift;
            layer.shift = shift;
        }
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
    // Resizing the canvas clears it: once the window stops moving, not on every event
    let resizing = 0;
    window.addEventListener('resize', () => {
        clearTimeout(resizing);
        resizing = window.setTimeout(layout, 120);
    });

    // The pointer: the planes follow a mouse, rings follow any pointer, a tap startles the fish close by. Held still,
    // the world does not move: a ring or a tap would wait, and play out once it goes again
    let ring = { x: -Infinity, y: -Infinity, at: -Infinity };
    const local = (event: PointerEvent) => {
        const box = tank.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    tank.addEventListener('pointermove', (event) => {
        const { x, y } = local(event);
        if (event.pointerType === 'mouse') {
            look.toX = (x / tank.clientWidth) * 2 - 1;
            look.toY = (y / tank.clientHeight) * 2 - 1;
        }
        if (holdStill() || Math.hypot(x - ring.x, y - ring.y) < RING_GAP || event.timeStamp - ring.at < RING_WAIT)
            return;
        ripple(world, x, y);
        ring = { x, y, at: event.timeStamp };
    });
    tank.addEventListener('pointerdown', (event) => {
        if (holdStill() || (event.target as Element).closest('a, button')) return;
        const { x, y } = local(event);
        tap(world, x, y);
    });

    // The light's glyphs need the font's width: measure once it is in, or with the fallback's if it fails
    const ready = document.fonts
        .load(FONT)
        .catch(() => [])
        .then(() => {
            layout();
            wake();
        });
    // The fish join once the tank is laid out; still, they are drawn once where they start
    void Promise.all([loadFish(), ready])
        .then(([{ pool, own }]) => {
            school = startSchool(world, fishDrawer([far, mid, near]), pool, own, CAST_SIZE[screen()]);
            sayCast(school);
            school.draw();
        })
        .catch(() => say(loadErrorText(lang)));
}
