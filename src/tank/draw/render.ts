// The fish of the world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per fish, built once with
// textContent, moved by its transform; its line is written again only as it turns round or ends a turn
// (line-element.ts, turning-line.ts), and the name under it, on the visitor's own and the owner's, stays in the tank.
// Widths are measured on a canvas: the page's layout is read only on a visitor's action (nameBox, nearest).
import { turned } from '../../../shared/fish.ts';
import type { Fish } from '../../../shared/fish.ts';
import { isOwners, ownersTag } from '../../../shared/owner.ts';
import { device, screen } from '../screen.ts';
import type { Member } from '../world/cast.ts';
import { MONO } from '../world/glyphs.ts';
import { LAUNCH } from '../world/launch.ts';
import type { FishDrawer } from '../world/school.ts';
import { clamp, mouthOpen } from '../world/sim.ts';
import type { Depth, Swimmer } from '../world/sim.ts';
import type { Turn } from '../world/turns.ts';
import { headOf, lengthOf } from './line.ts';
import type { Look } from './line.ts';
import { glowLike, paint, swimAt, swimmingSegments } from './line-element.ts';
import { moveTo } from './move.ts';
import { turnAt, turnCharacters, turnLooks } from './turning-line.ts';
import type { GlyphLook, TurnCharacters } from './turning-line.ts';

/** A fish's font size on each plane, far to near, in pixels: on a wide screen, on a phone (14 at least there, as
 * docs/adr/0010-accessibility-and-motion.md asks). */
const FISH_SIZE = { wide: [14, 18, 23], phone: [14, 16, 19] } as const;

/** The fish's weight and font, as .fish in src/styles/tank/creatures.css, at 100 px. */
export const FISH_WEIGHT = 500;
const MEASURED_FONT = `${FISH_WEIGHT} 100px ${MONO}`;

/** The name under a fish, as .fish-own in src/styles/tank/creatures.css: its family (--font-sans in tokens.css), its
 * weight, its size in pixels on a wide screen and on a phone, and its letter spacing, in ems. */
export const NAME = {
    family: '"Schibsted Grotesk Variable", system-ui, sans-serif',
    weight: 600,
    size: { wide: 12, phone: 14 },
    spacing: 0.01
} as const;
/** The tag after the owner's name, as .fish-owner in src/styles/tank/king.css, in em of the name: how far from it it
 * stands, and its padding on each side. */
export const TAG = { gap: 0.4, padding: 0.5 } as const;
/** How far the name keeps from the tank's sides, in pixels: more than its plane drifts with the mouse (parallax.ts). */
const NAME_MARGIN = 8;

/** The name's font at this size, as .fish-own. */
function nameFont(size: number): string {
    return `${NAME.weight} ${size}px ${NAME.family}`;
}

/** How wide this text is in this font, in pixels, measured on a canvas: no layout read, and the fallback font's width
 * if the font has not loaded. Undefined without a canvas. */
let measuring: CanvasRenderingContext2D | null | undefined;
function textWidth(font: string, text: string): number | undefined {
    measuring ??= document.createElement('canvas').getContext('2d');
    if (!measuring) return undefined;
    measuring.font = font;
    return measuring.measureText(text).width;
}

/** How wide a character of the mono font is, per pixel of font size: measured on a canvas, so a fish's width needs no
 * layout read. Measured at each fit, so it follows IBM Plex Mono come in after the first, or the fallback font if it
 * failed to load. */
function measureAdvance(): number {
    return (textWidth(MEASURED_FONT, 'x'.repeat(10)) ?? 600) / 1000;
}

/** How wide characters this many and this size are drawn, in pixels. */
function charactersWidth(count: number, size: number): number {
    return count * size * measureAdvance();
}

/** Whether a fish swims with its name under it, for everyone who sees it: the visitor's own, and the owner's. */
function isNamed({ own, fish }: Pick<Member, 'own' | 'fish'>): boolean {
    return own || isOwners(fish);
}

/** How wide the name under a fish is on this screen, in pixels, its tag with it on the owner's: at a phone's size on a
 * phone either way up, as src/styles/tank/motion-and-phone.css sets it. */
