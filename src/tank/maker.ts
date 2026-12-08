// Making the visitor's fish (docs/design.md, "Making a fish"; docs/adr/0022-make-a-fish-in-the-page.md): a pane of
// glass under the words, in the list's place (pane.ts), opened by the button beside the count while this browser has
// no fish. Its fields (makerFields) start from a fish drawn at random. The name is checked with the server's rules
// (shared/name.ts) once the field is left or the fish sent; the parts are native radio groups, a shape read by its name
// in words; a hue per part is a slider read as a colour's name, or the theme's ink. The pane (createMaker) sends the
// fish with a form token the page times (data.ts), and the tank takes it (tank.ts). Built with textContent, styled
// through the CSSOM.
import type { OwnFish } from '../../shared/api.ts';
import { BODIES, EYES, HUE_MAX, SIZES, TAILS } from '../../shared/fish.ts';
import type { Fish, FishParts } from '../../shared/fish.ts';
import { NAME_INPUT_MAX, NAME_MAX, checkName, nameLength, normalName } from '../../shared/name.ts';
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES } from '../i18n/dictionaries.ts';
import type { Box } from './card.ts';
import { createFishSender } from './data.ts';
import type { MakeOutcome } from './data.ts';
import { composing, fitPane, focusFree } from './pane.ts';
import { paint } from './render.ts';
import { drawOne, drawUpTo } from './sim.ts';
import { drawnText, hueText, makeFailedText, nameCountText, nameErrorText } from './words.ts';

/** The parts that take a colour, in the order the pane shows them. */
const COLOURED = ['tail', 'body', 'eye'] as const;
type Coloured = (typeof COLOURED)[number];

/** A fish's parts with a hue for each part that takes a colour: never the theme's ink. */
type DrawnParts = Omit<FishParts, 'colours'> & { colours: Record<Coloured, number> };

/** A fish to start from: every shape and hue drawn at random. */
export function randomParts(random: () => number): DrawnParts {
    const hue = () => drawUpTo(random, HUE_MAX);
    return {
        tail: drawOne(random, TAILS),
        body: drawOne(random, BODIES),
        eye: drawOne(random, EYES),
        size: drawOne(random, SIZES),
        colours: { tail: hue(), body: hue(), eye: hue() }
    };
}

/** The maker's parts in the page (index.html): the button beside the count, and in the pane the preview, the button
 * that draws again and the line, heard only, that says the fish it drew, the fields built here, the honeypot, the line
 * that says what stopped a fish, and its two buttons. */
export interface MakerParts {
    button: HTMLButtonElement;
    pane: HTMLFormElement;
    preview: HTMLElement;
    previewName: HTMLElement;
    surprise: HTMLButtonElement;
    surpriseSaid: HTMLElement;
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
    const previewName = pane?.querySelector<HTMLElement>('.maker-name');
    const surprise = pane?.querySelector<HTMLButtonElement>('.maker-surprise');
    const surpriseSaid = pane?.querySelector<HTMLElement>('.maker-surprise-said');
    const fields = pane?.querySelector<HTMLElement>('.maker-fields');
    const trap = pane?.querySelector<HTMLInputElement>('.maker-trap input');
    const said = pane?.querySelector<HTMLElement>('.maker-said');
    const send = pane?.querySelector<HTMLButtonElement>('.maker-send');
    const cancel = pane?.querySelector<HTMLButtonElement>('.maker-cancel');
    if (
        !button ||
        !pane ||
        !preview ||
        !previewName ||
        !surprise ||
        !surpriseSaid ||
        !fields ||
        !trap ||
        !said ||
        !send ||
        !cancel
    )
        return undefined;
    return { button, pane, preview, previewName, surprise, surpriseSaid, fields, trap, said, send, cancel };
}

/** What the maker asks of the page. */
interface MakerHandlers {
    /** The maker opens: any other pane under the words closes (pane.ts), and what stopped a fish sent is no more said
     * under the count. */
    opens(): void;
    /** The new fish swims: the tank takes it, ends the maker, says so, and takes the focus. */
    made(fish: Fish): void;
    /** This browser has a fish already, made in another tab, which the server's answer names: the tank takes it and
     * ends the maker. */
    found(mine: OwnFish): void;
    /** This browser's fish was removed by the owner: no new one; the tank ends the maker and says so. */
    removed(): void;
    /** A fish sent was refused once the pane was closed: the tank says why under the count, where it shows. */
    stopped(why: string): void;
}

