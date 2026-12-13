// The maker's form (maker.ts; docs/design.md, "Making a fish"; docs/adr/0034-make-a-fish-on-the-fish.md): its parts in
// the page, and what is built into the pane, which starts from a fish drawn at random. The fish at the top is the
// form's tabs (maker-stage.ts): a part touched shows its own panel under it, its shapes (and the body's sizes) and its
// colours as native radio groups, a shape read by its name in words, a swatch by its colour's; the links' icon shows
// theirs (links.ts). The name is typed under the fish, and checked with the server's rules (shared/name.ts) once the
// field is left or the fish sent. Built with textContent, styled through the CSSOM.
import { BODIES, COLOURED, EYES, SHAPED, SHAPES, SIZES, TAILS } from '../../shared/fish.ts';
import type { ColouredPart, FishParts, ShapedPart } from '../../shared/fish.ts';
import type { SentLinks } from '../../shared/api.ts';
import type { LinkKind } from '../../shared/links.ts';
import { NAME_INPUT_MAX, NAME_MAX, checkName, nameLength, normalName } from '../../shared/name.ts';
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';
import { drawOne } from './chance.ts';
import { SWATCHES } from './colours.ts';
import { fieldError } from './field-error.ts';
import { tint } from './hues.ts';
import { linkFields } from './links.ts';
import { createStage, showIcon } from './maker-stage.ts';
import { LINK_OUT, PENCIL, WHOLE_FISH } from './pixel-art/icons.ts';
import { createTabs } from './tabs.ts';
import { colourText, drawnText, linksTabText, nameCountText, nameErrorText } from './words.ts';

/** A part's colour: a swatch's hue, or the theme's ink. */
type Colour = FishParts['colours'][ColouredPart];

/** A fish to start from: every shape, then a swatch's hue for each part that takes a colour, drawn at random in the
 * order of the lists (shared/fish.ts); never the theme's ink. */
export function randomParts(random: () => number): FishParts {
    const shapes = Object.fromEntries(SHAPED.map((part) => [part, drawOne<unknown>(random, SHAPES[part])]));
    const colours = Object.fromEntries(COLOURED.map((part) => [part, drawOne(random, SWATCHES)]));
    return { ...shapes, colours } as FishParts;
}

/** The maker's parts in the page (index.html): the button beside the count, and in the pane the fish's place, the
 * name's, the die that draws a fish again and the line, heard only, that says the fish it drew, the links' tab, each
 * icon's holder, the fields built here, the honeypot, the line that says what stopped a fish, and its two buttons. */
export interface MakerParts {
    button: HTMLButtonElement;
    pane: HTMLFormElement;
    preview: HTMLElement;
    naming: HTMLElement;
    surprise: HTMLButtonElement;
    dieIcon: HTMLElement;
    surpriseSaid: HTMLElement;
    linksTab: HTMLButtonElement;
    linksIcon: HTMLElement;
    fields: HTMLElement;
    trap: HTMLInputElement;
    said: HTMLElement;
    send: HTMLButtonElement;
    cancel: HTMLButtonElement;
}

/** The maker's parts under the words, or undefined when one is missing. */
export function makerParts(words: HTMLElement): MakerParts | undefined {
    const button = words.querySelector<HTMLButtonElement>('.intro-make');
    const pane = words.querySelector<HTMLFormElement>('.fish-maker');
    const preview = pane?.querySelector<HTMLElement>('.maker-fish');
    const naming = pane?.querySelector<HTMLElement>('.maker-naming');
    const surprise = pane?.querySelector<HTMLButtonElement>('.maker-surprise');
    const dieIcon = surprise?.querySelector<HTMLElement>('.maker-icon');
    const surpriseSaid = pane?.querySelector<HTMLElement>('.maker-surprise-said');
    const linksTab = pane?.querySelector<HTMLButtonElement>('.maker-links');
    const linksIcon = linksTab?.querySelector<HTMLElement>('.maker-icon');
    const fields = pane?.querySelector<HTMLElement>('.maker-fields');
    const trap = pane?.querySelector<HTMLInputElement>('.maker-trap input');
    const said = pane?.querySelector<HTMLElement>('.maker-said');
    const send = pane?.querySelector<HTMLButtonElement>('.maker-send');
    const cancel = pane?.querySelector<HTMLButtonElement>('.maker-cancel');
    if (
        !button ||
        !pane ||
        !preview ||
        !naming ||
        !surprise ||
        !dieIcon ||
        !surpriseSaid ||
        !linksTab ||
        !linksIcon ||
        !fields ||
        !trap ||
        !said ||
        !send ||
        !cancel
    )
        return undefined;
    return {
        button,
        pane,
        preview,
        naming,
        surprise,
        dieIcon,
        surpriseSaid,
        linksTab,
        linksIcon,
        fields,
        trap,
        said,
        send,
        cancel
    };
}