function nameWidth(fish: Fish): number {
    const size = NAME.size[device()];
    const wide = (text: string) =>
        (textWidth(nameFont(size), text) ?? 0) + Array.from(text).length * size * NAME.spacing;
    const name = wide(fish.name);
    const [tag] = ownersTag(fish);
    return tag ? name + wide(tag) + size * (TAG.gap + 2 * TAG.padding) : name;
}

/** How far a name this wide, starting `left` pixels into a tank `room` pixels wide, moves along to stay inside it: to
 * the right at the left side, to the left at the right side, not at all in between; never further than it overhangs
 * its fish on each side (`overhang`), so the name of a fish still past a wall reaches no further past it than its
 * overhang twice (nameOverhang). */
export function nameShift(left: number, width: number, room: number, overhang: number): number {
    const shift = left < NAME_MARGIN ? NAME_MARGIN - left : Math.min(0, room - NAME_MARGIN - (left + width));
    return clamp(shift, -overhang, overhang);
}

/** A fish's font size on this screen, on its plane: its height too (line-height 1). */
export function fishSize(depth: Depth): number {
    return FISH_SIZE[screen()][depth];
}

/** How wide a fish's characters are drawn on this screen, on its plane, in pixels. */
export function lineWidth(fish: Look, depth: Depth): number {
    return charactersWidth(lengthOf(fish), fishSize(depth));
}

/** How much wider than a fish the name under it is on this screen, on its plane, in pixels, 0 for one that swims
 * without: how much further out a fish past a wall must be for its name to stay out of sight with it (nameShift). */
export function nameOverhang(member: Pick<Member, 'fish' | 'depth' | 'own'>): number {
    const { fish, depth } = member;
    return isNamed(member) ? Math.max(nameWidth(fish) - lineWidth(fish, depth), 0) : 0;
}

interface Drawn {
    element: HTMLElement;
    line: HTMLElement;
    name: HTMLElement | undefined;
    member: Member;
    /** Whether its line bends with its body's wave: not a far fish's, where a wave of about a pixel would not show
     * through the blur, and would paint it again all the same */
    swims: boolean;
    /** The way its line was last written, none before the first draw. */
    facing: 'right' | 'left' | undefined;
    /** The turn it is drawn in, with its characters' spans and how they were last drawn, `seconds` into it; none as it
     * cruises. */
    turning:
        | { turn: Turn; characters: TurnCharacters; glyphs: HTMLElement[]; looks: GlyphLook[]; seconds: number }
        | undefined;
    /** Whether its mouth is drawn open, on a crumb: the other way's character (docs/adr/0038-feeding-the-fish.md). */
    open: boolean;
    opacity: number;
    /** The widths of its line and of the name under it, if it swims with one, and how far the name was last moved
     * along to stay in the tank, in pixels. */
    widths: { line: number; name: number };
    shift: number;
}

/** Where the name under a fish sits, in pixels from the fish's left and top. */
export interface NameBox {
    left: number;
    width: number;
    bottom: number;
}

/** The fish as the page shows them, for the pointer and the card. */
export interface ShownFish extends FishDrawer {
    /** The cast member this element draws, itself or one of its parts, if any. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish whose characters are nearest this point of the window, within `reach` pixels, of those `eligible`;
     * none fading in or out. Reads the page: on a visitor's action only. */
    nearest(x: number, y: number, reach: number, eligible: (member: Member) => boolean): Member | undefined;
    /** Lights the held fish up, and no other (none for undefined). */
    highlight(id: string | undefined): void;
    /** Where the name under this fish sits, if it swims with one, moved along by a wall, read from the page: on a
     * visitor's action only. */
    nameBox(id: string): NameBox | undefined;
    /** The tank's width, as laid out: the name under a fish stays inside it. */
    resize(width: number): void;
    /** The name under this fish fades in: the visitor's, come into the water where the maker's preview swam to
     * (launch.ts). */
    showName(id: string): void;
    /** Every name fading in shows whole at once, and that of a fish just made is put away: for a tank held still
     * meanwhile. */
    land(): void;
}