export interface FishMaker {
    /** While it is open, the box in the tank of the words and the pane under them, as last measured: a fish's card
     * keeps clear of it. */
    area(): Box | undefined;
    /** Measures that box again: when the tank is laid out. */
    measure(): void;
    /** The fish are in, and this browser has none: the button shows. */
    enable(): void;
    /** This browser has a fish now: the button goes for good, and the pane with it, the focus left to the tank. */
    end(): void;
    /** Closes it, the focus left where it is: another pane opens. */
    close(): void;
}

/** A fieldset with its legend. */
function fieldset(legend: string, ...children: HTMLElement[]): HTMLFieldSetElement {
    const set = document.createElement('fieldset');
    set.className = 'maker-part';
    const title = document.createElement('legend');
    title.textContent = legend;
    set.append(title, ...children);
    return set;
}

/** A row of radios, each a native input kept for the keyboard and screen readers, and its face beside it: a shape's
 * characters, read by its name in words instead; a size's word, read as it shows. `pick` takes the value chosen. */
function choices<T extends string | number>(
    group: string,
    options: readonly { value: T; face: string; spoken?: string }[],
    pick: (value: T) => void
): { row: HTMLElement; inputs: HTMLInputElement[] } {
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
        shown.className = spoken === undefined ? 'maker-face' : 'maker-face maker-glyph';
        shown.textContent = face;
        label.append(input, shown);
        if (spoken !== undefined) {
            shown.setAttribute('aria-hidden', 'true');
            const words = document.createElement('span');
            words.className = 'visually-hidden';
            words.textContent = spoken;
            label.append(words);
        }
        row.append(label);
        return input;
    });
    return { row, inputs };
}

/** The name's row in the pane: the field, its count and its error. */
interface NameField {
    row: HTMLElement;
    input: HTMLInputElement;
    /** The name the server will keep, or undefined when the rules refuse it: the field takes the focus, then the error
     * is said under it. */
    check: () => string | undefined;
    /** The server refused the name: why, said under the field. */
    refuse: (why: string) => void;
}

/** The name, shown in the preview as the server will keep it, and counted. Its error shows once the field is left with
 * words in it or the fish sent, then follows the typing. The error is a polite live region, written only when it
 * changes: Enter in the field leaves the focus there, so its description is not read again. */
function nameField(previewName: HTMLElement, lang: Lang): NameField {
    const words = DICTIONARIES[lang].maker;
    const input = document.createElement('input');
    const count = document.createElement('span');
    const error = document.createElement('p');
    let checking = false;
    const showError = (message: string) => {
        if (error.textContent !== message) error.textContent = message;
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
    };
    const check = () => {
        checking = true;
        const result = checkName(input.value);
        showError(result.ok ? '' : nameErrorText(result.error, lang));
        return result.ok ? result.name : undefined;
    };
    const showName = () => {
        const name = normalName(input.value);
        const length = nameLength(name);
        count.textContent = nameCountText(length, lang);
        count.classList.toggle('maker-count-over', length > NAME_MAX);
        previewName.textContent = name;
    };

    const row = document.createElement('div');
    row.className = 'maker-name-row';
    const label = document.createElement('label');
    input.type = 'text';
    input.id = 'maker-name';
    input.name = 'fish-name';
    input.className = 'maker-name-field';
    input.maxLength = NAME_INPUT_MAX;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-describedby', 'maker-count maker-error');
    label.htmlFor = input.id;
    label.textContent = words.name;
    count.id = 'maker-count';
    count.className = 'maker-count';
    error.id = 'maker-error';
    error.className = 'maker-error';
    error.setAttribute('aria-live', 'polite');
    row.append(label, count, input, error);
    input.addEventListener('input', () => {
        showName();
        if (checking) check();
    });
    input.addEventListener('blur', () => {
        if (input.value.trim()) check();
    });
    showName();

    // A screen reader hears an error once: written after the field takes the focus, it comes from the live region
    // only, not again in the field's description
    return {
        row,
        input,
        check: () => {
            if (!checkName(input.value).ok) input.focus();
            return check();
        },
        refuse: (why) => {
            checking = true;
            showError(why);
        }
    };
}