/** A tab's panel in the pane, with this id. */
function panel(id: string, ...children: HTMLElement[]): HTMLElement {
    const element = document.createElement('div');
    element.id = id;
    element.className = 'maker-panel';
    element.append(...children);
    return element;
}

/** A fieldset with its legend, heard only: its choices show what they are, or a line of its own says it. */
function fieldset(legend: string, ...children: HTMLElement[]): HTMLFieldSetElement {
    const set = document.createElement('fieldset');
    set.className = 'maker-group';
    const title = document.createElement('legend');
    title.textContent = legend;
    title.className = 'visually-hidden';
    set.append(title, ...children);
    return set;
}

/** A choice: its value, the face it shows, and its words for screen readers when the face is a picture. */
interface Choice<T> {
    value: T;
    face: string;
    spoken?: string;
}

/** What a row of choices does: `pick` takes the value chosen; `peek` the one a mouse is over, to show it on the fish
 * for a while, undefined when it leaves; `dress` dresses each face. */
interface ChoiceHandlers<T> {
    pick: (value: T) => void;
    peek: (value: T | undefined) => void;
    dress?: (face: HTMLElement, value: T) => void;
}

/** A row of radios, each a native input kept for the keyboard and screen readers, and its face beside it; and a
 * function that checks the one of this value. */
function choices<T extends string | number>(
    group: string,
    options: readonly Choice<T>[],
    { pick, peek, dress }: ChoiceHandlers<T>
): { row: HTMLElement; check(value: T): void } {
    const row = document.createElement('div');
    row.className = 'maker-choices';
    const inputs = options.map(({ value, face, spoken }) => {
        const label = document.createElement('label');
        label.className = 'maker-choice';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = group;
        input.value = String(value);
        input.className = 'visually-hidden';
        input.addEventListener('change', () => pick(value));
        const shown = document.createElement('span');
        shown.className = 'maker-face';
        shown.textContent = face;
        dress?.(shown, value);
        label.append(input, shown);
        if (spoken !== undefined) {
            shown.setAttribute('aria-hidden', 'true');
            const words = document.createElement('span');
            words.className = 'visually-hidden';
            words.textContent = spoken;
            label.append(words);
        }
        // A mouse over a face shows it on the fish; a touch picks at once
        label.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'mouse') peek(value);
        });
        label.addEventListener('pointerleave', (event) => {
            if (event.pointerType === 'mouse') peek(undefined);
        });
        row.append(label);
        return input;
    });
    return {
        row,
        check(value) {
            for (const input of inputs) input.checked = input.value === String(value);
        }
    };
}

/** The name's place under the fish: the field, its count and its error, and the pane's checks of the name. */
interface NameField extends Pick<MakerFields, 'refuse'> {
    input: HTMLInputElement;
    /** Whether the rules refuse the name: nothing is said. */
    fails(): boolean;
    /** The name the server will keep, or undefined when the rules refuse it: the field takes the focus, then the error
     * is said under it. */
    check(): string | undefined;
}

/** The name, typed under the fish as it shows under the swimming one, a pencil beside it, and counted. Its error
 * shows once the field is left with words in it or the fish sent, then follows the typing. The error is a polite live
 * region, written only when it changes: Enter in the field leaves the focus there, so its description is not read
 * again. */
function nameField(naming: HTMLElement, lang: Lang): NameField {
    const words = DICTIONARIES[lang].maker;
    const input = document.createElement('input');
    const count = document.createElement('span');
    const error = fieldError(input, 'maker-error', () => {
        const result = checkName(input.value);
        return result.ok ? '' : nameErrorText(result.error, lang);
    });
    const countName = () => {
        const length = nameLength(normalName(input.value));
        count.textContent = nameCountText(length, lang);
        count.classList.toggle('maker-count-over', length > NAME_MAX);
    };

    // The field and its pencil in one label: either takes the focus to the field
    const line = document.createElement('label');
    line.className = 'maker-name-line';
    const said = document.createElement('span');
    said.className = 'visually-hidden';
    said.textContent = words.name;
    input.type = 'text';
    input.id = 'maker-name';
    input.name = 'fish-name';
    input.className = 'maker-name-field';
    input.placeholder = words.prompt;
    input.maxLength = NAME_INPUT_MAX;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-describedby', 'maker-count maker-error');
    const pencil = document.createElement('span');
    pencil.className = 'maker-pencil';
    showIcon(pencil, PENCIL);
    count.id = 'maker-count';
    count.className = 'maker-count';
    line.append(said, input, pencil, count);
    error.line.className = 'maker-error';
    naming.replaceChildren(line, error.line);
    input.addEventListener('input', countName);
    countName();

    // A screen reader hears an error once: written after the field takes the focus, it comes from the live region
    // only, not again in the field's description
    return {
        input,
        fails: () => error.fails(),
        check: () => {
            const result = checkName(input.value);
            if (!result.ok) input.focus();
            error.check();
            return result.ok ? result.name : undefined;
        },
        refuse: (why) => error.refuse(why)
    };
}

