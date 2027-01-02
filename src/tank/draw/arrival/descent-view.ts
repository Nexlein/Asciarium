// The page arrives from above the water (docs/adr/0036-the-page-arrives-from-above-the-water.md), in the page: the sky
// (sky-view.ts) and the sea under it (sea-view.ts), the camera sinking into the tank (src/styles/descent.css, which
// runs it from the first paint, as long as nothing holds the page still), a flash and a rush of bubbles as it breaks
// the surface (descent.ts). A press, a key, the wheel or a scroll lands it all at once, as the pause does, and so does
// the tab put away. Styles through the CSSOM, text through textContent (docs/adr/0005-strict-csp-no-third-party.md).
import { deferred } from '../../../core/deferred.ts';
import { holdStill } from '../../../ui/motion.ts';
import { partsIn } from '../../../ui/parts.ts';
import { within } from '../../world/chance.ts';
import { isUnderWay, playedFrom } from '../../world/ways/descent.ts';
import type { CastPlan, DescentPlan, PartIn } from '../../world/ways/descent.ts';
import type { Mix } from '../../world/mix.ts';
import type { Screen } from '../../world/screen-kind.ts';
import type { SkyPlan } from '../../world/sky/sky.ts';
import { bubbleIn } from '../water/bubbles-and-crumbs.ts';
import { put } from '../put.ts';
import { paintSea } from '../water/sea-view.ts';
import { paintSky } from './sky-view.ts';

export interface Descent {
    /** Seconds from now until the camera breaks the surface: 0 once it has; undefined once the visitor landed it. */
    plungeIn(): number | undefined;
    /** How many pixels of sky a fish starting to fall `inSeconds` from now may fall from: as much as the camera shows
     * as it starts; none if the camera is at rest under the water by then, or landed. */
    sky(inSeconds: number): number;
    /** What the first fish share: how likely each way in is, and how soon they come. */
    cast: CastPlan;
    /** Once under the water, by the camera's own way down or landed: the page as it always was. */
    arrived: Promise<void>;
    /** Lands it all at once, for the pause: under the water, every bubble of the rush gone. The fish are the tank's to
     * settle, as for any pause. */
    land(): void;
}

/** A bubble of the rush: the steps of its way up, how many times it sways either way, and how clear it shows as it
 * starts, then on its way, fading by `fade` to the top. */
const RISING = { steps: 5, sways: [1.5, 2.5], shown: 0.95, clear: 0.85, fade: 0.4 } as const;

/** The events that land it all at once: the visitor doing anything. */
const LANDING = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/** Keeps the press that lands the page from pressing the bar, a button of the words or a first visit's hint too, while
 * they have yet to come in: nobody saw what was under the finger. Only the click of this press, not the next one's. */
function spareUnseen(): void {
    const unseen = [...document.querySelectorAll<HTMLElement>('.bar, .intro > *')].filter(
        (part) => part.hidden || getComputedStyle(part).opacity === '0'
    );
    if (unseen.length === 0) return;
    const press = new AbortController();
    const options = { capture: true, signal: press.signal };
    const stop = (click: Event) => {
        press.abort();
        const { target } = click;
        if (!(target instanceof Node && unseen.some((part) => part.contains(target)))) return;
        click.preventDefault();
        click.stopPropagation();
    };
    window.addEventListener('click', stop, options);
    for (const next of ['pointerdown', 'keydown'] as const) window.addEventListener(next, () => press.abort(), options);
}

/** Seconds after the camera starts down, slowly at first, that the constellations may still come in, on a second
 * visit's short arrival or a slow phone; and how long their lines have to join their stars at the least. */
const JOINING = 0.2;

/** Seconds the layers are emptied after the last bubble of the rush has risen, so none is cut short. */
const AFTER_LAST = 0.1;

/** A number of seconds as a CSS time, for the custom properties set below. */
const seconds = (value: number) => `${value.toFixed(2)}s`;

/** The rush of bubbles as the camera breaks the surface, `plunge` seconds into the page, `now` seconds in already:
 * from below, fast, then slower, swaying as they rise, gone once risen. Shares of the screen's height, not the tank's,
 * which may be taller. */
function rush(element: HTMLElement, plan: DescentPlan, now: number): Animation[] {
    const height = window.innerHeight;
    return plan.rush.map((bubble) => {
        const rising = put(element, 'rush-bubble', bubble.across, 0);
        bubbleIn(bubble.style)(rising, bubble.glyph);
        rising.style.top = `${(bubble.from * height).toFixed(1)}px`;
        rising.style.setProperty('--size', bubble.size.toFixed(1));
        const { steps, sways, shown, clear, fade } = RISING;
        const turns = within(Math.random, sways);
        const frames = Array.from({ length: steps + 1 }, (_, step) => {
            const done = step / steps;
            const x = bubble.sway * Math.sin(done * Math.PI * turns);
            const y = -bubble.rise * height * (1 - (1 - done) ** 2);
            const opacity = step === 0 || step === steps ? 0 : step === 1 ? shown : clear - done * fade;
            return { translate: `${x.toFixed(1)}px ${y.toFixed(1)}px`, opacity };
        });
        const animation = rising.animate(frames, {
            duration: bubble.took * 1000,
            delay: (plan.plunge + bubble.after - now) * 1000,
            fill: 'both'
        });
        void animation.finished.then(
            () => rising.remove(),
            () => rising.remove()
        );
        return animation;
    });
}