/** The pane's fields and the fish they make. */
interface MakerFields {
    /** The fish as chosen, and the name as typed: the server reads it again. */
    chosen(): FishParts & { name: string };
    /** The name the server will keep, or undefined when the rules refuse it: the field takes the focus, then the error
     * is said under it. */
    check(): string | undefined;
    /** The server refused the name: why, said under the field. */
    refuse(why: string): void;
    /** Another fish drawn at random, its name kept, and said to screen readers. */
    surprise(): void;
    /** The focus in the name. */
    focus(): void;
}

/** Builds the fields into the pane (name, a group per part, the size) and keeps the preview to what they choose. */
function makerFields(parts: MakerParts, lang: Lang): MakerFields {
    const { preview, previewName, fields } = parts;
    const words = DICTIONARIES[lang].maker;
    // The fish as chosen: its shapes, each part's hue, and the parts in the theme's ink instead
    let drawn = randomParts(Math.random);
    const inks: Record<Coloured, boolean> = { tail: false, body: false, eye: false };
    const colourOf = (part: Coloured) => (inks[part] ? 'ink' : drawn.colours[part]);
    const current = (): FishParts => ({
        ...drawn,
        colours: { tail: colourOf('tail'), body: colourOf('body'), eye: colourOf('eye') }
    });

    // Each control, to set it to the fish chosen
    const radios: { part: 'tail' | 'body' | 'eye' | 'size'; inputs: HTMLInputElement[] }[] = [];
    const sliders: { part: Coloured; range: HTMLInputElement; ink: HTMLInputElement }[] = [];
    const draw = () => paint(preview, current(), 'right');
    const showHue = (part: Coloured, range: HTMLInputElement) => {
        range.setAttribute('aria-valuetext', hueText(drawn.colours[part], lang));
        range.style.setProperty('--hue', String(drawn.colours[part]));
    };
    const sync = () => {
        for (const { part, inputs } of radios)
            for (const input of inputs) input.checked = input.value === String(drawn[part]);
        for (const { part, range, ink } of sliders) {
            range.value = String(drawn.colours[part]);
            range.disabled = inks[part];
            ink.checked = inks[part];
            showHue(part, range);
        }
        draw();
    };

    // A part's shapes, its colour and its ink, in one group; `choose` takes the shape picked
    const partGroup = <T extends string>(
        part: Coloured,
        legend: string,
        list: readonly T[],
        names: Record<T, string>,
        choose: (shape: T) => void
    ) => {
        const { row, inputs } = choices(
            `maker-${part}`,
            list.map((shape) => ({ value: shape, face: shape, spoken: names[shape] })),
            (shape) => {
                choose(shape);
                draw();
            }
        );
        radios.push({ part, inputs });
        const colour = document.createElement('div');
        colour.className = 'maker-colour';
        const label = document.createElement('label');
        const range = document.createElement('input');
        range.type = 'range';
        range.id = `maker-${part}-hue`;
        range.className = 'maker-hue';
        range.min = '0';
        range.max = `${HUE_MAX}`;
        range.step = '1';
        label.htmlFor = range.id;
        label.textContent = words.colour;
        const inkLabel = document.createElement('label');
        inkLabel.className = 'maker-ink';
        const ink = document.createElement('input');
        ink.type = 'checkbox';
        inkLabel.append(ink, words.ink);
        colour.append(label, range, inkLabel);
        sliders.push({ part, range, ink });
        range.addEventListener('input', () => {
            drawn = { ...drawn, colours: { ...drawn.colours, [part]: Number(range.value) } };
            showHue(part, range);
            draw();
        });
        ink.addEventListener('change', () => {
            inks[part] = ink.checked;
            range.disabled = ink.checked;
            draw();
        });
        return fieldset(legend, row, colour);
    };

    const name = nameField(previewName, lang);
    const sizes = choices(
        'maker-size',
        SIZES.map((size) => ({ value: size, face: words.sizes[size] })),
        (size) => {
            drawn = { ...drawn, size };
            draw();
        }
    );
    radios.push({ part: 'size', inputs: sizes.inputs });
    fields.replaceChildren(
        name.row,
        partGroup('tail', words.tail, TAILS, words.tails, (tail) => (drawn = { ...drawn, tail })),
        partGroup('body', words.body, BODIES, words.bodies, (body) => (drawn = { ...drawn, body })),
        partGroup('eye', words.eye, EYES, words.eyes, (eye) => (drawn = { ...drawn, eye })),
        fieldset(words.size, sizes.row)
    );
    // Enter sends only from the name: on a shape, a hue or a box, the browser would send the fish half chosen
    fields.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target !== name.input)
            event.preventDefault();
    });
    sync();

    return {
        chosen: () => ({ ...current(), name: name.input.value }),
        check: name.check,
        refuse: name.refuse,
        surprise() {
            drawn = randomParts(Math.random);
            for (const part of COLOURED) inks[part] = false;
            sync();
            parts.surpriseSaid.textContent = drawnText(current(), lang);
        },
        focus: () => name.input.focus()
    };
}