/** The pane's fields and the fish they make. */
export interface MakerFields {
    /** The fish as chosen, and the name and links as typed: the server reads them again. */
    chosen(): FishParts & { name: string; links: SentLinks };
    /** Whether the rules take the name and every link typed: if not, the name refused, else the first link refused,
     * takes the focus, the links' tab shown for a link, before each error is said under its field. */
    check(): boolean;
    /** The server refused the name: why, said under the field. */
    refuse(why: string): void;
    /** The server refused this link: why, said under its field. */
    refuseLink(kind: LinkKind, why: string): void;
    /** Another fish drawn at random, its name kept, and said to screen readers. */
    surprise(): void;
    /** The focus in the name, or in this kind's link, its tab shown; by default the name, or in the links' tab, the
     * first link refused, else the first link. */
    focus(field?: MakerField): void;
    /** Whether the links' tab shows: a link's field is in sight only then; the name always is. */
    linksShown(): boolean;
    /** Shows the tab to start on, at each opening: the links' when a link's error shows and the name's does not, else
     * the tail's. What was typed stays. */
    restart(): void;
    /** The fish swims on the spot while the pane is open (true), or stops. */
    swim(on: boolean): void;
    /** The fish made gathers itself to swim off, for `seconds`, and gives where it was then (`Stage.gather`,
     * maker-stage.ts). */
    gather(seconds: number, origin: Element): Promise<DOMRect>;
}

/** A field typed in: the name, or a kind of link. */
type MakerField = 'name' | LinkKind;

/** What the fish's tabs show: a part's shapes and colours, or the links. */
type MakerTab = ColouredPart | 'links';

/** Builds the fields into the pane: a panel per part of the fish, and the links'; and keeps the fish at the top to what
 * they choose. */