/** Has `part` of the page come in as drawn (descent.css), its times shares of the camera's. */
function comeIn(part: HTMLElement | null, { from, took, aside, down }: PartIn): void {
    part?.style.setProperty('--in-from', from.toFixed(3));
    part?.style.setProperty('--in-took', took.toFixed(3));
    part?.style.setProperty('--in-aside', `${aside.toFixed(2)}rem`);
    part?.style.setProperty('--in-down', `${down.toFixed(2)}rem`);
}

/** The descent's parts in the tank (index.html), or undefined when one is missing. */
function descentParts(tank: HTMLElement) {
    return partsIn(tank, {
        sky: ['.descent-sky', HTMLElement],
        sea: ['.descent-sea', HTMLElement],
        splash: ['.descent-splash', HTMLElement],
        bubbles: ['.descent-rush', HTMLElement]
    });
}

/**
 * Plays the descent into `tank` as `plan` draws it, under the sky `sky` draws; `landed` is called if the visitor lands
 * it early, so the fish still to come are in at once. Nothing plays, the page as it was, with motion reduced, the
 * pause on, or the page scrolled already (a reload, a link to a part of it): undefined then.
 */
export function startDescent(
    tank: HTMLElement,
    plan: DescentPlan,
    sky: SkyPlan,
    mix: Mix,
    screen: Screen,
    landed: () => void
): Descent | undefined {
    const parts = descentParts(tank);
    const still = () => {
        tank.classList.add('arrived');
        return undefined;
    };
    if (!parts || holdStill() || window.scrollY > 0 || location.hash) return still();
    // The page's own time, as the camera's animation counts it: it started with the first paint, maybe before this
    // ran; read once, as the camera's animation ends with the descent
    const camera = parts.sky.getAnimations()[0];
    const started = typeof camera?.currentTime === 'number' ? camera.currentTime / 1000 : 0;
    const born = performance.now() / 1000 - started;
    const now = () => performance.now() / 1000 - born;
    // On its way down already, the camera keeps the numbers it started with; under already, nothing is left to play
    const drawn = playedFrom(plan, started);
    if (started >= drawn.start + drawn.sink) return still();
    tank.dataset['phase'] = sky.phase;
    if (!isUnderWay(started)) {
        // On the body, for the bar too (descent.css)
        document.body.style.setProperty('--sink', seconds(drawn.sink));
        document.body.style.setProperty('--sink-from', seconds(drawn.start));
        comeIn(tank.querySelector('.intro'), drawn.parts.words);
        comeIn(tank.querySelector('.intro-fish'), drawn.parts.buttons);
        comeIn(document.querySelector('.bar'), drawn.parts.bar);
    }
    parts.splash.style.setProperty('--across', `${(drawn.flash.across * 100).toFixed(0)}%`);
    const moving = [
        ...paintSky(parts.sky, sky, screen),
        ...paintSea(parts.sea, sky, screen),
        ...rush(parts.bubbles, drawn, started),
        parts.splash.animate([{ opacity: 0 }, { opacity: drawn.flash.bright, offset: 0.15 }, { opacity: 0 }], {
            duration: drawn.flash.took * 1000,
            delay: (drawn.plunge - started) * 1000,
            easing: 'ease-out',
            fill: 'both'
        })
    ];
    // As high as the sky shows
    const skyHeight = parts.sky.clientHeight;
    let done = false;
    let early = false;
    const under = deferred();
    // The constellations' script, on a night with some; if it cannot be had as the camera starts down, the loose stars
    // shine alone
    const joinStars = async (night: NonNullable<SkyPlan['constellations']>) => {
        const script = await import('./constellations-view.ts').catch(() => undefined);
        const held = drawn.start - now();
        if (script && !done && held > -JOINING)
            moving.push(...script.paintConstellations(parts.sky, night, mix, Math.max(held, JOINING)));
    };
    if (sky.constellations) void joinStars(sky.constellations);
    // Under the water for good: the sky and the sea emptied, their endless motion stopped, the camera's rules off
    const end = () => {
        done = true;
        window.clearTimeout(ending);
        for (const name of LANDING) window.removeEventListener(name, landNow, true);
        document.removeEventListener('visibilitychange', away);
        for (const animation of moving) animation.cancel();
        parts.sky.replaceChildren();
        parts.sea.replaceChildren();
        parts.bubbles.replaceChildren();
        tank.classList.add('arrived');
        under.resolve();
    };
    const land = () => {
        if (done) return;
        early = true;
        end();
    };
    function landNow(event?: Event) {
        // The main button's or a finger's: no other makes a click
        if (event instanceof PointerEvent && event.button === 0) spareUnseen();
        land();
        landed();
    }
    // A tab put away stops the fish's time, not the camera's: landed, the visitor finds the tank as it is once back
    function away() {
        if (document.hidden) landNow();
    }
    const last = Math.max(
        drawn.start + drawn.sink,
        ...drawn.rush.map((bubble) => drawn.plunge + bubble.after + bubble.took)
    );
    const ending = window.setTimeout(end, (Math.max(last - now(), 0) + AFTER_LAST) * 1000);
    for (const name of LANDING) window.addEventListener(name, landNow, { capture: true, passive: true });
    document.addEventListener('visibilitychange', away);
    return {
        plungeIn: () => (early ? undefined : Math.max(drawn.plunge - now(), 0)),
        sky: (inSeconds) => (done || now() + inSeconds >= drawn.start + drawn.sink ? 0 : skyHeight),
        cast: drawn.cast,
        arrived: under.promise,
        land
    };
}