export function createMaker(parts: MakerParts, lang: Lang, to: MakerHandlers): FishMaker {
    const { button, pane, surprise, trap, said, send, cancel } = parts;
    const sender = createFishSender();
    // Built at the first opening
    let fields: MakerFields | undefined;

    let area: Box | undefined;
    const measure = () => {
        area = fitPane(pane);
    };
    const open = () => {
        to.opens();
        fields ??= makerFields(parts, lang);
        pane.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        sender.prepare();
        measure();
        fields.focus();
    };
    const close = () => {
        pane.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        area = undefined;
    };
    // Closed from inside: the focus goes back to the button that opened it
    const leave = () => {
        close();
        button.focus();
    };
    // What became of the fish sent: the tank takes it, or the one another tab made, and ends the maker; or the maker
    // says what stopped it: under the name or in its foot, and under the count too when the pane was closed while the
    // fish went; there, a name's refusal says which fish it is about. A name refused takes the focus to the field,
    // unless the visitor put it elsewhere meanwhile. Any other refusal dropped the token, spent or not worth keeping
    // (data.ts): a new one comes ahead, so the next try waits for nothing
    const afterSend = (made: MakeOutcome, from: MakerFields) => {
        if (made.outcome === 'made') to.made(made.fish);
        else if (made.outcome === 'has-fish') to.found(made.mine);
        else if (made.outcome === 'fish-removed') to.removed();
        else if (made.outcome === 'bad-name') {
            if (!pane.hidden && focusFree(pane, button)) from.focus();
            from.refuse(nameErrorText(made.reason, lang));
            if (pane.hidden) to.stopped(DICTIONARIES[lang].maker.notAdded);
        } else {
            const why = makeFailedText(made.outcome, lang);
            said.textContent = why;
            sender.prepare();
            if (pane.hidden) to.stopped(why);
        }
    };
    // One at a time: the button keeps the focus while the fish goes (aria-disabled), and a second press does nothing
    let sending = false;
    pane.addEventListener('submit', (event) => {
        event.preventDefault();
        if (sending || !fields) return;
        const from = fields;
        if (from.check() === undefined) return;
        sending = true;
        send.setAttribute('aria-disabled', 'true');
        said.textContent = '';
        void sender
            .send({ ...from.chosen(), website: trap.value })
            .then((made) => afterSend(made, from))
            .finally(() => {
                sending = false;
                send.removeAttribute('aria-disabled');
            });
    });
    button.addEventListener('click', () => (pane.hidden ? open() : close()));
    cancel.addEventListener('click', leave);
    surprise.addEventListener('click', () => fields?.surprise());
    // Escape closes it, wherever the focus is; from inside, the focus goes back to its button. A card the mouse
    // brought takes it first (tank.ts), and a key that ends a composition is the field's
    window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || pane.hidden || composing(event)) return;
        event.preventDefault();
        if (pane.contains(document.activeElement)) leave();
        else close();
    });

    return {
        area: () => area,
        measure,
        enable() {
            button.hidden = false;
        },
        end() {
            close();
            button.hidden = true;
        },
        close() {
            if (!pane.hidden) close();
        }
    };
}