export function makerFields(parts: MakerParts, lang: Lang): MakerFields {
    const { preview, naming, dieIcon, linksTab, linksIcon, fields } = parts;
    const words = DICTIONARIES[lang].maker;
    const stage = createStage(preview, dieIcon, words.parts, { tail: words.tail, body: words.body, eye: words.eye });
    showIcon(linksIcon, LINK_OUT);
    // The fish as chosen; one colour for every part while `same` holds
    let fish = randomParts(Math.random);
    let same = false;
    // Each group's way to show the fish as chosen
    const syncs: (() => void)[] = [];
    const sync = () => {
        for (const show of syncs) show();
    };
    // Changes the fish, then shows it, the part changed settling
    const change = (next: FishParts, changed: ShapedPart | 'all') => {
        fish = next;
        sync();
        stage.draw(fish, changed);
    };
    // The fish with a value a mouse is over, for a while; the fish as chosen again once it leaves
    const peeking =
        <T>(set: (value: T) => FishParts) =>
        (value: T | undefined) =>
            stage.draw(value === undefined ? fish : set(value));

    /** A part's shapes, its words read in place of its characters. */
    const shapeGroup = <Part extends ColouredPart>(
        part: Part,
        list: readonly FishParts[Part][],
        names: Record<FishParts[Part], string>
    ) => {
        const set = (shape: FishParts[Part]): FishParts => ({ ...fish, [part]: shape });
        const group = choices(
            `maker-${part}`,
            list.map((shape) => ({ value: shape, face: shape, spoken: names[shape] })),
            { pick: (shape) => change(set(shape), part), peek: peeking(set) }
        );
        group.row.classList.add('maker-shapes');
        syncs.push(() => group.check(fish[part]));
        return fieldset(words.shape, group.row);
    };

    /** A part's colours: a swatch per colour, then the theme's ink, each read by its colour's name, the one chosen
     * named beside the legend; and the button that gives every part the same colour from now on. */
    const colourGroup = (part: ColouredPart) => {
        const set = (colour: Colour): FishParts => ({
            ...fish,
            colours: same ? { tail: colour, body: colour, eye: colour } : { ...fish.colours, [part]: colour }
        });
        const options = [
            ...SWATCHES.map((hue) => ({ value: hue, face: '', spoken: colourText(hue, part, lang) })),
            { value: 'ink' as const, face: '', spoken: words.ink }
        ];
        const group = choices<Colour>(`maker-${part}-colour`, options, {
            pick: (colour) => change(set(colour), same ? 'all' : part),
            peek: peeking(set),
            dress(face, colour) {
                face.className = colour === 'ink' ? 'maker-swatch maker-swatch-ink' : 'maker-swatch';
                if (colour !== 'ink') tint(face, colour);
            }
        });
        group.row.classList.add('maker-swatches');
        // Its line: the legend's word and the colour chosen, seen only (the legend and the swatch chosen are heard),
        // and the button
        const head = document.createElement('div');
        head.className = 'maker-colour-head';
        const legend = document.createElement('span');
        legend.className = 'maker-colour-legend';
        legend.setAttribute('aria-hidden', 'true');
        legend.textContent = words.colour;
        const named = document.createElement('span');
        named.className = 'maker-colour-name';
        named.setAttribute('aria-hidden', 'true');
        const all = document.createElement('button');
        all.type = 'button';
        all.className = 'pill maker-same';
        all.setAttribute('aria-label', words.same);
        all.title = words.same;
        const icon = document.createElement('span');
        icon.className = 'maker-icon';
        showIcon(icon, WHOLE_FISH);
        all.append(bracket(), icon, bracket());
        head.append(legend, named, all);
        all.addEventListener('click', () => {
            same = !same;
            const colour = fish.colours[part];
            if (same) change({ ...fish, colours: { tail: colour, body: colour, eye: colour } }, 'all');
            else sync();
        });
        syncs.push(() => {
            const colour = fish.colours[part];
            group.check(colour);
            named.textContent = colour === 'ink' ? words.ink : colourText(colour, part, lang);
            all.setAttribute('aria-pressed', String(same));
        });
        return fieldset(words.colour, head, group.row);
    };

    const sizes = choices(
        'maker-size',
        SIZES.map((size) => ({ value: size, face: words.sizes[size] })),
        {
            pick: (size) => change({ ...fish, size }, 'size'),
            peek: peeking((size: FishParts['size']): FishParts => ({ ...fish, size }))
        }
    );
    syncs.push(() => sizes.check(fish.size));
    const name = nameField(naming, lang);
    const links = linkFields('maker-link', lang);
    const panels: Record<MakerTab, HTMLElement> = {
        tail: panel('maker-panel-tail', shapeGroup('tail', TAILS, words.tails), colourGroup('tail')),
        body: panel(
            'maker-panel-body',
            shapeGroup('body', BODIES, words.bodies),
            fieldset(words.size, sizes.row),
            colourGroup('body')
        ),
        eye: panel('maker-panel-eye', shapeGroup('eye', EYES, words.eyes), colourGroup('eye')),
        links: panel('maker-panel-links', links.group)
    };
    // Another tab shown starts at the top of the fields
    const tabs = createTabs<MakerTab>(
        'maker',
        [
            { id: 'tail', tab: stage.tabs.tail, panel: panels.tail },
            { id: 'body', tab: stage.tabs.body, panel: panels.body },
            { id: 'eye', tab: stage.tabs.eye, panel: panels.eye },
            { id: 'links', tab: linksTab, panel: panels.links }
        ],
        () => (fields.scrollTop = 0)
    );
    // The links' tab sits in the pane's corner, yet is the fish's last tab
    preview.setAttribute('aria-owns', linksTab.id);
    fields.replaceChildren(...Object.values(panels));
    // The links' tab counts the links typed, for screen readers: its icon stays as it is
    const countLinks = () => linksTab.setAttribute('aria-label', linksTabText(Object.keys(links.sent()).length, lang));
    links.group.addEventListener('input', countLinks);
    countLinks();
    // Enter sends only from a field typed in, the name or a link: on a shape, a colour or a size, the browser would
    // send the fish half chosen
    fields.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type !== 'text')
            event.preventDefault();
    });
    sync();
    stage.draw(fish);

    return {
        chosen: () => ({ ...fish, name: name.input.value, links: links.sent() }),
        // The name first: refused, it takes the focus, and the links' errors are said without it. The links' tab shows
        // first when one of them takes the focus: a hidden field takes none
        check() {
            if (!name.fails() && links.fails()) tabs.show('links');
            const named = name.check() !== undefined;
            return links.check(named) && named;
        },
        refuse: (why) => name.refuse(why),
        refuseLink: (kind, why) => links.refuse(kind, why),
        surprise() {
            same = false;
            change(randomParts(Math.random), 'all');
            stage.roll();
            parts.surpriseSaid.textContent = drawnText(fish, lang);
        },
        focus(field = tabs.shown() === 'links' ? links.refused() : 'name') {
            if (field === 'name') name.input.focus();
            else {
                tabs.show('links');
                links.focus(field);
            }
        },
        linksShown: () => tabs.shown() === 'links',
        restart: () => tabs.show(!name.input.hasAttribute('aria-invalid') && links.refused() ? 'links' : 'tail'),
        swim: (on) => stage.swim(on),
        gather: (seconds, origin) => stage.gather(seconds, origin)
    };
}

/** A button's bracket, seen and not read (.pill in src/styles/tank.css). */
function bracket(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'bracket';
    span.setAttribute('aria-hidden', 'true');
    return span;
}
