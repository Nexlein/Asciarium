// The page arrives from above the water (docs/adr/0036-the-page-arrives-from-above-the-water.md), in the page: the
// sky (sky.ts) and the sea under it painted in characters, the camera sinking into the tank (src/styles/descent.css,
// which runs it from the first paint, as long as nothing holds the page still), a flash and a rush of bubbles as it
// breaks the surface (descent.ts). A press, a key, the wheel or a scroll lands it all at once, as the pause does, and
// so does the tab put away.
// Styles through the CSSOM, text through textContent (docs/adr/0005-strict-csp-no-third-party.md).
import { deferred } from '../../core/deferred.ts';
import { holdStill } from '../../ui/motion.ts';
import { partsIn } from '../../ui/parts.ts';
import { between, drawNear, drawOne, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { CELL_RATIO } from '../world/constellations.ts';
import { isUnderWay, playedFrom } from '../world/descent.ts';
import type { CastPlan, DescentPlan, PartIn } from '../world/descent.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import type { Screen } from '../world/screen-kind.ts';
import type { Fall, SkyPiece, SkyPlan } from '../world/sky.ts';
import { bubbleIn } from './bubbles-and-crumbs.ts';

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

/** The sea seen from above: rows of waves, nearer and larger toward the camera. Their font size in pixels, farthest
 * and nearest, and how many rows a wide screen or a phone has, each starting a share of the screen past its left edge,
 * so its sway never shows its end; how the rows crowd toward the horizon (the power of their spacing) and how far down
 * the nearest stands, percent; how long a row is, in pixels at the least and as a share of the screen's width, past
 * its right edge on the widest; how faint the farthest row is and how much nearer ones gain; how wide the nearest
 * row's letters spread, em; how far and how fast a row sways, in pixels and seconds, and how much of it the visit's sea
 * does (`swell`: nearly flat, or all of it); the characters of a wave and of the glint under the sun or the moon. */
const SEA = {
    size: { far: 7, near: { wide: 23, phone: 19 } },
    rows: { wide: 14, phone: 10 },
    overhang: 0.1,
    crowd: 1.7,
    nearest: 92,
    length: { least: 2600, share: 1.4 },
    faint: { far: 0.25, gain: 0.6 },
    spread: 0.25,
    sway: { far: 8, near: 38 },
    swell: [0.3, 1],
    swayFor: [1.6, 2.6],
    waves: ['~', '~', '-', '~ ', ' ', '~~', ' -', '  '],
    glint: ['=', '-', '~', '-', ' '],
    /** A glint's width in characters on the nearest row, how far it strays across the sky's width, how dim it gets
     * as it flickers, and how long a flicker takes, in seconds. */
    glintWide: [3, 6],
    glintStray: 0.015,
    glintDim: [0.3, 0.6],
    flickerFor: [0.25, 0.7]
} as const;

/** A character's width in the sky's font, in pixels (.descent-sky in src/styles/descent.css). */
const SKY_COLUMN = 9;

/** Where the sky's pieces stand, percent from its top: the highest, and how far below it the horizon's lie. */
const HEIGHTS = { top: 16, span: 72 } as const;

/** How long a cloud or a bird drifts, seconds, and how much a bird climbs or sinks meanwhile, pixels; how dim a star
 * gets as it twinkles, and how long before it starts, seconds; where a constellation hangs at the lowest, a share of
 * the sky's height, how clear its lines come, how long before and in how long, shares of the time the camera holds
 * above the water, short on a second visit: all there before it starts down; how long a rain drop or a snowflake falls,
 * seconds, where it starts (percent down, above the sky's top) and how far it falls (a share of the sky's height); how
 * far a flake sways either way, pixels, how many times, and its size, pixels; how far the rain slants, either way,
 * before its drops lean (a slash to the left, below 0, or to the right); where a shooting star starts (a share across
 * from the side it leaves, percent down), its wait and its flight, seconds, how far it goes across and down, in rem
 * (`meteorFlight`), a phone's sky narrower: it starts nearer its side and flies less far, so it fades in sight. */
const MOTION = {
    drift: 6,
    climb: [-12, 6],
    twinkle: { dim: [0.2, 0.6], wait: [0, 1.5] },
    figure: { lowest: 0.6, clear: [0.45, 0.75], wait: [0, 0.35], took: [0.3, 0.65] },
    fall: { rain: [0.45, 0.8], snow: [2.8, 6] },
    fallFrom: -8,
    fallPast: 1.1,
    flake: { sway: [3, 16], sways: [1, 2.5], steps: 8, size: [9, 19] },
    lean: 0.12,
    meteor: {
        across: { wide: [0.1, 0.6], phone: [0.1, 0.5] },
        top: [8, 30],
        wait: [0.3, 1.1],
        took: [0.6, 1],
        length: { wide: [10, 18], phone: [6, 10] },
        slant: [2, 6]
    }
} as const;

/** A shooting star's text, flying right and flying left: its tail behind its head. */
const METEOR = { right: '----*', left: '*----' } as const;

/** A shooting star's flight on this screen, drawn within `MOTION.meteor`: either way, `left` when to the left, the
 * start mirrored to the side it leaves; where it starts, as `put` takes it (a leftward star's right edge, so the view
 * sets it back its own width); how long it waits and flies, seconds; how far it goes, as a CSS `translate`; its slant
 * to match, in degrees; and its text, the tail behind the head the way it flies. */
export function meteorFlight(
    random: Random,
    screen: Screen
): {
    left: boolean;
    across: number;
    top: number;
    wait: number;
    took: number;
    translate: string;
    rotate: number;
    text: string;
} {
    const { across, top, wait, took, length, slant } = MOTION.meteor;
    // Rightward at a draw of a half and above, as it always flew
    const way = random() < 0.5 ? -1 : 1;
    const start = within(random, across[screen]);
    const along = within(random, length[screen]);
    const down = within(random, slant);
    return {
        left: way < 0,
        across: way > 0 ? start : 1 - start,
        top: within(random, top),
        wait: within(random, wait),
        took: within(random, took),
        translate: `${(way * along).toFixed(2)}rem ${down.toFixed(2)}rem`,
        rotate: (way * Math.atan2(down, along) * 180) / Math.PI,
        text: way > 0 ? METEOR.right : METEOR.left
    };
}

/** A rain drop's glyph as far as the rain slants: past `MOTION.lean` a slash leaning the way it falls, to the left
 * below 0, else straight down; alike either way, as the wind blows either way. */
export function dropGlyph(slant: number): string {
    if (slant < -MOTION.lean) return '/';
    return slant > MOTION.lean ? '\\' : '|';
}

/** How far aside the moon's dark side is, in its radii: a disc's width off to the left as it waxes (lit on the right),
 * to the right as it wanes, none at the full moon, all of it at the new one; from the southern half, the other way
 * round. */
export function moonShade({ moon, southern }: Pick<SkyPlan, 'moon' | 'southern'>): number {
    return (moon < 0.5 ? -moon : 1 - moon) * (southern ? -4 : 4);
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

/** Seconds the layers are emptied after the last bubble of the rush has risen, so none is cut short. */
const AFTER_LAST = 0.1;

/** A number of seconds as a CSS time, for the custom properties set below. */
const seconds = (value: number) => `${value.toFixed(2)}s`;

/** An element of `kind` (a class), of `text` if any, `across` its parent (a share, 0 to 1) and `top` percent down,
 * in `parent`. */
function put(parent: HTMLElement, kind: string, across: number, top: number, text?: string): HTMLElement {
    const element = document.createElement(text === undefined ? 'div' : 'pre');
    element.className = kind;
    if (text !== undefined) element.textContent = text;
    element.style.left = `${(across * 100).toFixed(2)}%`;
    element.style.top = `${top.toFixed(2)}%`;
    parent.append(element);
    return element;
}

/** Where a piece of the sky stands, in percent from the sky's top: `up` 1 at the top, 0 on the horizon. */
const skyTop = (up: number) => (1 - up) * HEIGHTS.span + HEIGHTS.top;

/** A star twinkling over `took` seconds. */
const twinkle = (star: HTMLElement, took: number): Animation =>
    star.animate([{ opacity: within(Math.random, MOTION.twinkle.dim) }, { opacity: 1 }], {
        duration: took * 1000,
        direction: 'alternate',
        iterations: Infinity,
        delay: within(Math.random, MOTION.twinkle.wait) * 1000
    });

/** Paints the constellations: their stars out from the start, the lines that join them coming in within `held`, the
 * seconds the camera still holds above the water. */
function paintConstellations(element: HTMLElement, plan: SkyPlan, held: number): Animation[] {
    const { lowest, clear, wait, took } = MOTION.figure;
    // As many as this sky is wide enough for, side by side: a small window has a wide screen's
    const widest = Math.max(...plan.constellations.map(({ columns }) => columns)) * SKY_COLUMN;
    const shown = plan.constellations.slice(0, Math.max(1, Math.floor(element.clientWidth / widest)));
    return shown.flatMap(({ columns, rows, lines, stars, across, down }, at) => {
        // As far in its part of the sky, and down it, as its own size leaves room
        const figure = put(element, 'sky-figure', (at + across) / shown.length, down * lowest * 100);
        figure.style.width = `${columns}ch`;
        figure.style.aspectRatio = `${columns} / ${rows * CELL_RATIO}`;
        figure.style.translate = `-${(across * 100).toFixed(1)}% -${(down * lowest * 100).toFixed(1)}%`;
        const joined = put(figure, 'sky-lines', 0, 0, lines);
        const coming = joined.animate([{ opacity: 0 }, { opacity: within(Math.random, clear) }], {
            duration: within(Math.random, took) * held * 1000,
            delay: within(Math.random, wait) * held * 1000,
            fill: 'both'
        });
        const twinkling = stars.map(({ glyph: text, column, row, twinkle: lasts }) =>
            twinkle(put(figure, 'sky-star', column / columns, (row / rows) * 100, text), lasts)
        );
        return [coming].concat(twinkling);
    });
}

/** What falls: its element, and how far aside the wind's way it is at each step down, in pixels. */
interface Falling {
    element: HTMLElement;
    asides: number[];
}

/** A drop of rain, straight down the wind. */
const rainDrop = (sky: HTMLElement, across: number, slant: number): Falling => ({
    element: put(sky, 'sky-drop', across, MOTION.fallFrom, dropGlyph(slant)),
    asides: [0, 0]
});

/** A snowflake, of its own size, swaying as it falls. */
function snowflake(sky: HTMLElement, across: number): Falling {
    const { sway, sways, steps, size } = MOTION.flake;
    const element = put(sky, 'sky-flake', across, MOTION.fallFrom, glyph(Math.random, GLYPHS.flake));
    element.style.fontSize = `${within(Math.random, size).toFixed(1)}px`;
    const far = within(Math.random, sway);
    const turns = within(Math.random, sways) * 2 * Math.PI;
    return { element, asides: Array.from({ length: steps + 1 }, (_, step) => far * Math.sin((step / steps) * turns)) };
}

/** Paints what falls, over and over, slanted by the wind: rain fast, snow slow. */
function paintFall(sky: HTMLElement, { kind, slant, pieces }: Fall): Animation[] {
    const fall = sky.clientHeight * MOTION.fallPast;
    return pieces.map(({ across, delay }) => {
        const { element, asides } = kind === 'rain' ? rainDrop(sky, across, slant) : snowflake(sky, across);
        const frames = asides.map((aside, step) => {
            const down = (fall * step) / (asides.length - 1);
            return { translate: `${(down * slant + aside).toFixed(1)}px ${down.toFixed(1)}px` };
        });
        return element.animate(frames, {
            duration: within(Math.random, MOTION.fall[kind]) * 1000,
            delay: delay * 1000,
            iterations: Infinity
        });
    });
}

/** Paints the sky, the camera above the water for `held` seconds more; the animations of its pieces, every one to
 * cancel once under the water. */
function paintSky(element: HTMLElement, plan: SkyPlan, screen: Screen, held: number): Animation[] {
    // The constellations first: the moon hides the stars behind it
    const moving = paintConstellations(element, plan, held);
    const { body } = plan;
    const disc = put(element, `sky-body sky-${body.kind}`, body.across, skyTop(body.up));
    disc.classList.toggle('veiled', body.veiled);
    if (body.kind === 'moon') disc.style.setProperty('--shade', moonShade(plan).toFixed(3));
    for (const star of plan.stars)
        moving.push(twinkle(put(element, 'sky-star', star.across, skyTop(star.up), star.glyph), star.twinkle));
    const drift = (piece: SkyPiece, kind: string, climb = 0) =>
        put(element, kind, piece.across, skyTop(piece.up), piece.text).animate(
            [{ translate: '0 0' }, { translate: `${piece.drift.toFixed(1)}px ${climb.toFixed(1)}px` }],
            { duration: MOTION.drift * 1000, fill: 'forwards' }
        );
    for (const cloud of plan.clouds) moving.push(drift(cloud, 'sky-cloud'));
    for (const bird of plan.birds) moving.push(drift(bird, 'sky-bird', within(Math.random, MOTION.climb)));
    if (plan.fall) moving.push(...paintFall(element, plan.fall));
    // Opposite the sun, a rainbow; or a star shooting across, once
    if (plan.rare === 'rainbow') put(element, 'sky-rainbow', 1 - body.across, 100);
    if (plan.rare === 'shooting-star') {
        const flight = meteorFlight(Math.random, screen);
        const meteor = put(element, 'sky-meteor', flight.across, flight.top, flight.text);
        meteor.style.rotate = `${flight.rotate.toFixed(1)}deg`;
        // A leftward star's right edge where a rightward one's left edge would be: set back its own width, a character
        // each in its monospace
        if (flight.left) meteor.style.marginLeft = `-${flight.text.length}ch`;
        meteor.classList.toggle('sky-meteor-left', flight.left);
        moving.push(
            meteor.animate(
                [
                    { translate: '0 0', opacity: 0 },
                    { opacity: 1, offset: 0.2 },
                    { translate: flight.translate, opacity: 0 }
                ],
                { duration: flight.took * 1000, delay: flight.wait * 1000, fill: 'both' }
            )
        );
    }
    return moving;
}

/** Paints the sea under the sky, a glint under the sun or the moon `across` the sky unless it is veiled; the
 * animations of its rows. */
function paintSea(element: HTMLElement, plan: SkyPlan, screen: Screen): Animation[] {
    const rows = SEA.rows[screen];
    const swell = within(Math.random, SEA.swell);
    const length = Math.max(SEA.length.least, SEA.length.share * element.clientWidth);
    const moving: Animation[] = [];
    for (let row = 0; row < rows; row++) {
        const near = row / (rows - 1);
        const size = SEA.size.far + near * (SEA.size.near[screen] - SEA.size.far);
        const top = near ** SEA.crowd * SEA.nearest;
        const count = Math.round(length / size);
        const waves = Array.from({ length: count }, () => drawOne(Math.random, SEA.waves)).join('');
        const line = put(element, 'sea-row', -SEA.overhang, top, waves);
        line.style.fontSize = `${size.toFixed(1)}px`;
        line.style.opacity = (SEA.faint.far + near * SEA.faint.gain).toFixed(2);
        line.style.letterSpacing = `${(near * SEA.spread).toFixed(2)}em`;
        const sway = swell * (SEA.sway.far + near * (SEA.sway.near - SEA.sway.far)) * (row % 2 ? 1 : -1);
        moving.push(
            line.animate([{ translate: '0 0' }, { translate: `${sway.toFixed(1)}px 0` }], {
                duration: within(Math.random, SEA.swayFor) * 1000,
                direction: 'alternate',
                iterations: Infinity,
                easing: 'ease-in-out'
            })
        );
        if (plan.body.veiled) continue;
        const wide = drawNear(Math.random, [1 + near * SEA.glintWide[0], 1 + near * SEA.glintWide[1]]);
        const glint = Array.from({ length: wide }, () => drawOne(Math.random, SEA.glint)).join('');
        const across = plan.body.across + between(Math.random, -SEA.glintStray, SEA.glintStray);
        const shine = put(element, 'sea-glint', across, top, glint);
        shine.style.fontSize = line.style.fontSize;
        moving.push(
            shine.animate([{ opacity: within(Math.random, SEA.glintDim) }, { opacity: 1 }], {
                duration: within(Math.random, SEA.flickerFor) * 1000,
                direction: 'alternate',
                iterations: Infinity
            })
        );
    }
    return moving;
}

/** The rush of bubbles as the camera breaks the surface, `plunge` seconds into the page, `now` seconds in already:
 * from below, fast, then slower, swaying as they rise, gone once risen. Shares of the screen's height, not the tank's,
 * which may be taller. */
function rush(element: HTMLElement, plan: DescentPlan, now: number): Animation[] {
    const height = window.innerHeight;
    return plan.rush.map((bubble) => {
        const rising = put(element, 'rush-bubble', bubble.across, 0, '');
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
        ...paintSky(parts.sky, sky, screen, Math.max(drawn.start - started, 0)),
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