/** The name under a fish, and the tag after it on the owner's. */
function nameUnder(fish: Fish): HTMLElement {
    const name = document.createElement('span');
    name.className = 'fish-own';
    name.textContent = fish.name;
    const [word] = ownersTag(fish);
    if (word) {
        const tag = document.createElement('span');
        tag.textContent = word;
        name.classList.add('fish-owner');
        name.append(tag);
    }
    return name;
}

/** Draws the cast into the planes, far, middle and near: a span per fish, its name under it if it is the visitor's own
 * or the owner's. */
export function fishDrawer(planes: readonly [HTMLElement, HTMLElement, HTMLElement]): ShownFish {
    const shown = new Map<string, Drawn>();
    let held: HTMLElement | undefined;
    let room = Infinity;
    // Sets the fish's font size for this screen, and returns its size; measures the name under it, if any
    const fit = (drawn: Drawn) => {
        const { member, element, name } = drawn;
        const size = fishSize(member.depth);
        const count = lengthOf(member.fish);
        element.style.fontSize = `${size}px`;
        drawn.widths = { line: charactersWidth(count, size), name: name ? nameWidth(member.fish) : 0 };
        return { width: drawn.widths.line, height: size, count, head: headOf(member.fish) };
    };
    return {
        add(member) {
            const element = document.createElement('span');
            element.className = 'fish';
            // Its characters and its own name: a browser's translation of the page leaves them as they are
            element.translate = false;
            const line = document.createElement('span');
            line.className = 'fish-line';
            element.append(line);
            const name = isNamed(member) ? nameUnder(member.fish) : undefined;
            if (name) {
                element.classList.add('fish-named');
                element.append(name);
            }
            planes[member.depth].append(element);
            const drawn: Drawn = {
                element,
                line,
                name,
                member,
                swims: member.depth > 0,
                facing: undefined,
                turning: undefined,
                open: false,
                opacity: 1,
                widths: { line: 0, name: 0 },
                shift: 0
            };
            shown.set(member.fish.id, drawn);
            return fit(drawn);
        },
        remove(id) {
            shown.get(id)?.element.remove();
            shown.delete(id);
        },
        refit(id) {
            const drawn = shown.get(id);
            return drawn ? fit(drawn) : { width: 0, height: 0, count: 0, head: 1 };
        },
        find(target) {
            const element = target instanceof Element ? target.closest('.fish') : null;
            if (!element) return undefined;
            for (const drawn of shown.values()) if (drawn.element === element) return drawn.member;
            return undefined;
        },
        nearest(x, y, reach, eligible) {
            let found: Member | undefined;
            let best = reach;
            for (const { line, member, opacity } of shown.values()) {
                if (opacity < 1 || !eligible(member)) continue;
                const box = line.getBoundingClientRect();
                const away = Math.hypot(
                    Math.max(box.left - x, 0, x - box.right),
                    Math.max(box.top - y, 0, y - box.bottom)
                );
                if (away > best) continue;
                found = member;
                best = away;
            }
            return found;
        },
        highlight(id) {
            held?.classList.remove('fish-held');
            const drawn = id === undefined ? undefined : shown.get(id);
            held = drawn?.element;
            if (!drawn) return;
            glowLike(drawn.element, drawn.member.fish);
            drawn.element.classList.add('fish-held');
        },
        nameBox(id) {
            const drawn = shown.get(id);
            const name = drawn?.name;
            if (!drawn || !name) return undefined;
            const width = name.offsetWidth;
            return {
                left: (drawn.widths.line - width) / 2 + drawn.shift,
                width,
                bottom: name.offsetTop + name.offsetHeight
            };
        },
        introduce(id, seconds) {
            const drawn = shown.get(id);
            if (!drawn || drawn.name) return;
            const name = nameUnder(drawn.member.fish);
            name.classList.add('fish-new');
            drawn.element.classList.add('fish-named');
            drawn.element.append(name);
            drawn.name = name;
            drawn.shift = 0;
            fit(drawn);
            const fade = LAUNCH.name / seconds;
            const shows = [
                { opacity: 0 },
                { opacity: 1, offset: fade },
                { opacity: 1, offset: 1 - fade },
                { opacity: 0 }
            ];
            name.animate(shows, seconds * 1000).addEventListener('finish', () => {
                name.remove();
                drawn.element.classList.remove('fish-named');
                drawn.name = undefined;
            });
        },
        draw(fish: readonly Swimmer[], opacity) {
            for (const swimmer of fish) {
                const drawn = shown.get(swimmer.id);
                if (!drawn) continue;
                const { turn, facing } = swimmer;
                // Written again as it turns round, or ends a turn: a far fish too has a span per character as it turns
                if (drawn.facing !== facing || drawn.turning?.turn !== turn) {
                    const { body } = swimmer.personality.swim;
                    // A scramble draws each place's part anew, of another place and facing either way: none bends then
                    const bends = turn?.style !== 'scramble';
                    if (drawn.swims || turn)
                        drawn.line.replaceChildren(
                            ...swimmingSegments(drawn.line, drawn.member.fish, facing, body, bends)
                        );
                    else paint(drawn.line, drawn.member.fish, facing);
                    drawn.element.classList.toggle('fish-turning', turn !== undefined);
                    drawn.facing = facing;
                    drawn.line.classList.remove('fish-gulping');
                    drawn.open = false;
                    drawn.turning = turn && {
                        turn,
                        characters: turnCharacters(drawn.member.fish, facing),
                        glyphs: [...drawn.line.querySelectorAll('.fish-glyph')].filter(
                            (glyph) => glyph instanceof HTMLElement
                        ),
                        looks: [],
                        seconds: -1
                    };
                }
                if (drawn.swims) swimAt(drawn.line, swimmer.beat, swimmer.pace);
                // Its mouth, the head's last character, opens on a crumb and shuts: the other way's character a moment
                const open = drawn.swims && !turn && mouthOpen(swimmer.eating.gulp);
                if (open !== drawn.open) {
                    const glyphs = drawn.line.querySelectorAll('.fish-glyph');
                    const mouth = facing === 'right' ? glyphs[glyphs.length - 1] : glyphs[0];
                    // Its character alone, before the bone it may carry: a skeleton in pixels drops its jaw
                    const text = mouth?.firstChild;
                    if (text) text.nodeValue = turned(text.nodeValue ?? '');
                    drawn.line.classList.toggle('fish-gulping', open);
                    drawn.open = open;
                }
                // Drawn again only as the turn goes on: a held fish's waits
                if (drawn.turning && drawn.turning.seconds !== swimmer.turning) {
                    const looks = turnLooks(drawn.turning.characters, facing, drawn.turning.turn, swimmer.turning);
                    turnAt(drawn.turning.glyphs, looks, drawn.turning.looks);
                    drawn.turning.looks = looks;
                    drawn.turning.seconds = swimmer.turning;
                }
                const seen = opacity(swimmer.id);
                if (seen !== drawn.opacity) {
                    drawn.element.style.opacity = seen === 1 ? '' : seen.toFixed(2);
                    // A fish fading in or out cannot be looked at: half there, it would soon be gone
                    drawn.element.classList.toggle('fish-fading', seen < 1);
                    drawn.opacity = seen;
                }
                // Nose up as it climbs: turned the other way round facing left
                moveTo(
                    drawn.element,
                    swimmer.x,
                    swimmer.y,
                    swimmer.facing === 'right' ? -swimmer.pitch : swimmer.pitch
                );
                if (!drawn.name) continue;
                // Centred under its fish, the name moves along by a wall so it stays in the tank, as far as it
                // overhangs its fish; written on a change
                const { widths } = drawn;
                const overhang = Math.max((widths.name - widths.line) / 2, 0);
                const left = swimmer.x + (widths.line - widths.name) / 2;
                const shift = Math.round(nameShift(left, widths.name, room, overhang));
                if (shift === drawn.shift) continue;
                drawn.name.style.setProperty('--name-shift', `${shift}px`);
                drawn.shift = shift;
            }
        },
        resize(width) {
            room = width;
        },
        showName(id) {
            shown.get(id)?.name?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LAUNCH.name * 1000 });
        },
        land() {
            for (const { name } of shown.values()) for (const fade of name?.getAnimations() ?? []) fade.finish();
        }
    };
}
