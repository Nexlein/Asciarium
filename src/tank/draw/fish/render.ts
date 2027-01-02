// The fish of the world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per fish, built once with
// textContent, moved by its transform; its line is written again only as it turns round or ends a turn
// (line-element.ts, turning-line.ts), and the name under it, on the visitor's own and the owner's, stays in the tank.
// Sizes come from fish-sizes.ts: the page's layout is read only on a visitor's action (nameBox, nearest), or as a newer
// list renames the held fish.
import { turned } from '../../../../shared/fish.ts';
import type { Fish } from '../../../../shared/fish.ts';
import { ownersTag } from '../../../../shared/owner.ts';
import { isNamed } from '../../world/cast.ts';
import type { Member } from '../../world/cast.ts';
import { LAUNCH } from '../../world/launch.ts';
import type { FishDrawer } from '../../world/school.ts';
import { mouthOpen } from '../../world/sim.ts';
import type { Swimmer } from '../../world/sim.ts';
import type { Turn } from '../../world/turns.ts';
import { fishSize, lineWidth, nameShift, nameWidth } from './fish-sizes.ts';
import { headOf, lengthOf } from './line.ts';
import { glowLike, paint, swimAt, swimmingSegments } from './line-element.ts';
import { moveTo } from '../move.ts';
import { turnAt, turnCharacters, turnLooks } from './turning-line.ts';
import type { GlyphLook, TurnCharacters } from './turning-line.ts';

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
     * visitor's action, or as a newer list renames the held fish. */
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

/** The name under a fish, and the tag after it on the owner's: under the visitor's (`own`) in the signal's colour, or
 * for a while under one just made elsewhere (`new`). */
function nameUnder(fish: Fish, whose: 'own' | 'new' | undefined): HTMLElement {
    const name = document.createElement('span');
    name.className = whose ? `fish-name fish-${whose}` : 'fish-name';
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
        // Its name may have changed since it was written (School.hear)
        if (name?.firstChild) name.firstChild.nodeValue = member.fish.name;
        drawn.widths = { line: lineWidth(member.fish, member.depth), name: name ? nameWidth(member.fish) : 0 };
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
            const name = isNamed(member) ? nameUnder(member.fish, member.own ? 'own' : undefined) : undefined;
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
            const name = nameUnder(drawn.member.fish, 'new');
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
                    // Its character alone, before the bone it may carry: a skeleton that is drawn moves its jaw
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
                moveTo(drawn.element, swimmer.x, swimmer.y, facing === 'right' ? -swimmer.pitch : swimmer.pitch);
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
